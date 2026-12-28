// Match clock (240s), shrinking chalk ring, recess bell phases, win/lose detection, and session medals.
import * as Engine from 'crayon/engine';
import { floorTopAt } from '../lib/platform/world.js';
import { t } from '../i18n.js';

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

  function startRun(opts = {}) {
    const isMp = !!opts.mp;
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
    ctx.state.ringPhaseIdx = 0;
    ctx.state.ringLabel = t('phase.0');

    if (ctx.effects) ctx.effects.reset();
    if (ctx.world) ctx.world.resetPickups();
    if (ctx.hazards) ctx.hazards.reset();
    if (ctx.rotary) ctx.rotary.reset();
    if (ctx.teacher) ctx.teacher.reset();
    if (ctx.fighters) ctx.fighters.reset();

    updateRingVisual(ctx.state.ringRadius);
    updateProbeGoals();

    if (ctx.screens) {
      ctx.screens.hideAll();
      if (!isMp) ctx.screens.showStageCard(2.5);
    }
    if (ctx.hud) {
      ctx.hud.setVisible(!opts.hideHud);
      ctx.hud.resetHints();
      if (!opts.noHints) {
        if (config.touch) {
          ctx.hud.pushHint('move', t('hint.touchMove'));
          ctx.hud.pushHint('pickup', t('hint.touchPickup'));
          ctx.hud.pushHint('attack', t('hint.touchAttack'));
        } else {
          ctx.hud.pushHint('move', t('hint.move'));
          ctx.hud.pushHint('pickup', t('hint.pickup'));
          ctx.hud.pushHint('attack', t('hint.attack'));
        }
      }
    }
    if (ctx.audio) ctx.audio.play('bell', { vol: 0.55 });
    if (ctx.effects) ctx.effects.ringBellPulse();
  }

  // 联机访客/旁观：用主持端快照驱动圈半径、倒计时与阶段
  function applyNetState(d) {
    ctx.state.timeRemaining = Math.max(0, d.tm || 0);
    if (typeof d.rg === 'number' && Number.isFinite(d.rg)) ctx.state.ringRadius = d.rg;
    if (typeof d.pi === 'number' && d.pi !== ctx.state.ringPhaseIdx) {
      ctx.state.ringPhaseIdx = d.pi;
      ctx.state.ringLabel = t('phase.' + d.pi);
      if (ctx.hud) ctx.hud.showToast(t('toast.phase', { label: ctx.state.ringLabel }), 2.8, true);
    } else if (!ctx.state.ringLabel) {
      ctx.state.ringLabel = t('phase.' + (ctx.state.ringPhaseIdx || 0));
    }
    updateRingVisual(ctx.state.ringRadius);
  }

  // 回到标题页（单机/联机结算后都可以用）
  function toTitle() {
    elapsed = 0;
    currentPhaseIdx = 0;
    endDelay = 0;
    pendingOutcome = null;
    ctx.state.phase = 'title';
    ctx.state.ringPhaseIdx = 0;
    ctx.state.ringRadius = config.match.startRadius;
    ctx.state.ringLabel = t('phase.0');
    ctx.state.timeRemaining = config.match.duration;
    if (ctx.effects) ctx.effects.reset();
    if (ctx.world) ctx.world.resetPickups();
    if (ctx.hazards) ctx.hazards.reset();
    if (ctx.rotary) ctx.rotary.reset();
    if (ctx.teacher) ctx.teacher.reset();
    if (ctx.fighters) ctx.fighters.reset();
    updateRingVisual(ctx.state.ringRadius);
    if (ctx.hud) ctx.hud.setVisible(false);
    if (ctx.screens) ctx.screens.showTitle();
  }

  function pause() {
    if (ctx.state.phase !== 'playing') return;
    if (ctx.net && ctx.net.isMP && ctx.net.isMP()) return; // 联机对战不能暂停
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
    if (won) medals.push(t('medal.last'));
    if (won && ps && ps.armsLeft === 0) medals.push(t('medal.armless'));
    if (won && ps && ps.legsLeft === 1) medals.push(t('medal.oneLeg'));
    if ((ctx.state.hazardHits || 0) >= 2) medals.push(t('medal.hazard'));
    if ((ctx.state.kos || 0) >= 5) medals.push(t('medal.ko'));
    if ((ctx.state.stickersFound || 0) >= (ctx.state.stickersTotal || 4)) medals.push(t('medal.hunter'));
    if ((ctx.state.winStreak || 0) >= 2) medals.push(t('medal.streak', { n: ctx.state.winStreak }));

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
    // 联机访客 / 旁观 / 上帝视角：由主持端快照驱动，不跑本地比赛逻辑
    if (ctx.net && typeof ctx.net.isClientView === 'function' && ctx.net.isClientView()) return;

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
      ctx.state.ringPhaseIdx = currentPhaseIdx;
      ctx.state.ringLabel = t('phase.' + currentPhaseIdx);
      if (ctx.audio) ctx.audio.play('bell', { vol: 0.8 });
      if (ctx.effects) ctx.effects.ringBellPulse();
      if (ctx.world && ctx.world.ringBell) ctx.world.ringBell();
      if (ctx.hud) {
        ctx.hud.showToast(t('toast.phase', { label: ctx.state.ringLabel }), 2.8, true);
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
          ctx.hud.showToast(t('toast.stickers', { a: ctx.state.stickersFound, b: ctx.state.stickersTotal }));
        }
      }
    }

    // Check win / loss conditions with a brief comedic beat so knockouts land cleanly
    if (pendingOutcome) {
      endDelay -= dt;
      if (endDelay <= 0) {
        if (pendingOutcome.mp) {
          ctx.state.phase = 'ended';
          if (ctx.net && typeof ctx.net.hostFinishMatch === 'function') ctx.net.hostFinishMatch();
        } else {
          finishRun(pendingOutcome.won, pendingOutcome.reason);
        }
      }
      return;
    }

    const isMp = ctx.net && typeof ctx.net.isMP === 'function' && ctx.net.isMP();
    const alive = ctx.fighters ? ctx.fighters.getAliveCount() : 20;
    if (isMp) {
      // 联机（主持端）：场上只剩 1 人或时间到 → 结算并上报排名
      if (alive <= 1 || elapsed >= config.match.duration) {
        pendingOutcome = { mp: true };
        endDelay = 1.0;
      }
      return;
    }

    const ps = ctx.fighters ? ctx.fighters.getPlayerState() : null;
    if (ps && !ps.alive) {
      pendingOutcome = {
        won: false,
        reason: ps.torsoBroken
          ? t('res.reasonTorso')
          : t('res.reasonLegs'),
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
    applyNetState,
    toTitle,
  };
}