// Match clock (240s), shrinking chalk ring, recess bell phases, win/lose detection, and session medals.
import * as Engine from 'crayon/engine';
import { floorTopAt } from '../lib/platform/world.js';

export function createMatch(ctx) {
  const { scene, config } = ctx;

  // Chalk-dust shrinking safe ring visual (drawn on yard around central recess bell podium)
  const ringGroup = new Engine.Group();
  ringGroup.name = 'recess-chalk-ring';

  // Crisp chalk circle on ground
  const chalkGeo = new Engine.RingGeometry(0.965, 1.0, 72);
  chalkGeo.rotateX(-Math.PI / 2);
  const chalkMat = new Engine.MeshBasicMaterial({
    color: 0xf7f1e1,
    side: Engine.DoubleSide,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const chalkRing = new Engine.Mesh(chalkGeo, chalkMat);
  chalkRing.position.y = 0.08;
  ringGroup.add(chalkRing);

  // Warm glowing warning ribbon rising slightly around the chalk perimeter
  const wallGeo = new Engine.CylinderGeometry(1, 1, 0.85, 64, 1, true);
  const wallMat = new Engine.MeshBasicMaterial({
    color: 0xffe07c,
    side: Engine.DoubleSide,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const chalkWall = new Engine.Mesh(wallGeo, wallMat);
  chalkWall.position.y = 0.45;
  ringGroup.add(chalkWall);

  ringGroup.position.set(0, 0, 0);
  scene.add(ringGroup);

  let currentPhaseIdx = 0;
  let elapsed = 0;
  let endDelay = 0;
  let pendingOutcome = null; // { won, reason }

  function updateRingVisual(radius) {
    const baseY = floorTopAt(0, 0);
    ringGroup.position.y = baseY;
    chalkRing.scale.set(radius, 1, radius);
    chalkWall.scale.set(radius, 1, radius);
  }

  function updateProbeGoals() {
    if (typeof window === 'undefined' || !window.__PROBE) return;
    const bellY = floorTopAt(0, 0);
    window.__PROBE.goals = [
      {
        position: new Engine.Vector3(0, bellY + 0.5, 0),
        reached: () => ctx.state.phase === 'ended' && ctx.state.won,
      },
    ];
  }

  function startRun() {
    elapsed = 0;
    currentPhaseIdx = 0;
    endDelay = 0;
    pendingOutcome = null;

    ctx.state.phase = 'playing';
    ctx.state.won = false;
    ctx.state.kos = 0;
    ctx.state.hazardHits = 0;
    ctx.state.limbsLost = 0;
    ctx.state.stickersFound = 0;
    ctx.state.timeRemaining = config.match.duration;
    ctx.state.ringRadius = config.match.startRadius;
    ctx.state.ringLabel = config.match.phases[0].label;

    if (ctx.effects) ctx.effects.reset();
    if (ctx.world) ctx.world.resetPickups();
    if (ctx.hazards) ctx.hazards.reset();
    if (ctx.fighters) ctx.fighters.reset();

    updateRingVisual(ctx.state.ringRadius);
    updateProbeGoals();

    if (ctx.screens) {
      ctx.screens.hideAll();
      ctx.screens.showStageCard(2.5);
    }
    if (ctx.hud) {
      ctx.hud.setVisible(true);
      ctx.hud.resetHints();
      if (config.touch) {
        ctx.hud.pushHint('move', 'Use the stick to run toward the bell podium');
        ctx.hud.pushHint('pickup', 'Tap Grab near a rock or classroom chair');
        ctx.hud.pushHint('attack', 'Tap Strike to bash clay kids or Throw to lob rocks');
      } else {
        ctx.hud.pushHint('move', 'WASD to run toward the recess bell podium');
        ctx.hud.pushHint('pickup', 'Press E near a yard rock or chair to grab it');
        ctx.hud.pushHint('attack', 'Left-Click: strike • Right-Click: throw • Shift+WASD: 3-spin dodge roll (invincible)');
      }
    }
    if (ctx.audio) ctx.audio.play('bell', { vol: 0.55 });
    if (ctx.effects) ctx.effects.ringBellPulse();
  }

  function pause() {
    if (ctx.state.phase !== 'playing') return;
    ctx.state.phase = 'paused';
    if (ctx.screens) ctx.screens.showPause();
  }

  function resume() {
    if (ctx.state.phase !== 'paused') return;
    ctx.state.phase = 'playing';
    if (ctx.screens) ctx.screens.hideAll();
  }

  function finishRun(won, reason = '') {
    if (ctx.state.phase === 'ended') return;
    ctx.state.phase = 'ended';
    ctx.state.won = !!won;

    const aliveCount = ctx.fighters ? ctx.fighters.getAliveCount() : 1;
    const placement = won ? 1 : Math.min(20, Math.max(2, aliveCount + 1));

    ctx.state.bestPlacement = ctx.state.bestPlacement
      ? Math.min(ctx.state.bestPlacement, placement)
      : placement;
    ctx.state.winStreak = won ? (ctx.state.winStreak || 0) + 1 : 0;

    const ps = ctx.fighters ? ctx.fighters.getPlayerState() : null;
    const medals = [];
    if (won) medals.push('Last Kid Standing');
    if (won && ps && ps.armsLeft === 0) medals.push('Armless Wonder');
    if (won && ps && ps.legsLeft === 1) medals.push('One-Legged Hopper');
    if ((ctx.state.hazardHits || 0) >= 2) medals.push('Playground Menace');
    if ((ctx.state.kos || 0) >= 5) medals.push('Clay Crusher');
    if ((ctx.state.stickersFound || 0) >= (ctx.state.stickersTotal || 4)) medals.push('Chalk Hunter');
    if ((ctx.state.winStreak || 0) >= 2) medals.push(`${ctx.state.winStreak}x Win Streak`);

    if (won) {
      if (ctx.audio) ctx.audio.play('win', { vol: 0.9 });
      if (ctx.effects && ctx.player) ctx.effects.spawnConfetti(ctx.player.position);
      if (ctx.effects) ctx.effects.ringBellPulse();
    } else {
      if (ctx.audio) ctx.audio.play('ko', { vol: 0.85 });
    }

    if (ctx.hud) ctx.hud.setVisible(false);
    if (ctx.screens) {
      ctx.screens.showResult({
        won,
        reason,
        placement,
        kos: ctx.state.kos || 0,
        limbsLost: ps ? (4 - (ps.armsLeft + ps.legsLeft)) : (ctx.state.limbsLost || 0),
        hazardHits: ctx.state.hazardHits || 0,
        stickersFound: ctx.state.stickersFound || 0,
        stickersTotal: ctx.state.stickersTotal || 4,
        bestPlacement: ctx.state.bestPlacement,
        medals,
      });
    }
  }

  function update(dt) {
    if (ctx.state.phase !== 'playing') return;

    elapsed += dt;
    ctx.state.timeRemaining = Math.max(0, config.match.duration - elapsed);

    // Compute target chalk ring radius across phases
    const phases = config.match.phases;
    let nextIdx = currentPhaseIdx;
    for (let i = phases.length - 1; i >= 0; i--) {
      if (elapsed >= phases[i].time) {
        nextIdx = i;
        break;
      }
    }
    if (nextIdx > currentPhaseIdx) {
      currentPhaseIdx = nextIdx;
      ctx.state.ringLabel = phases[currentPhaseIdx].label;
      if (ctx.audio) ctx.audio.play('bell', { vol: 0.8 });
      if (ctx.effects) ctx.effects.ringBellPulse();
      if (ctx.world && ctx.world.ringBell) ctx.world.ringBell();
      if (ctx.hud) {
        ctx.hud.showToast(`${phases[currentPhaseIdx].label}! Chalk ring shrinking!`, 2.8, true);
      }
    }

    // Smoothly interpolate radius toward current phase target (and down to endRadius by 240s)
    const phase = phases[currentPhaseIdx];
    const nextPhase = phases[currentPhaseIdx + 1];
    let targetR = phase.targetRadius;
    if (nextPhase) {
      const span = Math.max(1, nextPhase.time - phase.time);
      const u = Math.min(1, Math.max(0, (elapsed - phase.time) / span));
      targetR = phase.targetRadius + (nextPhase.targetRadius - phase.targetRadius) * u;
    } else {
      const tailSpan = Math.max(1, config.match.duration - phase.time);
      const u = Math.min(1, Math.max(0, (elapsed - phase.time) / tailSpan));
      targetR = phase.targetRadius + (config.match.endRadius - phase.targetRadius) * u;
    }
    ctx.state.ringRadius += (targetR - ctx.state.ringRadius) * Math.min(1, dt * 1.6);
    updateRingVisual(ctx.state.ringRadius);

    // Subtle shimmer on chalk wall
    wallMat.opacity = 0.16 + 0.08 * (0.5 + 0.5 * Math.sin(elapsed * 3.5));

    // Check hidden chalk stickers near player
    if (ctx.world && ctx.player) {
      const found = ctx.world.checkStickers(ctx.player.position);
      if (found) {
        ctx.state.stickersFound = (ctx.state.stickersFound || 0) + 1;
        if (ctx.audio) ctx.audio.play('sticker', { vol: 0.85 });
        if (ctx.hud) {
          ctx.hud.showToast(`Chalk Doodle Sticker Found! (${ctx.state.stickersFound}/${ctx.state.stickersTotal})`);
        }
      }
    }

    // Check win / loss conditions with a brief comedic beat so knockouts land cleanly
    if (pendingOutcome) {
      endDelay -= dt;
      if (endDelay <= 0) {
        finishRun(pendingOutcome.won, pendingOutcome.reason);
      }
      return;
    }

    const ps = ctx.fighters ? ctx.fighters.getPlayerState() : null;
    const alive = ctx.fighters ? ctx.fighters.getAliveCount() : 20;
    if (ps && !ps.alive) {
      pendingOutcome = {
        won: false,
        reason: ps.torsoBroken
          ? 'Your clay torso cracked clean in half!'
          : 'Both clay legs snapped off—you cannot hop anymore!',
      };
      endDelay = 1.15;
    } else if (ps && ps.alive && alive <= 1) {
      pendingOutcome = { won: true, reason: '' };
      endDelay = 0.9;
    }
  }

  return {
    startRun,
    pause,
    resume,
    finishRun,
    update,
  };
}