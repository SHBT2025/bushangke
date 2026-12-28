// 20-fighter free-for-all arena combat, camera-relative player controls, reusable rocks/chairs, limb severing, and AI brawlers.
import * as Engine from 'crayon/engine';
import { floorTopAt, keepOnFloor } from '../lib/platform/world.js';
import { addMover, removeMover, collide } from '../lib/platform/collide.js';
import { makeClayKidPlayer } from '../assets/clay-kid-player.js';
import { makeClayKidRival } from '../assets/clay-kid-rival.js';
import { createDebrisManager, createPoseRig, updatePose, ROLL_TUNING } from './poses.js';
import { t } from '../i18n.js';

const RIVAL_CLAY_HEX = {
  apricot: 0xe7b5a0,
  warm: 0xd99679,
  biscuit: 0xdfb89b,
};

export function createFighters(ctx) {
  const { scene, camera, config, input } = ctx;
  const debrisMgr = createDebrisManager(scene);

  const fighters = [];
  let playerFighter = null;

  // Hitstop & camera punch state
  let hitstopTimer = 0;
  let camShake = 0;
  const koLog = []; // 调试用：最近的击倒记录（原因）
  const elimOrder = []; // 联机排名用：被击倒的先后顺序（fighter 索引）
  const VOICE_TIERS = ['light', 'yelp', 'scream', 'cry'];
  const ACT_CODES = { none: 0, attack: 1, headbutt: 2, throw: 3, hit: 4, dodge: 5 };
  const ACT_NAMES = ['none', 'attack', 'headbutt', 'throw', 'hit', 'dodge'];
  let camYaw = 0; // 0 => camera behind south looking north (-Z toward bell podium!)
  let camPitch = 0.28;
  let camLagDist = 0;
  let titleOrbit = 0;
  let indoorBlend = 0; // 0 = 院子镜头，1 = 教室室内镜头
  let lastRoomCx = 0;

  // Reusable math temporaries
  const vFwd = new Engine.Vector3();
  const vRight = new Engine.Vector3();
  const vMove = new Engine.Vector3();
  const vTmp = new Engine.Vector3();
  const vTmp2 = new Engine.Vector3();
  const vCamWant = new Engine.Vector3();
  const vCamLook = new Engine.Vector3();

  // Golden chalk highlight ring under the nearest grab-able rock or chair
  const pickRingGeo = new Engine.RingGeometry(0.38, 0.54, 24);
  pickRingGeo.rotateX(-Math.PI / 2);
  const pickRingMat = new Engine.MeshBasicMaterial({
    color: 0xffdf73,
    transparent: true,
    opacity: 0.85,
    side: Engine.DoubleSide,
    depthWrite: false,
  });
  const pickupRing = new Engine.Mesh(pickRingGeo, pickRingMat);
  pickupRing.visible = false;
  scene.add(pickupRing);

  // Compute 19 well-distributed spawn positions around the courtyard (clear of player spawn (0, 18) and bell (0, 0))
  function buildRivalSpawns() {
    const spots = [
      [-5.5, 11.2], [6.2, 10.6], [-2.8, 6.4], [3.6, 5.8],
      [-9.5, 13.5], [10.5, 13.8], [-15, 16.5], [15, 16.5],
      [-19, 3], [19, 2], [-8, -1.5], [8, -1.5],
      [-16, -9.5], [16, -11.5], [-4.5, -11.5], [4.5, -12.0],
      [-9.5, -17.5], [9.5, -17.5], [0, -20.8],
    ];
    return spots;
  }

  const rivalSpawns = buildRivalSpawns();

  // 把黏土孩子的所有网格放进一个“翻滚套筒”(rollWrap)：平时保持恒等变换，
  // 翻滚时让套筒绕着身体重心旋转/缩放，从而整只人缩成球在地上滚。
  function wrapForRoll(root) {
    const wrap = new Engine.Group();
    wrap.name = 'rollWrap';
    const kids = root.children.slice();
    for (const k of kids) wrap.add(k);
    root.add(wrap);
    root.userData.rollWrap = wrap;
    return wrap;
  }

  // Spawn Player + 19 Rivals once (reused cleanly across restarts!)
  function createRoster() {
    // 1. Player Clay Kid
    const pRoot = makeClayKidPlayer();
    wrapForRoll(pRoot);
    const py = floorTopAt(0, 18);
    pRoot.position.set(0, py, 18);
    pRoot.rotation.y = Math.PI; // Faces -Z (north toward central recess bell podium)
    scene.add(pRoot);

    const pRig = createPoseRig(pRoot, 0xd9795d, debrisMgr, config.combat);
    playerFighter = {
      id: 'player',
      isPlayer: true,
      root: pRoot,
      rig: pRig,
      alive: true,
      vx: 0, vy: 0, vz: 0,
      speed: 0,
      facing: Math.PI,
      airborne: false,
      onSlide: false,
      hopLift: 0,
      heldPickup: null,
      action: 'none',
      actionTime: 0,
      actionDuration: 0,
      actionHitDone: false,
      attackCd: 0,
      throwCd: 0,
      dodgeCd: 0,
      invuln: 0,
      dustTimer: 0,
      outsideRing: false,
      ringTick: 0,
      lastAttacker: null,
      kos: 0,
      ai: null,
    };
    fighters.push(playerFighter);
    addMover(pRoot, config.fighters.radius, 'clay-kid-player');
    ctx.player = pRoot;

    // 2. 19 Distinct Rival Clay Kids
    const palettes = ['apricot', 'warm', 'biscuit'];
    const headwears = ['tousle', 'cap', 'bob'];
    const clothings = ['shorts', 'smock'];

    for (let i = 0; i < config.fighters.totalCount - 1; i++) {
      const rRoot = makeClayKidRival();
      wrapForRoll(rRoot);
      const pal = palettes[i % palettes.length];
      const hw = headwears[Math.floor(i / 3) % headwears.length];
      const cl = clothings[Math.floor(i / 2) % clothings.length];
      rRoot.userData.selectVariant?.({ palette: pal, headwear: hw, clothing: cl });

      const [sx, sz] = rivalSpawns[i % rivalSpawns.length];
      const sy = floorTopAt(sx, sz);
      rRoot.position.set(sx, sy, sz);
      const faceIn = Math.atan2(-sx, -sz);
      rRoot.rotation.y = faceIn;
      scene.add(rRoot);

      const rRig = createPoseRig(rRoot, RIVAL_CLAY_HEX[pal] || 0xe7b5a0, debrisMgr, config.combat);
      const f = {
        id: `rival-${i + 1}`,
        isPlayer: false,
        root: rRoot,
        rig: rRig,
        alive: true,
        vx: 0, vy: 0, vz: 0,
        speed: 0,
        facing: faceIn,
        airborne: false,
        onSlide: false,
        hopLift: 0,
        heldPickup: null,
        action: 'none',
        actionTime: 0,
        actionDuration: 0,
        actionHitDone: false,
        attackCd: 0.4 + Math.random() * 0.8,
        throwCd: 0.8 + Math.random() * 1.4,
        dodgeCd: 0.5 + Math.random() * 1.5,
        invuln: 0,
        dustTimer: 0,
        outsideRing: false,
        ringTick: 0,
        lastAttacker: null,
        kos: 0,
        spawnX: sx,
        spawnZ: sz,
        ai: {
          target: null,
          retargetTimer: Math.random() * 1.2,
          strafeDir: Math.random() < 0.5 ? 1 : -1,
          strafeTimer: 1 + Math.random() * 2,
          aggro: 0.65 + (i % 4) * 0.1,
        },
      };
      fighters.push(f);
      addMover(rRoot, config.fighters.radius, f.id);
    }
  }

  createRoster();

  function reset() {
    debrisMgr.clear();
    hitstopTimer = 0;
    camShake = 0;
    camYaw = 0;
    camPitch = 0.28;
    camLagDist = 0;
    elimOrder.length = 0;
    playerFighter = fighters[0];

    for (let i = 0; i < fighters.length; i++) {
      const f = fighters[i];
      f.netRemote = null;
      f.netTarget = null;
      f.netSpeed = 0;
      f.kos = 0;
      removeMover(f.root);
      addMover(f.root, config.fighters.radius, f.id);
      f.rig.reset();
      f.alive = true;
      f.vx = f.vy = f.vz = 0;
      f.speed = 0;
      f.airborne = false;
      f.onSlide = false;
      f.hopLift = 0;
      f.heldPickup = null;
      f.action = 'none';
      f.actionTime = 0;
      f.actionDuration = 0;
      f.actionHitDone = false;
      f.attackCd = f.isPlayer ? 0 : (0.5 + Math.random() * 0.9);
      f.throwCd = f.isPlayer ? 0 : (1.0 + Math.random() * 1.5);
      f.dodgeCd = 0;
      f.invuln = 0;
      f.rollDirX = 0;
      f.rollDirZ = 0;
      f.rollDust = 0;
      f.outsideRing = false;
      f.ringTick = 0;
      f.lastAttacker = null;
      f.root.scale.set(1, 1, 1);
      const wrapReset = f.root.userData.rollWrap;
      if (wrapReset) {
        wrapReset.position.set(0, 0, 0);
        wrapReset.rotation.set(0, 0, 0);
        wrapReset.scale.set(1, 1, 1);
      }

      if (f.isPlayer) {
        const y = floorTopAt(0, 18);
        f.root.position.set(0, y, 18);
        f.facing = Math.PI;
        f.root.rotation.y = Math.PI;
      } else {
        const sx = f.spawnX;
        const sz = f.spawnZ;
        const y = floorTopAt(sx, sz);
        f.root.position.set(sx, y, sz);
        f.facing = Math.atan2(-sx, -sz);
        f.root.rotation.y = f.facing;
        f.ai.target = null;
        f.ai.retargetTimer = 0.4 + Math.random() * 1.2;
      }
      keepOnFloor(f.root, 0);
    }
  }

  // ---- Pickup management (rocks & classroom chairs) ----
  function getPickups() {
    return ctx.world ? ctx.world.getManifest().pickups : [];
  }

  function findNearestPickup(fighter, maxDist = config.combat.pickupRadius) {
    if (fighter.rig.armsLeft === 0) return null; // Armless fighters cannot pick up items!
    let best = null;
    let bestD = maxDist;
    const fx = fighter.root.position.x;
    const fz = fighter.root.position.z;
    for (const p of getPickups()) {
      if (p.state !== 'ground') continue;
      const d = Math.hypot(p.root.position.x - fx, p.root.position.z - fz);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function dropHeldItem(fighter, impulse = null) {
    const p = fighter.heldPickup;
    if (!p) return;
    fighter.heldPickup = null;
    p.holder = null;
    p.owner = fighter;
    scene.attach(p.root);
    p.root.scale.set(1, 1, 1);

    if (impulse) {
      p.state = 'thrown';
      p.vx = impulse.x;
      p.vy = impulse.y;
      p.vz = impulse.z;
      p.spinX = 8 + Math.random() * 5;
      p.spinZ = (Math.random() - 0.5) * 8;
      p.hitCooldown = 0;
      if (p.kind === 'chair') p.root.userData.interactions?.throw?.();
    } else {
      p.state = 'ground';
      const y = floorTopAt(p.root.position.x, p.root.position.z);
      p.root.position.y = y;
      p.root.rotation.set(0, Math.random() * Math.PI * 2, 0);
      if (p.kind === 'chair') p.root.userData.interactions?.drop?.('tipped');
    }
  }

  function tryPickup(fighter) {
    if (!fighter.alive || fighter.rig.armsLeft === 0 || fighter.action === 'dodge') return false;
    const target = findNearestPickup(fighter);
    if (!target) return false;
    if (fighter.heldPickup) dropHeldItem(fighter, null);

    target.holder = fighter;
    target.owner = fighter;
    target.state = 'held';
    fighter.heldPickup = target;

    const grip = fighter.rig.getGripNode(target.kind === 'chair');
    grip.add(target.root);
    if (target.kind === 'chair') {
      target.root.userData.interactions?.pickUp?.(fighter.rig.armsLeft === 2 ? 'twoHand' : 'single');
      target.root.userData.selectVariant?.('upright');
      target.root.position.set(0, -0.58, 0.25);
      target.root.rotation.set(0.28, Math.PI, 0);
    } else {
      target.root.position.set(0, -0.12, 0.08);
      target.root.rotation.set(0, 0, 0);
    }

    if (ctx.audio) ctx.audio.play('pickup', { pos: fighter.root.position, vol: 0.85 });
    if (fighter.isPlayer && ctx.hud) {
      ctx.hud.completeHint('pickup');
    }
    return true;
  }

  // ---- Combat & Limb Severing ----
  function startAction(fighter, name, duration) {
    fighter.action = name;
    fighter.actionTime = 0;
    fighter.actionDuration = duration;
    fighter.actionHitDone = false;
  }

  function triggerAttack(fighter) {
    if (!fighter.alive || fighter.onSlide) return false;
    if (fighter.action !== 'none' || fighter.attackCd > 0) return false;

    // 100% armless fallback -> Headbutt lunge!
    if (fighter.rig.armsLeft === 0) {
      startAction(fighter, 'headbutt', config.combat.headbuttDuration);
      fighter.attackCd = config.combat.headbuttCooldown;
      const spd = config.combat.headbuttLungeSpeed * (fighter.rig.legsLeft === 1 ? 0.72 : 1.0);
      fighter.vx = Math.sin(fighter.facing) * spd;
      fighter.vz = Math.cos(fighter.facing) * spd;
      if (ctx.audio) ctx.audio.play('dodge', { pos: fighter.root.position, vol: 0.7 });
      if (ctx.effects) ctx.effects.puffDust(fighter.root.position, 1.0, 3);
      if (fighter.isPlayer && ctx.hud) ctx.hud.completeHint('attack');
      return true;
    }

    const isChair = fighter.heldPickup && fighter.heldPickup.kind === 'chair';
    startAction(fighter, 'attack', isChair ? 0.44 : 0.34);
    fighter.attackCd = isChair ? config.combat.chairCooldown : config.combat.attackCooldown;
    if (ctx.audio) ctx.audio.play('throw', { pos: fighter.root.position, vol: 0.55 });
    if (fighter.isPlayer && ctx.hud) ctx.hud.completeHint('attack');
    return true;
  }

  function triggerThrow(fighter, aimDir = null) {
    if (!fighter.alive || fighter.onSlide || fighter.rig.armsLeft === 0) return false;
    if (!fighter.heldPickup || fighter.action !== 'none' || fighter.throwCd > 0) return false;

    startAction(fighter, 'throw', 0.32);
    fighter.throwCd = config.combat.throwCooldown;
    fighter.pendingThrowDir = aimDir ? aimDir.clone().normalize() : new Engine.Vector3(Math.sin(fighter.facing), 0, Math.cos(fighter.facing));
    if (fighter.isPlayer && ctx.hud) ctx.hud.completeHint('attack');
    return true;
  }

  // ---- 球形翻滚闪避（Shift+WASD / Space）----
  // 朝 dirX/dirZ 方向：先收身缩成球，贴地滚满 3 整圈，再站起来。
  // 全程无敌（纯闪避），不参与任何攻击判定，不会对别人造成伤害。
  function triggerDodge(fighter, dirX = null, dirZ = null) {
    if (!fighter.alive || fighter.onSlide) return false;
    if (fighter.action !== 'none' || fighter.dodgeCd > 0) return false;

    let dx = dirX;
    let dz = dirZ;
    if (dx === null || dz === null || Math.hypot(dx, dz) < 0.01) {
      dx = Math.sin(fighter.facing);
      dz = Math.cos(fighter.facing);
    }
    const dl = Math.hypot(dx, dz) || 1;
    dx /= dl;
    dz /= dl;

    startAction(fighter, 'dodge', config.fighters.dodgeDuration);
    fighter.dodgeCd = config.fighters.dodgeCooldown;
    fighter.invuln = config.fighters.dodgeDuration + 0.06; // 整个翻滚期间无敌（躲避攻击用）
    fighter.rollDirX = dx;
    fighter.rollDirZ = dz;
    fighter.rollDust = 0;
    fighter.facing = Math.atan2(dx, dz);
    fighter.vx = 0;
    fighter.vz = 0;
    fighter.vy = 0;
    fighter.airborne = false;
    fighter.hopLift = 0;
    if (fighter.heldPickup) dropHeldItem(fighter, null); // 翻滚时手里的东西先放下
    if (ctx.audio) ctx.audio.play('roll', { pos: fighter.root.position, vol: 0.8 });
    if (ctx.effects) ctx.effects.puffDust(fighter.root.position, 1.1, 4);
    if (fighter.isPlayer && ctx.hud) ctx.hud.completeHint('dodge');
    return true;
  }

  function pickDamagedLimb(victim, source) {
    const limbs = victim.rig.limbs;
    const attachedArms = ['armL', 'armR'].filter((k) => limbs[k].attached);
    const attachedLegs = ['legL', 'legR'].filter((k) => limbs[k].attached);

    // Prioritize limbs so fights showcase comical arm & leg pops before torso cracks!
    const pool = [];
    if (source === 'chair' || source === 'swing') {
      // Sweeping hits love shearing off arms first, then legs
      pool.push(...attachedArms, ...attachedArms, ...attachedLegs);
    } else if (source === 'slide' || source === 'seesaw') {
      // Low or tumble hits favor legs
      pool.push(...attachedLegs, ...attachedLegs, ...attachedArms);
    } else {
      pool.push(...attachedArms, ...attachedLegs);
    }
    if (pool.length > 0 && Math.random() < 0.84) {
      return pool[Math.floor(Math.random() * pool.length)];
    }
    return 'torso';
  }

  function damageFighter(victim, amount, opts = {}) {
    if (!victim || !victim.alive) return false;
    if (victim.invuln > 0 && opts.source !== 'ring') return false;

    const attacker = opts.attacker || null;
    const source = opts.source || 'melee';
    const knockDir = opts.knockDir
      ? opts.knockDir.clone().setY(0).normalize()
      : new Engine.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
    const knockForce = opts.knockForce ?? 5.5;

    if (attacker && attacker !== victim) victim.lastAttacker = attacker;
    victim.lastHitSource = source;

    const hitPos = victim.root.position.clone().add(new Engine.Vector3(0, 1.0, 0));
    const partName = pickDamagedLimb(victim, source);
    const part = victim.rig.limbs[partName];

    part.hp -= amount;
    // Also chip a tiny amount off torso so sustained brawls always advance
    if (partName !== 'torso') victim.rig.limbs.torso.hp -= amount * 0.16;

    victim.rig.flashHit(0.15);

    // —— 受击反馈：按伤害分级 ——
    // <10 轻轻叫(light) | 10~13 大声喊疼(yelp) | 14~19 惨叫“妈妈妈妈~”(scream) | >=20 哇哇大哭(cry)
    const voiceTier = amount >= 20 ? 'cry' : amount >= 14 ? 'scream' : amount >= 10 ? 'yelp' : 'light';
    victim.rig.hitSquash = Math.min(1.15, 0.42 + amount / 24);
    if (source !== 'ring') {
      const power = voiceTier === 'light' ? 1.0 : voiceTier === 'yelp' ? 1.55 : voiceTier === 'scream' ? 2.1 : 2.7;
      if (ctx.effects) {
        ctx.effects.hitSpark(hitPos, power, amount >= 14);
      }
      if (ctx.audio) {
        ctx.audio.playVoice(voiceTier, { pos: victim.root.position, fighterId: victim.id, vol: 1.0 });
      }
      // 联机主持端：把受击事件广播给其他玩家（他们本地回放星爆特效 + 分级叫声）
      if (ctx.net && typeof ctx.net.pushHostEvent === 'function') {
        ctx.net.pushHostEvent(['h', fighters.indexOf(victim), +hitPos.x.toFixed(2), +hitPos.y.toFixed(2), +hitPos.z.toFixed(2), power, amount >= 14 ? 1 : 0, VOICE_TIERS.indexOf(voiceTier)]);
      }
    }

    if (source !== 'ring') {
      victim.vx += knockDir.x * knockForce;
      victim.vz += knockDir.z * knockForce;
      if (knockForce > 7.5 && !victim.airborne) {
        victim.vy = Math.max(victim.vy, 4.2);
        victim.airborne = true;
      }
      if (victim.action === 'none') {
        startAction(victim, 'hit', 0.24);
      }
      if (ctx.effects) {
        ctx.effects.burstClay(hitPos, victim.rig.clayHex, amount >= 13 ? 10 : 6, amount >= 14);
      }
    }

    let severed = false;
    if (part.hp <= 0 && part.attached) {
      severed = victim.rig.severLimb(partName, knockDir);
      if (severed) {
        if (voiceTier === 'light' || voiceTier === 'yelp') {
          // 胳膊/腿被卸掉时升级成惨叫
          if (ctx.audio) ctx.audio.playVoice('scream', { pos: victim.root.position, fighterId: victim.id, vol: 0.9 });
        }
        if (ctx.audio) ctx.audio.play('limbPop', { pos: hitPos, vol: 0.95 });
        if (ctx.effects) ctx.effects.burstClay(hitPos, victim.rig.clayHex, 15, true);
        if (victim.isPlayer || (attacker && attacker.isPlayer)) {
          hitstopTimer = Math.max(hitstopTimer, config.combat.hitstopBig);
          camShake = Math.max(camShake, 0.32);
        }
        // If both arms are now gone -> immediately drop held item & announce Headbutt Mode!
        if ((partName === 'armL' || partName === 'armR') && victim.rig.armsLeft === 0) {
          dropHeldItem(victim, null);
          if (victim.isPlayer && ctx.hud) {
            ctx.hud.showToast(t('toast.armsPopped'), 2.6);
          }
        } else if ((partName === 'legL' || partName === 'legR') && victim.rig.legsLeft === 1) {
          if (victim.isPlayer && ctx.hud) {
            ctx.hud.showToast(t('toast.oneLeg'), 2.4);
          }
        }
      }
    } else if (victim.rig.limbs.torso.hp <= 0 && victim.rig.limbs.torso.attached) {
      victim.rig.limbs.torso.attached = false;
      if (ctx.effects) ctx.effects.burstClay(hitPos, victim.rig.clayHex, 18, true);
    }

    // Impact feel for player involvement
    if (!severed && source !== 'ring' && (victim.isPlayer || (attacker && attacker.isPlayer))) {
      hitstopTimer = Math.max(hitstopTimer, config.combat.hitstopShort);
      camShake = Math.max(camShake, source === 'headbutt' || source === 'chair' ? 0.24 : 0.14);
    }

    // Check head-to-leg clay continuity knockout rule!
    if (!victim.rig.hasContinuity()) {
      knockOutFighter(victim);
    }
    return true;
  }

  function knockOutFighter(victim) {
    if (!victim.alive) return;
    victim.alive = false;
    const victimIdx = fighters.indexOf(victim);
    if (victimIdx >= 0 && !elimOrder.includes(victimIdx)) elimOrder.push(victimIdx);
    if (victim.lastAttacker && victim.lastAttacker !== victim) {
      victim.lastAttacker.kos = (victim.lastAttacker.kos || 0) + 1;
    }
    if (ctx.net && typeof ctx.net.pushHostEvent === 'function') {
      const vp = victim.root.position;
      ctx.net.pushHostEvent(['k', victimIdx, +vp.x.toFixed(2), +vp.y.toFixed(2), +vp.z.toFixed(2)]);
    }
    koLog.push({ id: victim.id, src: victim.lastHitSource || '?', tag: victim.isPlayer ? 'P' : 'R', t: +((performance.now() / 1000) % 1000).toFixed(1) });
    if (koLog.length > 20) koLog.shift();
    victim.onSlide = false;
    dropHeldItem(victim, null);
    removeMover(victim.root);
    if (ctx.audio) ctx.audio.play('ko', { pos: victim.root.position, vol: 0.9 });
    if (ctx.audio) ctx.audio.playVoice('cry', { pos: victim.root.position, fighterId: victim.id, ko: true, vol: 1.0 });
    if (ctx.effects) ctx.effects.burstClay(victim.root.position.clone().add(new Engine.Vector3(0, 0.9, 0)), victim.rig.clayHex, 20, true);

    if (victim.lastAttacker && victim.lastAttacker.isPlayer) {
      ctx.state.kos = (ctx.state.kos || 0) + 1;
      hitstopTimer = Math.max(hitstopTimer, config.combat.hitstopBig);
      camShake = Math.max(camShake, 0.36);
      if (ctx.hud) {
        const left = getAliveCount();
        ctx.hud.showToast(t('toast.ko', { n: left }), 2.0);
      }
    }
  }

  function performStrikeHitCheck(fighter) {
    const isHeadbutt = fighter.action === 'headbutt';
    const isChair = !isHeadbutt && fighter.heldPickup && fighter.heldPickup.kind === 'chair';
    const range = isHeadbutt
      ? config.combat.headbuttRange
      : (isChair ? config.combat.chairRange : config.combat.meleeRange);
    const coneCos = isChair ? -0.1 : 0.25; // Wide horizontal chair sweep!

    // Losing 1 arm trims heavy chair swing power (design rule)
    let dmg = isHeadbutt
      ? config.combat.headbuttDamage
      : (isChair ? config.combat.chairDamage * (fighter.rig.armsLeft === 1 ? 0.78 : 1.0) : config.combat.punchDamage);
    const knock = isHeadbutt ? 10.2 : (isChair ? 9.2 : 5.4);

    const fx = Math.sin(fighter.facing);
    const fz = Math.cos(fighter.facing);
    let landed = false;

    for (const other of fighters) {
      if (!other.alive || other === fighter) continue;
      const dx = other.root.position.x - fighter.root.position.x;
      const dz = other.root.position.z - fighter.root.position.z;
      const dy = Math.abs(other.root.position.y - fighter.root.position.y);
      const dist = Math.hypot(dx, dz);
      if (dist > range || dy > 1.65) continue;
      const dot = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;
      if (dot < coneCos) continue;

      const dir = new Engine.Vector3(dx || fx, 0, dz || fz).normalize();
      damageFighter(other, dmg, {
        attacker: fighter,
        source: isHeadbutt ? 'headbutt' : (isChair ? 'chair' : 'melee'),
        knockDir: dir,
        knockForce: knock,
      });
      landed = true;
    }

    // Strike can also trigger playground swings or slam seesaws!
    const strikePos = fighter.root.position.clone().add(new Engine.Vector3(fx * 1.4, 1.0, fz * 1.4));
    if (ctx.hazards) {
      ctx.hazards.applyImpact(strikePos, new Engine.Vector3(fx, 0, fz), isChair || isHeadbutt ? 8 : 5, fighter);
    }

    if (landed) {
      if (ctx.audio) {
        const sfx = isHeadbutt ? 'headbutt' : (isChair ? 'chairHit' : 'thwack');
        ctx.audio.play(sfx, { pos: strikePos, vol: 0.95 });
      }
      if (isHeadbutt) {
        // Comical bonk recoil back on the headbutter!
        fighter.vx = -fx * 3.5;
        fighter.vz = -fz * 3.5;
      }
      if (isChair && fighter.heldPickup) {
        const chair = fighter.heldPickup;
        chair.uses -= 1;
        chair.root.userData.interactions?.strike?.(1);
        if (chair.uses <= 0) {
          // Chair splinters after heavy use and respawns later on the veranda edge
          if (ctx.audio) ctx.audio.play('chairBreak', { pos: strikePos, vol: 0.9 });
          if (ctx.effects) ctx.effects.burstClay(strikePos, 0xe8b84b, 12, true);
          dropHeldItem(fighter, null);
          chair.state = 'ground';
          chair.uses = config.combat.chairMaxUses;
          chair.root.userData.interactions?.resetWear?.();
          chair.root.position.copy(chair.spawn);
        }
      }
    }
  }

  function releaseThrow(fighter) {
    const p = fighter.heldPickup;
    if (!p) return;
    const dir = fighter.pendingThrowDir || new Engine.Vector3(Math.sin(fighter.facing), 0, Math.cos(fighter.facing));
    dir.y = 0;
    if (dir.lengthSq() < 1e-4) dir.set(Math.sin(fighter.facing), 0, Math.cos(fighter.facing));
    dir.normalize();

    // Gentle soft aim assist toward a rival near the throw cone so third-person throws feel snappy
    let bestTarget = null;
    let bestScore = 0.86;
    for (const other of fighters) {
      if (!other.alive || other === fighter) continue;
      vTmp.subVectors(other.root.position, fighter.root.position);
      const dist = Math.hypot(vTmp.x, vTmp.z);
      if (dist < 1.5 || dist > 19) continue;
      const dot = (vTmp.x * dir.x + vTmp.z * dir.z) / dist;
      if (dot > bestScore) {
        bestScore = dot;
        bestTarget = other;
      }
    }
    if (bestTarget) {
      dir.set(
        bestTarget.root.position.x - fighter.root.position.x,
        0,
        bestTarget.root.position.z - fighter.root.position.z
      ).normalize();
    }

    const baseSpd = p.kind === 'chair' ? config.combat.chairThrowSpeed : config.combat.rockThrowSpeed;
    const armMult = fighter.rig.armsLeft === 1 ? config.combat.oneArmThrowMult : 1.0;
    const spd = baseSpd * armMult;
    const impulse = new Engine.Vector3(dir.x * spd, p.kind === 'chair' ? 5.2 : 4.6, dir.z * spd);
    dropHeldItem(fighter, impulse);
    p.root.position.set(
      fighter.root.position.x + dir.x * 0.75,
      fighter.root.position.y + 1.25,
      fighter.root.position.z + dir.z * 0.75
    );
    if (ctx.audio) ctx.audio.play('throw', { pos: p.root.position, vol: 0.85 });
  }

  // ---- Projectiles & Ground Pickups Physics ----
  function updatePickups(dt) {
    const pickups = getPickups();
    const half = config.arena.halfSize - 0.6;

    for (const p of pickups) {
      p.root.userData.tick?.(dt);
      if (p.state !== 'thrown') continue;
      const prevX = p.root.position.x, prevY = p.root.position.y, prevZ = p.root.position.z;

      if (p.hitCooldown > 0) p.hitCooldown -= dt;
      p.vy -= 18.5 * dt;
      p.root.position.x += p.vx * dt;
      p.root.position.y += p.vy * dt;
      p.root.position.z += p.vz * dt;
      p.root.rotation.x += p.spinX * dt;
      p.root.rotation.z += p.spinZ * dt;

      // 教室墙 / 门洞 / 可打碎玻璃窗：石头、椅子飞过去的碰撞处理
      if (ctx.world && typeof ctx.world.projectileCollide === 'function') {
        ctx.world.projectileCollide(p, prevX, prevY, prevZ);
      }

      // Ricochet off courtyard perimeter walls & fences back into play
      if (p.root.position.x < -half) { p.root.position.x = -half; p.vx = Math.abs(p.vx) * 0.65; }
      if (p.root.position.x > half) { p.root.position.x = half; p.vx = -Math.abs(p.vx) * 0.65; }
      if (Math.abs(p.root.position.x) > 18.2 && p.root.position.z < -24.9) {
        p.root.position.z = -24.9;
        p.vz = Math.abs(p.vz) * 0.65;
      }
      if (p.root.position.z < -33.2) { p.root.position.z = -33.2; p.vz = Math.abs(p.vz) * 0.5; }
      if (p.root.position.z > half) { p.root.position.z = half; p.vz = -Math.abs(p.vz) * 0.65; }

      // Hit fighters in flight!
      const speed = Math.hypot(p.vx, p.vy, p.vz);
      if (speed > 3.2 && p.hitCooldown <= 0) {
        const hitRad = p.kind === 'chair' ? 0.95 : 0.78;
        for (const f of fighters) {
          if (!f.alive || f === p.owner) continue;
          const dx = p.root.position.x - f.root.position.x;
          const dz = p.root.position.z - f.root.position.z;
          const dy = p.root.position.y - (f.root.position.y + 0.95);
          if (Math.hypot(dx, dz) < hitRad && Math.abs(dy) < 1.05) {
            const dir = new Engine.Vector3(p.vx, 0, p.vz).normalize();
            damageFighter(f, p.kind === 'chair' ? config.combat.chairThrowDamage : config.combat.rockDamage, {
              attacker: p.owner,
              source: p.kind === 'chair' ? 'chair' : 'rock',
              knockDir: dir,
              knockForce: p.kind === 'chair' ? 8.6 : 6.4,
            });
            if (ctx.audio) {
              ctx.audio.play(p.kind === 'chair' ? 'chairHit' : 'rockSplat', { pos: p.root.position, vol: 0.95 });
            }
            // Bounce projectile off struck clay kid
            p.vx = -p.vx * 0.35 + (Math.random() - 0.5) * 2;
            p.vz = -p.vz * 0.35 + (Math.random() - 0.5) * 2;
            p.vy = 2.6;
            p.hitCooldown = 0.25;
            break;
          }
        }

        // Thrown rocks & chairs also pump swings and slam seesaws!
        if (ctx.hazards && p.hitCooldown <= 0) {
          const hitHaz = ctx.hazards.applyImpact(p.root.position, new Engine.Vector3(p.vx, 0, p.vz), 8, p.owner);
          if (hitHaz) {
            p.vx *= -0.4;
            p.vz *= -0.4;
            p.vy = 3.0;
            p.hitCooldown = 0.3;
          }
        }

        // 飞来的石头 / 椅子撞上中央的铜铃铛 → 当啷作响
        if (p.hitCooldown <= 0 && ctx.world && typeof ctx.world.hitBell === 'function') {
          const bx = p.root.position.x;
          const by = p.root.position.y;
          const bz = p.root.position.z + 0.12;
          if (by > 1.4 && by < 2.6 && bx * bx + bz * bz < 0.66 * 0.66) {
            const pspd = Math.hypot(p.vx, p.vy, p.vz);
            if (pspd > 3) {
              ctx.world.hitBell(p.root.position, Math.min(1.3, 0.6 + pspd / 15));
              p.vx *= -0.32;
              p.vz *= -0.32;
              p.vy = 2.9;
              p.hitCooldown = 0.35;
            }
          }
        }
      }

      // Ground bounce & settle into reusable ground pickup
      const groundY = floorTopAt(p.root.position.x, p.root.position.z);
      if (p.root.position.y <= groundY) {
        p.root.position.y = groundY;
        if (Math.abs(p.vy) > 2.8) {
          p.vy = -p.vy * 0.32;
          p.vx *= 0.55;
          p.vz *= 0.55;
          if (ctx.effects) ctx.effects.puffDust(p.root.position, 0.7, 2);
        } else {
          p.state = 'ground';
          p.vx = p.vy = p.vz = 0;
          p.owner = null;
          p.root.rotation.set(0, Math.random() * Math.PI * 2, 0);
          if (p.kind === 'chair') p.root.userData.interactions?.drop?.('tipped');
        }
      }
    }
  }

  // ---- Player Input & Camera-Relative Movement ----
  function updatePlayerControl(dt) {
    const f = playerFighter;
    if (!f || !f.alive || f.onSlide) return;

    // Camera look from mouse / touch deltas
    if (input.lookDx || input.lookDy) {
      camYaw -= input.lookDx * 0.0032;
      camPitch = Math.max(0.1, Math.min(0.72, camPitch + input.lookDy * 0.0024));
      input.lookDx = 0;
      input.lookDy = 0;
    }

    // Camera-relative movement axes (W = away from camera, D = screen-right)
    vFwd.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
    vRight.set(Math.cos(camYaw), 0, -Math.sin(camYaw));

    let mx = input.moveX;
    let my = input.moveY;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }

    vMove.set(0, 0, 0).addScaledVector(vRight, mx).addScaledVector(vFwd, my);
    const hasMove = vMove.lengthSq() > 0.01;
    if (hasMove && ctx.hud) {
      ctx.hud.completeHint('move');
    }

    // Actions (consumed cleanly on edge press)
    if (input.consumeAction('pickup')) {
      tryPickup(f);
    }
    if (input.consumeAction('dodge')) {
      let rollX = mx;
      let rollY = my;
      if (input.hasDodgeDir) {
        rollX = input.dodgeDirX;
        rollY = input.dodgeDirY;
        input.hasDodgeDir = false;
        input.dodgeDirX = 0;
        input.dodgeDirY = 0;
      }
      const rLen = Math.hypot(rollX, rollY);
      let rdx = Math.sin(f.facing);
      let rdz = Math.cos(f.facing);
      if (rLen > 0.01) {
        vTmp.set(0, 0, 0).addScaledVector(vRight, rollX / rLen).addScaledVector(vFwd, rollY / rLen);
        if (vTmp.lengthSq() > 0.001) {
          f.facing = Math.atan2(vTmp.x, vTmp.z);
          rdx = vTmp.x;
          rdz = vTmp.z;
        }
      }
      triggerDodge(f, rdx, rdz);
    }
    if (input.consumeAction('throw')) {
      if (f.rig.armsLeft > 0 && f.heldPickup) {
        // Face camera aim direction when throwing!
        f.facing = Math.atan2(vFwd.x, vFwd.z);
        triggerThrow(f, vFwd);
      }
    }
    if (input.consumeAction('attack')) {
      // Face camera forward or movement direction toward closest rival in front
      if (!hasMove) {
        f.facing = Math.atan2(vFwd.x, vFwd.z);
      }
      triggerAttack(f);
    }

    // Apply locomotion when not locked in dodge/headbutt burst
    const canSteer = f.action !== 'dodge' && f.action !== 'headbutt';
    if (canSteer) {
      const topSpd = config.fighters.sprintSpeed * (f.rig.legsLeft === 1 ? config.fighters.oneLegMultiplier : 1.0);
      const targetVx = vMove.x * topSpd;
      const targetVz = vMove.z * topSpd;
      const accel = f.airborne ? 4.5 : 14.0;
      f.vx += (targetVx - f.vx) * Math.min(1, accel * dt);
      f.vz += (targetVz - f.vz) * Math.min(1, accel * dt);
      if (hasMove) {
        const wantYaw = Math.atan2(vMove.x, vMove.z);
        let diff = wantYaw - f.facing;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        f.facing += diff * Math.min(1, dt * 14);
      }
    }
  }

  // ---- AI Rival Brains ----
  // 教室门洞寻路：AI 与目标不在同一空间（院子 ↔ 教室、教室 ↔ 教室）时，先走到门口再穿门
  function navGoal(pos, gx, gz) {
    const w = ctx.world;
    if (!w || typeof w.getRoomAt !== 'function' || !w.roomCenters) return null;
    const cur = w.getRoomAt(pos.x, pos.z);
    const dst = w.getRoomAt(gx, gz);
    if (cur === dst) return null;
    const cxs = w.roomCenters;
    if (cur === -1) {
      // 院子 → 教室：先到目标教室门口的院子一侧，再对准门口冲进去
      const cx = cxs[dst];
      if (Math.abs(pos.x - cx) < 0.4) {
        return pos.z < -24.0 ? [cx, -26.6] : [cx, -24.7];
      }
      return [cx, -23.85];
    }
    // 教室(cur) → 院子 / 另一间教室：先走到本教室门内侧，再穿门出去
    const cx = cxs[cur];
    if (Math.abs(pos.x - cx) > 0.4) return [cx, -26.35];
    if (pos.z < -25.9) return [cx, -24.2];
    return [cx, -23.9];
  }

  function updateAI(f, dt) {
    if (!f.alive || f.onSlide) return;
    const ai = f.ai;
    const pos = f.root.position;

    ai.retargetTimer -= dt;
    ai.strafeTimer -= dt;
    if (ai.strafeTimer <= 0) {
      ai.strafeTimer = 1.1 + Math.random() * 1.8;
      ai.strafeDir *= -1;
    }

    // 1. Always prioritize getting back inside the shrinking chalk ring!
    const distCenter = Math.hypot(pos.x, pos.z);
    const safeR = Math.max(2.2, (ctx.state.ringRadius || 30) - 2.2);
    if (distCenter > safeR) {
      let gx = 0, gz = 0;
      const nav = navGoal(pos, 0, 0);
      if (nav) { gx = nav[0]; gz = nav[1]; }
      vTmp.set(gx - pos.x, 0, gz - pos.z);
      if (vTmp.lengthSq() < 0.04) vTmp.set(-pos.x, 0, -pos.z);
      vTmp.normalize();
      const spd = config.fighters.sprintSpeed * (f.rig.legsLeft === 1 ? config.fighters.oneLegMultiplier : 1.0) * 0.92;
      f.vx += (vTmp.x * spd - f.vx) * Math.min(1, 9 * dt);
      f.vz += (vTmp.z * spd - f.vz) * Math.min(1, 9 * dt);
      f.facing = Math.atan2(vTmp.x, vTmp.z);
      return;
    }

    // 2. Pick nearest living opponent (rivals fight EACH OTHER and the player!)
    if (ai.retargetTimer <= 0 || !ai.target || !ai.target.alive) {
      ai.retargetTimer = 1.4 + Math.random() * 1.6;
      let best = null;
      let bestD = Infinity;
      for (const other of fighters) {
        if (!other.alive || other === f) continue;
        const d = Math.hypot(other.root.position.x - pos.x, other.root.position.z - pos.z);
        // Slightly randomize so all 19 don't dogpile only one kid
        const score = d * (0.82 + Math.random() * 0.36);
        if (score < bestD) {
          bestD = score;
          best = other;
        }
      }
      ai.target = best;
    }

    const canSteer = f.action !== 'dodge' && f.action !== 'headbutt';
    const topSpd = config.fighters.sprintSpeed * (f.rig.legsLeft === 1 ? config.fighters.oneLegMultiplier : 1.0) * 0.84;

    // 3. Scavenge a nearby rock or chair if empty-handed & has arms
    if (f.rig.armsLeft > 0 && !f.heldPickup) {
      const near = findNearestPickup(f, 7.5);
      if (near) {
        let dx = near.root.position.x - pos.x;
        let dz = near.root.position.z - pos.z;
        let dist = Math.hypot(dx, dz);
        if (dist < config.combat.pickupRadius * 0.85) {
          tryPickup(f);
        } else if (canSteer) {
          const nav = navGoal(pos, near.root.position.x, near.root.position.z);
          if (nav) {
            dx = nav[0] - pos.x;
            dz = nav[1] - pos.z;
            dist = Math.hypot(dx, dz);
          }
          const inv = 1 / Math.max(0.01, dist);
          f.vx += (dx * inv * topSpd - f.vx) * Math.min(1, 8 * dt);
          f.vz += (dz * inv * topSpd - f.vz) * Math.min(1, 8 * dt);
          f.facing = Math.atan2(dx, dz);
          return;
        }
      }
    }

    if (!ai.target) return;
    const dx = ai.target.root.position.x - pos.x;
    const dz = ai.target.root.position.z - pos.z;
    const dist = Math.hypot(dx, dz);
    const nx = dx / Math.max(0.01, dist);
    const nz = dz / Math.max(0.01, dist);

    if (canSteer) {
      f.facing = Math.atan2(nx, nz);
      // 目标躲进教室（或自己在教室里）：先朝对应的门洞绕行
      const nav = navGoal(pos, ai.target.root.position.x, ai.target.root.position.z);
      if (nav) {
        const adx = nav[0] - pos.x;
        const adz = nav[1] - pos.z;
        const al = Math.hypot(adx, adz) || 1;
        f.facing = Math.atan2(adx, adz);
        f.vx += ((adx / al) * topSpd - f.vx) * Math.min(1, 8 * dt);
        f.vz += ((adz / al) * topSpd - f.vz) * Math.min(1, 8 * dt);
        return;
      }
    }

    // 4. Combat decisions
    if (f.heldPickup && f.heldPickup.kind === 'rock' && dist > 4.2 && dist < 13.5 && f.throwCd <= 0) {
      triggerThrow(f, new Engine.Vector3(nx, 0, nz));
      return;
    }

    const strikeDist = f.rig.armsLeft === 0
      ? config.combat.headbuttRange * 0.95
      : (f.heldPickup && f.heldPickup.kind === 'chair' ? config.combat.chairRange * 0.92 : config.combat.meleeRange * 0.92);

    if (dist <= strikeDist && f.attackCd <= 0) {
      triggerAttack(f);
      return;
    }

    // Occasional defensive dodge if target is swinging nearby (球状翻滚闪到一侧)
    if (dist < 2.8 && ai.target.action === 'attack' && f.dodgeCd <= 0 && Math.random() < 0.04) {
      const side = ai.strafeDir;
      triggerDodge(f, -nz * side + nx * 0.25, nx * side + nz * 0.25);
      return;
    }

    if (canSteer) {
      // Approach with gentle strafe wobble
      const strafe = dist < 4.5 ? ai.strafeDir * 0.45 : ai.strafeDir * 0.15;
      const mx = nx - nz * strafe;
      const mz = nz + nx * strafe;
      const ml = Math.hypot(mx, mz) || 1;
      f.vx += ((mx / ml) * topSpd - f.vx) * Math.min(1, 7.5 * dt);
      f.vz += ((mz / ml) * topSpd - f.vz) * Math.min(1, 7.5 * dt);
    }
  }

  // ---- Shared Fighter Physics, Ring Damage & Poses ----
  function stepFighter(f, dt) {
    if (f.attackCd > 0) f.attackCd = Math.max(0, f.attackCd - dt);
    if (f.throwCd > 0) f.throwCd = Math.max(0, f.throwCd - dt);
    if (f.dodgeCd > 0) f.dodgeCd = Math.max(0, f.dodgeCd - dt);
    if (f.invuln > 0) f.invuln = Math.max(0, f.invuln - dt);

    // Advance active action timer and trigger mid-swing hits or throw release
    if (f.action !== 'none') {
      f.actionTime += dt;
      const u = f.actionDuration > 0 ? f.actionTime / f.actionDuration : 1;
      if (!f.actionHitDone) {
        if ((f.action === 'attack' || f.action === 'headbutt') && u >= 0.44) {
          f.actionHitDone = true;
          performStrikeHitCheck(f);
        } else if (f.action === 'throw' && u >= 0.42) {
          f.actionHitDone = true;
          releaseThrow(f);
        }
      }
      if (f.actionTime >= f.actionDuration) {
        if (f.action === 'dodge') f.hopLift = 0;
        f.action = 'none';
        f.actionTime = 0;
        f.actionDuration = 0;
      }
    }

    if (!f.alive) {
      updatePose(f, dt, 0);
      return;
    }

    if (!f.onSlide) {
      // Apply horizontal damping during non-steering states (knockback / headbutt)
      if (f.action === 'headbutt' || f.action === 'hit') {
        const drag = Math.exp(-3.5 * dt);
        f.vx *= drag;
        f.vz *= drag;
      }

      // —— 球形翻滚闪避的位移曲线：收身(几乎不动) → 匀速滚 3 圈 → 起身减速停下 ——
      if (f.action === 'dodge' && f.actionDuration > 0) {
        const t = f.actionTime;
        const tuckT = ROLL_TUNING.tuckTime;
        const standT = ROLL_TUNING.standTime;
        const spinT = Math.max(0.05, f.actionDuration - tuckT - standT);
        const rollSpeed = config.fighters.dodgeSpeed * (f.rig.legsLeft === 1 ? 0.72 : 1.0);
        let spd = 0;
        if (t >= tuckT && t < tuckT + spinT) {
          // 起步 0.06s 加速到全速，末尾 0.05s 略收，主体保持匀速滚动
          const u2 = (t - tuckT) / spinT;
          const ramp = Math.min(1, u2 / 0.1) * Math.min(1, (1 - u2) / 0.08 + 0.35);
          spd = rollSpeed * Math.min(1.12, ramp);
        } else if (t >= tuckT + spinT) {
          const u3 = Math.min(1, (t - tuckT - spinT) / standT);
          spd = rollSpeed * 0.45 * (1 - u3) * (1 - u3);
        }
        f.vx = f.rollDirX * spd;
        f.vz = f.rollDirZ * spd;
        // 贴着地面滚动时滚出的小土烟
        f.rollDust -= dt;
        if (spd > 2 && f.rollDust <= 0) {
          f.rollDust = 0.075;
          if (ctx.effects) ctx.effects.puffDust(f.root.position, 0.72, 2);
        }
      }

      f.root.position.x += f.vx * dt;
      f.root.position.z += f.vz * dt;

      // Vertical physics (seesaw launches, slide exits, hops)
      const groundY = floorTopAt(f.root.position.x, f.root.position.z);
      if (f.airborne || f.root.position.y > groundY + 0.04) {
        f.vy -= config.fighters.gravity * dt;
        f.root.position.y += f.vy * dt;
        if (f.root.position.y <= groundY) {
          f.root.position.y = groundY;
          if (f.launchedByHazard && Math.abs(f.vy) > 6.5) {
            if (ctx.effects) ctx.effects.puffDust(f.root.position, 1.35, 5);
            if (ctx.audio) ctx.audio.play('thwack', { pos: f.root.position, vol: 0.7 });
          }
          f.vy = 0;
          f.airborne = false;
          f.launchedByHazard = false;
        }
      } else {
        keepOnFloor(f.root, f.hopLift || 0);
      }

      // Platform solid + wall + mover collision
      const hit = collide(f.root.position, config.fighters.radius, f.root, config.fighters.height);
      if (hit.hit && hit.normal) {
        // Slide smoothly along walls once (never drain speed each frame)
        const vn = f.vx * hit.normal.x + f.vz * hit.normal.z;
        if (vn < 0) {
          f.vx -= hit.normal.x * vn;
          f.vz -= hit.normal.z * vn;
        }
      }

      // Safety clamp inside yard walls so high-speed catapults never escape the courtyard
      // （北侧教室区 |x|<18.2 允许穿过门洞进入教室，最北到后墙；其余区域仍是院子围栏）
      const maxX = config.arena.halfSize - 0.85;
      const maxZ = config.arena.halfSize - 0.85;
      if (f.root.position.x < -maxX) f.root.position.x = -maxX;
      if (f.root.position.x > maxX) f.root.position.x = maxX;
      const inClassBlock = Math.abs(f.root.position.x) < 18.2;
      const minZ = inClassBlock ? -31.62 : -24.8;
      if (f.root.position.z < minZ) f.root.position.z = minZ;
      if (f.root.position.z > maxZ) f.root.position.z = maxZ;

      f.root.rotation.y = f.facing;
    }

    f.speed = Math.hypot(f.vx, f.vz);

    // Chalk foot dust puffs while sprinting or hopping
    if (!f.airborne && !f.onSlide && f.speed > 2.2) {
      f.dustTimer -= dt;
      if (f.dustTimer <= 0) {
        f.dustTimer = f.rig.legsLeft === 1 ? 0.34 : 0.24;
        if (ctx.effects) ctx.effects.puffDust(f.root.position, 0.65, 1);
      }
    }

    // Shrinking chalk ring damage when outside the recess boundary
    const ringR = ctx.state.ringRadius || config.match.startRadius;
    const distFromBell = Math.hypot(f.root.position.x, f.root.position.z);
    f.outsideRing = distFromBell > ringR;
    if (f.outsideRing && ctx.state.phase === 'playing') {
      f.ringTick += dt;
      if (f.ringTick >= 0.75) {
        f.ringTick = 0;
        damageFighter(f, config.combat.ringDamagePerSec * 0.75, {
          source: 'ring',
          knockForce: 0,
        });
      }
    } else {
      f.ringTick = 0;
    }

    updatePose(f, dt, f.speed);
  }

  // ---- Third-Person Chase Camera (Portrait-safe distance, zero FOV changes) ----
  function applyCamFov(targetFov, dt) {
    const base = camera.fov;
    if (!Number.isFinite(base)) return;
    if (Math.abs(base - targetFov) > 0.05) {
      camera.fov += (targetFov - base) * Math.min(1, dt * 4.5);
      camera.updateProjectionMatrix();
    }
  }

  function updateCamera(dt) {
    const net = ctx.net;
    if (net && typeof net.isGodView === 'function' && net.isGodView()) {
      net.updateGodCamera(dt);
      return;
    }
    const f = playerFighter;
    if (!f) return;

    const aspect = camera.aspect || 1.6;
    // On tall portrait screens, pull slightly closer/higher without altering FOV
    const portraitShift = aspect < 1 ? Math.max(0, 1 - aspect) : 0;

    if (ctx.state.phase === 'title') {
      applyCamFov(52, dt);
      // Hero framing of the player kid and sunlit courtyard with bell podium in background!
      titleOrbit += dt * 0.22;
      const p = f.root.position;
      const dist = 5.6 + portraitShift * 1.4;
      const ang = Math.sin(titleOrbit) * 0.42;
      vCamWant.set(
        p.x + Math.sin(ang) * dist,
        p.y + 2.5 + portraitShift * 0.6,
        p.z + Math.cos(ang) * dist
      );
      vCamLook.set(p.x, p.y + 1.15, p.z - 3.5);
      camera.position.lerp(vCamWant, Math.min(1, dt * 4));
      camera.lookAt(vCamLook);
      return;
    }

    // Dynamic chase lag answering movement speed
    const wantLag = Math.min(1.15, f.speed * 0.14);
    camLagDist += (wantLag - camLagDist) * Math.min(1, dt * 5.5);

    const baseDist = 6.2 - portraitShift * 0.7 + camLagDist;
    const baseHeight = 2.9 + portraitShift * 0.8 + Math.sin(camPitch) * 2.2;
    const horiz = baseDist * Math.cos(camPitch * 0.6);

    const p = f.root.position;
    vCamWant.set(
      p.x + Math.sin(camYaw) * horiz,
      p.y + baseHeight,
      p.z + Math.cos(camYaw) * horiz
    );

    // 教室内：镜头自动贴近并收进教室里，避免被屋顶、前墙挡住视线
    const w = ctx.world;
    const roomIdx = w && typeof w.getRoomAt === 'function' ? w.getRoomAt(p.x, p.z) : -1;
    if (roomIdx >= 0 && w.roomCenters) lastRoomCx = w.roomCenters[roomIdx];
    const indoorTarget = roomIdx >= 0 ? 1 : 0;
    indoorBlend += (indoorTarget - indoorBlend) * Math.min(1, dt * 5.5);
    const ib = Math.max(0, Math.min(1, indoorBlend));
    if (ib > 0.001) {
      const wanted = vCamWant;
      const cx = lastRoomCx;
      // 室内镜头：拉近、压低，并把机位夹在教室内部
      const inDist = 4.3 - portraitShift * 0.5 + camLagDist * 0.4;
      const inHoriz = inDist * Math.cos(camPitch * 0.6);
      const inX = p.x + Math.sin(camYaw) * inHoriz;
      const inZ = p.z + Math.cos(camYaw) * inHoriz;
      const inY = p.y + 2.35 + Math.sin(camPitch) * 1.0;
      const clampX = Math.max(cx - 2.95, Math.min(cx + 2.95, inX));
      const clampZ = Math.max(-31.35, Math.min(-25.85, inZ));
      // 被墙夹住后水平距离太近时，把机位抬高变成俯视，避免变成"大头特写"
      const hd = Math.hypot(clampX - p.x, clampZ - p.z);
      const lift = Math.max(0, 2.35 - hd) * 0.9;
      const clampY = Math.max(1.25, Math.min(3.45, inY + lift));
      wanted.x += (clampX - wanted.x) * ib;
      wanted.y += (clampY - wanted.y) * ib;
      wanted.z += (clampZ - wanted.z) * ib;
    }

    // Keep camera smoothly inside outer courtyard bounds so walls rarely clip
    vCamWant.x = Math.max(-25.8, Math.min(25.8, vCamWant.x));
    const minCamZ = -24.8 + (-31.35 + 24.8) * ib;
    vCamWant.z = Math.max(minCamZ, Math.min(26.6, vCamWant.z));
    vCamWant.y = Math.max(floorTopAt(vCamWant.x, vCamWant.z) + 1.1, vCamWant.y);

    // 进教室后视角变广一点（52° → 63°），被墙夹近时不会变成大头特写
    applyCamFov(52 + ib * 11 + portraitShift * 6, dt);

    const k = 1 - Math.exp(-9.5 * dt);
    camera.position.lerp(vCamWant, k);

    // Brief camera punch on heavy impacts (scaled down under reduced-motion)
    vCamLook.set(p.x - Math.sin(camYaw) * 1.6, p.y + 1.15, p.z - Math.cos(camYaw) * 1.6);
    if (camShake > 0.005) {
      const mag = config.reducedMotion ? camShake * 0.2 : camShake;
      camera.position.x += (Math.random() - 0.5) * mag;
      camera.position.y += (Math.random() - 0.5) * mag * 0.7;
      camShake *= Math.exp(-14 * dt);
    } else {
      camShake = 0;
    }

    camera.lookAt(vCamLook);
  }

  function getAliveCount() {
    let n = 0;
    for (const f of fighters) if (f.alive) n++;
    return n;
  }

  function getPlayerState() {
    if (!playerFighter) return null;
    const rig = playerFighter.rig;
    return {
      alive: playerFighter.alive,
      limbs: rig.limbs,
      armsLeft: rig.armsLeft,
      legsLeft: rig.legsLeft,
      torsoBroken: !rig.limbs.torso.attached,
      torsoRatio: Math.max(0, rig.limbs.torso.hp / rig.limbs.torso.maxHp),
      heldKind: playerFighter.heldPickup ? playerFighter.heldPickup.kind : null,
      heldUses: playerFighter.heldPickup ? playerFighter.heldPickup.uses : 0,
      nearPickup: !!findNearestPickup(playerFighter),
      outsideRing: playerFighter.outsideRing,
    };
  }

  // ---- 联机：主持端接收远程玩家输入 / 客户端回放快照 ----
  function applyRemoteControl(f, dt) {
    const inp = f.netRemote;
    if (!inp) return;
    if (!f.alive || f.onSlide) {
      if (inp.acts && inp.acts.length) inp.acts.length = 0;
      return;
    }
    if (inp.acts && inp.acts.length) {
      for (const a of inp.acts) {
        if (!a) continue;
        if (a.k === 'pickup') {
          tryPickup(f);
        } else if (a.k === 'dodge') {
          const dx = Number(a.dx) || 0;
          const dz = Number(a.dz) || 0;
          if (Math.hypot(dx, dz) > 0.01) triggerDodge(f, dx, dz);
          else triggerDodge(f, null, null);
        } else if (a.k === 'throw') {
          if (f.rig.armsLeft > 0 && f.heldPickup) {
            const ax = Number(inp.ax) || 0;
            const az = Number(inp.az) || 1;
            f.facing = Math.atan2(ax, az);
            triggerThrow(f, new Engine.Vector3(ax, 0, az));
          }
        } else if (a.k === 'attack') {
          if (Math.hypot(inp.mx || 0, inp.mz || 0) <= 0.05) {
            const ax = Number(inp.ax) || 0;
            const az = Number(inp.az) || 1;
            f.facing = Math.atan2(ax, az);
          }
          triggerAttack(f);
        }
      }
      inp.acts.length = 0;
    }
    const canSteer = f.action !== 'dodge' && f.action !== 'headbutt';
    if (canSteer) {
      let mx = Number(inp.mx) || 0;
      let mz = Number(inp.mz) || 0;
      const ml = Math.hypot(mx, mz);
      if (ml > 1) { mx /= ml; mz /= ml; }
      const topSpd = config.fighters.sprintSpeed * (f.rig.legsLeft === 1 ? config.fighters.oneLegMultiplier : 1.0);
      const accel = f.airborne ? 4.5 : 14.0;
      f.vx += (mx * topSpd - f.vx) * Math.min(1, accel * dt);
      f.vz += (mz * topSpd - f.vz) * Math.min(1, accel * dt);
      if (ml > 0.05) {
        const wantYaw = Math.atan2(mx, mz);
        let diff = wantYaw - f.facing;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        f.facing += diff * Math.min(1, dt * 14);
      }
    }
  }

  // 客户端（访客 / 旁观 / 管理员上帝视角）：位置朝向平滑插值 + 姿态回放，不跑物理模拟
  function applyNetPoses(dt) {
    const k = 1 - Math.exp(-16 * dt);
    for (let i = 0; i < fighters.length; i++) {
      const f = fighters[i];
      const tg = f.netTarget;
      if (tg) {
        const p = f.root.position;
        p.x += (tg.x - p.x) * k;
        p.y += (tg.y - p.y) * k;
        p.z += (tg.z - p.z) * k;
        let d = tg.face - f.facing;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        f.facing += d * Math.min(1, dt * 18);
        f.root.rotation.y = f.facing;
      }
      if (f.action !== 'none' && f.actionDuration > 0) {
        f.actionTime = Math.min(f.actionDuration, f.actionTime + dt);
      }
      updatePose(f, dt, f.netSpeed || 0);
    }
    // 快照里的道具（被拿走 / 飞行中）平滑跟随
    const pks = ctx.world ? ctx.world.getManifest().pickups : null;
    if (pks) {
      const kp = 1 - Math.exp(-24 * dt);
      for (let i = 0; i < pks.length; i++) {
        const p = pks[i];
        const tg = p.netTarget;
        if (!tg) continue;
        if (tg.hide) { p.root.visible = false; continue; }
        if (p.root.parent !== scene) scene.add(p.root);
        p.root.visible = true;
        const rp = p.root.position;
        if (tg.snap) {
          rp.set(tg.x, tg.y, tg.z);
        } else {
          rp.x += (tg.x - rp.x) * kp;
          rp.y += (tg.y - rp.y) * kp;
          rp.z += (tg.z - rp.z) * kp;
        }
        p.root.rotation.set(0, tg.ry || 0, 0);
      }
    }
    updateCamera(dt);
  }

  function setLocalSlot(slot) {
    const idx = (slot >= 0 && slot < fighters.length) ? slot : 0;
    playerFighter = fighters[idx];
    return playerFighter;
  }

  // 联机访客：鼠标/拖动转视角（与单机 updatePlayerControl 相同的相机参数）
  function netLook(dx, dy) {
    if (!dx && !dy) return;
    camYaw -= dx * 0.0032;
    camPitch = Math.max(0.1, Math.min(0.72, camPitch + dy * 0.0024));
  }

  // 相机水平基向量：f = 镜头前方（W 方向），r = 屏幕右方（D 方向）
  function getCamBasis() {
    return {
      fx: -Math.sin(camYaw), fz: -Math.cos(camYaw),
      rx: Math.cos(camYaw), rz: -Math.sin(camYaw),
    };
  }

  // 主持端构造联机快照（紧凑数组，控制体积）
  function buildNetSnapshot(events) {
    const out = [];
    for (let i = 0; i < fighters.length; i++) {
      const f = fighters[i];
      const p = f.root.position;
      const L = f.rig.limbs;
      const bits = (L.armL.attached ? 1 : 0) | (L.armR.attached ? 2 : 0) | (L.legL.attached ? 4 : 0) | (L.legR.attached ? 8 : 0) | (L.torso.attached ? 16 : 0);
      const hp0 = Math.round(Math.max(0, Math.min(1, L.armL.hp / L.armL.maxHp)) * 100);
      const hp1 = Math.round(Math.max(0, Math.min(1, L.armR.hp / L.armR.maxHp)) * 100);
      const hp2 = Math.round(Math.max(0, Math.min(1, L.legL.hp / L.legL.maxHp)) * 100);
      const hp3 = Math.round(Math.max(0, Math.min(1, L.legR.hp / L.legR.maxHp)) * 100);
      const hp4 = Math.round(Math.max(0, Math.min(1, L.torso.hp / L.torso.maxHp)) * 100);
      let flags = 0;
      if (f.alive) flags |= 1;
      if (f.airborne) flags |= 2;
      if (f.onSlide) flags |= 4;
      if (f.outsideRing) flags |= 8;
      if (f.invuln > 0) flags |= 16;
      out.push([
        +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +f.facing.toFixed(3),
        ACT_CODES[f.action] || 0, +f.actionTime.toFixed(3), +f.actionDuration.toFixed(3),
        bits, [hp0, hp1, hp2, hp3, hp4],
        f.heldPickup ? (f.heldPickup.kind === 'chair' ? 2 : 1) : 0,
        f.heldPickup ? (f.heldPickup.uses | 0) : 0,
        flags,
        +Math.min(12, f.speed || 0).toFixed(2),
      ]);
    }
    const pk = [];
    const pks = ctx.world ? ctx.world.getManifest().pickups : [];
    for (let i = 0; i < pks.length; i++) {
      const p = pks[i];
      const st = p.state === 'held' ? 1 : p.state === 'thrown' ? 2 : 0;
      const holder = p.holder ? fighters.indexOf(p.holder) : -1;
      pk.push([st, +p.root.position.x.toFixed(2), +p.root.position.y.toFixed(2), +p.root.position.z.toFixed(2), +p.root.rotation.y.toFixed(2), holder]);
    }
    const panes = (ctx.world && ctx.world.classrooms && ctx.world.classrooms.panes) || [];
    let gm = 0;
    for (let i = 0; i < panes.length && i < 30; i++) if (panes[i].broken) gm |= (1 << i);
    return {
      tm: +Math.max(0, ctx.state.timeRemaining || 0).toFixed(1),
      rg: +(ctx.state.ringRadius || 0).toFixed(2),
      pi: ctx.state.ringPhaseIdx || 0,
      al: getAliveCount(),
      gl: ctx.world && typeof ctx.world.glassBrokenCount === 'function' ? ctx.world.glassBrokenCount() : 0,
      bh: ctx.world && typeof ctx.world.bellHitCount === 'function' ? ctx.world.bellHitCount() : 0,
      fs: out,
      pk,
      gm,
      ev: events || [],
    };
  }

  function update(dt) {
    debrisMgr.update(dt);

    const net = ctx.net;
    if (net && typeof net.isClientView === 'function' && net.isClientView()) {
      applyNetPoses(dt);
      return;
    }

    if (ctx.state.phase === 'title') {
      // Gentle breathing idle on all clay kids during title screen
      for (const f of fighters) {
        f.root.userData.tick?.(dt, 0);
      }
      updateCamera(dt);
      return;
    }

    if (ctx.state.phase !== 'playing') {
      updateCamera(dt);
      return;
    }

    // Brief freeze-frame hitstop on juicy impacts
    if (hitstopTimer > 0) {
      hitstopTimer = Math.max(0, hitstopTimer - dt);
      updateCamera(dt);
      return;
    }

    updatePlayerControl(dt);
    for (const f of fighters) {
      if (!f.isPlayer) {
        if (f.netRemote) applyRemoteControl(f, dt);
        else updateAI(f, dt);
      }
      stepFighter(f, dt);
    }
    updatePickups(dt);

    // Highlight nearest pickup within grab reach for player (only when player still has at least 1 arm)
    const nearP = playerFighter && playerFighter.alive ? findNearestPickup(playerFighter) : null;
    if (nearP) {
      pickupRing.visible = true;
      pickupRing.position.set(nearP.root.position.x, floorTopAt(nearP.root.position.x, nearP.root.position.z) + 0.05, nearP.root.position.z);
      const pulse = 0.94 + 0.14 * Math.sin(performance.now() * 0.008);
      pickupRing.scale.set(pulse, 1, pulse);
    } else {
      pickupRing.visible = false;
    }

    updateCamera(dt);
  }

  // 自动化测试/调试快照（?test=1 时由 game.js 写到 document.body.dataset.dbg）
  function getDebug() {
    const p = playerFighter;
    const alive = getAliveCount();
    return {
      phase: ctx.state.phase,
      alive,
      ring: +(ctx.state.ringRadius || 0).toFixed(1),
      glassBroken: ctx.world && typeof ctx.world.glassBrokenCount === 'function' ? ctx.world.glassBrokenCount() : 0,
      bellHits: ctx.world && typeof ctx.world.bellHitCount === 'function' ? ctx.world.bellHitCount() : 0,
      voices: ctx.audio && typeof ctx.audio.voiceDebug === 'function' ? ctx.audio.voiceDebug().loaded : -1,
      room: ctx.world && typeof ctx.world.getRoomAt === 'function' && p ? ctx.world.getRoomAt(p.root.position.x, p.root.position.z) : -1,
      player: p ? {
        x: +p.root.position.x.toFixed(2),
        y: +p.root.position.y.toFixed(2),
        z: +p.root.position.z.toFixed(2),
        action: p.action,
        at: +p.actionTime.toFixed(2),
        ad: +p.actionDuration.toFixed(2),
        inv: +p.invuln.toFixed(2),
        dcd: +p.dodgeCd.toFixed(2),
        pcd: +p.attackCd.toFixed(2),
        facing: +p.facing.toFixed(2),
        alive: p.alive,
        held: p.heldPickup ? p.heldPickup.kind : null,
        onSlide: !!p.onSlide,
      } : null,
      rivals: fighters.filter((f) => !f.isPlayer && f.alive).slice(0, 6).map((f) => ({
        x: +f.root.position.x.toFixed(1), z: +f.root.position.z.toFixed(1), a: f.action,
      })),
      koLog: koLog.slice(-14).map((k) => k.tag + ':' + k.src),
      fightersInRooms: fighters.filter((f) => f.alive && ctx.world && typeof ctx.world.getRoomAt === 'function' && ctx.world.getRoomAt(f.root.position.x, f.root.position.z) >= 0).length,
    };
  }

  return {
    update,
    reset,
    damageFighter,
    triggerDodge,
    getAliveCount,
    getPlayerState,
    getDebug,
    getAll: () => fighters,
    getPlayer: () => playerFighter,
    // —— 联机接口 ——
    setLocalSlot,
    netLook,
    getCamBasis,
    buildNetSnapshot,
    ACT_NAMES,
    getElimOrder: () => elimOrder.slice(),
    setRemoteInput(slot, inp) {
      const f = fighters[slot];
      if (f && slot > 0) f.netRemote = inp;
    },
    clearRemoteInputs() {
      for (const f of fighters) f.netRemote = null;
    },
  };
}