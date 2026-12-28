// 联机版客户端：账户登录/注册、房间大厅、准备与倒计时、主持端快照同步、访客/旁观/上帝视角回放、管理员后台
import * as Engine from 'crayon/engine';
import { t, getLang, setLang, isZh } from '../i18n.js';

const TOKEN_KEY = 'cg_token';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function ensureNetStyles() {
  if (document.getElementById('cg-net-styles')) return;
  const style = document.createElement('style');
  style.id = 'cg-net-styles';
  style.textContent = `
    #n-overlay {
      position: fixed; inset: 0; display: none; align-items: center; justify-content: center;
      background: radial-gradient(circle at 50% 40%, rgba(25, 22, 16, 0.45), rgba(16, 13, 10, 0.78));
      z-index: 80; padding: 12px; box-sizing: border-box;
      font-family: var(--cg-body, 'Nunito', 'Microsoft YaHei', system-ui, sans-serif); color: #2b231b;
    }
    #n-overlay.open { display: flex; }
    .n-card {
      background: #f6eedc; border: 4px solid #b8844c; border-radius: 18px;
      width: min(440px, 95vw); max-height: calc(100vh - 24px); overflow-y: auto;
      padding: 16px 20px; box-sizing: border-box;
      box-shadow: 0 14px 36px rgba(15, 11, 8, 0.55), inset 0 0 0 3px rgba(217, 107, 82, 0.25);
      text-align: center;
    }
    .n-card.wide { width: min(560px, 96vw); }
    .n-card.xwide { width: min(900px, 97vw); text-align: left; }
    .n-card h2 { font-family: var(--cg-display, 'Fredoka', 'Microsoft YaHei', system-ui, sans-serif); font-size: clamp(20px, 4vw, 28px); color: #3b2618; margin: 0 0 6px; }
    .n-card h3 { font-size: 16px; color: #3b2618; margin: 14px 0 6px; border-bottom: 2px dashed rgba(139, 107, 74, 0.4); padding-bottom: 4px; }
    .n-hint { font-size: 13px; color: #6b533e; margin: 4px 0 10px; font-weight: 600; line-height: 1.5; }
    .n-sub { font-size: 12px; color: #6b533e; font-weight: 600; }
    .n-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 8px 0; text-align: left; }
    .n-row label { font-size: 13px; font-weight: 700; color: #4a3520; }
    .n-card input {
      width: 100%; box-sizing: border-box; padding: 10px 12px; margin: 5px 0;
      border: 2px solid #b08a5e; border-radius: 10px; background: #fffaf0; font-size: 16px; color: #2b231b; outline: none;
    }
    .n-card input:focus { border-color: #d96b52; }
    .n-row input { width: auto; flex: 1; min-width: 160px; margin: 0; }
    .n-btnrow { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; margin-top: 10px; }
    .n-card.xwide .n-btnrow { justify-content: flex-start; }
    .n-btn {
      min-height: 40px; padding: 8px 16px; border-radius: 12px; border: 3px solid #3c2618;
      background: #efe3cb; color: #35271a; font-family: var(--cg-display, 'Fredoka', 'Microsoft YaHei', system-ui, sans-serif);
      font-size: 15px; font-weight: 700; cursor: pointer; box-shadow: 0 3px 0 #3c2618;
    }
    .n-btn:hover { filter: brightness(1.06); }
    .n-btn:active { transform: translateY(2px); box-shadow: 0 1px 0 #3c2618; }
    .n-btn.primary { background: linear-gradient(180deg, #f5cc5b, #d99530); color: #2f1d10; }
    .n-btn.danger { background: #f0a08f; color: #4a1a10; }
    .n-btn.ghost { background: transparent; box-shadow: none; }
    .n-btn.small { min-height: 30px; padding: 3px 10px; font-size: 12px; border-width: 2px; box-shadow: 0 2px 0 #3c2618; }
    .n-btn.active { background: linear-gradient(180deg, #8fd0a6, #4f9e79); color: #10261b; }
    .n-msg { min-height: 18px; font-size: 13px; font-weight: 700; color: #a33524; margin: 4px 0; }
    .n-msg.ok { color: #2f7a4f; }
    .n-tag { display: inline-block; font-size: 11px; font-weight: 700; padding: 1px 8px; border-radius: 99px; background: #d8cdb8; color: #4a3520; vertical-align: middle; }
    .n-tag.st-idle { background: #b9dcc4; color: #1d4a2e; }
    .n-tag.st-countdown { background: #ffe08a; color: #5a3d00; }
    .n-tag.st-playing { background: #f5a58f; color: #54190a; }
    .n-tag.st-rest { background: #d8cdb8; color: #5a4a35; }
    .n-tag.st-closed { background: #b9b0a4; color: #3a332b; }
    .n-tag.me { background: #f5cc5b; color: #3b2618; }
    .n-list { display: flex; flex-direction: column; gap: 6px; margin: 8px 0; text-align: left; max-height: 38vh; overflow-y: auto; }
    .n-item { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; background: rgba(216, 205, 184, 0.45); border: 2px solid rgba(139, 107, 74, 0.3); border-radius: 11px; padding: 6px 10px; font-size: 14px; }
    .n-item .grow { flex: 1; min-width: 120px; }
    .n-bigmsg { font-family: var(--cg-display, 'Fredoka', 'Microsoft YaHei', system-ui, sans-serif); font-size: 26px; font-weight: 700; color: #b3452c; margin: 10px 0; }
    .n-headrow { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .n-stats { font-size: 15px; font-weight: 700; color: #3b2618; margin: 6px 0; }
    .n-table { width: 100%; border-collapse: collapse; font-size: 13px; margin: 6px 0; }
    .n-table th, .n-table td { padding: 5px 6px; border-bottom: 1px solid rgba(139, 107, 74, 0.3); text-align: left; }
    .n-table th { color: #6b533e; font-size: 12px; }
    .n-table tr.me td { background: rgba(245, 204, 91, 0.35); font-weight: 700; }
    .n-adm-room { background: rgba(216, 205, 184, 0.35); border: 2px solid rgba(139, 107, 74, 0.3); border-radius: 12px; padding: 8px 12px; margin: 8px 0; }
    .n-members { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
    .n-member { display: inline-flex; align-items: center; gap: 5px; background: #fffaf0; border: 1px solid #c9ad86; border-radius: 99px; padding: 2px 4px 2px 10px; font-size: 12px; }
    #n-netresult {
      position: fixed; inset: 0; display: none; align-items: center; justify-content: center;
      background: radial-gradient(circle at 50% 40%, rgba(25, 22, 16, 0.55), rgba(16, 13, 10, 0.82));
      z-index: 85; padding: 12px; box-sizing: border-box;
      font-family: var(--cg-body, 'Nunito', 'Microsoft YaHei', system-ui, sans-serif);
    }
    #n-netresult.open { display: flex; }
    #n-banner {
      position: fixed; top: max(10px, env(safe-area-inset-top, 10px)); left: 50%; transform: translateX(-50%);
      display: none; align-items: center; gap: 10px; z-index: 70;
      background: rgba(34, 48, 42, 0.92); color: #ffde7a; border: 3px solid #c79a61; border-radius: 14px;
      padding: 6px 12px; font: 700 13px/1.3 'Nunito', 'Microsoft YaHei', system-ui, sans-serif;
      max-width: 94vw; box-sizing: border-box; box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
    }
    #n-banner.show { display: flex; }
    #n-banner button { border: 2px solid #3c2618; border-radius: 9px; background: #efe3cb; color: #35271a; font-weight: 700; font-size: 12px; padding: 4px 10px; cursor: pointer; white-space: nowrap; }
    #n-toast {
      position: fixed; left: 50%; top: 18%; transform: translate(-50%, -8px); z-index: 95;
      background: rgba(34, 48, 42, 0.95); color: #fbf4e4; border: 3px solid #e8b84b; border-radius: 14px;
      padding: 8px 20px; font: 700 15px/1.4 'Nunito', 'Microsoft YaHei', system-ui, sans-serif;
      opacity: 0; pointer-events: none; transition: opacity .2s ease, transform .2s ease; max-width: 90vw; text-align: center;
    }
    #n-toast.show { opacity: 1; transform: translate(-50%, 0); }
    .n-conn {
      position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); z-index: 75;
      display: none; background: rgba(150, 40, 25, 0.92); color: #fff3e6; border-radius: 99px; padding: 5px 16px;
      font: 700 13px/1.3 'Nunito', 'Microsoft YaHei', system-ui, sans-serif;
    }
    .n-conn.show { display: block; }
  `;
  document.head.appendChild(style);
}

