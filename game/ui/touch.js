// 手机端 FPS 式触控：左下虚拟摇杆移动 + 右半屏滑动转视角 + 右下动作按钮（攻击 / 翻滚 / 抓取·投掷）
// 只在触屏设备或检测到触摸后启用；桌面键鼠不受影响。
import { t } from '../i18n.js';

function injectStyles() {
  if (document.getElementById('cg-touch-styles')) return;
  const st = document.createElement('style');
  st.id = 'cg-touch-styles';
  st.textContent = `
    #cg-touch { position: fixed; inset: 0; z-index: 55; pointer-events: none; display: none;
      font-family: 'Nunito', 'Microsoft YaHei', system-ui, sans-serif; user-select: none; -webkit-user-select: none; }
    #cg-touch.on { display: block; }
    #cg-touch .tzone { position: absolute; pointer-events: auto; touch-action: none; }
    #cg-touch #t-look { right: 0; top: 84px; bottom: 0; width: 56%; }
    #cg-touch #t-stick { left: 0; bottom: 0; width: 46%; height: 58%; touch-action: none; }
    #cg-touch .t-base { position: absolute; width: 128px; height: 128px; border-radius: 50%;
      background: rgba(30, 24, 18, 0.22); border: 3px solid rgba(255, 240, 210, 0.55); box-sizing: border-box;
      transform: translate(-50%, -50%); pointer-events: none; }
    #cg-touch .t-knob { position: absolute; width: 58px; height: 58px; border-radius: 50%;
      background: rgba(255, 222, 122, 0.82); border: 3px solid rgba(60, 38, 24, 0.75); box-sizing: border-box;
      transform: translate(-50%, -50%); pointer-events: none; box-shadow: 0 3px 10px rgba(0,0,0,0.3); }
    #cg-touch .t-btn { position: absolute; pointer-events: auto; touch-action: none; border-radius: 50%;
      display: flex; align-items: center; justify-content: center; text-align: center; color: #2b1d12;
      font-weight: 800; border: 3px solid #3c2618; box-shadow: 0 4px 0 #3c2618, inset 0 2px 0 rgba(255,255,255,0.35);
      box-sizing: border-box; line-height: 1.05; }
    #cg-touch .t-btn:active, #cg-touch .t-btn.down { transform: translateY(3px); box-shadow: 0 1px 0 #3c2618; filter: brightness(0.94); }
    #cg-touch #t-attack { right: 22px; bottom: 26px; width: 98px; height: 98px; font-size: 17px;
      background: radial-gradient(circle at 35% 28%, #ffb199, #e2694c); }
    #cg-touch #t-grab { right: 124px; bottom: 34px; width: 80px; height: 80px; font-size: 14px;
      background: radial-gradient(circle at 35% 28%, #ffe7a1, #e8b84b); }
    #cg-touch #t-dodge { right: 36px; bottom: 138px; width: 74px; height: 74px; font-size: 14px;
      background: radial-gradient(circle at 35% 28%, #bfe7f2, #6fb3cc); }
    #cg-touch .t-tip { position: absolute; left: 50%; bottom: 172px; transform: translateX(-50%);
      color: rgba(255, 248, 232, 0.85); font-size: 12px; font-weight: 700; text-shadow: 0 1px 3px rgba(0,0,0,0.7);
      pointer-events: none; white-space: nowrap; }
    #cg-touch.two-arm #t-grab.release { background: radial-gradient(circle at 35% 28%, #ffd0c2, #d96b52); }
  `;
  document.head.appendChild(st);
}

