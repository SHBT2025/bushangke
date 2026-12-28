import './lib/platform/warmup.js';
import * as Engine from 'crayon/engine';
import { exposeBridge } from 'playlabs-boot';
import { CONFIG } from './config.js';
import { createAudio } from './systems/audio.js';
import { setupLook, updateLook } from './systems/look.js';
import { createEffects } from './systems/effects.js';
import { createWorld } from './systems/world.js';
import { createHazards } from './systems/hazards.js';
import { createFighters } from './systems/fighters.js';
import { createMatch } from './systems/match.js';
import { createHud } from './ui/hud.js';
import { createScreens } from './ui/screens.js';
import { createNet } from './net/net.js';
import { t } from './i18n.js';

// Renderer & canvas setup
const renderer = new Engine.WebGLRenderer({ antialias: !CONFIG.lite, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, CONFIG.lite ? 1.25 : 1.5));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.domElement.style.display = 'block';
renderer.domElement.style.width = '100%';
renderer.domElement.style.height = '100%';
renderer.domElement.style.position = 'fixed';
renderer.domElement.style.inset = '0';
document.body.style.margin = '0';
document.body.style.overflow = 'hidden';
document.body.style.background = '#d8cdb8';
document.body.appendChild(renderer.domElement);

const scene = new Engine.Scene();
const camera = new Engine.PerspectiveCamera(52, window.innerWidth / Math.max(1, window.innerHeight), 0.15, 320);

// Unified keyboard, mouse, and platform touch input layer
const keysDown = new Set();
const actionEdges = new Set();
const DIRECTION_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
]);
let touchMoveX = 0;
let touchMoveY = 0;

function isShiftDown() {
  return keysDown.has('ShiftLeft') || keysDown.has('ShiftRight');
}

function getKeyboardMoveAxes() {
  let kx = 0;
  let ky = 0;
  if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) kx -= 1;
  if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) kx += 1;
  if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) ky += 1;
  if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) ky -= 1;
  return { x: kx, y: ky };
}

const input = {
  platformTouch: true,
  buttons: [
    { name: 'attack', label: t('btn.attack'), hold: false },
    { name: 'dodge', label: t('btn.dodge'), hold: false },
  ],
  moveX: 0,
  moveY: 0,
  dodgeDirX: 0,
  dodgeDirY: 0,
  hasDodgeDir: false,
  lookDx: 0,
  lookDy: 0,
  move(x, y) {
    touchMoveX = Number.isFinite(x) ? x : 0;
    touchMoveY = Number.isFinite(y) ? y : 0;
  },
  look(dx, dy) {
    if (Number.isFinite(dx)) input.lookDx += dx * 1.4;
    if (Number.isFinite(dy)) input.lookDy += dy * 1.1;
  },
  action(name, down) {
    if (down) {
      if (name === 'dodge') input.hasDodgeDir = false;
      actionEdges.add(name);
    }
  },
  consumeAction(name) {
    if (actionEdges.has(name)) {
      actionEdges.delete(name);
      return true;
    }
    return false;
  },
  syncAxes() {
    const { x: kx, y: ky } = getKeyboardMoveAxes();
    input.moveX = Math.abs(touchMoveX) > 0.05 ? touchMoveX : kx;
    input.moveY = Math.abs(touchMoveY) > 0.05 ? touchMoveY : ky;
  },
};

// Shared game context
const ctx = {
  Engine,
  scene,
  camera,
  renderer,
  config: CONFIG,
  input,
  player: null,
  state: {
    phase: 'title', // 'title' | 'playing' | 'paused' | 'ended'
    won: false,
    kos: 0,
    hazardHits: 0,
    limbsLost: 0,
    stickersFound: 0,
    stickersTotal: 4,
    bestPlacement: 0,
    winStreak: 0,
    timeRemaining: CONFIG.match.duration,
    ringRadius: CONFIG.match.startRadius,
    ringPhaseIdx: 0,
    ringLabel: t('phase.0'),
  },
};