export function createNet(ctx) {
  ensureNetStyles();
  const { input } = ctx;
  const wsProto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const WS_URL = wsProto + '//' + location.host + '/ws';
  // GitHub Pages 只有静态文件，没有联机服务器
  const IS_STATIC_HOST = /\.github\.io$/i.test(location.hostname);

  const state = {
    token: '',
    user: null,
    ws: null,
    wsReady: false,
    wsAuthed: false,
    reconnectTimer: null,
    reconnectCount: 0,
    view: 'none', // 'none' | 'auth' | 'lobby' | 'room' | 'admin' | 'settings' | 'netresult'
    afterAuth: null, // 'online' | 'admin' | null
    rooms: [],
    room: null,
    closedRoom: null,
    adminData: null,
    adminTimer: null,
    watchRoomId: null,
    watchRoom: null,
    watchMatch: null,
    watchEnded: false,
    mp: '', // '' | 'host' | 'guest' | 'spectator' | 'watch'
    localSlot: -1,
    matchInfo: null,
    countdownSec: 10,
    queuedActs: [],
    sendAccum: 0,
    snapTimer: 0,
    events: [],
    remoteInputs: {},
    guestBell0: 0,
    clockOffset: 0,
    pingAt: 0,
    pingTimer: 0,
    result: null,
    pendingJoin: null,
    presence: '',
    authMsg: '',
    authMsgOk: false,
  };

  // ---- DOM ----
  const overlay = document.createElement('div');
  overlay.id = 'n-overlay';
  overlay.innerHTML = '<div class="n-card" id="n-panel"></div>';
  document.body.appendChild(overlay);
  const panel = overlay.querySelector('#n-panel');

  const resultEl = document.createElement('div');
  resultEl.id = 'n-netresult';
  resultEl.innerHTML = '<div class="n-card wide" id="n-result-panel"></div>';
  document.body.appendChild(resultEl);

  const banner = document.createElement('div');
  banner.id = 'n-banner';
  banner.innerHTML = '<span id="n-banner-text"></span><button type="button" id="n-banner-btn"></button>';
  document.body.appendChild(banner);

  const toastEl = document.createElement('div');
  toastEl.id = 'n-toast';
  document.body.appendChild(toastEl);

  const connEl = document.createElement('div');
  connEl.id = 'n-conn';
  connEl.className = 'n-conn';
  document.body.appendChild(connEl);

  let toastTimer = 0;
  function netToast(text, ms = 2600) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    toastTimer = ms / 1000;
  }

  // ---- 设置（语言 / 声音） ----
  function showSettings() {
    state.view = 'settings';
    renderOverlay();
  }

  function toggleSound() {
    if (!ctx.audio) return;
    ctx.audio.setMuted(!ctx.audio.isMuted());
    renderOverlay();
  }

  // ---- HTTP helper ----
  async function api(pathname, opts = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (state.token) headers.Authorization = 'Bearer ' + state.token;
    let res;
    try {
      res = await fetch(pathname, {
        method: opts.method || 'GET',
        headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        cache: 'no-store',
      });
    } catch (e) {
      return { status: 0, data: { ok: false, code: 'network' } };
    }
    let data = null;
    try { data = await res.json(); } catch (_) {}
    return { status: res.status, data: data || {} };
  }

  function saveToken(tok) {
    state.token = tok || '';
    try {
      if (tok) localStorage.setItem(TOKEN_KEY, tok);
      else localStorage.removeItem(TOKEN_KEY);
    } catch (_) {}
  }

  function logoutLocal() {
    saveToken('');
    state.user = null;
    state.afterAuth = null;
    updateAdminBtn();
  }

  // ---- WebSocket ----
  function sendWs(obj) {
    if (state.ws && state.ws.readyState === 1) {
      try { state.ws.send(JSON.stringify(obj)); return true; } catch (_) {}
    }
    return false;
  }

  function ensureWs() {
    if (!state.token) return;
    if (state.ws && (state.ws.readyState === 0 || state.ws.readyState === 1)) return;
    let ws;
    try {
      ws = new WebSocket(WS_URL + '?token=' + encodeURIComponent(state.token));
    } catch (_) {
      scheduleReconnect();
      return;
    }
    state.ws = ws;
    ws.onopen = () => {
      if (state.ws !== ws) return;
      state.wsReady = true;
      state.reconnectCount = 0;
      connEl.classList.remove('show');
      if (state.presence === 'single') sendWs({ t: 'hello', mode: 'single' });
      if (state.pendingJoin) {
        const id = state.pendingJoin;
        state.pendingJoin = null;
        sendWs({ t: 'join', roomId: id });
      }
    };
    ws.onmessage = (ev) => {
      if (state.ws !== ws) return;
      let msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      try { handleMessage(msg); } catch (err) { console.error('[net] handle error', err); }
    };
    ws.onclose = () => {
      if (state.ws !== ws) return;
      state.ws = null;
      state.wsReady = false;
      onWsDown();
      if (state.token) scheduleReconnect();
    };
    ws.onerror = () => {};
  }

  function scheduleReconnect() {
    if (state.reconnectTimer) return;
    state.reconnectCount++;
    if (state.reconnectCount === 1) connEl.textContent = t('net.reconnecting');
    connEl.classList.add('show');
    const delay = Math.min(5000, 1200 + state.reconnectCount * 600);
    state.reconnectTimer = setTimeout(async () => {
      state.reconnectTimer = null;
      if (!state.token) { connEl.classList.remove('show'); return; }
      // 先验证 token 是否还有效
      const me = await api('/api/me');
      if (me.status === 401) {
        logoutLocal();
        connEl.classList.remove('show');
        exitMPToTitle();
        state.view = 'auth';
        state.authMsg = t('auth.pleaseLogin');
        renderOverlay();
        return;
      }
      if (me.data && me.data.ok) {
        state.user = me.data.user;
        state.rooms = me.data.rooms || state.rooms;
        updateAdminBtn();
        if (state.view === 'admin') renderOverlay();
      }
      ensureWs();
    }, delay);
  }

  function onWsDown() {
    connEl.textContent = t('net.reconnecting');
    connEl.classList.add('show');
    // 主持端断线：本局无法继续
    if (state.mp !== '') {
      // 等服务器 abort 或重连后房间状态兜底（服务器会自动中止主持端掉线的对局）
    }
  }

  function exitMPToTitle() {
    state.mp = '';
    state.localSlot = -1;
    state.matchInfo = null;
    hideBanner();
    resultEl.classList.remove('open');
    ctx.match.toTitle();
  }

  // ---- 消息处理 ----
  function handleMessage(msg) {
    switch (msg.t) {
      case 'auth': {
        state.wsAuthed = true;
        state.user = msg.user;
        state.countdownSec = msg.countdownSec || 10;
        updateAdminBtn();
        break;
      }
      case 'me': {
        state.user = msg.user;
        updateAdminBtn();
        break;
      }
      case 'pong': {
        if (msg.now && state.pingAt) state.clockOffset = msg.now - (state.pingAt + Date.now()) / 2;
        break;
      }
      case 'rooms': {
        state.rooms = msg.rooms || [];
        if (state.view === 'lobby') renderOverlay();
        if (state.view === 'room' && state.closedRoom) {
          const fresh = state.rooms.find((r) => r.id === state.closedRoom.id);
          if (fresh) { state.closedRoom = fresh; renderOverlay(); }
        }
        break;
      }
      case 'joined': {
        state.closedRoom = null;
        break;
      }
      case 'room': {
        const r = msg.room;
        const mine = !!(state.user && r.members && r.members.some((m) => m.uid === state.user.id));
        if (mine) {
          if (r.open) {
            state.room = r;
            state.closedRoom = null;
          } else {
            // 房间被关闭 / 到点休息：房间内的人看到关闭提示；重新开放后自动回到房间
            state.closedRoom = r;
            state.room = null;
          }
        }
        if (state.view === 'room' && mine) {
          renderOverlay();
        }
        // 中途进入已有对局的房间：自动进入观战/参战视图
        if (mine && state.mp === '' && r.state === 'playing' && r.match && state.view !== 'admin') {
          if (r.match.participants.some((p) => p.uid === state.user.id)) {
            const slot = r.match.participants.findIndex((p) => p.uid === state.user.id);
            if (slot === 0) beginHostMatch(r.match);
            else beginClientView('guest', r.match, slot);
          } else {
            beginClientView('spectator', r.match, -1);
          }
        }
        if (state.mp === 'watch' && state.watchRoomId === r.id) {
          state.watchRoom = r;
          updateWatchBanner();
        }
        break;
      }
      case 'room_closed': {
        state.closedRoom = msg.room;
        state.room = null;
        state.view = 'room';
        renderOverlay();
        break;
      }
      case 'room_left': {
        state.room = null;
        break;
      }
      case 'start': {
        if (msg.watcher) {
          if (state.mp === 'watch' && state.watchRoomId === msg.roomId) onWatchStart(msg.match);
          break;
        }
        const match = msg.match;
        state.matchInfo = match;
        const myUid = msg.you || (state.user && state.user.id);
        const slot = match.participants.findIndex((p) => p.uid === myUid);
        if (msg.youAreHost || slot === 0) beginHostMatch(match);
        else if (slot > 0) beginClientView('guest', match, slot);
        else beginClientView('spectator', match, -1);
        break;
      }
      case 'i': {
        if (state.mp !== 'host') break;
        applyRemotePacket(msg.slot, msg.d);
        break;
      }
      case 's2c': {
        onSnapshot(msg.d);
        break;
      }
      case 'end': {
        onEnd(msg.result);
        break;
      }
      case 'abort': {
        onAbort(msg.reason);
        break;
      }
      case 'kicked': {
        if (msg.reason === 'kicked_by_admin') netToast(t('room.kickedAdmin', { name: msg.roomName || '' }), 3500);
        else if (msg.reason === 'login_elsewhere') netToast(t('room.kickedElsewhere'), 3000);
        else if (msg.reason === 'room_deleted') netToast(t('room.kickedDeleted'), 3000);
        state.room = null;
        if (state.mp === 'guest' || state.mp === 'spectator') {
          exitMPToTitle();
          state.mp = '';
          state.view = 'lobby';
          sendWs({ t: 'list' });
          renderOverlay();
        } else if (state.view === 'room') {
          state.view = 'lobby';
          sendWs({ t: 'list' });
          renderOverlay();
        }
        break;
      }
      case 'account_deleted': {
        logoutLocal();
        exitMPToTitle();
        state.view = 'auth';
        state.authMsg = '';
        renderOverlay();
        netToast(t('auth.pleaseLogin'), 3000);
        break;
      }
      case 'watch_ok': {
        state.watchRoom = msg.room;
        state.watchRoomId = msg.room.id;
        beginWatchIdle(msg.room);
        break;
      }
      case 'error': {
        if (msg.code === 'room_full') netToast(t('err.room_full'));
        else if (msg.code === 'no_room') { state.view = 'lobby'; sendWs({ t: 'list' }); renderOverlay(); }
        break;
      }
      default:
        break;
    }
  }

  // ---- 主持端（host）流程 ----
  function beginHostMatch(match) {
    state.mp = 'host';
    state.localSlot = 0;
    state.matchInfo = match;
    state.events = [];
    state.snapTimer = 0;
    state.remoteInputs = {};
    hideBanner();
    resultEl.classList.remove('open');
    overlay.classList.remove('open');
    state.view = 'none';
    ctx.fighters.clearRemoteInputs();
    for (let s = 1; s < match.participants.length; s++) {
      const ri = { mx: 0, mz: 0, ax: 0, az: 1, acts: [] };
      state.remoteInputs[s] = ri;
      ctx.fighters.setRemoteInput(s, ri);
    }
    ctx.fighters.setLocalSlot(0);
    state.queuedActs.length = 0;
    ctx.match.startRun({ mp: true });
    applyLabelsFromMatch(match);
    if (ctx.hud) ctx.hud.showToast(t('net.matchStart'), 1.8);
    if (ctx.lockPointer) ctx.lockPointer(); // 默认进对局就锁定鼠标控制方向
  }

  // 联机比赛头顶标签：人类参赛者显示自己的用户名，其余 NPC 统一显示「人工智能」
  function applyLabelsFromMatch(match) {
    if (!ctx.fighters || typeof ctx.fighters.applyMatchLabels !== 'function') return;
    const total = (ctx.config && ctx.config.fighters && ctx.config.fighters.totalCount) || 20;
    const arr = [];
    for (let i = 0; i < total; i++) arr.push('__NPC__');
    const ps = (match && match.participants) || [];
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      const slot = p && typeof p.slot === 'number' ? p.slot : i;
      if (slot >= 0 && slot < total) arr[slot] = p.name || '';
    }
    ctx.fighters.applyMatchLabels(arr);
  }
  function clearLabels() {
    if (ctx.fighters && typeof ctx.fighters.clearMatchLabels === 'function') ctx.fighters.clearMatchLabels();
  }

  function pushHostEvent(ev) {
    if (state.mp !== 'host') return;
    state.events.push(ev);
    if (state.events.length > 80) state.events.splice(0, state.events.length - 80);
  }

  function applyRemotePacket(slot, d) {
    if (!d) return;
    const ri = state.remoteInputs[slot];
    if (!ri) return;
    ri.mx = Number(d.mx) || 0;
    ri.mz = Number(d.mz) || 0;
    ri.ax = Number(d.ax) || 0;
    ri.az = Number(d.az) || 0;
    ri.gh = !!d.gh;
    if (Array.isArray(d.acts)) {
      for (const a of d.acts) {
        if (a && typeof a.k === 'string') ri.acts.push(a);
      }
      if (ri.acts.length > 24) ri.acts.splice(0, ri.acts.length - 24);
    }
  }

  function torsoRatio(f) {
    const L = f.rig && f.rig.limbs;
    if (!L || !L.torso) return 0;
    return Math.max(0, L.torso.hp / L.torso.maxHp);
  }

  function hostFinishMatch() {
    const fs = ctx.fighters.getAll();
    const elim = ctx.fighters.getElimOrder();
    const order = [];
    const alive = [];
    for (let i = 0; i < fs.length; i++) if (fs[i].alive) alive.push(i);
    alive.sort((a, b) => torsoRatio(fs[b]) - torsoRatio(fs[a]));
    for (const i of alive) order.push(i);
    for (let i = elim.length - 1; i >= 0; i--) if (elim[i] >= 0 && !order.includes(elim[i])) order.push(elim[i]);
    for (let i = 0; i < fs.length; i++) if (!order.includes(i)) order.push(i);
    const ranking = order.map((fi, idx) => ({ slot: fi, place: idx + 1, kos: fs[fi].kos || 0 }));
    sendWs({ t: 'h2s_end', result: { ranking } });
    state.snapTimer = 1e9; // 停止发送快照
  }

  // ---- 访客 / 旁观 / 上帝视角（客户端回放） ----
  function beginClientView(kind, match, slot) {
    state.mp = kind; // 'guest' | 'spectator'
    state.localSlot = slot;
    state.matchInfo = match;
    state.queuedActs.length = 0;
    state.sendAccum = 0;
    state.guestBell0 = -1;
    resultEl.classList.remove('open');
    overlay.classList.remove('open');
    state.view = 'none';
    ctx.fighters.clearRemoteInputs();
    ctx.match.startRun({ mp: true, noHints: true, hideHud: kind !== 'guest' });
    applyLabelsFromMatch(match);
    if (kind === 'guest') {
      ctx.fighters.setLocalSlot(slot);
      if (ctx.hud) ctx.hud.setVisible(true);
      hideBanner();
      if (ctx.hud) ctx.hud.showToast(t('net.matchStart'), 1.6);
      if (ctx.lockPointer) ctx.lockPointer(); // 默认进对局就锁定鼠标控制方向
    } else {
      ctx.state.phase = 'watching';
      if (ctx.hud) ctx.hud.setVisible(false);
      showBanner(t('net.spectating'), '');
    }
  }

  function beginWatchIdle(room) {
    state.mp = 'watch';
    state.watchEnded = false;
    state.localSlot = -1;
    state.matchInfo = null;
    state.watchMatch = null;
    resultEl.classList.remove('open');
    overlay.classList.remove('open');
    state.view = 'none';
    ctx.fighters.clearRemoteInputs();
    ctx.match.startRun({ mp: true, noHints: true, hideHud: true });
    ctx.state.phase = 'watching';
    if (ctx.hud) ctx.hud.setVisible(false);
    updateWatchBanner();
  }

  function onWatchStart(match) {
    state.watchEnded = false;
    state.matchInfo = match;
    state.watchMatch = match;
    state.guestBell0 = -1;
    ctx.match.startRun({ mp: true, noHints: true, hideHud: true });
    applyLabelsFromMatch(match);
    ctx.state.phase = 'watching';
    if (ctx.hud) ctx.hud.setVisible(false);
    updateWatchBanner();
  }

  const VOCAL_TIERS = ['light', 'yelp', 'scream', 'cry'];

  function onSnapshot(d) {
    if (!d || !Array.isArray(d.fs)) return;
    if (state.mp !== 'guest' && state.mp !== 'spectator' && state.mp !== 'watch') return;
    const fs = ctx.fighters.getAll();
    const ACT = ctx.fighters.ACT_NAMES;
    if (state.mp !== 'guest' && ctx.state.phase !== 'watching') ctx.state.phase = 'watching';
    for (let i = 0; i < fs.length && i < d.fs.length; i++) {
      const a = d.fs[i];
      const f = fs[i];
      if (!a) continue;
      f.netTarget = { x: a[0], y: a[1], z: a[2], face: a[3] };
      const act = ACT[a[4]] || 'none';
      f.action = act;
      f.actionTime = a[5];
      f.actionDuration = a[6];
      f.netSpeed = a[12] || 0;
      const bits = a[7];
      const L = f.rig.limbs;
      if (L.armL.attached && !(bits & 1)) f.rig.severLimb('armL', null);
      if (L.armR.attached && !(bits & 2)) f.rig.severLimb('armR', null);
      if (L.legL.attached && !(bits & 4)) f.rig.severLimb('legL', null);
      if (L.legR.attached && !(bits & 8)) f.rig.severLimb('legR', null);
      if (L.torso.attached && !(bits & 16)) L.torso.attached = false;
      const hp = a[8];
      if (hp) {
        L.armL.hp = (hp[0] / 100) * L.armL.maxHp;
        L.armR.hp = (hp[1] / 100) * L.armR.maxHp;
        L.legL.hp = (hp[2] / 100) * L.legL.maxHp;
        L.legR.hp = (hp[3] / 100) * L.legR.maxHp;
        L.torso.hp = (hp[4] / 100) * L.torso.maxHp;
      }
      const hc = a[9];
      const HK = [null, 'rock', 'chair', 'pot', 'cactus'];
      f.heldPickup = hc === 0 ? null : { kind: HK[hc] || 'rock', uses: a[10] || 0 };
      const fl = a[11];
      f.alive = !!(fl & 1);
      f.airborne = !!(fl & 2);
      f.onSlide = !!(fl & 4);
      f.outsideRing = !!(fl & 8);
      f.invuln = (fl & 16) ? 0.5 : 0;
      f.netFlags = fl;
    }
    // 名字标签 / 飞碟转椅转速 / 胖老师状态
    if (typeof ctx.fighters.applyNetSnapshotExtras === 'function') ctx.fighters.applyNetSnapshotExtras(d);

    // 道具（石头/椅子）：位置、持有者、飞行状态
    const pks = ctx.world.getManifest().pickups;
    const dk = d.pk || [];
    for (let i = 0; i < pks.length && i < dk.length; i++) {
      const p = pks[i];
      const a = dk[i];
      const st = a[0];
      if (st === 1) {
        const slot = a[5];
        const f = fs[slot];
        p.state = 'held';
        p.root.visible = true;
        if (f && f.netTarget) {
          const tg = f.netTarget;
          p.netTarget = {
            x: tg.x + Math.sin(tg.face) * 0.32,
            y: tg.y + 0.95,
            z: tg.z + Math.cos(tg.face) * 0.32,
            ry: tg.face + Math.PI,
          };
        }
      } else {
        p.state = st === 2 ? 'thrown' : 'ground';
        p.root.visible = true;
        p.netTarget = { snap: true, x: a[1], y: a[2], z: a[3], ry: a[4] };
      }
    }

    // 玻璃窗
    const gm = d.gm || 0;
    const panes = (ctx.world.classrooms && ctx.world.classrooms.panes) || [];
    for (let i = 0; i < panes.length && i < 30; i++) {
      const broken = !!(gm & (1 << i));
      const pane = panes[i];
      if (broken && !pane.broken) {
        pane.broken = true;
        if (pane.mesh) pane.mesh.visible = false;
        const pos = new Engine.Vector3(pane.cx, pane.cy, pane.cz);
        if (ctx.effects && typeof ctx.effects.burstGlass === 'function') ctx.effects.burstGlass(pos, 0, 0.45, 36);
        if (ctx.audio) ctx.audio.play('glassSmash', { pos, vol: 1.0 });
      } else if (!broken && pane.broken) {
        pane.broken = false;
        if (pane.mesh) pane.mesh.visible = true;
      }
    }

    // 铃铛被撞响
    if (typeof d.bh === 'number') {
      if (state.guestBell0 < 0) state.guestBell0 = d.bh;
      else if (d.bh > state.guestBell0) {
        state.guestBell0 = d.bh;
        const bellPos = new Engine.Vector3(0, 1.95, -0.12);
        if (ctx.world && typeof ctx.world.ringBell === 'function') ctx.world.ringBell();
        if (ctx.audio) ctx.audio.play('bell', { pos: bellPos, vol: 1.0 });
        if (ctx.effects && typeof ctx.effects.ringBellPulse === 'function') ctx.effects.ringBellPulse();
      }
    }

    // 事件（受击 / 击倒）→ 回放星爆特效 + 分级叫声
    if (Array.isArray(d.ev)) {
      for (const e of d.ev) {
        if (!e || !e.length) continue;
        if (e[0] === 'h') {
          const slot = e[1];
          const f = fs[slot];
          const pos = new Engine.Vector3(e[2], e[3], e[4]);
          if (f && f.rig) { f.rig.flashHit(0.15); f.rig.hitSquash = 0.7; }
          if (ctx.effects) {
            ctx.effects.hitSpark(pos, e[5] || 1, !!e[6]);
            if (f && ctx.effects.burstClay) ctx.effects.burstClay(pos, f.rig.clayHex, e[6] ? 10 : 6, !!e[6]);
          }
          if (ctx.audio) ctx.audio.playVoice(VOCAL_TIERS[e[7]] || 'light', { pos, fighterId: f ? f.id : 'rival-1', vol: 1.0 });
        } else if (e[0] === 'k') {
          const slot = e[1];
          const f = fs[slot];
          const pos = new Engine.Vector3(e[2], e[3], e[4]);
          if (ctx.audio) {
            ctx.audio.play('ko', { pos, vol: 0.9 });
            ctx.audio.playVoice('cry', { pos, fighterId: f ? f.id : 'rival-1', ko: true, vol: 1.0 });
          }
          if (ctx.effects && f && ctx.effects.burstClay) {
            ctx.effects.burstClay(new Engine.Vector3(e[2], e[3] + 0.9, e[4]), f.rig.clayHex, 20, true);
          }
        }
      }
    }

    ctx.match.applyNetState(d);
  }

  // ---- 结算 / 中断 ----
  function onEnd(result) {
    if (!result || !Array.isArray(result.ranking)) return;
    const wasWatch = state.mp === 'watch';
    state.result = result;
    state.mp = '';
    state.localSlot = -1;
    state.snapTimer = 0;
    state.events = [];
    ctx.fighters.clearRemoteInputs();
    if (wasWatch) {
      state.watchEnded = true;
      // 管理员上帝视角：不弹结算面板，只更新横幅
      if (ctx.hud) ctx.hud.setVisible(false);
      ctx.state.phase = 'watching';
      updateWatchBanner();
      return;
    }
    if (ctx.hud) ctx.hud.setVisible(false);
    ctx.state.phase = 'ended';
    state.view = 'netresult';
    renderNetResult();
    resultEl.classList.add('open');
  }

  function onAbort(reason) {
    if (state.mp === 'watch') {
      state.watchMatch = null;
      updateWatchBanner();
      return;
    }
    if (state.mp === '') return;
    state.mp = '';
    state.localSlot = -1;
    state.matchInfo = null;
    ctx.fighters.clearRemoteInputs();
    clearLabels();
    ctx.match.toTitle();
    if (state.room) { state.view = 'room'; renderOverlay(); }
    else { state.view = 'lobby'; sendWs({ t: 'list' }); renderOverlay(); }
    netToast(t('net.aborted'), 3000);
  }

  // ---- 上帝视角相机 ----
  const god = { angle: 0.55, radius: 34, height: 30, dragging: false, lastX: 0, auto: true };
  function isGodView() {
    return state.mp === 'watch' || state.mp === 'spectator';
  }
  const vGodPos = new Engine.Vector3();
  const vGodLook = new Engine.Vector3();
  function updateGodCamera(dt) {
    if (god.dragging) {
      // 拖动时暂停自动旋转
    } else {
      god.angle += dt * 0.07;
    }
    vGodPos.set(Math.sin(god.angle) * god.radius, god.height, Math.cos(god.angle) * god.radius);
    vGodLook.set(0, 0.8, -3);
    const cam = ctx.camera;
    cam.position.lerp(vGodPos, Math.min(1, dt * 2.5));
    cam.lookAt(vGodLook);
    if (Math.abs(cam.fov - 56) > 0.15) {
      cam.fov += (56 - cam.fov) * Math.min(1, dt * 3);
      cam.updateProjectionMatrix();
    }
  }

  // 上帝视角：拖动转圈、滚轮缩放
  const dom = ctx.renderer.domElement;
  dom.addEventListener('mousedown', (e) => {
    if (!isGodView()) return;
    god.dragging = true;
    god.lastX = e.clientX;
  });
  window.addEventListener('mousemove', (e) => {
    if (!isGodView() || !god.dragging) return;
    const dx = e.clientX - god.lastX;
    god.lastX = e.clientX;
    god.angle -= dx * 0.006;
  });
  window.addEventListener('mouseup', () => { god.dragging = false; });
  dom.addEventListener('wheel', (e) => {
    if (!isGodView()) return;
    e.preventDefault();
    god.radius = Math.max(13, Math.min(64, god.radius + e.deltaY * 0.02));
    god.height = 10 + god.radius * 0.62;
  }, { passive: false });

  // ---- 横幅 ----
  let bannerBtnAction = '';
  function showBanner(text, btnLabel) {
    banner.querySelector('#n-banner-text').textContent = text;
    const btn = banner.querySelector('#n-banner-btn');
    btn.textContent = btnLabel || '';
    btn.style.display = btnLabel ? 'inline-block' : 'none';
    banner.classList.add('show');
  }
  function hideBanner() {
    banner.classList.remove('show');
  }
  function updateWatchBanner() {
    if (state.mp !== 'watch') return;
    const r = (state.room && state.room.id === state.watchRoomId ? state.room : state.watchRoom) || { name: '#' + state.watchRoomId };
    const name = r.name;
    let text;
    if (r.state === 'playing' && r.match) {
      text = t('adm.watchBanner', { name, n: r.match.participants ? r.match.participants.length : 0 });
    } else if (state.watchEnded && r.lastResult && (r.lastResult.winnerName || r.lastResult.winnerIsNpc)) {
      text = t('adm.watchEnded', { name, winner: r.lastResult.winnerIsNpc ? t('npc.name') : r.lastResult.winnerName });
    } else {
      text = t('adm.watchIdle', { name });
    }
    bannerBtnAction = 'stopwatch';
    showBanner(text, t('adm.room.stopWatch'));
  }
  banner.querySelector('#n-banner-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    if (bannerBtnAction === 'stopwatch') stopWatching();
  });

  function stopWatching() {
    if (state.watchRoomId) sendWs({ t: 'unwatch', roomId: state.watchRoomId });
    state.watchRoomId = null;
    state.watchRoom = null;
    state.watchMatch = null;
    state.mp = '';
    hideBanner();
    ctx.match.toTitle();
    openAdmin();
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && state.mp === 'watch') {
      e.preventDefault();
      stopWatching();
    }
  });

  // ---- 联机入口 / 房间操作 ----
  function updateAdminBtn() {
    const btn = document.getElementById('cg-admin-btn');
    if (!btn) return;
    btn.style.display = state.user && state.user.isAdmin ? 'inline-flex' : 'none';
  }

  function openOnline() {
    if (IS_STATIC_HOST) { netToast(t('net.pagesOnly'), 6500); return; }
    if (!state.token || !state.user) {
      state.afterAuth = 'online';
      state.view = 'auth';
      state.authMsg = '';
      renderOverlay();
      if (state.token && !state.user) fetchMeThen();
      return;
    }
    state.afterAuth = null;
    enterRoom(1);
  }

  async function fetchMeThen() {
    const me = await api('/api/me');
    if (me.data && me.data.ok) {
      state.user = me.data.user;
      state.rooms = me.data.rooms || [];
      state.countdownSec = me.data.countdownSec || 10;
      updateAdminBtn();
      ensureWs();
      if (state.view === 'auth' && state.afterAuth === 'online' && state.user) openOnline();
    } else if (me.status === 401) {
      logoutLocal();
    } else if (state.view === 'auth') {
      state.authMsg = t('err.network');
      renderOverlay();
    }
  }

  function enterRoom(id) {
    state.closedRoom = null;
    state.room = null;
    state.view = 'room';
    renderOverlay();
    ensureWs();
    if (state.wsReady) sendWs({ t: 'join', roomId: id });
    else state.pendingJoin = id;
  }

  function openLobby() {
    state.view = 'lobby';
    state.closedRoom = null;
    renderOverlay();
    ensureWs();
    if (state.wsReady) sendWs({ t: 'list' });
    else api('/api/rooms').then((r) => { if (r.data && r.data.rooms) { state.rooms = r.data.rooms; if (state.view === 'lobby') renderOverlay(); } });
  }

  function leaveRoomToLobby() {
    sendWs({ t: 'leave' });
    state.room = null;
    openLobby();
  }

  function backToTitle() {
    if (state.view === 'admin' || state.view === 'lobby' || state.view === 'room') {
      if (state.room && (state.view === 'room')) sendWs({ t: 'leave' });
      state.room = null;
      state.closedRoom = null;
    }
    resultEl.classList.remove('open');
    state.view = 'none';
    renderOverlay();
    ctx.match.toTitle();
  }

  function openAdmin() {
    if (!state.user || !state.user.isAdmin) return;
    state.view = 'admin';
    renderOverlay();
    ensureWs();
    fetchAdmin();
    if (!state.adminTimer) {
      state.adminTimer = setInterval(() => {
        if (state.view === 'admin') fetchAdmin();
      }, 2500);
    }
  }

  async function fetchAdmin() {
    const r = await api('/api/admin/overview');
    if (r.status === 401 || r.status === 403) { state.view = 'auth'; renderOverlay(); return; }
    if (r.data && r.data.ok) {
      state.adminData = r.data;
      if (state.view === 'admin') renderOverlay();
    }
  }

  // ---- 渲染：外层面板 ----
  function setAuthMsg(text, ok = false) {
    state.authMsg = text || '';
    state.authMsgOk = ok;
    const el = panel.querySelector('#n-auth-msg');
    if (el) { el.textContent = state.authMsg; el.className = 'n-msg' + (ok ? ' ok' : ''); }
  }

  function scheduleText(schedule) {
    return (schedule || []).map((w) => w.start + '-' + w.end).join(', ');
  }

  function fmtBeijingTime(ts) {
    const d = new Date(ts + 8 * 3600 * 1000);
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mm = String(d.getUTCMinutes()).padStart(2, '0');
    return hh + ':' + mm;
  }
  function fmtBeijingDate(ts) {
    const d = new Date(ts + 8 * 3600 * 1000);
    const p = (n) => String(n).padStart(2, '0');
    return p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
  }
  function sameBeijingDay(a, b) {
    const da = new Date(a + 8 * 3600 * 1000);
    const db = new Date(b + 8 * 3600 * 1000);
    return da.getUTCFullYear() === db.getUTCFullYear() && da.getUTCMonth() === db.getUTCMonth() && da.getUTCDate() === db.getUTCDate();
  }

  function nextOpenLine(room) {
    if (!room || !room.nextOpenAt) return '';
    const now = Date.now() + state.clockOffset;
    const key = sameBeijingDay(room.nextOpenAt, now) ? 'room.closedNextToday' : 'room.closedNextTomorrow';
    return t(key, { time: fmtBeijingTime(room.nextOpenAt) });
  }

  function roomStatusKey(r) {
    if (!r.enabled) return { cls: 'closed', key: 'lobby.state.closed' };
    if (!r.open) return { cls: 'rest', key: 'lobby.state.rest' };
    if (r.state === 'playing') return { cls: 'playing', key: 'lobby.state.playing' };
    if (r.state === 'countdown') return { cls: 'countdown', key: 'lobby.state.countdown' };
    return { cls: 'idle', key: 'lobby.state.idle' };
  }

  function roomSubLine(r) {
    const parts = [];
    if (!r.open) {
      if (r.reason === 'closed') parts.push(t('adm.room.closedTag'));
      else {
        parts.push(scheduleText(r.schedule) || '-');
        const nl = nextOpenLine(r);
        if (nl) parts.push(nl);
      }
    } else {
      parts.push(t('lobby.people', { n: r.members ? r.members.length : 0 }));
      if (r.schedule && r.schedule.length) parts.push(scheduleText(r.schedule));
      else parts.push(t('lobby.alwaysOpen'));
    }
    return parts.join(' · ');
  }

  function renderOverlay() {
    const view = state.view;
    if (view === 'none' || view === 'netresult') {
      overlay.classList.remove('open');
      return;
    }
    overlay.classList.add('open');

    if (view === 'settings') {
      panel.className = 'n-card';
      const zh = getLang() === 'zh';
      const muted = ctx.audio ? ctx.audio.isMuted() : false;
      panel.innerHTML =
        '<h2>' + esc(t('set.title')) + '</h2>' +
        '<div class="n-row"><label>' + esc(t('set.lang')) + '</label>' +
          '<div class="n-btnrow" style="margin:0">' +
            '<button class="n-btn' + (zh ? ' active' : '') + '" data-act="lang" data-v="zh" type="button">中文</button>' +
            '<button class="n-btn' + (!zh ? ' active' : '') + '" data-act="lang" data-v="en" type="button">English</button>' +
          '</div></div>' +
        '<p class="n-hint">' + esc(t('set.langHint')) + '</p>' +
        '<div class="n-row"><label>' + esc(t('set.sound')) + '</label>' +
          '<button class="n-btn" data-act="sound" type="button">' + esc(muted ? t('sound.off') : t('sound.on')) + '</button></div>' +
        '<div class="n-btnrow"><button class="n-btn primary" data-act="close" type="button">' + esc(t('set.close')) + '</button></div>';
      return;
    }

    if (view === 'auth') {
      panel.className = 'n-card';
      panel.innerHTML =
        '<h2>' + esc(t('auth.title')) + '</h2>' +
        '<p class="n-hint">' + esc(t('auth.hint')) + '</p>' +
        '<input id="n-user" name="username" maxlength="16" autocomplete="username" autocapitalize="off" placeholder="' + esc(t('auth.user')) + '">' +
        '<div style="display:flex;gap:8px;align-items:center">' +
          '<input id="n-pass" name="password" type="password" maxlength="64" autocomplete="current-password" placeholder="' + esc(t('auth.pass')) + '" style="flex:1">' +
          '<button class="n-btn small ghost" id="n-pass-eye" type="button" style="white-space:nowrap">' + esc(t('auth.showPass')) + '</button>' +
        '</div>' +
        '<div id="n-auth-msg" class="n-msg' + (state.authMsgOk ? ' ok' : '') + '">' + esc(state.authMsg || '') + '</div>' +
        '<div class="n-btnrow">' +
          '<button class="n-btn primary" data-act="login" type="button">' + esc(t('auth.login')) + '</button>' +
          '<button class="n-btn" data-act="register" type="button">' + esc(t('auth.register')) + '</button>' +
        '</div>' +
        '<div class="n-btnrow"><button class="n-btn ghost" data-act="close" type="button">' + esc(t('lobby.back')) + '</button></div>';
      const pass = panel.querySelector('#n-pass');
      const eye = panel.querySelector('#n-pass-eye');
      if (eye && pass) {
        eye.addEventListener('click', () => {
          const show = pass.type === 'password';
          pass.type = show ? 'text' : 'password';
          eye.textContent = t(show ? 'auth.hidePass' : 'auth.showPass');
        });
      }
      if (pass) {
        pass.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); doAuth('login'); }
        });
      }
      const user = panel.querySelector('#n-user');
      if (user) {
        user.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); const p = panel.querySelector('#n-pass'); if (p) p.focus(); }
        });
      }
      return;
    }

    if (view === 'lobby') {
      panel.className = 'n-card wide';
      const rooms = state.rooms || [];
      let list = '';
      if (!rooms.length) {
        list = '<div class="n-hint">' + esc(t('auth.connecting')) + '</div>';
      } else {
        for (const r of rooms) {
          const st = roomStatusKey(r);
          const inRoom = state.room && state.room.id === r.id;
          list +=
            '<div class="n-item">' +
              '<div class="grow"><b>' + esc(r.name) + '</b> <span class="n-tag st-' + st.cls + '">' + esc(t(st.key)) + '</span>' +
              (inRoom ? ' <span class="n-tag me">' + esc(t('lobby.youAreIn')) + '</span>' : '') +
              '<div class="n-sub">' + esc(roomSubLine(r)) + '</div></div>' +
              '<button class="n-btn small' + (r.open ? ' primary' : '') + '" data-act="join" data-id="' + r.id + '" type="button">' +
                esc(r.open ? t('lobby.enter') : t('lobby.spectate')) + '</button>' +
            '</div>';
        }
      }
      const me = state.user;
      panel.innerHTML =
        '<h2>' + esc(t('lobby.title')) + '</h2>' +
        '<div class="n-headrow" style="margin-bottom:6px">' +
          '<span class="n-sub">' + esc(me ? t('auth.who', { name: me.username }) : '') +
            ' · ' + esc(me ? t('room.stats', { w: me.wins || 0, p: me.plays || 0 }) : '') + '</span>' +
          '<button class="n-btn small ghost" data-act="logout" type="button">' + esc(t('auth.logout')) + '</button>' +
        '</div>' +
        '<div class="n-list">' + list + '</div>' +
        '<div class="n-btnrow">' +
          '<button class="n-btn" data-act="refresh" type="button">' + esc(t('lobby.refresh')) + '</button>' +
          '<button class="n-btn ghost" data-act="close" type="button">' + esc(t('lobby.back')) + '</button>' +
        '</div>';
      return;
    }

    if (view === 'room') {
      panel.className = 'n-card wide';
      const closed = state.closedRoom;
      if (closed && !state.room) {
        let body = '';
        if (closed.reason === 'closed') body = t('room.closedAdmin');
        else {
          body = t('room.closedRest', { sched: scheduleText(closed.schedule) || '-' });
          const nl = nextOpenLine(closed);
          if (nl) body += ' ' + nl;
        }
        panel.innerHTML =
          '<h2>' + esc(closed.name) + '</h2>' +
          '<div class="n-bigmsg">' + esc(t('room.closedTitle')) + '</div>' +
          '<p class="n-hint" style="font-size:15px">' + esc(body) + '</p>' +
          '<div class="n-btnrow">' +
            '<button class="n-btn primary" data-act="lobby" type="button">' + esc(t('room.rooms')) + '</button>' +
            '<button class="n-btn ghost" data-act="close" type="button">' + esc(t('lobby.back')) + '</button>' +
          '</div>';
        return;
      }
      const r = state.room;
      if (!r) {
        panel.innerHTML =
          '<h2>' + esc(t('auth.connecting')) + '</h2>' +
          '<div class="n-btnrow"><button class="n-btn ghost" data-act="lobby" type="button">' + esc(t('room.rooms')) + '</button>' +
          '<button class="n-btn ghost" data-act="close" type="button">' + esc(t('lobby.back')) + '</button></div>';
        return;
      }
      const myUid = state.user ? state.user.id : '';
      const meM = r.members.find((m) => m.uid === myUid);
      const st = roomStatusKey(r);
      const readyCount = r.members.filter((m) => m.ready).length;
      let membersHtml = '';
      for (const m of r.members) {
        let tag = '';
        if (r.state === 'playing') tag = m.role === 'player' ? t('room.playingTag') : t('room.spectatorTag');
        else tag = m.ready ? t('room.readyTag') : t('room.notReadyTag');
        const tagCls = (r.state === 'playing' && m.role === 'player') || (r.state !== 'playing' && m.ready) ? 'me' : '';
        membersHtml +=
          '<div class="n-item">' +
            '<b>' + esc(m.name) + '</b>' + (m.uid === myUid ? ' <span class="n-tag me">' + esc(t('room.you')) + '</span>' : '') +
            ' <span class="n-tag ' + tagCls + '">' + esc(tag) + '</span>' +
            '<span class="n-sub">' + esc(t('room.stats', { w: m.wins || 0, p: m.plays || 0 })) + '</span>' +
          '</div>';
      }
      let hint = '';
      let big = '';
      if (r.state === 'countdown') {
        hint = t('room.hintNeed2');
        big = t('room.hintCountdown', { s: state.countdownSec });
      } else if (r.state === 'playing') {
        hint = t('room.hintPlaying');
        big = '';
      } else {
        if (r.members.length < 2) hint = t('room.hintNeed2');
        else if (!meM || !meM.ready) hint = t('room.hintWaitReady', { n: readyCount });
        else hint = t('room.hintNeed2');
        big = t('room.readyCount', { a: readyCount, b: r.members.length });
      }
      const ready = !!(meM && meM.ready);
      panel.innerHTML =
        '<div class="n-headrow" style="justify-content:center"><h2 style="margin:0">' + esc(r.name) + '</h2>' +
          '<span class="n-tag st-' + st.cls + '">' + esc(t(st.key)) + '</span></div>' +
        '<div id="n-count" class="n-bigmsg">' + esc(big) + '</div>' +
        '<p class="n-hint">' + esc(hint) + '</p>' +
        '<div class="n-list">' + membersHtml + '</div>' +
        '<div class="n-btnrow" style="justify-content:center">' +
          '<button class="n-btn ' + (ready ? '' : 'primary') + '" data-act="ready" data-on="' + (ready ? '0' : '1') + '" type="button"' + (r.state === 'playing' ? ' disabled' : '') + '>' +
            esc(ready ? t('room.cancelReady') : t('room.ready')) + '</button>' +
          '<button class="n-btn" data-act="leave" type="button">' + esc(t('room.leave')) + '</button>' +
          '<button class="n-btn ghost" data-act="lobby" type="button">' + esc(t('room.rooms')) + '</button>' +
        '</div>';
      return;
    }

    if (view === 'admin') {
      const d = state.adminData;
      panel.className = 'n-card xwide';
      if (!d) {
        panel.innerHTML = '<h2>' + esc(t('adm.title')) + '</h2><p class="n-hint">' + esc(t('auth.connecting')) + '</p>' +
          '<div class="n-btnrow"><button class="n-btn ghost" data-act="close" type="button">' + esc(t('adm.back')) + '</button></div>';
        return;
      }
      // 如果管理员正在输入（例如改开放时间），先不重绘，避免打断输入
      const focused = document.activeElement;
      if (focused && panel.contains(focused) && (focused.tagName === 'INPUT' || focused.tagName === 'TEXTAREA')) {
        const stats = panel.querySelector('#n-adm-stats');
        if (stats) stats.textContent = t('adm.onlineStats', { o: d.onlineCount, s: d.singlePlayers, r: d.rooms.reduce((a, x) => a + (x.memberCount || 0), 0) });
        return;
      }
      const now = Date.now() + state.clockOffset;
      let roomsHtml = '';
      for (const r of d.rooms) {
        const st = roomStatusKey(r);
        let stateText = '';
        if (st.cls === 'closed') stateText = t('adm.room.state.closed');
        else if (st.cls === 'rest') stateText = t('adm.room.state.rest');
        else if (r.state === 'playing') stateText = t('adm.room.state.playing', { n: r.match && r.match.participants ? r.match.participants.length : 0 });
        else if (r.state === 'countdown') stateText = t('adm.room.state.countdown', { s: Math.max(0, Math.ceil(((r.countdownEnd || now) - now) / 1000)) });
        else stateText = t('adm.room.state.idle');
        let memHtml = '';
        if (r.members && r.members.length) {
          for (const m of r.members) {
            const roleTxt = r.state === 'playing' ? (m.role === 'player' ? t('room.playingTag') : t('room.spectatorTag')) : (m.ready ? t('room.readyTag') : t('room.notReadyTag'));
            memHtml +=
              '<span class="n-member">' + esc(m.name) + ' · ' + esc(roleTxt) +
              ' <button class="n-btn small danger" data-act="adm-kick" data-room="' + r.id + '" data-uid="' + esc(m.uid) + '" type="button">' + esc(t('adm.room.kick')) + '</button></span>';
          }
        } else {
          memHtml = '<span class="n-sub">' + esc(t('adm.room.none')) + '</span>';
        }
        const watchersTxt = r.watchers ? ' · 👁 ' + r.watchers : '';
        roomsHtml +=
          '<div class="n-adm-room">' +
            '<div class="n-headrow">' +
              '<b>' + esc(r.name) + ' (#' + r.id + ')</b>' +
              '<span class="n-tag ' + (r.enabled ? 'st-idle' : 'st-closed') + '">' + esc(r.enabled ? t('adm.room.openTag') : t('adm.room.closedTag')) + '</span>' +
              '<span class="n-tag st-' + st.cls + '">' + esc(stateText) + '</span>' +
              '<span class="n-sub">' + esc(t('adm.room.memberCount', { n: r.memberCount })) + (r.watchers ? ' · 👁 ' + esc(r.watchers) : '') + '</span>' +
            '</div>' +
            '<div class="n-row">' +
              '<label>' + esc(t('adm.room.name')) + ':</label>' +
              '<input data-adm-name="' + r.id + '" value="' + esc(r.name) + '" maxlength="24" style="max-width:140px">' +
              '<label>' + esc(t('adm.room.schedule')) + ':</label>' +
              '<input data-adm-sched="' + r.id + '" value="' + esc(scheduleText(r.schedule)) + '" placeholder="' + esc(t('adm.room.schedulePh')) + '">' +
              '<button class="n-btn small primary" data-act="adm-save" data-id="' + r.id + '" type="button">' + esc(t('adm.room.save')) + '</button>' +
            '</div>' +
            '<div class="n-btnrow" style="margin-top:4px">' +
              '<button class="n-btn small" data-act="adm-toggle" data-id="' + r.id + '" data-enable="' + (r.enabled ? '0' : '1') + '" type="button">' + esc(r.enabled ? t('adm.room.closeRoom') : t('adm.room.openRoom')) + '</button>' +
              '<button class="n-btn small ' + (state.watchRoomId === r.id ? 'active' : 'primary') + '" data-act="adm-watch" data-id="' + r.id + '" type="button">' + esc(state.watchRoomId === r.id ? t('adm.room.stopWatch') : t('adm.room.watch')) + '</button>' +
              (d.rooms.length > 1 ? '<button class="n-btn small danger" data-act="adm-delroom" data-id="' + r.id + '" type="button">' + esc(t('adm.room.delete')) + '</button>' : '') +
            '</div>' +
            '<div class="n-sub" style="margin-top:6px">' + esc(t('adm.room.members')) + ':</div>' +
            '<div class="n-members">' + memHtml + '</div>' +
          '</div>';
      }
      // 用户表
      const users = (d.users || []).filter((u) => !u.isAdmin);
      let usersHtml = '';
      if (!users.length) usersHtml = '<tr><td colspan="9" class="n-sub">' + esc(t('adm.users.empty')) + '</td></tr>';
      for (const u of users) {
        let modeTxt = t('adm.users.mode.offline');
        if (u.online) {
          if (u.mode === 'single') modeTxt = t('adm.users.mode.single');
          else if (u.roomId) modeTxt = t('adm.users.mode.room', { id: u.roomId });
          else modeTxt = t('adm.users.mode.online');
        }
        usersHtml +=
          '<tr>' +
            '<td>' + esc(u.id) + '</td>' +
            '<td><b>' + esc(u.username) + '</b></td>' +
            '<td>' + esc(u.createdAt ? fmtBeijingDate(u.createdAt) : '-') + '</td>' +
            '<td>' + esc(u.lastSeen ? fmtBeijingDate(u.lastSeen) : '-') + '</td>' +
            '<td>' + esc(u.plays || 0) + '</td>' +
            '<td>' + esc(u.wins || 0) + '</td>' +
            '<td>' + esc((u.winRate || 0) + '%') + '</td>' +
            '<td>' + esc(modeTxt) + '</td>' +
            '<td><button class="n-btn small danger" data-act="adm-deluser" data-uid="' + esc(u.id) + '" data-name="' + esc(u.username) + '" type="button">' + esc(t('adm.users.delete')) + '</button></td>' +
          '</tr>';
      }
      const singleNames = (d.singlePlayerNames || []).join(', ');
      panel.innerHTML =
        '<div class="n-headrow"><h2 style="margin:0;flex:1">' + esc(t('adm.title')) + '</h2>' +
          '<span class="n-sub">' + esc(state.user ? t('auth.who', { name: state.user.username }) : '') + '</span></div>' +
        '<div class="n-stats" id="n-adm-stats">' + esc(t('adm.onlineStats', { o: d.onlineCount, s: d.singlePlayers, r: d.rooms.reduce((a, x) => a + (x.memberCount || 0), 0) })) + '</div>' +
        (singleNames ? '<div class="n-sub" style="margin-bottom:4px">' + esc(t('adm.singleList', { names: singleNames })) + '</div>' : '') +
        '<p class="n-hint" style="margin:2px 0 6px">' + esc(t('adm.help')) + '</p>' +
        '<h3>' + esc(t('adm.roomsTitle')) + '</h3>' +
        roomsHtml +
        '<div class="n-btnrow">' +
          '<input id="n-newroom" maxlength="24" placeholder="' + esc(t('adm.room.create')) + '" style="max-width:220px">' +
          '<button class="n-btn small primary" data-act="adm-newroom" type="button">' + esc(t('adm.room.create')) + '</button>' +
        '</div>' +
        '<h3>' + esc(t('adm.users.title')) + '</h3>' +
        '<table class="n-table"><thead><tr>' +
          '<th>ID</th><th>' + esc(t('adm.users.name')) + '</th><th>' + esc(t('adm.users.reg')) + '</th><th>' + esc(t('adm.users.last')) + '</th>' +
          '<th>' + esc(t('adm.users.plays')) + '</th><th>' + esc(t('adm.users.wins')) + '</th><th>' + esc(t('adm.users.rate')) + '</th>' +
          '<th>' + esc(t('adm.users.mode')) + '</th><th>' + esc(t('adm.users.actions')) + '</th>' +
        '</tr></thead><tbody>' + usersHtml + '</tbody></table>' +
        '<div class="n-btnrow">' +
          '<button class="n-btn" data-act="adm-refresh" type="button">' + esc(t('adm.refresh')) + '</button>' +
          '<button class="n-btn ghost" data-act="logout" type="button">' + esc(t('auth.logout')) + '</button>' +
          '<button class="n-btn ghost" data-act="close" type="button">' + esc(t('adm.back')) + '</button>' +
        '</div>';
      return;
    }
  }

  function renderNetResult() {
    const res = state.result;
    const rp = resultEl.querySelector('#n-result-panel');
    if (!res) { resultEl.classList.remove('open'); return; }
    const myUid = state.user ? state.user.id : '';
    let rows = '';
    let mePlayed = false;
    for (const r of res.ranking) {
      const mine = r.uid === myUid;
      if (mine) mePlayed = true;
      rows +=
        '<tr class="' + (mine ? 'me' : '') + '">' +
          '<td>#' + esc(r.place) + '</td>' +
          '<td>' + esc(r.name) + (mine ? ' (' + esc(t('res.you')) + ')' : '') + '</td>' +
          '<td>' + esc(r.kos || 0) + '</td>' +
          '<td>' + esc(t('res.recordFmt', { wins: r.wins || 0, plays: r.plays || 0, rate: r.winRate || 0 })) + '</td>' +
        '</tr>';
    }
    rp.innerHTML =
      '<h2>' + esc(t('res.mpTitle', { name: res.winnerIsNpc ? t('npc.name') : (res.winnerName || '') })) + '</h2>' +
      '<p class="n-hint">' + esc(t('res.mpSub')) + '</p>' +
      '<table class="n-table"><thead><tr>' +
        '<th>' + esc(t('res.col.place')) + '</th><th>' + esc(t('res.col.player')) + '</th><th>' + esc(t('res.col.kos')) + '</th><th>' + esc(t('res.col.record')) + '</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table>' +
      (!mePlayed ? '<p class="n-hint">' + esc(t('res.spectated')) + '</p>' : '') +
      '<div class="n-btnrow" style="justify-content:center">' +
        '<button class="n-btn primary" data-act="res-room" type="button">' + esc(t('res.backRoom')) + '</button>' +
        '<button class="n-btn ghost" data-act="res-title" type="button">' + esc(t('res.backTitle')) + '</button>' +
      '</div>';
  }

  // 点击事件委托（面板 + 结算面板共用）
  async function onPanelClick(e) {
    const btn = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!btn) return;
    e.stopPropagation();
    const act = btn.getAttribute('data-act');
    if (act === 'close') {
      if (state.view === 'settings') { state.view = 'none'; renderOverlay(); return; }
      if (state.view === 'admin' && state.mp === 'watch') return;
      backToTitle();
      return;
    }
    if (act === 'lang') {
      const v = btn.getAttribute('data-v');
      if (v !== getLang()) { setLang(v); location.reload(); }
      return;
    }
    if (act === 'sound') { toggleSound(); return; }
    if (act === 'login' || act === 'register') { doAuth(act); return; }
    if (act === 'logout') {
      sendWs({ t: 'leave' });
      api('/api/logout', { method: 'POST', body: {} });
      if (state.ws) { try { state.ws.close(); } catch (_) {} state.ws = null; state.wsReady = false; }
      logoutLocal();
      state.room = null;
      state.rooms = [];
      state.closedRoom = null;
      state.view = 'auth';
      state.authMsg = '';
      state.authMsgOk = false;
      state.afterAuth = 'online';
      updateAdminBtn();
      renderOverlay();
      return;
    }
    if (act === 'refresh') { sendWs({ t: 'list' }); api('/api/rooms').then((r) => { if (r.data && r.data.rooms) { state.rooms = r.data.rooms; if (state.view === 'lobby') renderOverlay(); } }); return; }
    if (act === 'join') {
      const id = parseInt(btn.getAttribute('data-id'), 10);
      if (id) enterRoom(id);
      return;
    }
    if (act === 'lobby') { leaveRoomToLobby(); return; }
    if (act === 'leave') { leaveRoomToLobby(); return; }
    if (act === 'ready') {
      const on = btn.getAttribute('data-on') === '1';
      sendWs({ t: 'ready', on });
      return;
    }
    if (act === 'res-room') {
      resultEl.classList.remove('open');
      ctx.match.toTitle();
      if (state.room) { state.view = 'room'; renderOverlay(); }
      else { state.view = 'lobby'; sendWs({ t: 'list' }); renderOverlay(); }
      return;
    }
    if (act === 'res-title') {
      resultEl.classList.remove('open');
      state.view = 'none';
      sendWs({ t: 'leave' });
      state.room = null;
      ctx.match.toTitle();
      return;
    }
    // ---- 管理员操作 ----
    if (act === 'adm-refresh') { fetchAdmin(); return; }
    if (act === 'adm-save') {
      const id = parseInt(btn.getAttribute('data-id'), 10);
      const nameEl = panel.querySelector('[data-adm-name="' + id + '"]');
      const schedEl = panel.querySelector('[data-adm-sched="' + id + '"]');
      const name = nameEl ? nameEl.value.trim() : '';
      const schedule = parseScheduleInput(schedEl ? schedEl.value : '');
      if (schedule === null) { netToast(t('adm.err.schedule')); return; }
      if (nameEl) nameEl.blur();
      const r = await api('/api/admin/room-update', { method: 'POST', body: { id, name, schedule } });
      if (!r.data.ok) netToast(r.data.msg || t('err.network'));
      fetchAdmin();
      return;
    }
    if (act === 'adm-toggle') {
      const id = parseInt(btn.getAttribute('data-id'), 10);
      const enable = btn.getAttribute('data-enable') === '1';
      await api('/api/admin/room-update', { method: 'POST', body: { id, enabled: enable } });
      fetchAdmin();
      return;
    }
    if (act === 'adm-watch') {
      const id = parseInt(btn.getAttribute('data-id'), 10);
      if (state.watchRoomId === id) { stopWatching(); return; }
      sendWs({ t: 'watch', roomId: id });
      return;
    }
    if (act === 'adm-newroom') {
      const inp = panel.querySelector('#n-newroom');
      const name = inp ? inp.value.trim() : '';
      if (inp) inp.blur();
      const r = await api('/api/admin/room', { method: 'POST', body: { name } });
      if (!r.data.ok) netToast(r.data.msg || t('err.network'));
      fetchAdmin();
      return;
    }
    if (act === 'adm-delroom') {
      const id = parseInt(btn.getAttribute('data-id'), 10);
      if (state.watchRoomId === id) stopWatching();
      await api('/api/admin/room-delete', { method: 'POST', body: { id } });
      fetchAdmin();
      return;
    }
    if (act === 'adm-kick') {
      const roomId = parseInt(btn.getAttribute('data-room'), 10);
      const uid = btn.getAttribute('data-uid');
      await api('/api/admin/kick', { method: 'POST', body: { roomId, uid } });
      fetchAdmin();
      return;
    }
    if (act === 'adm-deluser') {
      const uid = btn.getAttribute('data-uid');
      const name = btn.getAttribute('data-name') || '';
      if (!window.confirm(t('adm.users.confirm', { name }))) return;
      await api('/api/admin/delete-user', { method: 'POST', body: { uid } });
      fetchAdmin();
      return;
    }
  }
  overlay.addEventListener('click', onPanelClick);
  resultEl.addEventListener('click', onPanelClick);

  function parseScheduleInput(str) {
    const s = String(str || '').trim();
    if (!s) return [];
    const parts = s.split(/[,，;；]+/).map((x) => x.trim()).filter(Boolean);
    const out = [];
    for (const p of parts) {
      const m = /^(\d{1,2}:\d{2})\s*[-~到至]\s*(\d{1,2}:\d{2})$/.exec(p);
      if (!m) return null;
      out.push({ start: m[1].padStart(5, '0'), end: m[2].padStart(5, '0') });
    }
    return out;
  }

  async function doAuth(kind) {
    const uEl = panel.querySelector('#n-user');
    const pEl = panel.querySelector('#n-pass');
    const username = uEl ? uEl.value.trim() : '';
    const password = pEl ? pEl.value.trim() : '';
    if (!username || !password) {
      setAuthMsg(t(kind === 'login' ? 'err.bad_login' : 'err.bad_username'));
      return;
    }
    if (kind === 'register') {
      if (!/^[A-Za-z0-9_\u4e00-\u9fa5]{6,16}$/.test(username)) {
        setAuthMsg(t('err.bad_username'));
        return;
      }
      if (password.length < 8 || password.length > 64) {
        setAuthMsg(t('err.bad_password'));
        return;
      }
    }
    setAuthMsg(t('auth.connecting'), true);
    const r = await api('/api/' + kind, { method: 'POST', body: { username, password } });
    if (!r.data || !r.data.ok) {
      const code = r.data && r.data.code ? r.data.code : 'network';
      setAuthMsg(t('err.' + code) === 'err.' + code ? t('err.network') : t('err.' + code));
      return;
    }
    saveToken(r.data.token);
    state.user = r.data.user;
    state.authMsg = '';
    updateAdminBtn();
    ensureWs();
    const next = state.afterAuth;
    state.afterAuth = null;
    if (next === 'admin' && state.user.isAdmin) openAdmin();
    else {
      // 默认直接进入 1 号房
      enterRoom(1);
    }
  }

  // ---- 单机开始/离开通知 ----
  function beforeSingleStart() {
    state.mp = '';
    state.localSlot = -1;
    resultEl.classList.remove('open');
    overlay.classList.remove('open');
    state.view = 'none';
    hideBanner();
    clearLabels();
    if (ctx.fighters && ctx.fighters.clearRemoteInputs) ctx.fighters.clearRemoteInputs();
  }
  function afterSingleStart() {
    state.presence = 'single';
    sendWs({ t: 'hello', mode: 'single' });
  }
  function onLeaveGame() {
    if (state.presence) {
      state.presence = '';
      sendWs({ t: 'hello', mode: '' });
    }
    state.mp = '';
    state.localSlot = -1;
    hideBanner();
    resultEl.classList.remove('open');
  }
  function onTitleShown() {
    updateAdminBtn();
    if (state.presence) {
      state.presence = '';
      sendWs({ t: 'hello', mode: '' });
    }
  }

  // ---- 主循环 ----
  function update(dt) {
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) { toastEl.classList.remove('show'); toastEl.textContent = ''; }
    }
    // 心跳：保持在线状态 & 校时
    state.pingTimer -= dt;
    if (state.pingTimer <= 0) {
      state.pingTimer = 15;
      if (state.wsReady) {
        state.pingAt = Date.now();
        sendWs({ t: 'ping' });
      }
    }

    if (state.view === 'room' && state.room && state.room.state === 'countdown') {
      const now = Date.now() + state.clockOffset;
      const left = Math.max(0, Math.ceil(((state.room.countdownEnd || now) - now) / 1000));
      const el = panel.querySelector('#n-count');
      if (el) el.textContent = t('room.hintCountdown', { s: left });
    }

    if (state.mp === 'host') {
      if (ctx.state.phase === 'playing') {
        state.snapTimer -= dt;
        if (state.snapTimer <= 0) {
          state.snapTimer = 1 / 15;
          const snap = ctx.fighters.buildNetSnapshot(state.events);
          state.events = [];
          if (state.wsReady) {
            if (!sendWs({ t: 'h2s', d: snap })) { /* 断线时丢帧，重连后服务器会 abort */ }
          }
        }
      }
      return;
    }

    if (state.mp === 'guest') {
      // 相机视角
      ctx.fighters.netLook(input.lookDx, input.lookDy);
      input.lookDx = 0;
      input.lookDy = 0;
      // 消费动作边沿，攒到下一个输入包里发给主持端
      if (input.consumeAction('grabD')) state.queuedActs.push({ k: 'grabD' });
      if (input.consumeAction('grabU')) state.queuedActs.push({ k: 'grabU' });
      if (input.consumeAction('pickup')) state.queuedActs.push({ k: 'grabD' });
      if (input.consumeAction('throw')) state.queuedActs.push({ k: 'grabD' });
      if (input.consumeAction('attack')) state.queuedActs.push({ k: 'attack' });
      if (input.consumeAction('dodge')) {
        let rx = input.moveX;
        let ry = input.moveY;
        if (input.hasDodgeDir) {
          rx = input.dodgeDirX;
          ry = input.dodgeDirY;
          input.hasDodgeDir = false;
          input.dodgeDirX = 0;
          input.dodgeDirY = 0;
        }
        const basis = ctx.fighters.getCamBasis();
        let dx = basis.rx * rx + basis.fx * ry;
        let dz = basis.rz * rx + basis.fz * ry;
        const l = Math.hypot(dx, dz);
        if (l > 0.01) state.queuedActs.push({ k: 'dodge', dx: +(dx / l).toFixed(3), dz: +(dz / l).toFixed(3) });
        else state.queuedActs.push({ k: 'dodge' });
      }
      state.sendAccum += dt;
      if (state.sendAccum >= 0.05) {
        state.sendAccum = 0;
        const basis = ctx.fighters.getCamBasis();
        let mx = input.moveX;
        let my = input.moveY;
        const l = Math.hypot(mx, my);
        if (l > 1) { mx /= l; my /= l; }
        const wdx = basis.rx * mx + basis.fx * my;
        const wdz = basis.rz * mx + basis.fz * my;
        const pkt = {
          mx: +wdx.toFixed(2), mz: +wdz.toFixed(2),
          ax: +basis.fx.toFixed(2), az: +basis.fz.toFixed(2),
          gh: !!(input.held && input.held.grab),
          acts: state.queuedActs.splice(0),
        };
        if (state.wsReady) sendWs({ t: 'i', d: pkt });
        else state.queuedActs.length = 0;
      }
    }
  }

  function isMP() {
    return state.mp === 'host' || state.mp === 'guest' || state.mp === 'spectator';
  }
  function isClientView() {
    return state.mp === 'guest' || state.mp === 'spectator' || state.mp === 'watch';
  }
  function capturesInput() {
    return state.view !== 'none';
  }

  function debugInfo() {
    return {
      view: state.view,
      mp: state.mp,
      slot: state.localSlot,
      ws: state.wsReady,
      user: state.user ? state.user.username : null,
      roomId: state.room ? state.room.id : (state.closedRoom ? state.closedRoom.id : null),
      roomState: state.room ? state.room.state : (state.closedRoom ? 'closed' : null),
      rooms: state.rooms.map((r) => ({ id: r.id, name: r.name, open: r.open, state: r.state, n: r.members.length })),
      watch: state.watchRoomId,
    };
  }

  // ---- 启动：恢复登录态 ----
  try { state.token = localStorage.getItem(TOKEN_KEY) || ''; } catch (_) {}
  if (state.token) {
    fetchMeThen();
  }
  updateAdminBtn();

  return {
    update,
    isMP,
    isClientView,
    isGodView,
    updateGodCamera,
    capturesInput,
    pushHostEvent,
    hostFinishMatch,
    beforeSingleStart,
    afterSingleStart,
    onLeaveGame,
    onTitleShown,
    openOnline,
    openAdmin,
    showSettings,
    debugInfo,
    // 供自动化测试使用
    _state: state,
    _send: sendWs,
    _enterRoom: enterRoom,
  };
}