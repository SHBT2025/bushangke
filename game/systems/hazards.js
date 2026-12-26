// Interactive playground hazards: Rusted Swing Set, Twin Timber Seesaws, and Steel Slide.
// Uses the delivered assets' own motion and interaction hooks for exact visual/physics sync.
import * as Engine from 'crayon/engine';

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
      if (!f.alive || f === triggerFighter) continue;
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
        victim.vy = Math.max(9.5, evt.velocity.y * 1.05);
        victim.vx += evt.velocity.x * 3.4;
        victim.vz += evt.velocity.z * 3.4;
        victim.airborne = true;
        victim.launchedByHazard = true;
        if (ctx.fighters) {
          ctx.fighters.damageFighter(victim, ctx.config.combat.hazardDamage * 0.85, {
            attacker: triggerFighter,
            source: 'seesaw',
            knockDir: evt.velocity,
            knockForce: 6.5,
          });
        }
        if (ctx.audio) ctx.audio.play('seesaw', { pos: victim.root.position, vol: 0.95 });
        if (ctx.effects) ctx.effects.puffDust(victim.root.position, 1.35, 5);
        if (triggerFighter && triggerFighter.isPlayer) {
          ctx.state.hazardHits = (ctx.state.hazardHits || 0) + 1;
          if (ctx.hud) ctx.hud.showToast('Seesaw Catapult!', 1.8);
        }
      },
    });

    if (ok) {
      ss.retriggerCooldown = 0.55;
      if (ctx.audio) ctx.audio.play('seesaw', { pos: root.position, vol: 0.55 });
    }
    return ok;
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
      for (const [f, t] of sw.cooldowns) {
        if (t - dt <= 0) sw.cooldowns.delete(f);
        else sw.cooldowns.set(f, t - dt);
      }

      // Check each of the 3 seats against fighters
      for (let i = 0; i < 3; i++) {
        const st = api.getSeatState(i);
        if (!st) continue;
        const speed = st.velocity.length();

        for (const f of allFighters) {
          if (!f.alive || sw.cooldowns.has(f)) continue;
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
            if (f.isPlayer && ctx.hud) ctx.hud.showToast('Smacked by the Rusted Swings!', 1.8);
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
        if (!f.alive || f.airborne) continue;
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

  function updateSlides(dt, allFighters) {
    for (const sl of slides) {
      const root = sl.root;
      const motion = root.userData.motion;
      const api = root.userData.interactions;
      if (!motion || !api) continue;

      for (const [f, t] of sl.cooldowns) {
        if (t - dt <= 0) sl.cooldowns.delete(f);
        else sl.cooldowns.set(f, t - dt);
      }

      root.updateWorldMatrix(true, false);
      const slScale = root.scale.x || 1;   // 大滑梯是整体放大的，位移/速度/判定都要跟着放大

      // Check for fighters entering the rear ladder approach to climb & slide
      for (const f of allFighters) {
        if (!f.alive || sl.riders.has(f) || sl.cooldowns.has(f) || f.onSlide) continue;
        tmpLocal.copy(f.root.position);
        root.worldToLocal(tmpLocal);
        const approach = api.climb.approach;
        const dist = Math.hypot(tmpLocal.x - approach.x, tmpLocal.z - approach.z);
        if (dist < 1.15 && Math.abs(tmpLocal.y) < 1.0 && f.speed > 1.2) {
          // Only enter if moving roughly toward the ladder (+Z local)
          tmpVel.set(Math.sin(f.facing), 0, Math.cos(f.facing));
          const fwdLocal = tmpVel.clone().applyQuaternion(root.quaternion.clone().invert());
          if (fwdLocal.z > 0.25) {
            sl.riders.set(f, { mode: 'climb', progress: 0, laneX: Math.max(-0.32, Math.min(0.32, tmpLocal.x * 0.5)) });
            f.onSlide = true;
            if (ctx.audio) ctx.audio.play('pickup', { pos: f.root.position, vol: 0.45 });
          }
        }
      }

      // Advance climbing & sliding fighters along the delivered local-space sample curves
      for (const [f, st] of sl.riders) {
        if (!f.alive) {
          f.onSlide = false;
          sl.riders.delete(f);
          continue;
        }
        if (st.mode === 'climb') {
          // 滑梯越高（scale 越大），爬梯子稍慢一点，更有“大滑梯”的分量感
          st.progress += dt * (f.legsLeft === 1 ? 0.65 : 0.95) / (0.55 + 0.45 * slScale);
          const sample = motion.climb.sample(Math.min(1, st.progress));
          tmpWorld.copy(sample.position).applyMatrix4(root.matrixWorld);
          f.root.position.copy(tmpWorld);
          f.facing = root.rotation.y;
          f.root.rotation.y = f.facing;
          f.vx = 0;
          f.vz = 0;
          f.vy = 0;
          if (st.progress >= 1) {
            st.mode = 'slide';
            st.progress = 0;
            if (ctx.audio) ctx.audio.play('slide', { pos: tmpWorld, vol: 0.8 });
          }
        } else {
          const sample = motion.slide.sample(st.progress, st.laneX);
          const stepDist = sample.speed * 1.15 * dt;
          st.progress += stepDist / Math.max(0.5, motion.slide.length);
          const next = motion.slide.sample(Math.min(1, st.progress), st.laneX);
          tmpWorld.copy(next.position).applyMatrix4(root.matrixWorld);
          f.root.position.copy(tmpWorld);
          f.facing = root.rotation.y;
          f.root.rotation.y = f.facing;

          // High-speed chute bowling: knock down any fighter standing in or near the chute/exit!
          const bowlR = 1.35 * Math.min(1.4, slScale);
          for (const other of allFighters) {
            if (!other.alive || other === f || sl.cooldowns.has(other)) continue;
            const d = other.root.position.distanceTo(tmpWorld);
            if (d < bowlR) {
              sl.cooldowns.set(other, 0.9);
              tmpVel.set(Math.sin(root.rotation.y), 0.35, Math.cos(root.rotation.y)).normalize();
              if (ctx.fighters) {
                ctx.fighters.damageFighter(other, ctx.config.combat.hazardDamage, {
                  attacker: f,
                  source: 'slide',
                  knockDir: tmpVel,
                  knockForce: 11.5,
                });
              }
              if (ctx.audio) ctx.audio.play('headbutt', { pos: other.root.position, vol: 0.9 });
              if (ctx.effects) ctx.effects.puffDust(other.root.position, 1.3, 5);
              if (f.isPlayer) {
                ctx.state.hazardHits = (ctx.state.hazardHits || 0) + 1;
                if (ctx.hud) ctx.hud.showToast('Slide Bowling Strike!', 1.8);
              }
            }
          }

          if (st.progress >= 1) {
            // Launch out of the slide at high speed!
            const exitV = next.velocity.clone().applyQuaternion(root.quaternion);
            f.vx = exitV.x * 1.25 * slScale;
            f.vz = exitV.z * 1.25 * slScale;
            f.vy = 2.8 * Math.min(1.35, 0.85 + 0.15 * slScale);
            f.airborne = true;
            f.onSlide = false;
            sl.riders.delete(f);
            sl.cooldowns.set(f, 1.5);
            if (ctx.effects) ctx.effects.puffDust(tmpWorld, 1.25 * Math.min(1.35, slScale), 4);
          }
        }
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
    reset,
    update,
  };
}