// Title, Stage Intro, Pause, and Gold-Star Report Card overlays for Clayground Brawl.
// Every screen starts hidden (display: none) and never leaves an invisible click-blocker.
import { t } from '../i18n.js';

function ensureScreenStyles() {
  if (document.getElementById('cg-screen-styles')) return;
  const style = document.createElement('style');
  style.id = 'cg-screen-styles';
  style.textContent = `
    .cg-overlay {
      position: fixed;
      inset: 0;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 12px;
      z-index: 30;
      font-family: var(--cg-body, 'Nunito', system-ui, sans-serif);
      color: #2b231b;
      background: radial-gradient(circle at 50% 42%, rgba(25, 22, 16, 0.25), rgba(20, 16, 12, 0.62));
      box-sizing: border-box;
    }
    .cg-overlay.open { display: flex; }

    /* Title card floats lower-center/cleanly so the live clay arena shines behind it */
    #cg-title-overlay {
      background: linear-gradient(180deg, rgba(28, 24, 18, 0.22) 0%, rgba(24, 20, 15, 0.55) 100%);
      flex-direction: column;
      justify-content: space-between;
      padding: max(14px, env(safe-area-inset-top, 14px)) 16px max(16px, env(safe-area-inset-bottom, 16px));
    }

    .cg-title-banner {
      text-align: center;
      margin-top: 2vh;
      pointer-events: none;
    }
    .cg-title-main {
      font-family: var(--cg-display, 'Fredoka', system-ui, sans-serif);
      font-size: clamp(30px, 6.5vw, 62px);
      font-weight: 700;
      line-height: 0.98;
      letter-spacing: 0.02em;
      color: #ffde7a;
      -webkit-text-stroke: 2.5px #382518;
      text-shadow: 0 5px 0 #382518, 0 10px 22px rgba(24, 16, 10, 0.5);
      margin: 0;
    }
    .cg-tagline {
      margin: 6px auto 0;
      max-width: 520px;
      font-family: var(--cg-display, 'Fredoka', system-ui, sans-serif);
      font-size: clamp(13px, 2.3vw, 17px);
      color: #fbf4e4;
      text-shadow: 0 2px 6px rgba(24, 16, 10, 0.75);
    }

    .cg-title-card {
      background: rgba(34, 48, 42, 0.92);
      border: 4px solid #c79a61;
      border-radius: 18px;
      padding: 14px 18px;
      color: #f5f0e2;
      width: min(460px, 94vw);
      box-shadow: 0 12px 32px rgba(15, 12, 8, 0.48), inset 0 0 0 2px rgba(245, 240, 226, 0.14);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      box-sizing: border-box;
    }

    .cg-controls-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px 12px;
      width: 100%;
      font-size: 13px;
      color: #e9e2ce;
    }
    .cg-key-item {
      display: flex;
      align-items: center;
      gap: 7px;
    }
    .cg-keycap {
      display: inline-block;
      min-width: 24px;
      padding: 2px 7px;
      border-radius: 7px;
      background: #f4ead6;
      color: #2f2318;
      font-family: var(--cg-display, 'Fredoka', system-ui, sans-serif);
      font-weight: 700;
      font-size: 12px;
      text-align: center;
      box-shadow: 0 2px 0 #a98e6b;
      flex-shrink: 0;
    }

    .cg-btn-row {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 10px;
      width: 100%;
    }
    .cg-btn {
      min-height: 44px;
      padding: 10px 24px;
      border-radius: 14px;
      border: 3px solid #3c2618;
      font-family: var(--cg-display, 'Fredoka', system-ui, sans-serif);
      font-size: 18px;
      font-weight: 700;
      cursor: pointer;
      transition: transform 0.1s ease, filter 0.12s ease;
      box-shadow: 0 4px 0 #3c2618;
    }
    .cg-btn:hover { filter: brightness(1.06); }
    .cg-btn:active { transform: translateY(2px); box-shadow: 0 2px 0 #3c2618; }
    .cg-btn-primary {
      background: linear-gradient(180deg, #f5cc5b, #d99530);
      color: #2f1d10;
      min-width: 170px;
    }
    .cg-btn-secondary {
      background: #efe3cb;
      color: #35271a;
      font-size: 15px;
      padding: 9px 16px;
    }

    /* Report card & Pause card */
    .cg-paper-card {
      background: #f6eedc;
      border: 4px solid #b8844c;
      border-radius: 18px;
      width: min(470px, 94vw);
      max-height: calc(100vh - 24px);
      overflow-y: auto;
      padding: 16px 20px;
      box-shadow: 0 14px 36px rgba(15, 11, 8, 0.55), inset 0 0 0 3px rgba(217, 107, 82, 0.25);
      box-sizing: border-box;
      text-align: center;
    }
    .cg-card-head {
      font-family: var(--cg-display, 'Fredoka', system-ui, sans-serif);
      font-size: clamp(22px, 4.5vw, 32px);
      font-weight: 700;
      color: #3b2618;
      margin: 0 0 4px;
    }
    .cg-card-sub {
      font-size: 14px;
      color: #6b533e;
      margin: 0 0 12px;
      font-weight: 600;
    }
    .cg-grade-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: #273931;
      color: #ffde7a;
      border: 3px solid #c79a61;
      border-radius: 99px;
      padding: 6px 18px;
      font-family: var(--cg-display, 'Fredoka', system-ui, sans-serif);
      font-size: 20px;
      font-weight: 700;
      margin-bottom: 12px;
    }
    .cg-stats-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
      margin: 10px 0 12px;
      text-align: left;
    }
    .cg-stat-box {
      background: rgba(216, 205, 184, 0.5);
      border: 2px solid rgba(139, 107, 74, 0.35);
      border-radius: 11px;
      padding: 7px 10px;
    }
    .cg-stat-label {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #6e5842;
      font-weight: 700;
    }
    .cg-stat-val {
      font-family: var(--cg-display, 'Fredoka', system-ui, sans-serif);
      font-size: 20px;
      font-weight: 700;
      color: #2f2015;
      font-variant-numeric: tabular-nums;
    }
    .cg-medals {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 6px;
      margin: 0 0 14px;
    }
    .cg-medal-pill {
      background: #e8b84b;
      color: #362211;
      border: 2px solid #8a5c22;
      border-radius: 99px;
      padding: 3px 10px;
      font-family: var(--cg-display, 'Fredoka', system-ui, sans-serif);
      font-size: 12px;
      font-weight: 700;
    }

    /* Stage Intro Card (brief non-blocking banner) */
    #cg-stage-card {
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%) scale(0.95);
      z-index: 28;
      display: none;
      background: rgba(34, 48, 42, 0.94);
      border: 4px solid #e8b84b;
      border-radius: 18px;
      padding: 14px 22px;
      color: #f5f0e2;
      text-align: center;
      max-width: min(400px, 88vw);
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
      pointer-events: none;
    }
    #cg-stage-card.open { display: block; }
    #cg-stage-card h2 {
      margin: 0 0 4px;
      font-family: var(--cg-display, 'Fredoka', system-ui, sans-serif);
      font-size: clamp(20px, 4vw, 28px);
      color: #ffde7a;
    }
    #cg-stage-card p {
      margin: 0;
      font-size: 14px;
      color: #ede6d4;
    }

    .cg-btn-online {
      background: linear-gradient(180deg, #8fd0a6, #4f9e79);
      color: #10261b;
      min-width: 130px;
    }
    .cg-corner-btn {
      position: absolute;
      top: max(12px, env(safe-area-inset-top, 12px));
      right: 14px;
      z-index: 5;
      min-height: 40px;
      padding: 8px 16px;
      border-radius: 12px;
      border: 3px solid #3c2618;
      background: #efe3cb;
      color: #35271a;
      font-family: var(--cg-display, 'Fredoka', system-ui, sans-serif);
      font-size: 15px;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 3px 0 #3c2618;
    }
    .cg-corner-btn:hover { filter: brightness(1.06); }

    /* Short viewport adjustments (down to 360px tall) */
    .cg-short .cg-title-banner { margin-top: 0; }
    .cg-short .cg-title-main { font-size: clamp(26px, 6vw, 40px); }
    .cg-short .cg-tagline { font-size: 12px; margin-top: 2px; }
    .cg-short .cg-title-card { padding: 9px 12px; gap: 6px; }
    .cg-short .cg-controls-grid { font-size: 11px; gap: 4px 8px; }
    .cg-short .cg-paper-card { padding: 10px 14px; }
    .cg-short .cg-stats-grid { gap: 5px; margin: 6px 0 8px; }
    .cg-short .cg-stat-box { padding: 4px 8px; }
    .cg-short .cg-stat-val { font-size: 16px; }
    .cg-short .cg-grade-badge { font-size: 16px; padding: 4px 12px; margin-bottom: 6px; }
    .cg-short .cg-btn { min-height: 44px; font-size: 16px; padding: 8px 18px; }
  `;
  document.head.appendChild(style);
}

