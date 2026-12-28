// 胖老师（教导主任）：连续敲铃 5 下会从操场外面气冲冲冲进来，只抓离她最近的那个小朋友，夹在腋下带进最近的一间教室放下，然后走开。
// 老师是无敌的，小朋友打不了她；躲开就行。
import * as Engine from 'crayon/engine';
import { floorTopAt } from '../lib/platform/world.js';
import { t } from '../i18n.js';

const EXIT = { x: 31.5, z: 10.5 };
const ROOM_CENTERS = [-14.4, -7.2, 0, 7.2, 14.4];

function mat(hex) {
  return new Engine.MeshToonMaterial({ color: hex });
}

function buildTeacher() {
  const root = new Engine.Group();
  root.name = 'Angry Fat Teacher';
  root.visible = false;

  const dressMat = mat(0x7a3e6d);
  const skinMat = mat(0xf2c9a4);
  const hairMat = mat(0x3a2a24);
  const shoeMat = mat(0x2e2622);
  const apronMat = mat(0xe9d8b8);

  const body = new Engine.Group();
  root.add(body);

  // 肥胖的裙子身体（上下两个胖球 + 大肚子）
  const hips = new Engine.Mesh(new Engine.SphereGeometry(0.78, 16, 12), dressMat);
  hips.scale.set(1.15, 0.95, 1.02);
  hips.position.y = 0.92;
  body.add(hips);
  const belly = new Engine.Mesh(new Engine.SphereGeometry(0.72, 16, 12), dressMat);
  belly.scale.set(1.08, 1.05, 1.0);
  belly.position.y = 1.45;
  body.add(belly);
  const apron = new Engine.Mesh(new Engine.SphereGeometry(0.6, 14, 10), apronMat);
  apron.scale.set(0.95, 1.05, 0.55);
  apron.position.set(0, 1.25, 0.5);
  body.add(apron);

  // 头 + 发髻 + 凶巴巴的眉毛 + 眼镜 + 张大的嘴
  const head = new Engine.Group();
  head.position.y = 2.32;
  body.add(head);
  const skull = new Engine.Mesh(new Engine.SphereGeometry(0.44, 18, 14), skinMat);
  head.add(skull);
  const hair = new Engine.Mesh(new Engine.SphereGeometry(0.47, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.position.y = 0.03;
  head.add(hair);
  const bun = new Engine.Mesh(new Engine.SphereGeometry(0.2, 12, 10), hairMat);
  bun.position.set(0, 0.44, -0.12);
  head.add(bun);
  for (const side of [-1, 1]) {
    const brow = new Engine.Mesh(new Engine.BoxGeometry(0.2, 0.055, 0.05), hairMat);
    brow.position.set(side * 0.17, 0.15, 0.4);
    brow.rotation.z = side * 0.42; // 倒八字：凶！
    head.add(brow);
    const eye = new Engine.Mesh(new Engine.SphereGeometry(0.055, 8, 6), mat(0x231a16));
    eye.position.set(side * 0.16, 0.07, 0.41);
    head.add(eye);
    const lens = new Engine.Mesh(new Engine.TorusGeometry(0.12, 0.022, 6, 14), mat(0x2b2b2b));
    lens.position.set(side * 0.16, 0.06, 0.43);
    head.add(lens);
  }
  const mouth = new Engine.Mesh(new Engine.SphereGeometry(0.11, 10, 8), mat(0x7c1f1f));
  mouth.scale.set(1.25, 0.85, 0.5);
  mouth.position.set(0, -0.17, 0.38);
  head.add(mouth);

  // 两条粗胳膊 + 大手
  const arms = [];
  for (const side of [-1, 1]) {
    const pivot = new Engine.Group();
    pivot.position.set(side * 0.62, 1.85, 0);
    const upper = new Engine.Mesh(new Engine.CapsuleGeometry(0.17, 0.5, 4, 10), dressMat);
    upper.position.y = -0.3;
    pivot.add(upper);
    const hand = new Engine.Mesh(new Engine.SphereGeometry(0.2, 12, 10), skinMat);
    hand.position.y = -0.72;
    pivot.add(hand);
    pivot.rotation.z = side * 0.55;
    body.add(pivot);
    arms.push(pivot);
  }

  // 短粗腿 + 黑布鞋
  const legs = [];
  for (const side of [-1, 1]) {
    const pivot = new Engine.Group();
    pivot.position.set(side * 0.32, 0.52, 0);
    const leg = new Engine.Mesh(new Engine.CapsuleGeometry(0.16, 0.24, 3, 8), mat(0xe4c9a8));
    leg.position.y = -0.18;
    pivot.add(leg);
    const shoe = new Engine.Mesh(new Engine.SphereGeometry(0.2, 10, 8), shoeMat);
    shoe.scale.set(1.0, 0.62, 1.45);
    shoe.position.set(0, -0.43, 0.08);
    pivot.add(shoe);
    body.add(pivot);
    legs.push(pivot);
  }

  // 手里的大戒尺（气冲冲举着）
  const ruler = new Engine.Mesh(new Engine.BoxGeometry(0.09, 0.9, 0.05), mat(0xd9b26b));
  ruler.position.set(0, -0.95, 0.15);
  arms[1].add(ruler);

  root.scale.setScalar(1.32);
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  root.userData.parts = { body, head, arms, legs };
  return root;
}

export function createTeacher(ctx) {
  const root = buildTeacher();
  ctx.scene.add(root);
  const q = { idle: true, active: false, state: 'idle', x: 0, y: 0, z: 0, yaw: 0, t: 0, chaseT: 0, holding: null, stepT: 0, speed: 0, punishT: 0, punishHits: 0, punishDoneT: 0 };
  let combo = 0;
  let comboT = 0;

  function setPos(x, z) {
    q.x = x;
    q.z = z;
    q.y = floorTopAt(x, z);
  }

  function reset() {
    root.visible = false;
    if (q.holding) {
      const held = q.holding;
      if (ctx.fighters && ctx.fighters.setCarriedMover) ctx.fighters.setCarriedMover(held, true);
      held.heldByTeacher = false;
      held.carriedBy = null;
      q.holding = null;
    }
    q.state = 'idle';
    q.active = false;
    q.chaseT = 0;
    q.punishT = 0;
    q.punishHits = 0;
    q.punishDoneT = 0;
    combo = 0;
    comboT = 0;
  }

  function onBellRung() {
    if (q.active) return;
    combo = 5;
    comboT = 6;
    spawn();
  }

  function nearestKid() {
    const all = ctx.fighters ? ctx.fighters.getAll() : [];
    let best = null;
    let bd = 1e9;
    for (const f of all) {
      if (!f.alive || f.carriedBy || f.heldByTeacher) continue;
      const p = f.root.position;
      if (p.y > 2.6) continue; // 在高处（滑梯顶）先不算
      const d = Math.hypot(p.x - q.x, p.z - q.z);
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  }

  function spawn() {
    q.active = true;
    q.state = 'chase';
    q.chaseT = 0;
    q.holding = null;
    q._roomX = null;
    q._entered = false;
    q.punishT = 0;
    q.punishHits = 0;
    q.punishDoneT = 0;
    setPos(EXIT.x, EXIT.z);
    q.yaw = Math.atan2(0 - q.x, 0 - q.z);
    root.visible = true;
    root.position.set(q.x, q.y, q.z);
    if (ctx.audio) ctx.audio.play('teacherHorn', { vol: 1.0 });
    if (ctx.hud) ctx.hud.showToast(t('toast.teacher'), 2.6, true);
  }

  function pickRoom() {
    let bi = 2;
    let bd = 1e9;
    for (let i = 0; i < ROOM_CENTERS.length; i++) {
      const d = Math.abs(ROOM_CENTERS[i] - q.x) + Math.abs(-27.0 - q.z) * 0.4;
      if (d < bd) { bd = d; bi = i; }
    }
    return ROOM_CENTERS[bi];
  }

  function grab(f) {
    q.holding = f;
    if (ctx.fighters && ctx.fighters.setCarriedMover) ctx.fighters.setCarriedMover(f, false);
    f.heldByTeacher = true;
    f.carriedBy = q; // 复用 carriedBy 标志：不能动、不被打
    f.vx = f.vz = f.vy = 0;
    f.airborne = false;
    f.onDisc = false;
    f.gripDisc = false;
    if (f.action !== 'dodge') f.action = 'none';
    if (ctx.audio) ctx.audio.play('grab', { pos: f.root.position, vol: 0.9 });
    if (ctx.hud) ctx.hud.showToast(t('toast.teacherGrab', { name: f.name || '' }), 2.0, true);
  }

  function dropInside(cx) {
    const f = q.holding;
    if (!f) return;
    if (ctx.fighters && ctx.fighters.setCarriedMover) ctx.fighters.setCarriedMover(f, true);
    f.heldByTeacher = false;
    f.carriedBy = null;
    f.root.position.set(cx, floorTopAt(cx, -28.9), -28.9);
    f.vx = f.vz = f.vy = 0;
    f.airborne = false;
    f.teacherDropCd = 1.2;
    q.holding = null;
  }

  function syncVisual(dt) {
    root.position.set(q.x, q.y, q.z);
    root.rotation.y = q.yaw;
    const parts = root.userData.parts;
    if (q.state === 'punish') {
      // 在教室里揪着小朋友，抡起大戒尺一顿猛抽
      q.stepT += dt * 24;
      const sw = Math.sin(q.stepT);
      parts.legs[0].rotation.x = 0;
      parts.legs[1].rotation.x = 0;
      parts.body.position.y = Math.abs(sw) * 0.08;
      parts.body.rotation.z = sw * 0.08;
      parts.arms[0].rotation.x = -1.05 + sw * 0.15;
      parts.arms[1].rotation.x = -1.75 + sw * 1.25;
      parts.head.rotation.z = sw * 0.1;
      return;
    }
    if (q.state === 'chase' || q.state === 'carry' || q.state === 'leave') {
      q.stepT += dt * (q.state === 'chase' ? 13 : 10);
      const sw = Math.sin(q.stepT);
      parts.legs[0].rotation.x = sw * 0.7;
      parts.legs[1].rotation.x = -sw * 0.7;
      parts.body.position.y = Math.abs(sw) * 0.1;
      parts.body.rotation.z = sw * 0.06;
      if (q.state === 'chase') {
        // 两只手朝前抓人
        parts.arms[0].rotation.x = -1.25 + sw * 0.18;
        parts.arms[1].rotation.x = -1.25 - sw * 0.18;
      } else if (q.state === 'carry') {
        parts.arms[0].rotation.x = -0.9;
        parts.arms[1].rotation.x = -1.5;
      } else {
        parts.arms[0].rotation.x = sw * 0.5;
        parts.arms[1].rotation.x = -sw * 0.5;
      }
      parts.head.rotation.z = Math.sin(q.stepT * 0.5) * 0.08;
    }
  }

  function stepToward(tx, tz, speed, dt) {
    const dx = tx - q.x;
    const dz = tz - q.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return d;
    const step = Math.min(d, speed * dt);
    q.x += (dx / d) * step;
    q.z += (dz / d) * step;
    q.y = floorTopAt(q.x, q.z);
    q.yaw = Math.atan2(dx, dz);
    return d;
  }

  function update(dt) {
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }
    if (!q.active) return;
    q.t += dt;
    const cfg = ctx.config.combat;

    if (q.state === 'chase') {
      q.chaseT += dt;
      let target = q.holding;
      if (!target || !target.alive || target.carriedBy !== q) {
        target = nearestKid();
        q.holding = target;
      }
      if (!target) { q.state = 'leave'; return; }
      if (q.chaseT > 24) { q.holding = null; q.state = 'leave'; return; }
      const tp = target.root.position;
      // 只追自己盯上的那一个（离她最近的那个）
      if (target.heldByTeacher) { q.state = 'carry'; return; }
      // 中途换目标：只在原目标 KO / 被举高时换
      if (!target.alive || target.carriedBy) { q.holding = null; return; }
      const d = stepToward(tp.x, tp.z, 5.25, dt);
      // 被抓住判定：翻滚闪避（无敌）期间抓不到
      const invuln = (target.invuln || 0) > 0 || target.action === 'dodge' || target.action === 'slideball';
      if (d < 1.45 && invuln) {
        q.chaseT += dt * 0.4; // 扑空，稍顿一下
      } else if (d < 1.35) {
        grab(target);
        q.state = 'carry';
      }
    } else if (q.state === 'carry') {
      const f = q.holding;
      if (!f || !f.alive) { if (f) { if (ctx.fighters && ctx.fighters.setCarriedMover) ctx.fighters.setCarriedMover(f, true); f.heldByTeacher = false; f.carriedBy = null; } q.holding = null; q.state = 'leave'; return; }
      const cx = q._roomX != null ? q._roomX : (q._roomX = pickRoom());
      // 先到教室门口外侧，再走进去
      if (!q._entered) {
        const d = stepToward(cx, -22.8, 4.9, dt);
        if (d < 0.25) q._entered = true;
      } else {
        const d = stepToward(cx, -27.6, 4.6, dt);
        if (d < 0.3) {
          // 到教室了：先把小朋友按在跟前，抡起戒尺打一顿（至少 5 倍普通攻击伤害），打完再走开
          q.state = 'punish';
          q.punishT = 0;
          q.punishHits = 0;
          q.punishDoneT = 0;
        }
      }
      if (f) {
        // 腋下夹着：贴在老师侧前方
        const fx = Math.sin(q.yaw);
        const fz = Math.cos(q.yaw);
        f.root.position.set(q.x + fx * 0.55 - fz * 0.55, q.y + 1.15, q.z + fz * 0.55 + fx * 0.55);
        f.root.rotation.y = q.yaw;
        f.vx = f.vz = f.vy = 0;
        f.airborne = false;
      }
    } else if (q.state === 'punish') {
      // 胖老师的教室惩罚：把小朋友拎到面前，连打 5 下（每下 = 普通拳头 ×1.25，合计 6.25 倍拳伤，稳稳超过“至少 5 倍”），打完放下离开
      const f = q.holding;
      const hits = Math.max(1, (cfg && cfg.teacherPunishHits) || 5);
      const hitDmg = Math.max(1, Math.round(((cfg && cfg.punchDamage) || 9) * ((cfg && cfg.teacherPunishMult) || 1.25)));
      const interval = (cfg && cfg.teacherPunishInterval) || 0.16;
      if (!f) {
        q._roomX = null;
        q._entered = false;
        q.state = 'leave';
      } else {
        q.punishT += dt;
        const fx = Math.sin(q.yaw);
        const fz = Math.cos(q.yaw);
        // 站在老师正前方，面向老师
        const kx = q.x + fx * 1.0;
        const kz = q.z + fz * 1.0;
        f.root.position.set(kx, floorTopAt(kx, kz), kz);
        f.root.rotation.y = q.yaw + Math.PI;
        f.vx = f.vz = f.vy = 0;
        f.airborne = false;

        while (f.alive && q.punishHits < hits && q.punishT >= 0.12 + q.punishHits * interval) {
          q.punishHits++;
          // 老师无敌，这一下无视“被夹着/刚被放下”的保护，直接结算伤害 + 受击特效 + 哭喊声
          const dir = new Engine.Vector3(fx * 0.7 + (Math.random() - 0.5) * 0.6, 0, fz * 0.7 + (Math.random() - 0.5) * 0.6);
          if (dir.lengthSq() > 1e-4) dir.normalize();
          if (ctx.fighters && typeof ctx.fighters.damageFighter === 'function') {
            ctx.fighters.damageFighter(f, hitDmg, {
              source: 'teacher',
              knockDir: dir,
              knockForce: 1.2,
              bypassGuard: true,
            });
          }
          if (ctx.audio) ctx.audio.play('thwack', { pos: f.root.position, vol: 0.95 });
        }

        if (!f.alive) {
          // 被打晕了：直接放下离开
          dropInside(q._roomX != null ? q._roomX : pickRoom());
          q._roomX = null;
          q._entered = false;
          q.state = 'leave';
        } else if (q.punishHits >= hits) {
          q.punishDoneT += dt;
          if (q.punishDoneT >= 0.28) {
            dropInside(q._roomX != null ? q._roomX : pickRoom());
            q._roomX = null;
            q._entered = false;
            q.punishDoneT = 0;
            q.state = 'leave';
          }
        }
      }
    } else if (q.state === 'leave') {
      const d = stepToward(EXIT.x, EXIT.z, 5.0, dt);
      if (d < 0.35 || q.t > 90) {
        q.active = false;
        q.state = 'idle';
        root.visible = false;
      }
    }

    // 推开挡路的小朋友（老师自己不可推动、不可伤害）
    const all = ctx.fighters ? ctx.fighters.getAll() : [];
    for (const f of all) {
      if (!f.alive || f === q.holding || f.carriedBy) continue;
      const p = f.root.position;
      const dx = p.x - q.x;
      const dz = p.z - q.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.01 && d < 0.95) {
        p.x += (dx / d) * (0.95 - d);
        p.z += (dz / d) * (0.95 - d);
      }
      }
    syncVisual(dt);
    void cfg;
  }

  // 联机：主持端快照 → 访客观众端回放
  function getNetState() {
    if (!q.active) return null;
    return { x: +q.x.toFixed(2), z: +q.z.toFixed(2), yaw: +q.yaw.toFixed(2), st: q.state, y: +q.y.toFixed(2) };
  }
  function applyNetState(st) {
    if (!st) {
      if (q.active) { q.active = false; q.state = 'idle'; root.visible = false; }
      return;
    }
    q.active = true;
    q.state = st.st || 'chase';
    q.x = st.x; q.z = st.z; q.y = typeof st.y === 'number' ? st.y : floorTopAt(st.x, st.z);
    q.yaw = st.yaw || 0;
    root.visible = true;
    root.position.set(q.x, q.y, q.z);
    root.rotation.y = q.yaw;
    // 简单动画
    q.stepT += 0.09;
    const parts = root.userData.parts;
    const sw = Math.sin(q.stepT);
    parts.legs[0].rotation.x = sw * 0.7;
    parts.legs[1].rotation.x = -sw * 0.7;
    parts.body.position.y = Math.abs(sw) * 0.1;
    if (q.state === 'chase') {
      parts.arms[0].rotation.x = -1.25 + sw * 0.18;
      parts.arms[1].rotation.x = -1.25 - sw * 0.18;
    } else if (q.state === 'punish') {
      parts.legs[0].rotation.x = 0;
      parts.legs[1].rotation.x = 0;
      parts.arms[0].rotation.x = -1.05 + sw * 0.15;
      parts.arms[1].rotation.x = -1.75 + sw * 1.25;
    } else {
      parts.arms[0].rotation.x = sw * 0.5;
      parts.arms[1].rotation.x = -sw * 0.5;
    }
  }

  return {
    onBellRung,
    update,
    reset,
    spawn,
    getNetState,
    applyNetState,
    isActive: () => q.active,
    getState: () => q.state,
    getPunishHits: () => q.punishHits,
    getHolding: () => (q.holding ? (q.holding.id || '?') : null),
    forceChase: () => { if (!q.active) spawn(); },
  };
}