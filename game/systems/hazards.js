// Interactive playground hazards: Rusted Swing Set, Twin Timber Seesaws, Steel Slides (含滑梯炮弹),
// plus 右键 interacting with swings / seesaws / bell.
import * as Engine from 'crayon/engine';
import { t } from '../i18n.js';

export function createHazards(ctx) {
  const swings = [];
  const seesaws = [];
  const slides = [];

  const tmpLocal = new Engine.Vector3();
  const tmpWorld = new Engine.Vector3();
  const tmpVel = new Engine.Vector3();

  // Register hazards from world manifest once built
  function bindFromWorld() {
    swings.length = 0;
    seesaws.length = 0;
    slides.length = 0;
    const manifest = ctx.world ? ctx.world.getManifest() : null;
    if (!manifest) return;

    for (const root of manifest.swings || []) {
      swings.push({
        root,
        ambientTimer: 0.4,
        cooldowns: new Map(), // fighter -> time
      });
    }
    for (const root of manifest.seesaws || []) {
      seesaws.push({
        root,
        retriggerCooldown: 0,
      });
    }
    for (const root of manifest.slides || []) {
      slides.push({
        root,
        riders: new Map(), // fighter -> { mode: 'climb'|'slide', progress, laneX }
        cooldowns: new Map(),
      });
    }
  }

  function reset() {
    bindFromWorld();
    for (const sw of swings) {
      sw.root.userData.interactions?.reset?.();
      sw.cooldowns.clear();
      // Give the middle & outer seats a gentle initial breeze sway so the yard feels alive
      sw.root.userData.interactions?.pump?.(0, 0.75);
      sw.root.userData.interactions?.pump?.(1, -1.1);
      sw.root.userData.interactions?.pump?.(2, 0.6);
    }
    for (const ss of seesaws) {
      ss.root.userData.motion?.reset?.();
      ss.retriggerCooldown = 0;
    }
    for (const sl of slides) {
      sl.riders.clear();
      sl.cooldowns.clear();
    }
  }

  // Called when a thrown rock, melee swing, or headbutt hits near a hazard
  function applyImpact(worldPos, dir, force = 6, attacker = null) {
    // 中间的大铜铃铛：挥拳、椅子或飞来的石头够得着就把它撞得叮当作响
    if (ctx.world && typeof ctx.world.hitBellAt === 'function' && ctx.world.hitBellAt(worldPos, force)) {
      return true;
    }

    // Pump nearest swing seat if impact is within range
    for (const sw of swings) {
      const api = sw.root.userData.interactions;
      if (!api || !api.getSeatState) continue;
      for (let i = 0; i < 3; i++) {
        const st = api.getSeatState(i);
        if (!st) continue;
        if (st.center.distanceTo(worldPos) < 2.2) {
          tmpVel.copy(dir).normalize().multiplyScalar(force * 2.2);
          api.hit?.(i, tmpVel);
          if (ctx.audio) ctx.audio.play('swing', { pos: st.center, vol: 0.75 });
          return true;
        }
      }
    }

    // Slam seesaw if struck on its raised end
    for (const ss of seesaws) {
      if (ss.retriggerCooldown > 0) continue;
      const root = ss.root;
      const motion = root.userData.motion;
      const api = root.userData.interactions;
      if (!motion || !api || motion.moving) continue;
      root.updateWorldMatrix(true, false);
      tmpLocal.copy(worldPos);
      root.worldToLocal(tmpLocal);
      if (Math.abs(tmpLocal.z) < 1.3 && Math.abs(tmpLocal.x) <= 3.7) {
        const raisedSign = motion.raisedEnd === 'east' ? 1 : -1;
        if (tmpLocal.x * raisedSign >= (motion.endZone || 1.8) * 0.75) {
          triggerSeesaw(ss, 'slam', tmpLocal.x, attacker);
          return true;
        }
      }
    }
    return false;
  }

  function triggerSeesaw(ss, mode, localX, triggerFighter) {
    const root = ss.root;
    const motion = root.userData.motion;
    const api = root.userData.interactions;
    if (!motion || !api || motion.moving) return false;

    const allFighters = ctx.fighters ? ctx.fighters.getAll() : [];
    const lowSign = motion.raisedEnd === 'east' ? -1 : 1;
    const riders = [];

    root.updateWorldMatrix(true, false);
    for (const f of allFighters) {
      if (!f.alive || f === triggerFighter || f.carriedBy) continue;
      tmpLocal.copy(f.root.position);
      root.worldToLocal(tmpLocal);
      if (Math.abs(tmpLocal.z) <= 1.05 && tmpLocal.x * lowSign >= (motion.endZone || 1.8) * 0.72 && Math.abs(tmpLocal.x) <= 3.8 && Math.abs(tmpLocal.y) < 1.9) {
        riders.push({ body: f, x: Math.max(-3.4, Math.min(3.4, tmpLocal.x)), z: Math.max(-0.4, Math.min(0.4, tmpLocal.z)) });
      }
    }

    const ok = (mode === 'slam' ? api.slam : api.step)({
      x: Math.max(-3.4, Math.min(3.4, localX)),
      riders,
      onLaunch(evt) {
        const victim = evt.body;
        if (!victim || !victim.alive) return;
        victim.vy = Math.max(10.5, evt.velocity.y * 1.15);
        victim.vx += evt.velocity.x * 3.4;
        victim.vz += evt.velocity.z * 3.4;
        victim.airborne = true;
        victim.launchedByHazard = true;
        if (ctx.fighters) {
          // 跷跷板把人弹起来：飞得很高，但几乎不疼
          ctx.fighters.damageFighter(victim, ctx.config.combat.seesawDamage, {
            attacker: triggerFighter,
            source: 'seesaw',
            knockDir: evt.velocity,
            knockForce: 0,
            soft: true,
          });
        }
        if (ctx.audio) ctx.audio.play('seesaw', { pos: victim.root.position, vol: 0.95 });
        if (ctx.effects) ctx.effects.puffDust(victim.root.position, 1.35, 5);
        if (ctx.hud) ctx.hud.showToast(t('toast.seesaw'), 1.6);
      },
    });

    if (ok) {
      ss.retriggerCooldown = 0.55;
      if (ctx.audio) ctx.audio.play('seesaw', { pos: root.position, vol: 0.55 });
    }
    return ok;
  }

  // ---- 右键抓器械：秋千 / 跷跷板 / 铜铃 ----
  // 返回 { type:'swing', sw, seat } 时由 fighters 记录按住状态；其余为一次性的即时动作。
  function tryInteractMachine(fighter) {
    const p = fighter.root.position;
    // 1) 跷跷板：站在翘起的那一头按住右键 → 压下去；站在另一头（现在翘起来的那头）再按 → 弹起来
    for (const ss of seesaws) {
      if (ss.retriggerCooldown > 0) continue;
      const root = ss.root;
      const motion = root.userData.motion;
      const api = root.userData.interactions;
      if (!motion || !api || motion.moving) continue;
      root.updateWorldMatrix(true, false);
      tmpLocal.copy(p);
      root.worldToLocal(tmpLocal);
      if (Math.abs(tmpLocal.z) <= 1.35 && Math.abs(tmpLocal.x) <= 3.75 && Math.abs(tmpLocal.y) < 1.8) {
        const raisedSign = motion.raisedEnd === 'east' ? 1 : -1;
        const endX = (motion.endZone || 1.8) * 0.8;
        if (tmpLocal.x * raisedSign >= endX) {
          if (triggerSeesaw(ss, 'slam', tmpLocal.x, fighter)) {
            if (ctx.audio) ctx.audio.play('pickup', { pos: p, vol: 0.5 });
            return { type: 'seesaw' };
          }
        } else if (Math.abs(tmpLocal.x) >= (motion.endZone || 1.8) * 0.55) {
          // 站在低的一头：按一下把跷跷板弹起来（另一头的人会被弹高）
          if (triggerSeesaw(ss, 'step', tmpLocal.x, fighter)) {
            if (ctx.audio) ctx.audio.play('pickup', { pos: p, vol: 0.5 });
            return { type: 'seesaw' };
          }
        }
      }
    }
    // 2) 秋千：靠近任意一个座位 → 按住右键抓住；人往后退把秋千拖起来，松手秋千就冲出去撞人
    for (const sw of swings) {
      const api = sw.root.userData.interactions;
      if (!api || !api.getSeatState) continue;
      let best = -1;
      let bd = 1.75;
      for (let i = 0; i < 3; i++) {
        const st = api.getSeatState(i);
        if (!st) continue;
        const d = Math.hypot(p.x - st.center.x, p.z - st.center.z);
        const dy = Math.abs(p.y + 0.9 - st.center.y);
        if (d < bd && dy < 2.2) { bd = d; best = i; }
      }
      if (best >= 0) {
        sw.root.updateWorldMatrix(true, false);
        // 座位静止时的中心（秋千架正下方一排，x 方向 3 个座位，间距 2.43）
        tmpWorld.set((best - 1) * 2.43, 0, 0).applyMatrix4(sw.root.matrixWorld);
        const restX = tmpWorld.x;
        const restZ = tmpWorld.z;
        const axis = new Engine.Vector3(0, 0, 1).transformDirection(sw.root.matrixWorld);
        const dx = p.x - restX;
        const dz = p.z - restZ;
        const d = Math.hypot(dx, dz);
        let hx = d > 0.15 ? dx / d : Math.sin(fighter.facing);
        let hz = d > 0.15 ? dz / d : Math.cos(fighter.facing);
        // 让拖动方向与秋千摆动平面（局部 +Z / -Z）对齐
        const sign = (hx * axis.x + hz * axis.z) >= 0 ? 1 : -1;
        hx = axis.x * sign;
        hz = axis.z * sign;
        const baseOffset = Math.max(0.3, dx * hx + dz * hz);
        if (ctx.audio) ctx.audio.play('swing', { pos: p, vol: 0.55 });
        return { type: 'swing', sw, seat: best, sign, restX, restZ, hx, hz, baseOffset, pull: 0, creakT: 0 };
      }
    }
    // 3) 铜铃：站在铃铛台边右键拉一下铃绳 → 叮！
    if (ctx.world && typeof ctx.world.pullBell === 'function') {
      const bp = ctx.world.bellPos;
      if (bp && Math.hypot(p.x - bp.x, p.z - bp.z) < 1.9) {
        if (ctx.world.pullBell()) {
          if (ctx.audio) ctx.audio.play('pickup', { pos: p, vol: 0.4 });
          return { type: 'bell' };
        }
      }
    }
    return null;
  }

  // 按住右键抓秋千时每帧调用：玩家往后退 → 把秋千往后拖起来；松手 → 秋千朝反方向冲出去撞人
  function driveHeldMachine(hm, fighter, dt, release) {
    if (!hm || hm.type !== 'swing') return;
    const api = hm.sw && hm.sw.root.userData.interactions;
    if (!api) return;
    const st = api.getSeatState ? api.getSeatState(hm.seat) : null;
    if (!st) return;
    if (release) {
      const pullUsed = hm.pull || 0;
      const curAngle = st.angle || 0;
      const dirSign = Math.sign(curAngle) || hm.sign || 1;
      const launch = pullUsed > 0.12 ? 3.15 + 0.35 * Math.min(1, pullUsed / 3.0) : 1.0;
      if (api.setAngle) {
        api.setAngle(hm.seat, curAngle, -dirSign * launch);
      } else {
        tmpVel.set(-hm.hx, 0, -hm.hz).multiplyScalar(14.5);
        api.hit?.(hm.seat, tmpVel);
      }
      // 松手的人自己短时间内不会被刚放开的秋千打到
      if (hm.sw && hm.sw.cooldowns) hm.sw.cooldowns.set(fighter, 0.9);
      if (ctx.audio) ctx.audio.play('swing', { pos: st.center, vol: 0.95 });
      if (ctx.effects) ctx.effects.puffDust(st.center, 1.0, 3);
      return;
    }
    // 玩家相对秋千静止位置的偏移（沿拖动方向）：越往后退，拖得越高
    const p = fighter.root.position;
    const off = (p.x - hm.restX) * hm.hx + (p.z - hm.restZ) * hm.hz;
    const pull = Math.max(0, Math.min(3.0, off - hm.baseOffset));
    hm.pull = pull;
    const targetAngle = hm.sign * (pull / 3.29); // 摆长 ≈ 3.29
    const cur = st.angle || 0;
    const next = cur + (targetAngle - cur) * Math.min(1, (dt || 0.016) * 18);
    if (api.setAngle) api.setAngle(hm.seat, next, 0);
    hm.creakT = (hm.creakT || 0) - (dt || 0);
    if (pull > 0.4 && hm.creakT <= 0) {
      hm.creakT = 0.5;
      if (ctx.audio) ctx.audio.play('swing', { pos: st.center, vol: 0.22 });
    }
  }

  function updateSwings(dt, allFighters) {
    for (const sw of swings) {
      const root = sw.root;
      root.userData.tick?.(dt);
      const api = sw.root.userData.interactions;
      if (!api || !api.getSeatState) continue;

      // Gentle ambient breeze keeps swings visibly swaying even when empty
      sw.ambientTimer -= dt;
      if (sw.ambientTimer <= 0) {
        sw.ambientTimer = 2.6 + Math.random() * 2.2;
        const idx = Math.floor(Math.random() * 3);
        const st = api.getSeatState(idx);
        if (st && st.velocity.lengthSq() < 0.8) {
          api.pump?.(idx, (Math.random() < 0.5 ? -1 : 1) * 0.95);
        }
      }

      // Tick hit cooldowns
      for (const [f, t2] of sw.cooldowns) {
        if (t2 - dt <= 0) sw.cooldowns.delete(f);
        else sw.cooldowns.set(f, t2 - dt);
      }

      // Check each of the 3 seats against fighters
      for (let i = 0; i < 3; i++) {
        const st = api.getSeatState(i);
        if (!st) continue;
        const speed = st.velocity.length();

        for (const f of allFighters) {
          if (!f.alive || sw.cooldowns.has(f) || f.carriedBy) continue;
          // 正抓着这个座位拖秋千的人不会被自己手里的秋千打到
          if (f.holdingMachine && f.holdingMachine.type === 'swing' && f.holdingMachine.sw === sw && f.holdingMachine.seat === i) continue;
          const fx = f.root.position.x;
          const fy = f.root.position.y + 0.95;
          const fz = f.root.position.z;
          const dx = fx - st.center.x;
          const dy = fy - st.center.y;
          const dz = fz - st.center.z;
          const dist = Math.hypot(dx, dy * 0.8, dz);
          if (dist > 1.15) continue;

          if (st.dangerous || speed > 2.2) {
            // Heavy swinging seat wallops the fighter!
            sw.cooldowns.set(f, 0.85);
            tmpVel.copy(st.velocity).normalize();
            if (ctx.fighters) {
              ctx.fighters.damageFighter(f, ctx.config.combat.hazardDamage, {
                attacker: null,
                source: 'swing',
                knockDir: tmpVel,
                knockForce: Math.min(13, 6.5 + speed * 1.1),
              });
            }
            if (ctx.audio) ctx.audio.play('swing', { pos: st.center, vol: 0.95 });
            if (ctx.effects) ctx.effects.puffDust(st.center, 1.2, 4);
            if (f.isPlayer && ctx.hud) ctx.hud.showToast(t('toast.swingHit'), 1.6);
          } else if (f.speed > 1.2) {
            // Running into a slow swing pumps it into a dangerous arc!
            sw.cooldowns.set(f, 0.45);
            tmpVel.set(Math.sin(f.facing), 0, Math.cos(f.facing)).multiplyScalar(9.5);
            api.hit?.(i, tmpVel);
            if (ctx.audio) ctx.audio.play('swing', { pos: st.center, vol: 0.65 });
          }
        }
      }
    }
  }

  function updateSeesaws(dt, allFighters) {
    for (const ss of seesaws) {
      ss.root.userData.tick?.(dt);
      if (ss.retriggerCooldown > 0) ss.retriggerCooldown -= dt;
      const motion = ss.root.userData.motion;
      if (!motion || motion.moving || ss.retriggerCooldown > 0) continue;

      const raisedSign = motion.raisedEnd === 'east' ? 1 : -1;
      ss.root.updateWorldMatrix(true, false);

      for (const f of allFighters) {
        if (!f.alive || f.airborne || f.carriedBy) continue;
        // 右键抓住跷跷板的人交给 tryInteractMachine 处理，不自动踩踏
        if (f.holdingMachine && f.holdingMachine.type === 'seesaw') continue;
        tmpLocal.copy(f.root.position);
        ss.root.worldToLocal(tmpLocal);
        if (Math.abs(tmpLocal.z) <= 0.88 && tmpLocal.x * raisedSign >= (motion.endZone || 1.8) * 0.85 && Math.abs(tmpLocal.x) <= 3.6) {
          // 翻滚闪避只用于躲避，不算“重击”——不会借跷跷板把别人弹飞
          const isSlam = f.action === 'attack' || f.action === 'headbutt';
          triggerSeesaw(ss, isSlam ? 'slam' : 'step', tmpLocal.x, f);
          break;
        }
      }
    }
  }

  // 滑梯实体碰撞（不能从滑梯/楼梯里穿过去）
  function pushOutOfSlide(root, slScale, f) {
    const p = f.root.position;
    root.updateWorldMatrix(true, false);
    tmpLocal.copy(p);
    root.worldToLocal(tmpLocal);
    if (tmpLocal.y > 3.2 * slScale || tmpLocal.y < -1.5) return;
    const slideEnd = root.userData.__slideEndZ || 3.4;
    // 滑道箱体 + 梯子塔架箱体
    const boxes = [
      { x0: -0.98, x1: 0.98, z0: -1.55, z1: slideEnd + 0.35 },
      { x0: -0.82, x1: 0.82, z0: -3.55, z1: -1.35 },
    ];
    for (const b of boxes) {
      if (tmpLocal.x > b.x0 && tmpLocal.x < b.x1 && tmpLocal.z > b.z0 && tmpLocal.z < b.z1) {
        const dl = tmpLocal.x - b.x0;
        const dr = b.x1 - tmpLocal.x;
        const df = tmpLocal.z - b.z0;
        const db = b.z1 - tmpLocal.z;
        const m = Math.min(dl, dr, df, db);
        let ox = 0;
        let oz = 0;
        if (m === dl) ox = -(dl + 0.02);
        else if (m === dr) ox = dr + 0.02;
        else if (m === df) oz = -(df + 0.02);
        else oz = db + 0.02;
        tmpWorld.set(ox, 0, oz).applyQuaternion(root.quaternion);
        p.x += tmpWorld.x;
        p.z += tmpWorld.z;
        tmpLocal.x += ox;
        tmpLocal.z += oz;
        break;
      }
    }
  }

  function updateSlides(dt, allFighters) {
    const C = ctx.config.combat;
    for (const sl of slides) {
      const root = sl.root;
      const motion = root.userData.motion;
      const api = root.userData.interactions;
      if (!motion || !api) continue;

      for (const [f, t2] of sl.cooldowns) {
        if (t2 - dt <= 0) sl.cooldowns.delete(f);
        else sl.cooldowns.set(f, t2 - dt);
      }

      root.updateWorldMatrix(true, false);
      const slScale = root.scale.x || 1;   // 大滑梯是整体放大的，位移/速度/判定都要跟着放大
      if (!root.userData.__slideEndZ) {
        const endSample = motion.slide.sample(1, 0);
        root.userData.__slideEndZ = endSample.position.z;
      }

      // 1) 没在滑梯上的小朋友：实体碰撞不能穿透；走到梯子入口自动爬上去
      for (const f of allFighters) {
        if (!f.alive || sl.riders.has(f) || f.onSlide || f.carriedBy) continue;
        if (!f.airborne) pushOutOfSlide(root, slScale, f);
        if (sl.cooldowns.has(f)) continue;
        tmpLocal.copy(f.root.position);
        root.worldToLocal(tmpLocal);
        const approach = api.climb.approach;
        const dist = Math.hypot(tmpLocal.x - approach.x, tmpLocal.z - approach.z);
        if (dist < 1.45 && Math.abs(tmpLocal.y) < 1.25 && f.speed > 0.05) {
          // 走过去就自动上梯子滑下来（不用按任何键、不限朝向）
          sl.riders.set(f, { mode: 'climb', progress: 0, laneX: Math.max(-0.32, Math.min(0.32, tmpLocal.x * 0.5)) });
          f.onSlide = true;
          f.onDisc = false;
          if (ctx.audio) ctx.audio.play('pickup', { pos: f.root.position, vol: 0.45 });
        }
      }

      // 2) Advance climbing & sliding fighters along the delivered local-space sample curves
      for (const [f, st] of sl.riders) {
        if (!f.alive) {
          f.onSlide = false;
          if (f.action === 'slideball') { f.action = 'none'; f.actionTime = 0; }
          sl.riders.delete(f);
          continue;
        }
        if (st.mode === 'climb') {
          st.progress += dt * (f.legsLeft === 1 ? 0.68 : 1.0) / (0.55 + 0.45 * slScale);
          const sample = motion.climb.sample(Math.min(1, st.progress));
          tmpWorld.copy(sample.position).applyMatrix4(root.matrixWorld);
          f.root.position.copy(tmpWorld);
          f.facing = root.rotation.y;
          f.root.rotation.y = f.facing;
          f.vx = 0;
          f.vz = 0;
          f.vy = 0;
          f.airborne = false;
          if (st.progress >= 1) {
            st.mode = 'slide';
            st.progress = 0;
            // 变成球滚下去！
            f.action = 'slideball';
            f.actionTime = 0;
            f.actionDuration = 999;
            f.slideCannonT = 0;
            if (ctx.audio) ctx.audio.play('slide', { pos: tmpWorld, vol: 0.9 });
          }
        } else {
          const sample = motion.slide.sample(st.progress, st.laneX);
          // 滑梯提速：像炮弹一样冲下去
          const stepDist = sample.speed * 2.1 * (0.82 + 0.18 * slScale) * dt;
          st.progress += stepDist / Math.max(0.5, motion.slide.length);
          const next = motion.slide.sample(Math.min(1, st.progress), st.laneX);
          tmpWorld.copy(next.position).applyMatrix4(root.matrixWorld);
          f.root.position.copy(tmpWorld);
          f.facing = root.rotation.y;
          f.root.rotation.y = f.facing;
          f.action = 'slideball';
          f.actionDuration = 999;
          f.slideCannonT = 0;

          // 高速度“保龄球”自己：撞到挡在滑道/出口前的小朋友 = 石头砸过去一样的伤害
          const bowlR = 1.35 * Math.min(1.4, slScale);
          for (const other of allFighters) {
            if (!other.alive || other === f || other.carriedBy || sl.cooldowns.has(other)) continue;
            const d = other.root.position.distanceTo(tmpWorld);
            if (d < bowlR) {
              sl.cooldowns.set(other, 0.9);
              tmpVel.set(Math.sin(root.rotation.y), 0.35, Math.cos(root.rotation.y)).normalize();
              if (ctx.fighters) {
                ctx.fighters.damageFighter(other, C.slideCannonDamage, {
                  attacker: f,
                  source: 'slide',
                  knockDir: tmpVel,
                  knockForce: 11.5,
                });
              }
              if (ctx.audio) ctx.audio.play('boom', { pos: other.root.position, vol: 0.95 });
              if (ctx.effects) ctx.effects.puffDust(other.root.position, 1.3, 5);
              if (f.isPlayer && ctx.hud) ctx.hud.showToast(t('toast.slideBowling'), 1.4);
            }
          }

          if (st.progress >= 1) {
            // 冲出滑梯口：变成一颗高速炮弹球
            const exitV = next.velocity.clone().applyQuaternion(root.quaternion);
            f.vx = exitV.x * 1.55 * slScale;
            f.vz = exitV.z * 1.55 * slScale;
            f.vy = 3.2;
            f.airborne = true;
            f.onSlide = false;
            f.slideCannonT = 1.05;
            sl.riders.delete(f);
            sl.cooldowns.set(f, 0.9);
            if (ctx.effects) ctx.effects.puffDust(tmpWorld, 1.35 * Math.min(1.45, slScale), 6);
            if (ctx.audio) ctx.audio.play('boom', { pos: tmpWorld, vol: 0.6 });
          }
        }
      }

      // 3) 冲出去的炮弹球：在空中/滚动期间撞到人也有石头一样的伤害
      for (const f of allFighters) {
        if (!(f.slideCannonT > 0)) continue;
        const p = f.root.position;
        for (const other of allFighters) {
          if (!other.alive || other === f || other.carriedBy || f.cannonHitSet?.has(other)) continue;
          const dx = other.root.position.x - p.x;
          const dz = other.root.position.z - p.z;
          const dy = Math.abs((other.root.position.y + 0.8) - (p.y + 0.7));
          if (Math.hypot(dx, dz) < 1.15 && dy < 1.6) {
            if (!f.cannonHitSet) f.cannonHitSet = new Set();
            f.cannonHitSet.add(other);
            tmpVel.set(f.vx, 0.3, f.vz);
            if (tmpVel.lengthSq() < 0.01) tmpVel.set(Math.sin(f.facing), 0.3, Math.cos(f.facing));
            tmpVel.normalize();
            if (ctx.fighters) {
              ctx.fighters.damageFighter(other, C.slideCannonDamage, {
                attacker: f,
                source: 'slide',
                knockDir: tmpVel,
                knockForce: 10.5,
              });
            }
            if (ctx.audio) ctx.audio.play('boom', { pos: other.root.position, vol: 0.95 });
            if (ctx.effects) ctx.effects.puffDust(other.root.position, 1.4, 5);
            if (f.isPlayer && ctx.hud) ctx.hud.showToast(t('toast.slideBowling'), 1.4);
          }
        }
        if (f.slideCannonT <= 0.02) f.cannonHitSet = null;
      }
    }
  }

  function update(dt) {
    if (ctx.state.phase !== 'playing') {
      // Still gently sway swings on title screen!
      for (const sw of swings) sw.root.userData.tick?.(dt);
      for (const ss of seesaws) ss.root.userData.tick?.(dt);
      return;
    }
    const allFighters = ctx.fighters ? ctx.fighters.getAll() : [];
    updateSwings(dt, allFighters);
    updateSeesaws(dt, allFighters);
    updateSlides(dt, allFighters);
  }

  return {
    bindFromWorld,
    applyImpact,
    tryInteractMachine,
    driveHeldMachine,
    triggerSeesaw,
    reset,
    update,
    // 调试/自动化测试：读取中间那个秋千座位的摆角与速度
    getSwingDebug() {
      const sw = swings[0];
      const api = sw && sw.root.userData.interactions;
      const st = api && api.getSeatState ? api.getSeatState(1) : null;
      return st ? { angle: +st.angle.toFixed(2), speed: +st.velocity.length().toFixed(2), dangerous: !!st.dangerous } : null;
    },
  };
}