// Boot systems in dependency order
ctx.audio = createAudio(ctx);
ctx.look = setupLook(ctx);
ctx.effects = createEffects(ctx);
ctx.world = createWorld(ctx);
ctx.hazards = createHazards(ctx);
ctx.fighters = createFighters(ctx);
ctx.hud = createHud(ctx);
ctx.screens = createScreens(ctx);
ctx.match = createMatch(ctx);
ctx.hazards.bindFromWorld();
ctx.net = createNet(ctx);
// 本地调试句柄（浏览器控制台可用 window.__GAME 查看状态）
window.__GAME = ctx;
window.__NET = ctx.net;

function start() {
  if (ctx.net && ctx.net.beforeSingleStart) ctx.net.beforeSingleStart();
  actionEdges.clear();
  input.hasDodgeDir = false;
  input.dodgeDirX = 0;
  input.dodgeDirY = 0;
  ctx.match.startRun();
  if (ctx.net && ctx.net.afterSingleStart) ctx.net.afterSingleStart();
}
ctx.start = start;
ctx.toTitle = function toTitle() {
  if (ctx.net && ctx.net.onLeaveGame) ctx.net.onLeaveGame();
  ctx.match.toTitle();
};

// Expose platform bridge cleanly
exposeBridge({
  player: ctx.player,
  camera,
  scene,
  renderer,
  start,
  input,
});

// Show title card on load
ctx.screens.showTitle();

// Desktop keyboard & mouse controls
let isRightDragging = false;
let lastMouseX = 0;
let lastMouseY = 0;

window.addEventListener('keydown', (e) => {
  keysDown.add(e.code);
  // 联机界面（登录/房间/管理后台/设置）打开时，不把按键当成游戏操作
  if (ctx.net && ctx.net.capturesInput && ctx.net.capturesInput()) return;

  if (e.code === 'Enter' || e.code === 'Space') {
    if (ctx.state.phase === 'title' || ctx.state.phase === 'ended') {
      e.preventDefault();
      start();
      return;
    }
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (ctx.state.phase === 'playing') ctx.match.pause();
    else if (ctx.state.phase === 'paused') ctx.match.resume();
    return;
  }

  if (ctx.state.phase !== 'playing') return;
  const isShiftKey = e.code === 'ShiftLeft' || e.code === 'ShiftRight';
  const isDirKey = DIRECTION_KEYS.has(e.code);

  if (!e.repeat && ((isShiftKey && (getKeyboardMoveAxes().x !== 0 || getKeyboardMoveAxes().y !== 0)) || (isDirKey && (isShiftDown() || e.shiftKey)))) {
    const axes = getKeyboardMoveAxes();
    if (axes.x !== 0 || axes.y !== 0) {
      e.preventDefault();
      input.dodgeDirX = axes.x;
      input.dodgeDirY = axes.y;
      input.hasDodgeDir = true;
      actionEdges.add('dodge');
    }
  } else if (e.code === 'Space' && !e.repeat) {
    e.preventDefault();
    const axes = getKeyboardMoveAxes();
    if (axes.x !== 0 || axes.y !== 0) {
      input.dodgeDirX = axes.x;
      input.dodgeDirY = axes.y;
      input.hasDodgeDir = true;
    } else {
      input.hasDodgeDir = false;
    }
    actionEdges.add('dodge');
  } else if (e.code === 'KeyE') {
    actionEdges.add('pickup');
  } else if (e.code === 'KeyF' || e.code === 'KeyJ') {
    actionEdges.add('attack');
  } else if (e.code === 'KeyQ' || e.code === 'KeyK') {
    actionEdges.add('throw');
  }
});

window.addEventListener('keyup', (e) => {
  keysDown.delete(e.code);
});

window.addEventListener('blur', () => {
  keysDown.clear();
});

renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