export function createScreens(ctx) {
  ensureScreenStyles();

  const isTouch = !!ctx.config.touch;

  function controlsHtml() {
    if (isTouch) {
      return `
        <div class="cg-key-item"><span class="cg-keycap">${t('ctrl.stickKey')}</span><span>${t('ctrl.stick')}</span></div>
        <div class="cg-key-item"><span class="cg-keycap">${t('ctrl.dragKey')}</span><span>${t('ctrl.drag')}</span></div>
        <div class="cg-key-item"><span class="cg-keycap">${t('ctrl.strikeKey')}</span><span>${t('ctrl.strike')}</span></div>
        <div class="cg-key-item"><span class="cg-keycap">${t('ctrl.grabKey')}</span><span>${t('ctrl.grab')}</span></div>
      `;
    }
    return `
      <div class="cg-key-item"><span class="cg-keycap">WASD</span><span>${t('ctrl.wasd')}</span></div>
      <div class="cg-key-item"><span class="cg-keycap">Shift+WASD</span><span>${t('ctrl.roll')}</span></div>
      <div class="cg-key-item"><span class="cg-keycap">L / R Click</span><span>${t('ctrl.click')}</span></div>
      <div class="cg-key-item"><span class="cg-keycap">R Click / Space</span><span>${t('ctrl.esp')}</span></div>
    `;
  }

  // 1. Title Overlay
  const titleEl = document.createElement('div');
  titleEl.id = 'cg-title-overlay';
  titleEl.className = 'cg-overlay';
  titleEl.innerHTML = `
    <button id="cg-settings-btn" class="cg-corner-btn" type="button">${t('title.settings')}</button>
    <div class="cg-title-banner">
      <h1 class="cg-title-main">${t('title.main')}</h1>
      <p class="cg-tagline">${t('title.tagline')}</p>
    </div>
    <div class="cg-title-card">
      <div class="cg-controls-grid">${controlsHtml()}</div>
      <div id="cg-title-best" style="font-size:12px;color:#ffde7a;font-weight:700;display:none"></div>
      <div class="cg-btn-row">
        <button id="cg-play-btn" class="cg-btn cg-btn-primary" type="button">${t('title.play')}</button>
        <button id="cg-online-btn" class="cg-btn cg-btn-online" type="button">${t('title.online')}</button>
      </div>
      <div class="cg-btn-row">
        <button id="cg-admin-btn" class="cg-btn cg-btn-secondary" type="button" style="display:none">${t('title.admin')}</button>
      </div>
    </div>
  `;
  document.body.appendChild(titleEl);

  // 2. Stage Intro Card (brief non-blocking announcement)
  const stageEl = document.createElement('div');
  stageEl.id = 'cg-stage-card';
  stageEl.innerHTML = `
    <h2>${t('stage.title')}</h2>
    <p>${t('stage.sub')}</p>
  `;
  document.body.appendChild(stageEl);

  // 3. Pause Overlay
  const pauseEl = document.createElement('div');
  pauseEl.id = 'cg-pause-overlay';
  pauseEl.className = 'cg-overlay';
  pauseEl.innerHTML = `
    <div class="cg-paper-card">
      <h2 class="cg-card-head">${t('pause.head')}</h2>
      <p class="cg-card-sub">${t('pause.sub')}</p>
      <div class="cg-controls-grid" style="color:#3e2d1e;margin-bottom:14px">${controlsHtml()}</div>
      <div class="cg-btn-row">
        <button id="cg-resume-btn" class="cg-btn cg-btn-primary" type="button">${t('pause.resume')}</button>
        <button id="cg-restart-pause-btn" class="cg-btn cg-btn-secondary" type="button">${t('pause.restart')}</button>
        <button id="cg-home-pause-btn" class="cg-btn cg-btn-secondary" type="button">${t('pause.home')}</button>
        <button id="cg-sound-btn" class="cg-btn cg-btn-secondary" type="button">${t('sound.on')}</button>
      </div>
    </div>
  `;
  document.body.appendChild(pauseEl);

  // 4. Result Report Card Overlay
  const resultEl = document.createElement('div');
  resultEl.id = 'cg-result-overlay';
  resultEl.className = 'cg-overlay';
  resultEl.innerHTML = `
    <div class="cg-paper-card">
      <h2 class="cg-card-head" id="cg-res-title">${t('res.titleLose')}</h2>
      <p class="cg-card-sub" id="cg-res-sub">${t('res.subLose')}</p>
      <div class="cg-grade-badge" id="cg-res-grade">${t('grade.0')}</div>
      <div class="cg-stats-grid">
        <div class="cg-stat-box"><div class="cg-stat-label">${t('res.placement')}</div><div class="cg-stat-val" id="cg-st-place">#1 / 20</div></div>
        <div class="cg-stat-box"><div class="cg-stat-label">${t('res.kos')}</div><div class="cg-stat-val" id="cg-st-kos">0</div></div>
        <div class="cg-stat-box"><div class="cg-stat-label">${t('res.limbs')}</div><div class="cg-stat-val" id="cg-st-limbs">0</div></div>
        <div class="cg-stat-box"><div class="cg-stat-label">${t('res.hazards')}</div><div class="cg-stat-val" id="cg-st-hazards">0</div></div>
        <div class="cg-stat-box"><div class="cg-stat-label">${t('res.stickers')}</div><div class="cg-stat-val" id="cg-st-stickers">0 / 4</div></div>
        <div class="cg-stat-box"><div class="cg-stat-label">${t('res.best')}</div><div class="cg-stat-val" id="cg-st-best">#1</div></div>
      </div>
      <div class="cg-medals" id="cg-res-medals"></div>
      <div class="cg-btn-row">
        <button id="cg-again-btn" class="cg-btn cg-btn-primary" type="button">${t('res.again')}</button>
        <button id="cg-home-result-btn" class="cg-btn cg-btn-secondary" type="button">${t('res.home')}</button>
      </div>
    </div>
  `;
  document.body.appendChild(resultEl);

  const elTitleBest = titleEl.querySelector('#cg-title-best');
  const elSoundBtn = pauseEl.querySelector('#cg-sound-btn');

  let stageTimer = 0;

  function applyHeightClass() {
    const short = (window.innerHeight || 720) < 480;
    document.body.classList.toggle('cg-short', short);
  }
  applyHeightClass();
  window.addEventListener('resize', applyHeightClass);

  // Wire buttons
  titleEl.querySelector('#cg-play-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    if (ctx.start) ctx.start();
  });
  // Clicking anywhere on title overlay also starts play cleanly.
  titleEl.addEventListener('click', () => {
    if (ctx.state.phase === 'title' && ctx.start) ctx.start();
  });

  pauseEl.querySelector('#cg-resume-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    if (ctx.match) ctx.match.resume();
    if (ctx.lockPointer) ctx.lockPointer(); // 点“继续”后重新把鼠标锁回游戏里
  });
  pauseEl.querySelector('#cg-restart-pause-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    if (ctx.start) ctx.start();
  });
  elSoundBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!ctx.audio) return;
    const next = !ctx.audio.isMuted();
    ctx.audio.setMuted(next);
    elSoundBtn.textContent = next ? t('sound.off') : t('sound.on');
  });

  resultEl.querySelector('#cg-again-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    if (ctx.start) ctx.start();
  });
  // 设置按钮 & 管理后台按钮 & 回首页按钮：交给联机模块处理 / 直接回标题
  titleEl.querySelector('#cg-settings-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    if (ctx.net && ctx.net.showSettings) ctx.net.showSettings();
  });
  const adminBtn = titleEl.querySelector('#cg-admin-btn');
  if (adminBtn) {
    adminBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (ctx.net && ctx.net.openAdmin) ctx.net.openAdmin();
    });
  }
  const offlineBtn = titleEl.querySelector('#cg-online-btn');
  if (offlineBtn) {
    offlineBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (ctx.net && ctx.net.openOnline) ctx.net.openOnline();
    });
  }
  pauseEl.querySelector('#cg-home-pause-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    if (ctx.toTitle) ctx.toTitle();
  });
  resultEl.querySelector('#cg-home-result-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    if (ctx.toTitle) ctx.toTitle();
  });

  function hideAll() {
    titleEl.classList.remove('open');
    pauseEl.classList.remove('open');
    resultEl.classList.remove('open');
    stageEl.classList.remove('open');
    stageTimer = 0;
  }

  function showTitle() {
    hideAll();
    if (ctx.state.bestPlacement && ctx.state.bestPlacement <= 20) {
      elTitleBest.style.display = 'block';
      elTitleBest.textContent = t('title.best', { n: ctx.state.bestPlacement, s: ctx.state.winStreak || 0 });
    } else {
      elTitleBest.style.display = 'none';
    }
    titleEl.classList.add('open');
    if (ctx.net && ctx.net.onTitleShown) ctx.net.onTitleShown();
  }

  function showStageCard(duration = 2.6) {
    stageEl.classList.add('open');
    stageTimer = duration;
  }

  function showPause() {
    hideAll();
    if (ctx.audio) {
      elSoundBtn.textContent = ctx.audio.isMuted() ? t('sound.off') : t('sound.on');
    }
    pauseEl.classList.add('open');
  }

  // 0 = 冠军级 ... 4 = 垫底（对应 i18n grade.0..4）
  function rankFor(summary) {
    if (summary.won) return 0;
    if (summary.placement <= 3) return 1;
    if (summary.placement <= 7) return 2;
    if (summary.placement <= 13) return 3;
    return 4;
  }

  function showResult(summary) {
    hideAll();
    resultEl.querySelector('#cg-res-title').textContent = summary.won ? t('res.titleWin') : t('res.titleLose');
    resultEl.querySelector('#cg-res-sub').textContent = summary.won
      ? t('res.subWin')
      : summary.reason || t('res.subLose');
    resultEl.querySelector('#cg-res-grade').textContent = t('grade.' + rankFor(summary));
    resultEl.querySelector('#cg-st-place').textContent = `#${summary.placement} / 20`;
    resultEl.querySelector('#cg-st-kos').textContent = String(summary.kos);
    resultEl.querySelector('#cg-st-limbs').textContent = String(summary.limbsLost);
    resultEl.querySelector('#cg-st-hazards').textContent = String(summary.hazardHits);
    resultEl.querySelector('#cg-st-stickers').textContent = `${summary.stickersFound} / ${summary.stickersTotal}`;
    resultEl.querySelector('#cg-st-best').textContent = `#${summary.bestPlacement}`;

    const medalsEl = resultEl.querySelector('#cg-res-medals');
    medalsEl.innerHTML = '';
    for (const m of summary.medals || []) {
      const span = document.createElement('span');
      span.className = 'cg-medal-pill';
      span.textContent = `★ ${m}`;
      medalsEl.appendChild(span);
    }

    resultEl.classList.add('open');
  }

  function update(dt) {
    if (stageTimer > 0) {
      stageTimer -= dt;
      if (stageTimer <= 0) stageEl.classList.remove('open');
    }
  }

  return {
    showTitle,
    showStageCard,
    showPause,
    showResult,
    hideAll,
    update,
  };
}