// Chalkboard & clay paper-doll HUD for Clayground Brawl.
// Responsive across desktop, portrait (down to 360px tall), and landscape touch frames.
import { t } from '../i18n.js';

// 纯净离线版：不加载任何外部字体/资源，全部使用系统自带字体

function ensureStyles() {
  if (document.getElementById('cg-hud-styles')) return;

  const style = document.createElement('style');
  style.id = 'cg-hud-styles';
  style.textContent = `
    :root {
      --cg-display: 'Fredoka', 'Comic Sans MS', system-ui, sans-serif;
      --cg-body: 'Nunito', 'Inter', system-ui, -apple-system, sans-serif;
      --cg-chalk-bg: rgba(34, 48, 42, 0.9);
      --cg-chalk-border: #c79a61;
      --cg-chalk-text: #f5f0e2;
      --cg-gold: #e8b84b;
      --cg-clay: #d96b52;
      --cg-sky: #7eb8c9;
      --cg-cream: #f4ead6;
    }
    #cg-hud {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 20;
      font-family: var(--cg-body);
      color: var(--cg-chalk-text);
      user-select: none;
      display: none;
    }
    #cg-hud.visible { display: block; }

    /* Danger screen-edge vignette */
    #cg-vignette {
      position: fixed;
      inset: 0;
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.25s ease;
      box-shadow: inset 0 0 90px rgba(217, 74, 52, 0.78), inset 0 0 26px rgba(217, 74, 52, 0.65);
    }
    #cg-vignette.ring-warn {
      box-shadow: inset 0 0 95px rgba(232, 184, 75, 0.8), inset 0 0 28px rgba(217, 90, 52, 0.75);
    }
    @media (prefers-reduced-motion: reduce) {
      #cg-vignette { transition: none; }
    }

    /* Chalkboard panels */
    .cg-board {
      background: var(--cg-chalk-bg);
      border: 3px solid var(--cg-chalk-border);
      border-radius: 14px;
      box-shadow: 0 5px 16px rgba(22, 18, 12, 0.35), inset 0 0 0 2px rgba(245, 240, 226, 0.14);
      padding: 8px 12px;
      backdrop-filter: blur(2px);
    }

    #cg-top-left {
      position: fixed;
      top: max(10px, env(safe-area-inset-top, 10px));
      left: max(10px, env(safe-area-inset-left, 10px));
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 158px;
      max-width: 44vw;
    }
    .cg-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .cg-label {
      font-family: var(--cg-display);
      font-size: 11px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #d6d0bd;
    }
    .cg-big-num {
      font-family: var(--cg-display);
      font-size: 24px;
      font-weight: 700;
      line-height: 1;
      font-variant-numeric: tabular-nums;
      color: var(--cg-gold);
      text-shadow: 0 2px 0 rgba(0, 0, 0, 0.35);
    }
    .cg-sub-num {
      font-size: 12px;
      font-variant-numeric: tabular-nums;
      color: #d8cdb8;
    }
    .cg-bell-wrap {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-top: 2px;
    }
    .cg-bar-track {
      height: 8px;
      border-radius: 99px;
      background: rgba(255, 255, 255, 0.14);
      overflow: hidden;
      border: 1px solid rgba(245, 240, 226, 0.25);
    }
    .cg-bar-fill {
      height: 100%;
      width: 100%;
      border-radius: 99px;
      background: linear-gradient(90deg, #e8b84b, #e38152);
      transition: width 0.2s linear;
    }
    .cg-bell-icon {
      display: inline-block;
      transform-origin: top center;
    }
    .cg-bell-icon.ringing {
      animation: cgBellShake 0.45s ease-in-out 3;
    }
    @keyframes cgBellShake {
      0%, 100% { transform: rotate(0deg); }
      25% { transform: rotate(18deg); }
      75% { transform: rotate(-18deg); }
    }
    @media (prefers-reduced-motion: reduce) {
      .cg-bell-icon.ringing { animation: none; }
    }

    /* Top-right: Clay paper doll + item badge + pause */
    #cg-top-right {
      position: fixed;
      top: max(10px, env(safe-area-inset-top, 10px));
      right: max(10px, env(safe-area-inset-right, 10px));
      display: flex;
      align-items: flex-start;
      gap: 8px;
    }
    #cg-doll-card {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 7px 11px;
    }
    #cg-doll-svg {
      width: 52px;
      height: 64px;
      flex-shrink: 0;
      overflow: visible;
    }
    .cg-limb {
      transition: fill 0.18s ease, opacity 0.2s ease;
      stroke: #2c241d;
      stroke-width: 2.2;
      stroke-linejoin: round;
    }
    .cg-limb.missing {
      fill: transparent !important;
      stroke: rgba(245, 240, 226, 0.45);
      stroke-dasharray: 3 3;
      stroke-width: 1.6;
    }
    .cg-doll-info {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 96px;
    }
    #cg-item-badge {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 4px 8px;
      border-radius: 8px;
      background: rgba(245, 240, 226, 0.12);
      border: 1.5px dashed rgba(245, 240, 226, 0.32);
      font-family: var(--cg-display);
      font-size: 13px;
      color: var(--cg-cream);
      white-space: nowrap;
    }
    #cg-item-badge.headbutt-mode {
      background: rgba(217, 107, 82, 0.34);
      border-color: #f3a16a;
      color: #ffe8c8;
    }
    #cg-status-tag {
      font-size: 11px;
      color: #d7e7d0;
      font-weight: 700;
    }
    #cg-status-tag.warn { color: #f7b267; }
    #cg-status-tag.danger { color: #ff8e72; }

    #cg-pause-btn {
      pointer-events: auto;
      width: 44px;
      height: 44px;
      border-radius: 12px;
      border: 3px solid var(--cg-chalk-border);
      background: var(--cg-chalk-bg);
      color: var(--cg-chalk-text);
      font-family: var(--cg-display);
      font-size: 17px;
      font-weight: 700;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 12px rgba(22, 18, 12, 0.35);
    }
    #cg-pause-btn:active { transform: scale(0.95); }

    /* Center-top event toast (recess bell / limb pop / KO / sticker) */
    #cg-toast {
      position: fixed;
      top: max(12px, env(safe-area-inset-top, 12px));
      left: 50%;
      transform: translateX(-50%) translateY(-8px);
      background: rgba(34, 48, 42, 0.94);
      border: 2.5px solid var(--cg-gold);
      border-radius: 99px;
      padding: 6px 16px;
      font-family: var(--cg-display);
      font-size: 15px;
      color: var(--cg-cream);
      white-space: nowrap;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s ease, transform 0.2s ease;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
      max-width: 82vw;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    #cg-toast.show {
      opacity: 1;
      transform: translateX(-50%) translateY(0);
    }

    /* Sequential hint strip at bottom center (clears touch corners) */
    #cg-hint {
      position: fixed;
      bottom: max(14px, env(safe-area-inset-bottom, 14px));
      left: 50%;
      transform: translateX(-50%);
      background: rgba(34, 48, 42, 0.9);
      border: 2px solid rgba(232, 184, 75, 0.78);
      border-radius: 12px;
      padding: 6px 14px;
      font-family: var(--cg-display);
      font-size: 14px;
      color: var(--cg-cream);
      text-align: center;
      max-width: min(440px, 60vw);
      opacity: 0;
      transition: opacity 0.22s ease;
      pointer-events: none;
    }
    #cg-hint.show { opacity: 1; }

    /* Compact layout for short frames (portrait 360px tall or sideways phone) */
    #cg-hud.compact .cg-board { padding: 5px 8px; border-width: 2px; border-radius: 10px; }
    #cg-hud.compact #cg-top-left { min-width: 124px; gap: 3px; }
    #cg-hud.compact .cg-big-num { font-size: 19px; }
    #cg-hud.compact .cg-label { font-size: 10px; }
    #cg-hud.compact #cg-doll-svg { width: 38px; height: 48px; }
    #cg-hud.compact #cg-doll-card { gap: 6px; padding: 5px 7px; }
    #cg-hud.compact .cg-doll-info { min-width: 78px; gap: 2px; }
    #cg-hud.compact #cg-item-badge { font-size: 11px; padding: 3px 6px; }
    #cg-hud.compact #cg-status-tag { font-size: 10px; }
    #cg-hud.compact #cg-hint { font-size: 12px; padding: 4px 10px; bottom: max(8px, env(safe-area-inset-bottom, 8px)); }
    #cg-hud.compact #cg-toast { top: auto; bottom: 50px; font-size: 13px; padding: 4px 12px; }
  `;
  document.head.appendChild(style);
}