renderer.domElement.addEventListener('mousedown', (e) => {
  if (ctx.state.phase === 'title') {
    start();
    return;
  }
  if (ctx.state.phase !== 'playing') return;
  if (e.button === 0) {
    actionEdges.add('attack');
    // Request pointer lock gently on desktop click for smooth aim, without requiring it
    if (!CONFIG.touch && renderer.domElement.requestPointerLock && document.pointerLockElement !== renderer.domElement) {
      try { renderer.domElement.requestPointerLock(); } catch (_) {}
    }
  } else if (e.button === 2) {
    actionEdges.add('throw');
    isRightDragging = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 2) isRightDragging = false;
});

window.addEventListener('mousemove', (e) => {
  if (ctx.state.phase !== 'playing') return;
  if (document.pointerLockElement === renderer.domElement) {
    input.lookDx += e.movementX || 0;
    input.lookDy += e.movementY || 0;
  } else if (isRightDragging) {
    input.lookDx += (e.clientX - lastMouseX) * 1.4;
    input.lookDy += (e.clientY - lastMouseY) * 1.1;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
  }
});

// Resize & Visibility handling
let needsPausedRender = false;
window.addEventListener('resize', () => {
  ctx.look.handleResize();
  if (ctx.state.phase === 'paused') needsPausedRender = true;
});

let hidden = false;
document.addEventListener('visibilitychange', () => {
  hidden = document.hidden;
  if (hidden && !window.__NO_VIS_PAUSE && ctx.state.phase === 'playing' && !(ctx.net && ctx.net.isMP && ctx.net.isMP())) {
    ctx.match.pause();
  }
});

// WebGL context loss message
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  const msg = document.createElement('div');
  msg.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#22302a;color:#f5f0e2;font:700 20px sans-serif;z-index:99;text-align:center;padding:24px';
  msg.textContent = t('err.webgl');
  document.body.appendChild(msg);
});

// Single clamped rAF loop; defer far world dressing until after the first title frame renders
let lastTime = performance.now();
let firstFrameRendered = false;

// 本地自动化测试用（仅 ?test=1 时生效）：把调试快照写进 document.body.dataset.dbg，并支持 clay-test 事件瞬移
const TEST_MODE = new URLSearchParams(window.location.search).has('test');
let dbgAccum = 0;
if (TEST_MODE) {
  window.addEventListener('clay-test', (e) => {
    const d = e.detail || {};
    if (d.cmd === 'tp' && ctx.player) {
      ctx.player.position.x = d.x;
      ctx.player.position.z = d.z;
      if (Number.isFinite(d.y)) ctx.player.position.y = d.y;
      if (typeof d.yaw === 'number') ctx.player.rotation.y = d.yaw;
    }
  });
}

function loop(now) {
  requestAnimationFrame(loop);
  if (hidden && !window.__NO_VIS_PAUSE) {
    lastTime = now;
    return;
  }

  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  if (ctx.state.phase === 'paused') {
    if (needsPausedRender) {
      needsPausedRender = false;
      ctx.look.render();
    }
    return;
  }

  const workStart = performance.now();

  input.syncAxes();
  ctx.world.update(dt);
  ctx.hazards.update(dt);
  ctx.fighters.update(dt);
  ctx.match.update(dt);
  if (ctx.net) ctx.net.update(dt);
  ctx.effects.update(dt);
  ctx.hud.update(dt);
  ctx.screens.update(dt);
  updateLook(ctx, dt, performance.now() - workStart);

  ctx.look.render();

  if (TEST_MODE) {
    dbgAccum += dt;
    if (dbgAccum >= 0.12) {
      dbgAccum = 0;
      try {
        const dbg = ctx.fighters.getDebug();
        if (ctx.net && ctx.net.debugInfo) dbg.net = ctx.net.debugInfo();
        document.body.dataset.dbg = JSON.stringify(dbg);
      } catch (_) {}
    }
  }

  if (!firstFrameRendered) {
    firstFrameRendered = true;
    ctx.world.queueDressing();
  }
}

requestAnimationFrame(loop);