export function createTouchUI(ctx) {
  injectStyles();
  const input = ctx.input;
  const root = document.createElement('div');
  root.id = 'cg-touch';
  root.innerHTML =
    '<div class="tzone" id="t-look"></div>' +
    '<div class="tzone" id="t-stick"></div>' +
    '<div class="t-base" id="t-base"></div>' +
    '<div class="t-knob" id="t-knob"></div>' +
    '<div class="t-btn" id="t-dodge">' + t('btn.dodge') + '</div>' +
    '<div class="t-btn" id="t-grab">' + t('btn.grab') + '</div>' +
    '<div class="t-btn" id="t-attack">' + t('btn.attack') + '</div>' +
    '<div class="t-tip" id="t-tip">' + t('touch.tip') + '</div>';
  document.body.appendChild(root);

  const lookEl = root.querySelector('#t-look');
  const stickEl = root.querySelector('#t-stick');
  const baseEl = root.querySelector('#t-base');
  const knobEl = root.querySelector('#t-knob');
  const attackBtn = root.querySelector('#t-attack');
  const dodgeBtn = root.querySelector('#t-dodge');
  const grabBtn = root.querySelector('#t-grab');
  const tipEl = root.querySelector('#t-tip');

  let enabled = false;      // 是否处于触屏模式
  let usingTouchAt = 0;     // 最近一次触摸时间
  let stickId = null;
  let stickOriginX = 0;
  let stickOriginY = 0;
  const STICK_R = 52;
  const lookIds = new Set();
  let lastLookX = 0;
  let lastLookY = 0;
  let grabBtnId = null;
  const btnIds = new Map();

  function placeStickBase(x, y) {
    baseEl.style.left = x + 'px';
    baseEl.style.top = y + 'px';
    knobEl.style.left = x + 'px';
    knobEl.style.top = y + 'px';
  }

  function resetStick() {
    stickId = null;
    input.move(0, 0);
    const cx = window.innerWidth * 0.2;
    const cy = window.innerHeight - 110;
    placeStickBase(cx, cy);
    knobEl.style.opacity = '0.55';
    baseEl.style.opacity = '0.6';
  }

  function enable() {
    if (enabled) return;
    enabled = true;
    ctx.state.touchMode = true;
    resetStick();
  }

  // 触摸屏（粗指针）直接启用；带触摸的笔记本在第一次触摸时启用
  try {
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0) enable();
  } catch (_) {}

  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') {
      usingTouchAt = performance.now();
      enable();
    }
  }, true);

  // ---- 虚拟摇杆 ----
  stickEl.addEventListener('pointerdown', (e) => {
    if (stickId !== null) return;
    e.preventDefault();
    stickId = e.pointerId;
    try { stickEl.setPointerCapture(e.pointerId); } catch (_) {}
    stickOriginX = e.clientX;
    stickOriginY = e.clientY;
    placeStickBase(stickOriginX, stickOriginY);
    knobEl.style.opacity = '1';
    baseEl.style.opacity = '1';
  });
  stickEl.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickId) return;
    e.preventDefault();
    let dx = e.clientX - stickOriginX;
    let dy = e.clientY - stickOriginY;
    const len = Math.hypot(dx, dy);
    if (len > STICK_R) { dx = (dx / len) * STICK_R; dy = (dy / len) * STICK_R; }
    knobEl.style.left = (stickOriginX + dx) + 'px';
    knobEl.style.top = (stickOriginY + dy) + 'px';
    const nx = dx / STICK_R;
    const ny = -dy / STICK_R;
    const dead = 0.12;
    if (Math.hypot(nx, ny) < dead) input.move(0, 0);
    else input.move(nx, ny);
  });
  const endStick = (e) => {
    if (e.pointerId !== stickId) return;
    stickId = null;
    input.move(0, 0);
    const cx = window.innerWidth * 0.2;
    const cy = window.innerHeight - 110;
    placeStickBase(cx, cy);
    knobEl.style.opacity = '0.55';
    baseEl.style.opacity = '0.6';
  };
  stickEl.addEventListener('pointerup', endStick);
  stickEl.addEventListener('pointercancel', endStick);

  // ---- 右半屏滑动转视角（和桌面鼠标拖动同一手感）----
  lookEl.addEventListener('pointerdown', (e) => {
    if (lookIds.size >= 2) return;
    e.preventDefault();
    lookIds.add(e.pointerId);
    lastLookX = e.clientX;
    lastLookY = e.clientY;
    try { lookEl.setPointerCapture(e.pointerId); } catch (_) {}
  });
  lookEl.addEventListener('pointermove', (e) => {
    if (!lookIds.has(e.pointerId)) return;
    e.preventDefault();
    const dx = e.clientX - lastLookX;
    const dy = e.clientY - lastLookY;
    lastLookX = e.clientX;
    lastLookY = e.clientY;
    input.look(dx * 1.15, dy * 1.0);
  });
  const endLook = (e) => { lookIds.delete(e.pointerId); };
  lookEl.addEventListener('pointerup', endLook);
  lookEl.addEventListener('pointercancel', endLook);

  // ---- 动作按钮 ----
  function bindBtn(el, onDown, onUp) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      btnIds.set(e.pointerId, el);
      el.classList.add('down');
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      onDown(e);
    });
    const up = (e) => {
      if (btnIds.get(e.pointerId) !== el) return;
      btnIds.delete(e.pointerId);
      el.classList.remove('down');
      if (onUp) onUp(e);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
  bindBtn(attackBtn, () => input.action('attack', true));
  bindBtn(dodgeBtn, () => input.action('dodge', true));
  bindBtn(grabBtn,
    () => {
      grabBtnId = grabBtnId == null ? -1 : grabBtnId;
      input.held.grab = true;
      input.action('grabD', true);
    },
    () => {
      input.held.grab = false;
      input.action('grabU', false);
    }
  );

  let lastGrabLabel = '';

  function active() {
    return enabled && root.classList.contains('on');
  }

  function update() {
    const playing = ctx.state.phase === 'playing' && !(ctx.net && ctx.net.capturesInput && ctx.net.capturesInput());
    const show = enabled && playing;
    root.classList.toggle('on', show);
    if (!show) {
      // 只在自己（手机触控层）被显示出来时收尾；桌面模式下绝不能清掉右键的按住状态
      if (enabled && input.held.grab) { input.held.grab = false; input.action('grabU', false); }
      return;
    }
    // 根据当前状态切换抓取按钮文字：抓取 / 抓人 / 扔出 / 投掷 / 松手
    const ps = ctx.fighters && ctx.fighters.getPlayerState ? ctx.fighters.getPlayerState() : null;
    let label = t('btn.grab');
    let release = false;
    if (ps) {
      if (ps.carried) {
        label = t('btn.struggle');
      } else if (ps.carryingKid) {
        label = t('btn.throwKid'); release = true;
      } else if (ps.heldKind) { label = t('btn.throw'); release = true; }
      else if (ps.holdingMachine) { label = t('btn.letGo'); release = true; }
      else if (ps.gripDisc) { label = t('btn.letGo'); release = true; }
      else if (ps.onDisc) { label = t('btn.holdOn'); release = true; }
      else if (ps.canGrabKid) { label = t('btn.grabKid'); release = true; }
    }
    if (label !== lastGrabLabel) {
      lastGrabLabel = label;
      grabBtn.textContent = label;
    }
    grabBtn.classList.toggle('release', release);
  }

  function usingTouch() {
    return enabled || performance.now() - usingTouchAt < 4000;
  }

  return {
    root,
    update,
    active,
    usingTouch,
    isEnabled: () => enabled,
    enable,
  };
}