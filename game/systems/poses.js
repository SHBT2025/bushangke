// Modular clay limb health, head-to-leg continuity, detached limb debris, and eased combat/movement poses.
import * as Engine from 'crayon/engine';
import { floorTopAt } from '../lib/platform/world.js';

const easeOutCubic = (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
const easeInOutQuad = (t) => {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
};

// 统一的挥击曲线：0 → -1（蓄力后摆）→ +1（抡到身前）→ 0（收势）。
// 大件武器（椅子/盆栽/小朋友）的命中判定在 u>=0.44 时正好扫到身前，动作和判定同步。
export function swingCurve(u) {
  const x = Math.max(0, Math.min(1, u));
  if (x < 0.3) return -easeOutCubic(x / 0.3);
  if (x < 0.64) return -1 + 2 * easeOutCubic((x - 0.3) / 0.34);
  return 1 - easeInOutQuad((x - 0.64) / 0.36);
}

// 球形翻滚姿态参数（fighters.js 的位移阶段与这里共用同一套时间轴）
export const ROLL_TUNING = {
  pivotY: 0.76,     // 绕身体重心（离地 0.76m）旋转，不再绕脚底转 → 不会钻到土里
  scale: 0.86,      // 缩成一团：整体缩到 86%，放大到接近真实身体大小的黏土球（之前 0.64 太小）
  tuckTime: 0.075,  // 收身时间
  standTime: 0.17,  // 起身时间
  turns: 3,         // 滚 3 整圈
};

export function createDebrisManager(scene) {
  const debrisGroup = new Engine.Group();
  debrisGroup.name = 'severed-clay-limbs';
  scene.add(debrisGroup);

  const pieces = [];

  function addPiece(obj, pos, dir, power = 4.5) {
    if (!obj) return;
    const d = dir ? dir.clone().normalize() : new Engine.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
    pieces.push({
      obj,
      vx: d.x * power + (Math.random() - 0.5) * 2.4,
      vy: 3.4 + Math.random() * 2.5,
      vz: d.z * power + (Math.random() - 0.5) * 2.4,
      vrx: (Math.random() - 0.5) * 11,
      vry: (Math.random() - 0.5) * 11,
      vrz: (Math.random() - 0.5) * 11,
      settled: false,
      bounces: 0,
    });
  }

  function update(dt) {
    for (const p of pieces) {
      if (p.settled || !p.obj || p.obj.parent !== debrisGroup) continue;
      p.vy -= 21 * dt;
      p.obj.position.x += p.vx * dt;
      p.obj.position.y += p.vy * dt;
      p.obj.position.z += p.vz * dt;
      p.obj.rotation.x += p.vrx * dt;
      p.obj.rotation.y += p.vry * dt;
      p.obj.rotation.z += p.vrz * dt;

      const ground = floorTopAt(p.obj.position.x, p.obj.position.z) + 0.14;
      if (p.obj.position.y <= ground) {
        p.obj.position.y = ground;
        if (p.bounces < 2 && Math.abs(p.vy) > 1.8) {
          p.vy = -p.vy * 0.36;
          p.vx *= 0.55;
          p.vz *= 0.55;
          p.vrx *= 0.6;
          p.vry *= 0.6;
          p.vrz *= 0.6;
          p.bounces++;
        } else {
          p.settled = true;
          p.vx = p.vy = p.vz = 0;
        }
      }
    }
  }

  function clear() {
    pieces.length = 0;
  }

  return { group: debrisGroup, addPiece, update, clear };
}

export function createPoseRig(root, clayHex, debrisMgr, combatCfg) {
  if (root && root.rotation) root.rotation.order = 'YXZ';
  const joints = (root && root.userData && root.userData.joints) || {};
  const interactions = (root && root.userData && root.userData.interactions) || {};

  // Cache original mesh materials for brief emissive hit flash
  const flashMeshes = [];
  root.traverse((o) => {
    if (o.isMesh && o.material && !Array.isArray(o.material) && !(o.userData && o.userData.collisionProxy)) {
      flashMeshes.push(o);
    }
  });

  const makeLimb = (maxHp) => ({ hp: maxHp, maxHp, attached: true });

  const rig = {
    root,
    joints,
    interactions,
    clayHex: clayHex || 0xd96b52,
    limbs: {
      head: makeLimb(combatCfg.headMaxHp),
      torso: makeLimb(combatCfg.torsoMaxHp),
      armL: makeLimb(combatCfg.limbMaxHp),
      armR: makeLimb(combatCfg.limbMaxHp),
      legL: makeLimb(combatCfg.limbMaxHp),
      legR: makeLimb(combatCfg.limbMaxHp),
    },
    flashTimer: 0,
    hitSquash: 0,
    hopPhase: Math.random() * Math.PI * 2,
    collapseProgress: 0,
    collapseDir: Math.random() < 0.5 ? 1 : -1,
    detachedNames: new Set(),

    get armsLeft() {
      return (this.limbs.armL.attached ? 1 : 0) + (this.limbs.armR.attached ? 1 : 0);
    },
    get legsLeft() {
      return (this.limbs.legL.attached ? 1 : 0) + (this.limbs.legR.attached ? 1 : 0);
    },
    // Core game rule: alive iff a continuous, unbroken clay line connects head -> torso -> at least 1 leg.
    hasContinuity() {
      return this.limbs.head.attached && this.limbs.torso.attached && (this.limbs.legL.attached || this.limbs.legR.attached);
    },
    getGripNode(preferTwoHand = false) {
      const gp = root.userData.gripPoints;
      if (gp) {
        if (preferTwoHand && this.armsLeft === 2 && gp.twoHand) return gp.twoHand;
        if (this.limbs.armR.attached && gp.right) return gp.right;
        if (this.limbs.armL.attached && gp.left) return gp.left;
      }
      const g = interactions.grips;
      if (g) {
        if (this.limbs.armR.attached && g.R) return g.R;
        if (this.limbs.armL.attached && g.L) return g.L;
      }
      return joints.handR || joints.handL || joints.torso || root;
    },
    severLimb(name, knockDir) {
      const limb = this.limbs[name];
      if (!limb || !limb.attached) return false;
      limb.attached = false;
      limb.hp = 0;

      // Physically pop off the sculpted clay limb using the asset's own detach API!
      if (typeof interactions.detach === 'function' && (name === 'armL' || name === 'armR' || name === 'legL' || name === 'legR' || name === 'head')) {
        const piece = interactions.detach(name, debrisMgr ? debrisMgr.group : null);
        if (piece) {
          this.detachedNames.add(name);
          if (debrisMgr) debrisMgr.addPiece(piece, piece.position, knockDir, 5.2);
        }
      } else if (joints[name]) {
        joints[name].visible = false;
        this.detachedNames.add(name);
      }
      return true;
    },
    flashHit(dur = 0.14) {
      this.flashTimer = Math.max(this.flashTimer, dur);
    },
    reset() {
      // Reattach every detached limb cleanly back to its socket
      for (const name of Array.from(this.detachedNames)) {
        if (typeof interactions.reattach === 'function') {
          interactions.reattach(name);
        }
        if (joints[name]) joints[name].visible = true;
      }
      this.detachedNames.clear();

      this.limbs.head.hp = combatCfg.headMaxHp;
      this.limbs.head.attached = true;
      this.limbs.torso.hp = combatCfg.torsoMaxHp;
      this.limbs.torso.attached = true;
      for (const n of ['armL', 'armR', 'legL', 'legR']) {
        this.limbs[n].hp = combatCfg.limbMaxHp;
        this.limbs[n].attached = true;
      }
      this.flashTimer = 0;
      this.hitSquash = 0;
      this.collapseProgress = 0;
      root.rotation.x = 0;
      root.rotation.z = 0;
      root.scale.set(1, 1, 1);
      const wrapReset = root.userData && root.userData.rollWrap;
      if (wrapReset) {
        wrapReset.position.set(0, 0, 0);
        wrapReset.rotation.set(0, 0, 0);
        wrapReset.scale.set(1, 1, 1);
      }
      if (joints.torso) {
        joints.torso.rotation.set(0, 0, 0);
      }
      root.userData.tick?.(0, 0);
    },
  };

  return rig;
}

// Safely apply rotations only to connected joints (guards stand-ins and detached limbs).
function hasJoint(rig, name) {
  if (!rig.joints[name]) return false;
  if (rig.limbs[name] && !rig.limbs[name].attached) return false;
  if ((name === 'forearmL' || name === 'handL') && !rig.limbs.armL.attached) return false;
  if ((name === 'forearmR' || name === 'handR') && !rig.limbs.armR.attached) return false;
  if ((name === 'shinL' || name === 'footL') && !rig.limbs.legL.attached) return false;
  if ((name === 'shinR' || name === 'footR') && !rig.limbs.legR.attached) return false;
  return true;
}

export function updatePose(fighter, dt, speed) {
  const { rig, root } = fighter;
  const j = rig.joints;

  // Brief hit flash feedback via emissive tint (safe on MeshToonMaterial)
  if (rig.flashTimer > 0) {
    rig.flashTimer = Math.max(0, rig.flashTimer - dt);
    const on = rig.flashTimer > 0;
    root.traverse((o) => {
      if (o.isMesh && o.material && !Array.isArray(o.material) && o.material.emissive && !(o.userData && o.userData.collisionProxy)) {
        o.material.emissive.setHex(on ? 0x6b2814 : 0x000000);
      }
    });
  }

  // 1. Knockout collapse pose
  if (!fighter.alive) {
    if (root.userData && root.userData.rollWrap) {
      root.userData.rollWrap.position.set(0, 0, 0);
      root.userData.rollWrap.rotation.set(0, 0, 0);
      root.userData.rollWrap.scale.set(1, 1, 1);
    }
    root.scale.set(1, 1, 1);
    rig.collapseProgress = Math.min(1, rig.collapseProgress + dt * 3.4);
    const e = easeOutCubic(rig.collapseProgress);
    root.rotation.x = e * 1.48;
    root.rotation.z = e * 0.45 * rig.collapseDir;
    if (hasJoint(rig, 'armL')) j.armL.rotation.set(-0.4 * e, 0, 0.9 * e);
    if (hasJoint(rig, 'armR')) j.armR.rotation.set(-0.25 * e, 0, -0.95 * e);
    if (hasJoint(rig, 'head')) j.head.rotation.set(0.3 * e, 0.35 * rig.collapseDir * e, 0);
    return;
  }

  root.rotation.x = 0;
  root.rotation.z = 0;

  // 联机快照标志：256=被举着当武器抡、512=被扔出去直飞、1024=手里举着小朋友
  const netFlags = fighter.netFlags || 0;
  const horizontalCarried = !!(fighter.carriedBy
    ? fighter.carriedBy.action === 'attack'
    : (fighter.netCarried && (netFlags & 256)));
  const horizontalFlight = !!fighter.thrownAir || !!(netFlags & 512);
  const carryingKidNow = !!(fighter.carryingKid || (netFlags & 1024));
  const horizontalWrap = !!(horizontalCarried || horizontalFlight);

  const rollWrap = root.userData && root.userData.rollWrap;
  if (rollWrap && fighter.action !== 'dodge' && fighter.action !== 'slideball' && !horizontalWrap) {
    rollWrap.position.set(0, 0, 0);
    rollWrap.rotation.set(0, 0, 0);
    rollWrap.scale.set(1, 1, 1);
  }
  if (rollWrap && horizontalWrap) {
    // 被当武器抡 / 被扔出去：整个人横过来（头朝前 +Z，脚朝后），绕身体中心旋转
    const ang = horizontalCarried ? 1.42 : 1.5;
    const cy = 0.86;
    rollWrap.rotation.set(ang, 0, 0);
    rollWrap.scale.set(1, 1, 1);
    rollWrap.position.set(0, cy - cy * Math.cos(ang), -cy * Math.sin(ang));
  }

  // 2. Base walk/idle cycle from the asset itself
  const effectiveSpeed = (fighter.action === 'dodge' || fighter.action === 'slideball' || fighter.carriedBy || horizontalWrap) ? 0 : speed;
  root.userData.tick?.(dt, effectiveSpeed);

  // 3. One-leg hop & clay limp overlay
  if (fighter.action !== 'dodge') {
    if (rig.legsLeft === 1) {
      const intactSide = rig.limbs.legL.attached ? 1 : -1;
      const legName = intactSide > 0 ? 'legL' : 'legR';
      const shinName = intactSide > 0 ? 'shinL' : 'shinR';
      if (speed > 0.25) {
        rig.hopPhase += dt * (7.5 + speed * 1.4);
      }
      const hop = speed > 0.25 ? Math.max(0, Math.sin(rig.hopPhase)) : 0;
      fighter.hopLift = hop * 0.36;
      if (hasJoint(rig, 'torso')) {
        j.torso.rotation.z += -intactSide * (0.16 + 0.14 * hop);
        j.torso.rotation.x += 0.12 * hop;
      }
      if (hasJoint(rig, legName)) {
        j[legName].rotation.x = -0.35 * hop;
      }
      if (hasJoint(rig, shinName)) {
        j[shinName].rotation.x = 0.65 * (1 - hop) * (speed > 0.25 ? 1 : 0.2);
      }
    } else {
      fighter.hopLift = 0;
    }
  }

  // 4. Held item carry pose (when holding a rock / chair / potted plant / cactus)
  if (fighter.heldPickup && fighter.action === 'none') {
    const heldKind = fighter.heldPickup.kind;
    const isTwoHandProp = heldKind === 'chair' || heldKind === 'pot' || heldKind === 'cactus';
    if (isTwoHandProp && rig.armsLeft === 2) {
      // 椅子 / 大盆栽 / 大仙人掌：双手抱在身前
      const raise = heldKind === 'chair' ? -1.15 : -1.3;
      if (hasJoint(rig, 'armL')) j.armL.rotation.set(raise, -0.3, 0.38);
      if (hasJoint(rig, 'armR')) j.armR.rotation.set(raise, 0.3, -0.38);
      if (hasJoint(rig, 'forearmL')) j.forearmL.rotation.set(-0.55, 0, 0);
      if (hasJoint(rig, 'forearmR')) j.forearmR.rotation.set(-0.55, 0, 0);
    } else {
      const side = rig.limbs.armR.attached ? 'R' : 'L';
      const s = side === 'L' ? 1 : -1;
      if (hasJoint(rig, 'arm' + side)) j['arm' + side].rotation.set(-1.05, 0, s * 0.25);
      if (hasJoint(rig, 'forearm' + side)) j['forearm' + side].rotation.set(-0.65, 0, 0);
    }
  }

  // 4b. 被小朋友举在手里 / 被当成长武器抡：四肢乱蹬
  if (fighter.carriedBy || fighter.netCarried) {
    if (horizontalCarried) {
      // 被横着抡出去当“人形大棍”：身体已经横过来，手臂和腿向外乱挥
      const w = Math.sin((fighter.carriedWiggle = (fighter.carriedWiggle || 0) + dt * 22)) * 0.5;
      if (hasJoint(rig, 'armL')) j.armL.rotation.set(-1.2 + w * 0.4, 0, 0.9);
      if (hasJoint(rig, 'armR')) j.armR.rotation.set(-1.2 - w * 0.4, 0, -0.9);
      if (hasJoint(rig, 'legL')) j.legL.rotation.set(0.35 + w * 0.4, 0, 0.25);
      if (hasJoint(rig, 'legR')) j.legR.rotation.set(0.35 - w * 0.4, 0, -0.25);
    } else {
      const w = Math.sin((fighter.carriedWiggle = (fighter.carriedWiggle || 0) + dt * 16)) * 0.55;
      if (hasJoint(rig, 'armL')) j.armL.rotation.set(-0.6 + w, 0, 0.9 + w * 0.5);
      if (hasJoint(rig, 'armR')) j.armR.rotation.set(-0.6 - w, 0, -0.9 + w * 0.5);
      if (hasJoint(rig, 'legL')) j.legL.rotation.set(w, 0, 0.2);
      if (hasJoint(rig, 'legR')) j.legR.rotation.set(-w, 0, -0.2);
      if (hasJoint(rig, 'torso')) j.torso.rotation.x = 0.25;
    }
  } else if (horizontalFlight) {
    // 被扔出去横着直飞：双手向前（像超人一样），双腿并拢伸直
    if (hasJoint(rig, 'armL')) j.armL.rotation.set(-2.25, 0, 0.25);
    if (hasJoint(rig, 'armR')) j.armR.rotation.set(-2.25, 0, -0.25);
    if (hasJoint(rig, 'legL')) j.legL.rotation.set(0.12, 0, 0.06);
    if (hasJoint(rig, 'legR')) j.legR.rotation.set(0.12, 0, -0.06);
    if (hasJoint(rig, 'head')) j.head.rotation.x = -0.25;
  } else if (carryingKidNow && fighter.action === 'none') {
    // 双手举着小朋友：两臂向前伸
    if (hasJoint(rig, 'armL')) j.armL.rotation.set(-1.5, 0, 0.3);
    if (hasJoint(rig, 'armR')) j.armR.rotation.set(-1.5, 0, -0.3);
    if (hasJoint(rig, 'forearmL')) j.forearmL.rotation.set(-0.45, 0, 0);
    if (hasJoint(rig, 'forearmR')) j.forearmR.rotation.set(-0.45, 0, 0);
  }

  // 5. Action move overlays (wind-up -> strike -> recovery, eased)
  const u = fighter.actionDuration > 0
    ? Math.max(0, Math.min(1, fighter.actionTime / fighter.actionDuration))
    : 0;

  if (fighter.action === 'attack') {
    // 统一挥击曲线 c：-1 蓄力后摆 → +1 打到身前 → 0 收势
    const c = swingCurve(u);
    const w = Math.max(0, -c);   // 蓄力权重
    const st = Math.max(0, c);   // 打击权重
    const kind = carryingKidNow ? 'kid' : (fighter.heldPickup ? fighter.heldPickup.kind : null);
    const isKid = kind === 'kid';
    const isHeavy = isKid || kind === 'chair' || kind === 'pot' || kind === 'cactus';
    const isRock = kind === 'rock';

    if (isHeavy) {
      // 双手抱起椅子 / 盆栽 / 仙人掌 / 小朋友：大幅横向抡过去，整个物体扫出一大片
      const yaw = c < 0 ? c * (isKid ? 1.35 : 1.1) : c * (isKid ? 2.05 : 1.65);
      if (hasJoint(rig, 'torso')) {
        j.torso.rotation.y += yaw * 0.8;
        j.torso.rotation.x += 0.12 * w + 0.3 * st;
        j.torso.rotation.z += (isKid ? 0.1 : 0.06) * c;
      }
      if (hasJoint(rig, 'armR')) {
        j.armR.rotation.set(-1.2 - 0.55 * w + 0.5 * st, 0.55 - 1.55 * st - 0.15 * w, -0.55);
      }
      if (hasJoint(rig, 'armL')) {
        j.armL.rotation.set(-1.2 - 0.55 * w + 0.5 * st, -0.55 - 0.6 * st + 0.15 * w, 0.55);
      }
      if (hasJoint(rig, 'forearmR')) j.forearmR.rotation.set(-0.35 - 0.15 * w, 0, 0);
      if (hasJoint(rig, 'forearmL')) j.forearmL.rotation.set(-0.35 - 0.15 * w, 0, 0);
    } else if (isRock) {
      // 单手抄石头横抡：蓄力把石头拉到身后，再横扫过身前
      const side = rig.limbs.armR.attached ? 'R' : 'L';
      const s = side === 'L' ? 1 : -1;
      if (hasJoint(rig, 'torso')) {
        j.torso.rotation.y += s * (0.85 * w - 1.1 * st);
        j.torso.rotation.x += 0.12 * w + 0.22 * st;
      }
      if (hasJoint(rig, 'arm' + side)) {
        j['arm' + side].rotation.set(-1.35 - 0.25 * w, s * (0.85 * w - 1.35 * st), s * 0.35);
      }
      if (hasJoint(rig, 'forearm' + side)) {
        j['forearm' + side].rotation.set(-0.5 + 0.35 * st, 0, 0);
      }
      const other = side === 'R' ? 'L' : 'R';
      if (hasJoint(rig, 'arm' + other)) j['arm' + other].rotation.set(-0.75 - 0.2 * st, 0, side === 'R' ? 0.4 : -0.4);
    } else {
      // 空手“小拳拳”：先把拳头拉到身后蓄力，再拧腰把拳头直直打出去，另一只手护在脸旁
      const side = rig.limbs.armR.attached ? 'R' : 'L';
      const s = side === 'L' ? 1 : -1;
      if (hasJoint(rig, 'torso')) {
        j.torso.rotation.y += s * (0.85 * w - 0.95 * st);
        j.torso.rotation.x += 0.08 * w + 0.32 * st;
      }
      if (hasJoint(rig, 'arm' + side)) {
        j['arm' + side].rotation.set(1.05 * w - 2.05 * st, s * (0.3 * w + 0.15 * st), s * 0.3);
      }
      if (hasJoint(rig, 'forearm' + side)) {
        j['forearm' + side].rotation.set(-1.55 * w + 0.02 * st, 0, 0);
      }
      if (hasJoint(rig, 'head')) j.head.rotation.x += 0.12 * st;
      const other = side === 'R' ? 'L' : 'R';
      if (hasJoint(rig, 'arm' + other)) j['arm' + other].rotation.set(-0.85 - 0.25 * st, 0, side === 'R' ? 0.4 : -0.4);
      if (hasJoint(rig, 'forearm' + other)) j['forearm' + other].rotation.set(-1.15, 0, 0);
    }
  } else if (fighter.action === 'throw') {
    // Cartoon overhead lob wind-up -> snap forward
    const side = rig.limbs.armR.attached ? 'R' : 'L';
    const s = side === 'L' ? 1 : -1;
    const wind = u < 0.38 ? easeInOutQuad(u / 0.38) : 0;
    const snap = u >= 0.38 ? easeOutCubic((u - 0.38) / 0.62) : 0;
    if (hasJoint(rig, 'torso')) {
      j.torso.rotation.x += -0.25 * wind + 0.38 * Math.sin(snap * Math.PI);
      j.torso.rotation.y += s * (-0.5 * wind + 0.55 * snap);
    }
    if (hasJoint(rig, 'arm' + side)) {
      j['arm' + side].rotation.set(-2.45 * wind + (-1.9 + 2.3 * snap) * (u >= 0.38 ? 1 : 0), 0, s * 0.35);
    }
    if (hasJoint(rig, 'forearm' + side)) {
      j['forearm' + side].rotation.set(-0.8 * wind, 0, 0);
    }
  } else if (fighter.action === 'headbutt') {
    // Desperate armless bowling-ball lunge!
    const wind = u < 0.24 ? easeInOutQuad(u / 0.24) : 0;
    const lunge = u >= 0.24 && u < 0.76 ? easeOutCubic((u - 0.24) / 0.52) : (u >= 0.76 ? 1 - easeInOutQuad((u - 0.76) / 0.24) : 0);
    if (hasJoint(rig, 'torso')) {
      j.torso.rotation.x = -0.35 * wind + 1.02 * lunge;
    }
    if (hasJoint(rig, 'head')) {
      j.head.rotation.x = -0.2 * wind + 0.55 * lunge;
    }
    if (hasJoint(rig, 'legL')) j.legL.rotation.x = 0.65 * lunge;
    if (hasJoint(rig, 'legR')) j.legR.rotation.x = 0.5 * lunge;
  } else if (fighter.action === 'dodge') {
    // —— 球形翻滚闪避：收身缩成黏土球 → 绕身体重心在地上滚满 3 整圈 → 舒展开来重新站起 ——
    const T = ROLL_TUNING;
    const t = fighter.actionTime;
    const D = fighter.actionDuration;
    const tuckT = T.tuckTime;
    const standT = T.standTime;
    const spinT = Math.max(0.05, D - tuckT - standT);
    const fullAngle = Math.PI * 2 * T.turns;
    let angle = 0;
    let curl = 1;
    let s = T.scale;
    if (t < tuckT) {
      // 收身：下蹲抱膝，微微后仰蓄力
      const e = easeOutCubic(t / tuckT);
      curl = e;
      s = 1 - (1 - T.scale) * e;
      angle = -0.16 * e;
    } else if (t < tuckT + spinT) {
      // 滚动：线性转过 3 整圈（贴着地面滚，不靠腾空）
      const u2 = Math.max(0, Math.min(1, (t - tuckT) / spinT));
      curl = 1;
      s = T.scale * (1 - 0.035 * Math.sin(u2 * Math.PI * 6)); // 轻微压扁起伏，像弹力球
      angle = -0.16 + (fullAngle + 0.16) * u2;
    } else {
      // 起身：球舒展开，带一点回弹过冲
      const u3 = Math.max(0, Math.min(1, (t - tuckT - spinT) / standT));
      const e = easeOutCubic(u3);
      curl = 1 - e;
      s = T.scale + (1 - T.scale) * e + 0.07 * Math.sin(u3 * Math.PI);
      angle = fullAngle;
    }

    if (rollWrap) {
      rollWrap.rotation.set(angle, 0, 0);
      rollWrap.scale.set(s, s, s);
      // 把旋转中心从脚底 (0,0,0) 抬到身体重心 C=(0, pivotY, 0)：
      //   点变换 = s·R·(p - C) + C  →  wrap.position = C - s·R·C
      const cy = T.pivotY;
      const c = Math.cos(angle), sn = Math.sin(angle);
      rollWrap.position.set(0, cy - s * cy * c, -s * cy * sn);
    }

    if (curl > 0.001) {
      const k = curl;
      // 抱膝团身：大腿抬到胸口、小腿折回，手臂环抱，头埋进膝盖，躯干前屈
      if (hasJoint(rig, 'torso')) j.torso.rotation.x += 1.0 * k;
      if (hasJoint(rig, 'head')) j.head.rotation.x += 0.8 * k;
      if (hasJoint(rig, 'armL')) j.armL.rotation.set(-1.45 * k, 0, 0.16 + 0.34 * k);
      if (hasJoint(rig, 'armR')) j.armR.rotation.set(-1.45 * k, 0, -0.16 - 0.34 * k);
      if (hasJoint(rig, 'forearmL')) j.forearmL.rotation.set(-1.35 * k, 0, 0);
      if (hasJoint(rig, 'forearmR')) j.forearmR.rotation.set(-1.35 * k, 0, 0);
      if (hasJoint(rig, 'legL')) j.legL.rotation.set(-2.0 * k, 0, 0.06 * k);
      if (hasJoint(rig, 'legR')) j.legR.rotation.set(-2.0 * k, 0, -0.06 * k);
      if (hasJoint(rig, 'shinL')) j.shinL.rotation.set(2.2 * k, 0, 0);
      if (hasJoint(rig, 'shinR')) j.shinR.rotation.set(2.2 * k, 0, 0);
      if (hasJoint(rig, 'footL')) j.footL.rotation.set(0.45 * k, 0, 0);
      if (hasJoint(rig, 'footR')) j.footR.rotation.set(0.45 * k, 0, 0);
    }
  } else if (fighter.action === 'slideball') {
    // —— 滑滑梯炮弹：缩成一颗黏土球高速滚动冲出去 ——
    const t = fighter.actionTime;
    const s = 0.84;
    const angle = t * 15.5;
    if (rollWrap) {
      rollWrap.rotation.set(angle, 0, 0);
      rollWrap.scale.set(s, s, s);
      const cy = 0.76;
      const c = Math.cos(angle), sn = Math.sin(angle);
      rollWrap.position.set(0, cy - s * cy * c, -s * cy * sn);
    }
    if (hasJoint(rig, 'torso')) j.torso.rotation.x += 1.0;
    if (hasJoint(rig, 'head')) j.head.rotation.x += 0.8;
    if (hasJoint(rig, 'armL')) j.armL.rotation.set(-1.45, 0, 0.5);
    if (hasJoint(rig, 'armR')) j.armR.rotation.set(-1.45, 0, -0.5);
    if (hasJoint(rig, 'forearmL')) j.forearmL.rotation.set(-1.35, 0, 0);
    if (hasJoint(rig, 'forearmR')) j.forearmR.rotation.set(-1.35, 0, 0);
    if (hasJoint(rig, 'legL')) j.legL.rotation.set(-2.0, 0, 0.06);
    if (hasJoint(rig, 'legR')) j.legR.rotation.set(-2.0, 0, -0.06);
    if (hasJoint(rig, 'shinL')) j.shinL.rotation.set(2.2, 0, 0);
    if (hasJoint(rig, 'shinR')) j.shinR.rotation.set(2.2, 0, 0);
  } else if (fighter.action === 'hit') {
    // Comical knockback recoil
    const recoil = Math.sin(u * Math.PI);
    if (hasJoint(rig, 'torso')) j.torso.rotation.x -= 0.52 * recoil;
    if (hasJoint(rig, 'head')) j.head.rotation.x -= 0.4 * recoil;
    if (hasJoint(rig, 'armL')) j.armL.rotation.set(-0.9 * recoil, 0, 0.85 * recoil);
    if (hasJoint(rig, 'armR')) j.armR.rotation.set(-0.9 * recoil, 0, -0.85 * recoil);
  }

  // 受击挤压回弹：被打中瞬间“噗”地被压扁一下再弹回来
  if (rig.hitSquash > 0.002) {
    rig.hitSquash *= Math.exp(-13 * dt);
  } else {
    rig.hitSquash = 0;
  }
  const sq = rig.hitSquash;
  root.scale.set(1 + 0.11 * sq, 1 - 0.17 * sq, 1 + 0.11 * sq);

  // Refresh two-hand & palm grip sockets after custom action pose
  root.userData.interactions?.updateGripPoints?.();
}