export function createHud(ctx) {
  ensureStyles();

  const root = document.createElement('div');
  root.id = 'cg-hud';
  root.innerHTML = `
    <div id="cg-vignette"></div>
    <div id="cg-top-left" class="cg-board">
      <div class="cg-row">
        <div>
          <div class="cg-label">${t('hud.alive')}</div>
          <div class="cg-big-num" id="cg-alive">20 / 20</div>
        </div>
        <div style="text-align:right">
          <div class="cg-label">${t('hud.kos')}</div>
          <div class="cg-big-num" id="cg-kos" style="color:#f4efe4">0</div>
        </div>
      </div>
      <div class="cg-bell-wrap">
        <div class="cg-row">
          <span class="cg-label" style="display:inline-flex;align-items:center;gap:4px">
            <span class="cg-bell-icon" id="cg-bell-icon" aria-hidden="true">
              <svg width="13" height="13" viewBox="0 0 16 16" style="display:block"><path d="M8 2a4.5 4.5 0 0 0-4.5 4.5v2.7L2 11.4v.8h12v-.8l-1.5-2.2V6.5A4.5 4.5 0 0 0 8 2z" fill="#e8b84b" stroke="#2c241d" stroke-width="1.2"/><circle cx="8" cy="13.8" r="1.4" fill="#d99530"/></svg>
            </span>
            <span id="cg-phase-label">${t('phase.0')}</span>
          </span>
          <span class="cg-sub-num" id="cg-clock">4:00</span>
        </div>
        <div class="cg-bar-track"><div class="cg-bar-fill" id="cg-ring-bar"></div></div>
      </div>
    </div>

    <div id="cg-top-right">
      <div id="cg-doll-card" class="cg-board">
        <svg id="cg-doll-svg" viewBox="0 0 64 80" aria-label="Clay Kid Status">
          <!-- Yellow kindergarten cap -->
          <path d="M20 15 Q32 4 44 15 Z" fill="#e8b84b" stroke="#2c241d" stroke-width="2"/>
          <path d="M18 15 L48 15" stroke="#2c241d" stroke-width="2.5" stroke-linecap="round"/>
          <!-- Head -->
          <circle id="cg-part-head" class="cg-limb" cx="32" cy="21" r="10" fill="#d96b52"/>
          <!-- Torso -->
          <rect id="cg-part-torso" class="cg-limb" x="22" y="32" width="20" height="21" rx="6" fill="#d96b52"/>
          <rect x="22" y="45" width="20" height="8" rx="3" fill="#7eb8c9" stroke="#2c241d" stroke-width="1.8" pointer-events="none"/>
          <!-- Arms -->
          <rect id="cg-part-armL" class="cg-limb" x="10" y="33" width="9" height="19" rx="4.5" fill="#d96b52"/>
          <rect id="cg-part-armR" class="cg-limb" x="45" y="33" width="9" height="19" rx="4.5" fill="#d96b52"/>
          <!-- Legs -->
          <rect id="cg-part-legL" class="cg-limb" x="22" y="54" width="8.5" height="21" rx="4" fill="#d96b52"/>
          <rect id="cg-part-legR" class="cg-limb" x="33.5" y="54" width="8.5" height="21" rx="4" fill="#d96b52"/>
        </svg>
        <div class="cg-doll-info">
          <div class="cg-label">${t('hud.doll')}</div>
          <div id="cg-status-tag">${t('hud.st.ok')}</div>
          <div id="cg-item-badge">${t('hud.bare')}</div>
        </div>
      </div>
      <button id="cg-pause-btn" type="button" aria-label="Pause">❚❚</button>
    </div>

    <div id="cg-toast"></div>
    <div id="cg-hint"></div>
  `;
  document.body.appendChild(root);

  const elAlive = root.querySelector('#cg-alive');
  const elKos = root.querySelector('#cg-kos');
  const elPhase = root.querySelector('#cg-phase-label');
  const elClock = root.querySelector('#cg-clock');
  const elRingBar = root.querySelector('#cg-ring-bar');
  const elBellIcon = root.querySelector('#cg-bell-icon');
  const elItem = root.querySelector('#cg-item-badge');
  const elStatus = root.querySelector('#cg-status-tag');
  const elToast = root.querySelector('#cg-toast');
  const elHint = root.querySelector('#cg-hint');
  const elVignette = root.querySelector('#cg-vignette');
  const elPauseBtn = root.querySelector('#cg-pause-btn');

  const parts = {
    head: root.querySelector('#cg-part-head'),
    torso: root.querySelector('#cg-part-torso'),
    armL: root.querySelector('#cg-part-armL'),
    armR: root.querySelector('#cg-part-armR'),
    legL: root.querySelector('#cg-part-legL'),
    legR: root.querySelector('#cg-part-legR'),
  };

  elPauseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (ctx.match && ctx.state.phase === 'playing') ctx.match.pause();
  });

  // Hint queue: show one short actionable hint at a time, cleared once performed.
  const hintQueue = [];
  const completedHints = new Set();
  let activeHint = null;
  let toastTimer = 0;
  let lastTouchKey = '';
  let vignettePulse = 0;

  function applyLayout() {
    const h = window.innerHeight || 720;
    const w = window.innerWidth || 1280;
    const compact = h < 500 || w < 620;
    root.classList.toggle('compact', compact);
  }
  applyLayout();
  window.addEventListener('resize', applyLayout);

  function setVisible(flag) {
    root.classList.toggle('visible', !!flag);
  }

  function showToast(text, duration = 2.4, ringBell = false) {
    elToast.textContent = text;
    elToast.classList.add('show');
    toastTimer = duration;
    if (ringBell) {
      elBellIcon.classList.remove('ringing');
      void elBellIcon.offsetWidth;
      elBellIcon.classList.add('ringing');
    }
  }

  function pushHint(id, text) {
    if (completedHints.has(id)) return;
    if (activeHint && activeHint.id === id) return;
    if (hintQueue.some((h) => h.id === id)) return;
    hintQueue.push({ id, text });
    if (!activeHint) advanceHint();
  }

  function completeHint(id) {
    completedHints.add(id);
    if (activeHint && activeHint.id === id) {
      activeHint = null;
      advanceHint();
    } else {
      const idx = hintQueue.findIndex((h) => h.id === id);
      if (idx >= 0) hintQueue.splice(idx, 1);
    }
  }

  function advanceHint() {
    while (hintQueue.length) {
      const next = hintQueue.shift();
      if (!completedHints.has(next.id)) {
        activeHint = next;
        elHint.textContent = next.text;
        elHint.classList.add('show');
        return;
      }
    }
    activeHint = null;
    elHint.classList.remove('show');
  }

  function resetHints() {
    hintQueue.length = 0;
    completedHints.clear();
    activeHint = null;
    elHint.classList.remove('show');
  }

  function limbColor(hp, maxHp) {
    const r = Math.max(0, Math.min(1, hp / maxHp));
    if (r > 0.6) return '#d96b52';
    if (r > 0.3) return '#e5924a';
    return '#ff5e4d';
  }

  function syncTouchButtons(ps) {
    if (!ctx.config.touch || !ctx.input) return;
    const btns = [];
    if (ps.armsLeft === 0) {
      btns.push({ name: 'attack', label: t('btn.headbutt'), hold: false });
    } else {
      btns.push({ name: 'attack', label: ps.heldKind === 'chair' ? t('btn.swing') : t('btn.attack'), hold: false });
    }
    if (ps.armsLeft > 0 && ps.heldKind) {
      btns.push({ name: 'throw', label: t('btn.throw'), hold: false });
    }
    if (ps.armsLeft > 0 && ps.nearPickup) {
      btns.push({ name: 'pickup', label: t('btn.pickup'), hold: false });
    }
    btns.push({ name: 'dodge', label: t('btn.dodge'), hold: false });

    const key = btns.map((b) => b.name + ':' + b.label).join('|');
    if (key !== lastTouchKey) {
      lastTouchKey = key;
      ctx.input.buttons = btns;
    }
  }

  function update(dt) {
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) elToast.classList.remove('show');
    }
    if (ctx.state.phase !== 'playing') return;

    const alive = ctx.fighters ? ctx.fighters.getAliveCount() : 20;
    const total = ctx.config.fighters.totalCount;
    elAlive.textContent = `${alive} / ${total}`;
    elKos.textContent = String(ctx.state.kos || 0);

    // Match clock & recess bell ring progress
    const rem = Math.max(0, ctx.state.timeRemaining ?? ctx.config.match.duration);
    const m = Math.floor(rem / 60);
    const s = Math.floor(rem % 60);
    elClock.textContent = `${m}:${s < 10 ? '0' : ''}${s}`;
    elPhase.textContent = ctx.state.ringLabel || t('phase.0');
    const pct = Math.max(0, Math.min(100, (ctx.state.ringRadius / ctx.config.match.startRadius) * 100));
    elRingBar.style.width = `${pct.toFixed(1)}%`;

    // Player clay doll & item badge
    const ps = ctx.fighters ? ctx.fighters.getPlayerState() : null;
    if (ps) {
      for (const name of ['head', 'torso', 'armL', 'armR', 'legL', 'legR']) {
        const el = parts[name];
        const limb = ps.limbs[name];
        if (!el || !limb) continue;
        el.classList.toggle('missing', !limb.attached);
        if (limb.attached) {
          el.setAttribute('fill', limbColor(limb.hp, limb.maxHp));
        }
      }

      const iconHeadbutt = '<svg width="14" height="14" viewBox="0 0 16 16" style="flex-shrink:0"><polygon points="8,1 10,6 15,6 11,9.5 12.5,14.5 8,11.5 3.5,14.5 5,9.5 1,6 6,6" fill="#ffde7a" stroke="#2c241d" stroke-width="1.2"/></svg>';
      const iconChair = '<svg width="14" height="14" viewBox="0 0 16 16" style="flex-shrink:0"><rect x="3" y="2" width="10" height="4" rx="1" fill="#e8b84b" stroke="#2c241d" stroke-width="1.1"/><rect x="3" y="8" width="10" height="2.4" rx="1" fill="#e8b84b" stroke="#2c241d" stroke-width="1.1"/><path d="M4.2 6v8M11.8 6v8" stroke="#b9c0be" stroke-width="1.6" stroke-linecap="round"/></svg>';
      const iconRock = '<svg width="14" height="14" viewBox="0 0 16 16" style="flex-shrink:0"><polygon points="3,11 2,6 6,3 11,3.5 14,7.5 12,12.5 6,13" fill="#a8a196" stroke="#2c241d" stroke-width="1.2"/></svg>';
      const iconHand = '<svg width="14" height="14" viewBox="0 0 16 16" style="flex-shrink:0"><circle cx="8" cy="8.5" r="4.5" fill="#d9795d" stroke="#2c241d" stroke-width="1.2"/><circle cx="5.2" cy="4.2" r="1.4" fill="#d9795d" stroke="#2c241d" stroke-width="1"/><circle cx="8.4" cy="3.6" r="1.4" fill="#d9795d" stroke="#2c241d" stroke-width="1"/><circle cx="11.3" cy="4.8" r="1.3" fill="#d9795d" stroke="#2c241d" stroke-width="1"/></svg>';
      if (ps.armsLeft === 0) {
        elItem.innerHTML = `${iconHeadbutt}<span>${t('hud.headbutt')}</span>`;
        elItem.classList.add('headbutt-mode');
      } else {
        elItem.classList.remove('headbutt-mode');
        if (ps.carried) {
          elItem.innerHTML = `${iconHand}<span>${t('btn.struggle')} ${Math.round((ps.escapeRatio || 0) * 100)}%</span>`;
        } else if (ps.carryingKid) {
          elItem.innerHTML = `${iconHand}<span>${t('btn.throwKid')}</span>`;
        } else if (ps.heldKind === 'chair') {
          elItem.innerHTML = `${iconChair}<span>${t('hud.chair', { n: ps.heldUses })}</span>`;
        } else if (ps.heldKind === 'pot') {
          elItem.innerHTML = `${iconRock}<span>${t('hud.pot', { n: ps.heldUses })}</span>`;
        } else if (ps.heldKind === 'cactus') {
          elItem.innerHTML = `${iconRock}<span>${t('hud.cactus', { n: ps.heldUses })}</span>`;
        } else if (ps.heldKind === 'rock') {
          elItem.innerHTML = `${iconRock}<span>${t('hud.rock')}</span>`;
        } else {
          elItem.innerHTML = `${iconHand}<span>${ps.armsLeft === 1 ? t('hud.oneArm') : t('hud.bare')}</span>`;
        }
      }

      if (!ps.alive) {
        elStatus.textContent = t('hud.st.immobilized');
        elStatus.className = 'danger';
      } else if (ps.legsLeft === 1 && ps.armsLeft === 0) {
        elStatus.textContent = t('hud.st.oneLegArmless');
        elStatus.className = 'danger';
      } else if (ps.legsLeft === 1) {
        elStatus.textContent = t('hud.st.oneLeg');
        elStatus.className = 'warn';
      } else if (ps.armsLeft === 0) {
        elStatus.textContent = t('hud.st.noArms');
        elStatus.className = 'warn';
      } else if (ps.armsLeft === 1) {
        elStatus.textContent = t('hud.st.oneArm');
        elStatus.className = 'warn';
      } else {
        elStatus.textContent = t('hud.st.ok');
        elStatus.className = '';
      }

      // Danger vignette on screen edges for 1 leg, low torso, or outside chalk ring
      const outRing = !!ps.outsideRing;
      const hurt = ps.legsLeft === 1 || ps.torsoRatio < 0.4;
      vignettePulse += dt * (outRing ? 6.5 : 3.6);
      if (outRing || hurt) {
        const pulse = ctx.config.reducedMotion ? 0.55 : (0.45 + 0.35 * (0.5 + 0.5 * Math.sin(vignettePulse)));
        elVignette.style.opacity = String(outRing ? Math.min(0.95, pulse + 0.22) : pulse * 0.72);
        elVignette.classList.toggle('ring-warn', outRing);
      } else {
        elVignette.style.opacity = '0';
      }

      syncTouchButtons(ps);
    }
  }

  return {
    update,
    setVisible,
    showToast,
    pushHint,
    completeHint,
    resetHints,
    syncTouchButtons,
  };
}