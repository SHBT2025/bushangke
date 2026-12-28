// 飞碟转椅（UFO 旋转圆盘）：外围右键越按越快 → 上面的人被甩飞；上面的人按住右键抓紧就不会飞，但画面会跟着转晕。
import * as Engine from 'crayon/engine';
import { floorTopAt } from '../lib/platform/world.js';
import { t } from '../i18n.js';

export function createRotary(ctx) {
  const R = 2.05;
  const TOP_Y = 0.56;
  let root = null;
  let rotor = null;
  let cx = 0;
  let cz = 0;
  let cy = 0;
  let angle = 0;
  let omega = 0; // rad/s，正方向：θ 增大
  const spinSoundCd = { t: 0 };

  function bindFromWorld() {
    const manifest = ctx.world ? ctx.world.getManifest() : null;
    root = manifest && manifest.rotary ? manifest.rotary : null;
    rotor = root ? root.userData.rotor || root : null;
    if (root) {
      cx = root.position.x;
      cz = root.position.z;
      cy = floorTopAt(cx, cz);
    }
    angle = 0;
    omega = 0;
    if (rotor) rotor.rotation.y = 0;
  }

  function reset() {
    bindFromWorld();
    const all = ctx.fighters ? ctx.fighters.getAll() : [];
    for (const f of all) {
      f.onDisc = false;
      f.gripDisc = false;
      f.rotaryCd = 0;
    }
  }

  // 外围右键推一把：按得越快加速越大
  // 圆盘台面高度：站在盘面范围内的人由 stepFighter 把地面抬到盘面（走到边缘自动踏上去，不嵌进去）
  function supportHeightAt(x, z, f) {
    if (!root) return null;
    if (f && (f.carriedBy || f.heldByTeacher || f.onSlide)) return null;
    const dx = x - cx;
    const dz = z - cz;
    const dist = Math.hypot(dx, dz);
    if (dist > R - 0.08) return null;
    // 高速旋转时盘面不是“电梯”：被撞开后的冷却期内不能从侧面走进高速转盘
    if (f && !f.onDisc && Math.abs(omega) > 2.7 && f.rotaryCd > 0) return null;
    return cy + TOP_Y;
  }

  function tryKick(fighter) {
    if (!root || !fighter || !fighter.alive) return false;
    const p = fighter.root.position;
    const dist = Math.hypot(p.x - cx, p.z - cz);
    if (dist < R - 0.2 || dist > R + 1.9 || fighter.onDisc) return false;
    omega = Math.max(-7.2, Math.min(7.2, omega + 1.85));
    if (ctx.audio) ctx.audio.play('spin', { pos: root.position, vol: 0.8 });
    if (ctx.effects) ctx.effects.puffDust(root.position, 0.9, 2);
    return true;
  }

  function fling(f, hard) {
    const p = f.root.position;
    const dx = p.x - cx;
    const dz = p.z - cz;
    const d = Math.hypot(dx, dz) || 0.01;
    // 切向速度方向（正 omega）：(z*ω, -x*ω) 相对圆心
    const vtx = dz * omega;
    const vtz = -dx * omega;
    const spd = Math.hypot(vtx, vtz);
    const nx = vtx / (spd || 1);
    const nz = vtz / (spd || 1);
    const rx = dx / d;
    const rz = dz / d;
    const out = Math.min(13.5, spd * 0.9 + 2.2);
    f.vx = nx * out + rx * 3.2;
    f.vz = nz * out + rz * 3.2;
    f.vy = 5.6;
    f.airborne = true;
    f.onDisc = false;
    f.gripDisc = false;
    f.rotaryCd = 0.9;
    if (f.action === 'none') f.action = 'none';
    const dir = new Engine.Vector3(nx, 0, nz);
    if (ctx.fighters && typeof ctx.fighters.damageFighter === 'function') {
      ctx.fighters.damageFighter(f, ctx.config.combat.rotaryFlingDamage, {
        source: 'rotary',
        knockDir: dir,
        knockForce: 0, // 速度已经手动给足，不再叠加
      });
    }
    if (ctx.audio) ctx.audio.play('swing', { pos: p, vol: 0.95 });
    if (ctx.effects) ctx.effects.puffDust(p, 1.3, 4);
    if (f.isPlayer && ctx.hud) ctx.hud.showToast(t('toast.rotaryFly'), 1.8);
    void hard;
  }

  function update(dt, allFighters) {
    if (!root) return;
    if (spinSoundCd.t > 0) spinSoundCd.t -= dt;
    // 摩擦很慢才停（真实世界的感觉）
    if (Math.abs(omega) > 0.001) {
      omega *= Math.exp(-0.42 * dt);
      if (Math.abs(omega) < 0.025) omega = 0;
    }
    angle += omega * dt;
    if (rotor) rotor.rotation.y = angle;

    if (!allFighters) return;
    for (const f of allFighters) {
      if (f.rotaryCd > 0) f.rotaryCd = Math.max(0, f.rotaryCd - dt);
      if (!f.alive) { f.onDisc = false; f.gripDisc = false; continue; }
      if (f.grabbedBy || f.carriedBy || f.heldByTeacher || f.onSlide) { f.onDisc = false; f.gripDisc = false; continue; }
      const p = f.root.position;
      const dx = p.x - cx;
      const dz = p.z - cz;
      const dist = Math.hypot(dx, dz);
      const topY = cy + TOP_Y;
      const nearTop = Math.abs(p.y - topY) < 0.45 || Math.abs(p.y - cy) < 0.45;

      if (f.onDisc) {
        if (dist > R - 0.02 || !nearTop || f.airborne) {
          f.onDisc = false;
          f.gripDisc = false;
          continue;
        }
        if (f.gripDisc) {
          // 死死抓住扶手：跟着转盘一起转，不飞，但镜头会转晕
          const a = Math.atan2(dx, dz) + omega * dt;
          const rr = Math.min(1.5, dist);
          p.x = cx + Math.sin(a) * rr;
          p.z = cz + Math.cos(a) * rr;
          p.y = topY;
          f.facing += omega * dt;
          f.vx = 0;
          f.vz = 0;
          f.vy = 0;
          f.airborne = false;
        } else if (Math.abs(omega) > 2.15) {
          fling(f, true);
        } else {
          // 转得慢：站在台面上跟着慢慢转，可以正常走下来
          const a = Math.atan2(dx, dz) + omega * dt;
          p.x = cx + Math.sin(a) * dist;
          p.z = cz + Math.cos(a) * dist;
          p.y = topY;
          f.facing += omega * dt;
        }
      } else {
        const grounded = !f.airborne && !f.carriedBy && !f.heldByTeacher && !f.onSlide;
        const rimBand = dist > R - 0.38 && dist < R + 0.55;
        if (grounded && f.rotaryCd <= 0 && Math.abs(omega) > 2.7 && rimBand) {
          // 走路撞上高速旋转的转椅侧面：被弹飞 + 一点点伤害
          f.rotaryCd = 0.95;
          const nx = dx / (dist || 1);
          const nz = dz / (dist || 1);
          const sign = omega >= 0 ? 1 : -1;
          const tangX = nz * sign;
          const tangZ = -nx * sign;
          f.vx = nx * 5.5 + tangX * 4.5;
          f.vz = nz * 5.5 + tangZ * 4.5;
          f.vy = 3.4;
          f.airborne = true;
          if (ctx.fighters && typeof ctx.fighters.damageFighter === 'function') {
            ctx.fighters.damageFighter(f, ctx.config.combat.rotaryBumpDamage, {
              source: 'rotary',
              knockDir: new Engine.Vector3(nx, 0, nz),
              knockForce: 0,
            });
          }
          if (ctx.audio) ctx.audio.play('thwack', { pos: p, vol: 0.8 });
        } else if (grounded && Math.abs(omega) > 2.7 && f.rotaryCd > 0 && dist < R + 0.08) {
          // 被弹开后的冷却里，高速转盘侧壁是实体：不许穿进盘里
          const nx = dx / (dist || 1);
          const nz = dz / (dist || 1);
          p.x = cx + nx * (R + 0.08);
          p.z = cz + nz * (R + 0.08);
        } else if (grounded && f.rotaryCd <= 0 && nearTop && dist < R - 0.08) {
          // 走到圆盘边缘自动踏上盘面
          f.onDisc = true;
          f.gripDisc = false;
          p.y = topY;
        }
      }
    }
    if (Math.abs(omega) > 4.5 && spinSoundCd.t <= 0 && ctx.audio) {
      spinSoundCd.t = 0.6;
      ctx.audio.play('spin', { pos: root.position, vol: 0.5 });
    }
  }

  function applyNetState(ro) {
    if (typeof ro === 'number' && Number.isFinite(ro)) omega = ro;
  }

  return {
    bindFromWorld,
    reset,
    tryKick,
    update,
    supportHeightAt,
    applyNetState,
    getOmega: () => omega,
    getAngle: () => angle,
    getPos: () => ({ x: cx, y: cy, z: cz, r: R }),
  };
}