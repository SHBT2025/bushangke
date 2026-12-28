'use strict';
/*
 * 《今天不上课 / Clayground Brawl》联机服务器
 * - 静态托管游戏文件（WWW_DIR）
 * - 账户注册/登录（用户名 + 密码，无验证）
 * - 房间：默认 1 号房，定时开关（北京时间），最多 20 人
 * - 联机对战：主持端客户端(浏览器)模拟，服务器转发快照给房间成员 / 管理员上帝视角
 * - 管理员后台接口：房间管理、在线人数、单机人数、用户列表、踢人、删用户
 * 仅依赖 Node 内置模块 + ws
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = parseInt(process.env.PORT || '8200', 10);
const HOST = process.env.HOST || '127.0.0.1';
const WWW_DIR = path.resolve(process.env.WWW_DIR || path.join(__dirname, '..'));
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const COUNTDOWN_SEC = Math.max(1, parseFloat(process.env.COUNTDOWN_SEC || '10'));
const ADMIN_USER = (process.env.ADMIN_USER || 'admin').trim();
const ADMIN_PASS = process.env.ADMIN_PASS || 'bushangke-admin-2026';
const MAX_ROOM_MEMBERS = 20;
const TZ_OFFSET_MS = 8 * 3600 * 1000; // 北京时间 UTC+8

// ---------------------------------------------------------------------------
// Database (JSON file)
// ---------------------------------------------------------------------------
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_FILE = path.join(DATA_DIR, 'db.json');

let db = { users: {}, sessions: {}, rooms: [], meta: { nextUserId: 1, nextRoomId: 2 } };

function loadDb() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        db = Object.assign(db, parsed);
        db.users = db.users || {};
        db.sessions = db.sessions || {};
        db.rooms = Array.isArray(db.rooms) ? db.rooms : [];
        db.meta = Object.assign({ nextUserId: 1, nextRoomId: 2 }, db.meta || {});
      }
    }
  } catch (err) {
    console.error('[db] load failed, starting fresh:', err.message);
  }
}

let saveTimer = null;
function saveDbSoon() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      const tmp = DB_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
      fs.renameSync(tmp, DB_FILE);
    } catch (err) {
      console.error('[db] save failed:', err.message);
    }
  }, 400);
}

function hashPassword(password, saltHex) {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, user) {
  if (!user || !user.salt || !user.hash) return false;
  const { hash } = hashPassword(password, user.salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(user.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function findUserByName(name) {
  const lower = String(name || '').trim().toLowerCase();
  if (!lower) return null;
  for (const id of Object.keys(db.users)) {
    if (db.users[id].usernameLower === lower) return db.users[id];
  }
  return null;
}

function createUser(username, password, isAdmin = false) {
  const id = String(db.meta.nextUserId++);
  const { salt, hash } = hashPassword(password);
  const now = Date.now();
  const user = {
    id,
    username,
    usernameLower: username.toLowerCase(),
    salt,
    hash,
    isAdmin: !!isAdmin,
    createdAt: now,
    lastLogin: now,
    wins: 0,
    plays: 0,
  };
  db.users[id] = user;
  saveDbSoon();
  return user;
}

function ensureDefaults() {
  // 管理员账号（环境变量为准）
  let admin = findUserByName(ADMIN_USER);
  if (!admin) {
    admin = createUser(ADMIN_USER, ADMIN_PASS, true);
    console.log(`[init] created admin account "${ADMIN_USER}"`);
  } else {
    const { salt, hash } = hashPassword(ADMIN_PASS);
    admin.salt = salt;
    admin.hash = hash;
    admin.isAdmin = true;
    saveDbSoon();
  }
  // 默认 1 号房：开启，北京时间 09:00-23:59
  if (db.rooms.length === 0) {
    db.rooms.push({
      id: 1,
      name: '1号房',
      enabled: true,
      schedule: [{ start: '09:00', end: '23:59' }],
      createdAt: Date.now(),
    });
    db.meta.nextRoomId = Math.max(db.meta.nextRoomId || 2, 2);
    saveDbSoon();
  }
  // 若已存在 1 号房但还没有定时（旧数据），补上默认时间
  const r1 = db.rooms.find((r) => r.id === 1);
  if (r1 && !Array.isArray(r1.schedule)) {
    r1.schedule = [{ start: '09:00', end: '23:59' }];
    saveDbSoon();
  }
}

function createToken(userId) {
  const token = crypto.randomBytes(24).toString('hex');
  db.sessions[token] = { uid: String(userId), createdAt: Date.now() };
  saveDbSoon();
  return token;
}

function userByToken(token) {
  const s = db.sessions[token];
  if (!s) return null;
  return db.users[s.uid] || null;
}

function pubUser(user) {
  return {
    id: user.id,
    username: user.username,
    isAdmin: !!user.isAdmin,
    wins: user.wins || 0,
    plays: user.plays || 0,
    createdAt: user.createdAt || 0,
  };
}

// ---------------------------------------------------------------------------
// Schedule helpers (Beijing time)
// ---------------------------------------------------------------------------
function parseHM(str) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(str || '').trim());
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const mi = parseInt(m[2], 10);
  if (h < 0 || h > 23 || mi < 0 || mi > 59) return null;
  return h * 60 + mi;
}

function normalizeSchedule(arr) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const w of arr) {
    if (!w) continue;
    const s = parseHM(w.start);
    const e = parseHM(w.end);
    if (s === null || e === null) continue;
    out.push({ start: w.start.padStart(5, '0'), end: w.end.padStart(5, '0') });
  }
  return out;
}

// 严格校验：数组非空但任一时段无效/被丢弃时返回 null（接口层用它拒绝坏数据，避免“填错变全天”）
function scheduleStrict(arr) {
  if (!Array.isArray(arr)) return [];
  const out = normalizeSchedule(arr);
  const nonEmpty = arr.filter((w) => w && (w.start || w.end));
  if (nonEmpty.length !== out.length) return null;
  return out;
}

// 计算房间此刻是否开放 + 下一次开放时间（epoch ms）
function roomOpenInfo(room, now = Date.now()) {
  if (!room.enabled) return { open: false, reason: 'closed', nextOpenAt: 0 };
  const schedule = Array.isArray(room.schedule) ? room.schedule : [];
  if (schedule.length === 0) return { open: true, reason: '', nextOpenAt: 0 };
  const bjNow = now + TZ_OFFSET_MS;
  const bjDate = new Date(bjNow);
  const nowMin = bjDate.getUTCHours() * 60 + bjDate.getUTCMinutes();
  let nextOpenAt = Infinity;
  for (const w of schedule) {
    const s = parseHM(w.start);
    const e = parseHM(w.end);
    if (s === null || e === null) continue;
    const inWindow = s <= e ? (nowMin >= s && nowMin <= e) : (nowMin >= s || nowMin <= e);
    if (inWindow) return { open: true, reason: '', nextOpenAt: 0 };
    // 计算下一次开始（今天或明天）
    const dayStartUtc = Date.UTC(bjDate.getUTCFullYear(), bjDate.getUTCMonth(), bjDate.getUTCDate(), 0, 0, 0) - TZ_OFFSET_MS;
    let cand = dayStartUtc + s * 60000;
    if (cand <= now) cand += 24 * 3600 * 1000;
    if (cand < nextOpenAt) nextOpenAt = cand;
  }
  if (!isFinite(nextOpenAt)) return { open: false, reason: 'rest', nextOpenAt: 0 };
  return { open: false, reason: 'rest', nextOpenAt };
}

// ---------------------------------------------------------------------------
// Room runtime
// ---------------------------------------------------------------------------
const runtimes = new Map(); // roomId(string) -> runtime

function getRoom(roomId) {
  return db.rooms.find((r) => String(r.id) === String(roomId)) || null;
}

function getRt(roomId) {
  const key = String(roomId);
  let rt = runtimes.get(key);
  if (!rt) {
    rt = {
      members: new Map(), // uid -> { uid, username, isAdmin, ws, ready, joinedAt }
      state: 'idle', // 'idle' | 'countdown' | 'playing'
      countdownEnd: 0,
      match: null, // { hostUid, participants:[{uid,name,slot}], startedAt, lastSnapRaw }
      lastResult: null,
      watchers: new Set(), // ws entries
    };
    runtimes.set(key, rt);
  }
  return rt;
}

function roomRole(rt, uid) {
  if (rt.state === 'playing' && rt.match) {
    const p = rt.match.participants.find((x) => x.uid === uid);
    if (p) return { role: 'player', slot: p.slot };
    return { role: 'spectator', slot: -1 };
  }
  return { role: 'idle', slot: -1 };
}

function publicRoom(room) {
  const rt = getRt(room.id);
  const info = roomOpenInfo(room);
  const members = [];
  for (const m of rt.members.values()) {
    const user = db.users[m.uid];
    const rr = roomRole(rt, m.uid);
    members.push({
      uid: m.uid,
      name: m.username,
      isAdmin: !!m.isAdmin,
      ready: !!m.ready,
      role: rr.role,
      slot: rr.slot,
      wins: user ? user.wins || 0 : 0,
      plays: user ? user.plays || 0 : 0,
    });
  }
  members.sort((a, b) => (a.slot >= 0 ? a.slot : 999) - (b.slot >= 0 ? b.slot : 999) || a.name.localeCompare(b.name));
  return {
    id: room.id,
    name: room.name,
    enabled: !!room.enabled,
    schedule: room.schedule || [],
    open: info.open,
    reason: info.reason,
    nextOpenAt: info.nextOpenAt,
    state: rt.state,
    countdownEnd: rt.state === 'countdown' ? rt.countdownEnd : 0,
    countdownSec: COUNTDOWN_SEC,
    maxMembers: MAX_ROOM_MEMBERS,
    members,
    match: rt.state === 'playing' && rt.match
      ? { hostUid: rt.match.hostUid, participants: rt.match.participants, startedAt: rt.match.startedAt }
      : null,
    lastResult: rt.lastResult,
  };
}

function sendJson(ws, obj) {
  if (ws && ws.readyState === 1) {
    try { ws.send(JSON.stringify(obj)); } catch (_) {}
  }
}

function broadcastRoom(room) {
  const rt = getRt(room.id);
  const payload = JSON.stringify({ t: 'room', room: publicRoom(room) });
  for (const m of rt.members.values()) {
    if (m.ws && m.ws.readyState === 1) {
      try { m.ws.send(payload); } catch (_) {}
    }
  }
  for (const w of rt.watchers) {
    if (w.ws && w.ws.readyState === 1) {
      try { w.ws.send(payload); } catch (_) {}
    }
  }
}

function sendRoomListToAll() {
  const rooms = db.rooms.map((r) => publicRoom(r));
  const payload = JSON.stringify({ t: 'rooms', rooms });
  for (const ctx of wsEntries.values()) {
    if (ctx.roomId) continue;
    if (ctx.ws.readyState === 1) {
      try { ctx.ws.send(payload); } catch (_) {}
    }
  }
}

function leaveRoom(ctx, opts = {}) {
  if (!ctx.roomId) return;
  const room = getRoom(ctx.roomId);
  const rt = getRt(ctx.roomId);
  const wasHost = !!(rt.match && rt.match.hostUid === ctx.uid && rt.state === 'playing');
  const member = rt.members.get(ctx.uid);
  if (member && member.ws === ctx.ws) rt.members.delete(ctx.uid);
  ctx.roomId = null;

  if (wasHost) {
    abortMatch(room, 'host_left');
  } else if (rt.state === 'playing' && !rt.members.size) {
    // 房间没人了，直接结束本局
    abortMatch(room, 'empty');
  }
  if (rt.state === 'countdown') checkCountdown(room);
  if (rt.state === 'idle' && rt.match === null) {
    // nothing
  }
  broadcastRoom(room);
  if (!opts.silent) sendJson(ctx.ws, { t: 'room_left', roomId: room.id });
}

function cancelCountdown(room) {
  const rt = getRt(room.id);
  if (rt.state !== 'countdown') return;
  rt.state = 'idle';
  rt.countdownEnd = 0;
  broadcastRoom(room);
}

function checkCountdown(room) {
  const rt = getRt(room.id);
  if (rt.state === 'playing') return;
  const info = roomOpenInfo(room);
  if (!info.open) {
    if (rt.state === 'countdown') cancelCountdown(room);
    return;
  }
  const readyMembers = [...rt.members.values()].filter((m) => m.ready);
  if (rt.state === 'idle') {
    if (readyMembers.length >= 2) {
      rt.state = 'countdown';
      rt.countdownEnd = Date.now() + COUNTDOWN_SEC * 1000;
      broadcastRoom(room);
    }
  } else if (rt.state === 'countdown') {
    if (readyMembers.length < 2) cancelCountdown(room);
  }
}

function startMatch(room) {
  const rt = getRt(room.id);
  if (rt.state !== 'countdown') return;
  const info = roomOpenInfo(room);
  const participants = [...rt.members.values()]
    .filter((m) => m.ready)
    .sort((a, b) => a.joinedAt - b.joinedAt)
    .slice(0, MAX_ROOM_MEMBERS)
    .map((m, i) => ({ uid: m.uid, name: m.username, slot: i }));
  if (!info.open || participants.length < 2) {
    cancelCountdown(room);
    return;
  }
  rt.state = 'playing';
  rt.countdownEnd = 0;
  rt.match = {
    hostUid: participants[0].uid,
    participants,
    startedAt: Date.now(),
    lastSnapRaw: null,
  };
  const hostMember = rt.members.get(rt.match.hostUid);
  for (const m of rt.members.values()) {
    const msg = {
      t: 'start',
      roomId: room.id,
      match: { hostUid: rt.match.hostUid, participants, startedAt: rt.match.startedAt },
      youAreHost: m.uid === rt.match.hostUid,
      you: m.uid,
      lang: 'zh',
    };
    sendJson(m.ws, msg);
  }
  for (const w of rt.watchers) {
    sendJson(w.ws, {
      t: 'start',
      roomId: room.id,
      watcher: true,
      match: { hostUid: rt.match.hostUid, participants, startedAt: rt.match.startedAt },
    });
  }
  if (!hostMember) abortMatch(room, 'host_left');
  broadcastRoom(room);
  console.log(`[match] room=${room.id} start players=${participants.length} host=${rt.match.hostUid}`);
}

function abortMatch(room, reason) {
  const rt = getRt(room.id);
  if (rt.state !== 'playing' && !rt.match) return;
  rt.state = 'idle';
  rt.match = null;
  rt.countdownEnd = 0;
  for (const m of rt.members.values()) m.ready = false;
  const payload = JSON.stringify({ t: 'abort', roomId: room.id, reason });
  for (const m of rt.members.values()) {
    if (m.ws && m.ws.readyState === 1) { try { m.ws.send(payload); } catch (_) {} }
  }
  for (const w of rt.watchers) {
    if (w.ws && w.ws.readyState === 1) { try { w.ws.send(payload); } catch (_) {} }
  }
  broadcastRoom(room);
  console.log(`[match] room=${room.id} abort reason=${reason}`);
}

function finishMatch(room, hostResult) {
  const rt = getRt(room.id);
  if (rt.state !== 'playing' || !rt.match) return;
  const match = rt.match;
  const bySlot = new Map();
  for (const p of match.participants) bySlot.set(p.slot, p);

  // host 给出 [{slot, place}]；对缺失的人按顺序补到末尾
  let rawRanking = Array.isArray(hostResult && hostResult.ranking) ? hostResult.ranking : [];
  const seen = new Set();
  const cleaned = [];
  for (const r of rawRanking) {
    const slot = parseInt(r && r.slot, 10);
    const place = parseInt(r && r.place, 10);
    if (!bySlot.has(slot) || seen.has(slot)) continue;
    seen.add(slot);
    cleaned.push({ slot, place: place >= 1 ? place : 99, kos: Math.max(0, parseInt(r && r.kos, 10) || 0) });
  }
  let tail = cleaned.length ? Math.max(...cleaned.map((c) => c.place)) : 0;
  for (const p of match.participants) {
    if (!seen.has(p.slot)) cleaned.push({ slot: p.slot, place: ++tail, kos: 0 });
  }
  cleaned.sort((a, b) => a.place - b.place || a.slot - b.slot);
  // 注意：place 是全场总名次（含 NPC 在内 1~20）。如果第 1 名是 NPC，人类参赛者里名次最靠前的也不是第一名，
  // 不能重新连续编号，也不能算「第一名」。只有真正 place === 1 的人类才 +1 胜场。

  const durationMs = Math.max(0, Date.now() - match.startedAt);
  const ranking = [];
  for (const c of cleaned) {
    const p = bySlot.get(c.slot);
    const user = db.users[p.uid];
    let wins = 0;
    let plays = 0;
    if (user && rt.members.has(p.uid)) {
      // 只统计还在房间里的参赛者
      user.plays = (user.plays || 0) + 1;
      if (c.place === 1) user.wins = (user.wins || 0) + 1;
      wins = user.wins;
      plays = user.plays;
    } else if (user) {
      wins = user.wins || 0;
      plays = user.plays || 0;
    }
    const winRate = plays > 0 ? Math.round((wins / plays) * 1000) / 10 : 0;
    ranking.push({
      place: c.place,
      uid: p.uid,
      name: p.name,
      slot: c.slot,
      kos: c.kos,
      wins,
      plays,
      winRate,
      counted: !!(user && rt.members.has(p.uid)),
    });
  }
  const overallWinner = ranking[0];
  const winnerIsNpc = !overallWinner || overallWinner.place !== 1;
  const finalResult = {
    roomId: room.id,
    endedAt: Date.now(),
    durationMs,
    winnerName: winnerIsNpc ? '' : overallWinner.name,
    winnerIsNpc,
    ranking,
  };
  rt.lastResult = finalResult;
  rt.state = 'idle';
  rt.match = null;
  rt.countdownEnd = 0;
  for (const m of rt.members.values()) m.ready = false;
  saveDbSoon();

  const payload = JSON.stringify({ t: 'end', result: finalResult });
  for (const m of rt.members.values()) {
    if (m.ws && m.ws.readyState === 1) { try { m.ws.send(payload); } catch (_) {} }
  }
  for (const w of rt.watchers) {
    if (w.ws && w.ws.readyState === 1) { try { w.ws.send(payload); } catch (_) {} }
  }
  broadcastRoom(room);
  console.log(`[match] room=${room.id} end winner=${finalResult.winnerIsNpc ? 'NPC' : finalResult.winnerName} players=${ranking.length} dur=${(durationMs / 1000).toFixed(1)}s`);
}

// 倒计时全局 ticker
setInterval(() => {
  const now = Date.now();
  for (const room of db.rooms) {
    const rt = getRt(room.id);
    if (rt.state === 'countdown') {
      const info = roomOpenInfo(room, now);
      if (!info.open) { cancelCountdown(room); continue; }
      if (now >= rt.countdownEnd) startMatch(room);
    } else if (rt.state === 'idle' && rt.members.size > 0) {
      // 房间到点开放后，如果有人已经点了准备（例如开放瞬间），自动进入倒计时
      checkCountdown(room);
    }
    // 开放状态变化（到点开放/到点休息/管理员开关）→ 通知房间内的人与观战者
    const openNow = roomOpenInfo(room, now).open;
    if (rt.lastOpen === undefined) rt.lastOpen = openNow;
    if (rt.lastOpen !== openNow) {
      rt.lastOpen = openNow;
      if (!openNow) {
        if (rt.state === 'playing') abortMatch(room, 'room_closed');
        else if (rt.state === 'countdown') cancelCountdown(room);
        broadcastRoom(room);
      } else {
        broadcastRoom(room);
      }
    }
  }
}, 200);

// ---------------------------------------------------------------------------
// WebSocket
// ---------------------------------------------------------------------------
const wsEntries = new Map(); // ws -> ctx

const wss = new WebSocketServer({
  noServer: true,
  perMessageDeflate: { threshold: 1024, zlibDeflateOptions: { level: 1 } },
  maxPayload: 512 * 1024,
});

function wsCtxOf(ws) {
  return wsEntries.get(ws) || null;
}

function singlePlayerInfo() {
  const names = [];
  for (const ctx of wsEntries.values()) {
    if (ctx.mode === 'single' && ctx.user) names.push(ctx.user.username);
  }
  return names;
}

wss.on('connection', (ws, req, user) => {
  const ctx = {
    ws,
    uid: user.id,
    user,
    roomId: null,
    mode: '', // '' | 'single' | 'lobby'
    watching: new Set(), // roomId strings (admin)
    lastSeen: Date.now(),
    isAlive: true,
  };
  wsEntries.set(ws, ctx);
  user.lastSeen = Date.now();
  sendJson(ws, { t: 'auth', user: pubUser(user), countdownSec: COUNTDOWN_SEC });
  // 如果有房间正在比赛，让刚上线的管理员/用户能拿到房间列表
  sendJson(ws, { t: 'rooms', rooms: db.rooms.map((r) => publicRoom(r)) });

  ws.on('pong', () => { ctx.isAlive = true; });

  ws.on('message', (data) => {
    let msg;
    try { msg = JSON.parse(data.toString()); } catch (_) { return; }
    if (!msg || typeof msg.t !== 'string') return;
    ctx.lastSeen = Date.now();
    const uid = ctx.uid;

    switch (msg.t) {
      case 'ping':
        sendJson(ws, { t: 'pong', now: Date.now() });
        break;
      case 'hello': {
        ctx.mode = msg.mode === 'single' ? 'single' : '';
        if (ctx.mode === 'single') {
          // 单机版玩家如果还在某个房间里，先退出房间
          if (ctx.roomId) leaveRoom(ctx);
        }
        break;
      }
      case 'list':
        sendJson(ws, { t: 'rooms', rooms: db.rooms.map((r) => publicRoom(r)) });
        break;
      case 'me': {
        const u = db.users[uid];
        if (u) sendJson(ws, { t: 'me', user: pubUser(u) });
        break;
      }
      case 'join': {
        const room = getRoom(msg.roomId);
        if (!room) { sendJson(ws, { t: 'error', code: 'no_room', msg: 'room not found' }); break; }
        if (ctx.roomId && String(ctx.roomId) !== String(room.id)) leaveRoom(ctx, { silent: true });
        ctx.mode = '';
        const rt = getRt(room.id);
        const info = roomOpenInfo(room);
        if (!info.open) {
          sendJson(ws, { t: 'room_closed', room: publicRoom(room) });
          break;
        }
        if (!rt.members.has(uid) && rt.members.size >= MAX_ROOM_MEMBERS) {
          sendJson(ws, { t: 'error', code: 'room_full', msg: 'room is full', roomId: room.id });
          sendJson(ws, { t: 'room', room: publicRoom(room) });
          break;
        }
        const existing = rt.members.get(uid);
        if (existing && existing.ws !== ws) {
          // 同账号另一个标签页抢占：通知旧连接
          sendJson(existing.ws, { t: 'kicked', reason: 'login_elsewhere', roomId: room.id });
        }
        rt.members.set(uid, {
          uid,
          username: user.username,
          isAdmin: !!user.isAdmin,
          ws,
          ready: existing && existing.ws === ws ? existing.ready : false,
          joinedAt: existing ? existing.joinedAt : Date.now(),
        });
        ctx.roomId = room.id;
        sendJson(ws, { t: 'joined', roomId: room.id });
        broadcastRoom(room);
        break;
      }
      case 'leave':
        leaveRoom(ctx);
        break;
      case 'ready': {
        if (!ctx.roomId) break;
        const room = getRoom(ctx.roomId);
        const rt = getRt(ctx.roomId);
        if (!room || rt.state === 'playing') break;
        const member = rt.members.get(uid);
        if (!member || member.ws !== ws) break;
        member.ready = !!msg.on;
        checkCountdown(room);
        broadcastRoom(room);
        break;
      }
      case 'watch': {
        if (!user.isAdmin) break;
        const room = getRoom(msg.roomId);
        if (!room) break;
        const rt = getRt(room.id);
        rt.watchers.add(ctx);
        ctx.watching.add(String(room.id));
        sendJson(ws, { t: 'watch_ok', room: publicRoom(room) });
        if (rt.state === 'playing' && rt.match) {
          sendJson(ws, { t: 'start', roomId: room.id, watcher: true, match: { hostUid: rt.match.hostUid, participants: rt.match.participants, startedAt: rt.match.startedAt } });
          if (rt.match.lastSnapRaw) {
            try { ws.send(rt.match.lastSnapRaw); } catch (_) {}
          }
        }
        break;
      }
      case 'unwatch': {
        for (const id of ctx.watching) {
          const rt = runtimes.get(id);
          if (rt) rt.watchers.delete(ctx);
        }
        ctx.watching.clear();
        break;
      }
      case 'h2s': {
        if (!ctx.roomId) break;
        const rt = getRt(ctx.roomId);
        if (rt.state !== 'playing' || !rt.match || rt.match.hostUid !== uid) break;
        const raw = '{"t":"s2c","d":' + JSON.stringify(msg.d) + '}';
        rt.match.lastSnapRaw = raw;
        for (const m of rt.members.values()) {
          if (m.uid === uid) continue;
          if (m.ws && m.ws.readyState === 1) { try { m.ws.send(raw); } catch (_) {} }
        }
        for (const w of rt.watchers) {
          if (w.ws && w.ws.readyState === 1) { try { w.ws.send(raw); } catch (_) {} }
        }
        break;
      }
      case 'h2s_end': {
        if (!ctx.roomId) break;
        const room = getRoom(ctx.roomId);
        const rt = getRt(ctx.roomId);
        if (!room || rt.state !== 'playing' || !rt.match || rt.match.hostUid !== uid) break;
        finishMatch(room, msg.result || {});
        break;
      }
      case 'i': {
        // 访客输入 → 转发给主持端（主持端浏览器负责模拟）
        if (!ctx.roomId) break;
        const rt = getRt(ctx.roomId);
        if (rt.state !== 'playing' || !rt.match) break;
        const p = rt.match.participants.find((x) => x.uid === uid);
        if (!p || p.slot <= 0) break;
        const hostM = rt.members.get(rt.match.hostUid);
        if (hostM && hostM.ws && hostM.ws.readyState === 1) {
          sendJson(hostM.ws, { t: 'i', slot: p.slot, d: msg.d });
        }
        break;
      }
      default:
        break;
    }
  });

  const cleanup = () => {
    if (!wsEntries.has(ws)) return;
    wsEntries.delete(ws);
    for (const id of ctx.watching) {
      const rt = runtimes.get(id);
      if (rt) rt.watchers.delete(ctx);
    }
    ctx.watching.clear();
    if (ctx.roomId) leaveRoom(ctx, { silent: true });
  };
  ws.on('close', cleanup);
  ws.on('error', () => { try { ws.close(); } catch (_) {} });
});

// 心跳：清理断线连接
setInterval(() => {
  for (const [ws, ctx] of wsEntries) {
    if (!ctx.isAlive) {
      try { ws.terminate(); } catch (_) {}
      continue;
    }
    ctx.isAlive = false;
    try { ws.ping(); } catch (_) {}
  }
}, 20000);

// ---------------------------------------------------------------------------
// HTTP server: static files + REST API
// ---------------------------------------------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json',
};

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (_) { resolve({}); }
    });
    req.on('error', reject);
  });
}

function sendJsonRes(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function authFromReq(req) {
  const h = req.headers.authorization || '';
  const m = /^Bearer\s+(.+)$/i.exec(h);
  if (!m) return null;
  return userByToken(m[1].trim());
}

function adminOverview() {
  const now = Date.now();
  const single = singlePlayerInfo();
  const entries = [...wsEntries.values()];
  const userRoom = new Map();
  for (const ctx of entries) {
    if (ctx.roomId) userRoom.set(ctx.uid, ctx.roomId);
  }
  const users = Object.values(db.users).map((u) => {
    const online = entries.some((c) => c.uid === u.id);
    const myCtx = entries.find((c) => c.uid === u.id);
    return {
      id: u.id,
      username: u.username,
      isAdmin: !!u.isAdmin,
      createdAt: u.createdAt || 0,
      lastLogin: u.lastLogin || 0,
      lastSeen: u.lastSeen || 0,
      wins: u.wins || 0,
      plays: u.plays || 0,
      winRate: u.plays > 0 ? Math.round((u.wins / u.plays) * 1000) / 10 : 0,
      online,
      mode: myCtx ? (myCtx.mode || (myCtx.roomId ? 'room' : 'online')) : 'offline',
      roomId: myCtx && myCtx.roomId ? myCtx.roomId : null,
    };
  });
  users.sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0) || (b.lastSeen || 0) - (a.lastSeen || 0));
  const rooms = db.rooms.map((r) => {
    const pr = publicRoom(r);
    const rt = getRt(r.id);
    return {
      ...pr,
      memberCount: rt.members.size,
      watchers: rt.watchers.size,
    };
  });
  return {
    ok: true,
    serverTime: now,
    tz: 'Asia/Shanghai',
    countdownSec: COUNTDOWN_SEC,
    rooms,
    singlePlayers: single.length,
    singlePlayerNames: single,
    onlineCount: entries.length,
    users,
  };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);

    if (pathname === '/api/health') {
      return sendJsonRes(res, 200, { ok: true, now: Date.now(), rooms: db.rooms.length, users: Object.keys(db.users).length });
    }

    if (pathname.startsWith('/api/')) {
      // ---- Auth: register / login ----
      if (req.method === 'POST' && pathname === '/api/register') {
        const body = await readBody(req);
        const username = String(body.username || '').trim();
        const password = String(body.password || '').trim();
        const renamed = /^[A-Za-z0-9_\u4e00-\u9fa5]{6,16}$/;
        if (!renamed.test(username)) {
          return sendJsonRes(res, 400, { ok: false, code: 'bad_username', msg: '用户名需为 6-16 位中文/字母/数字/下划线' });
        }
        if (password.length < 8 || password.length > 64) {
          return sendJsonRes(res, 400, { ok: false, code: 'bad_password', msg: '密码长度需为 8-64 位（字母、数字、符号都可以）' });
        }
        if (findUserByName(username)) {
          return sendJsonRes(res, 409, { ok: false, code: 'name_taken', msg: '用户名已被注册' });
        }
        const user = createUser(username, password, false);
        const token = createToken(user.id);
        return sendJsonRes(res, 200, { ok: true, token, user: pubUser(user) });
      }

      if (req.method === 'POST' && pathname === '/api/login') {
        const body = await readBody(req);
        const username = String(body.username || '').trim();
        const password = String(body.password || '').trim();
        const user = findUserByName(username);
        const rawPassword = String(body.password || '');
        if (!user || !(verifyPassword(password, user) || (rawPassword !== password && verifyPassword(rawPassword, user)))) {
          return sendJsonRes(res, 401, { ok: false, code: 'bad_login', msg: '用户名或密码错误' });
        }
        user.lastLogin = Date.now();
        const token = createToken(user.id);
        saveDbSoon();
        return sendJsonRes(res, 200, { ok: true, token, user: pubUser(user) });
      }

      if (req.method === 'POST' && pathname === '/api/logout') {
        const h = req.headers.authorization || '';
        const m = /^Bearer\s+(.+)$/i.exec(h);
        if (m && db.sessions[m[1]]) { delete db.sessions[m[1]]; saveDbSoon(); }
        return sendJsonRes(res, 200, { ok: true });
      }

      const user = authFromReq(req);
      if (!user) return sendJsonRes(res, 401, { ok: false, code: 'unauthorized', msg: '请先登录' });

      if (req.method === 'GET' && pathname === '/api/me') {
        return sendJsonRes(res, 200, {
          ok: true,
          user: pubUser(user),
          rooms: db.rooms.map((r) => publicRoom(r)),
          countdownSec: COUNTDOWN_SEC,
        });
      }

      if (req.method === 'GET' && pathname === '/api/rooms') {
        return sendJsonRes(res, 200, { ok: true, rooms: db.rooms.map((r) => publicRoom(r)) });
      }

      // ---- Admin ----
      if (pathname.startsWith('/api/admin/')) {
        if (!user.isAdmin) return sendJsonRes(res, 403, { ok: false, code: 'forbidden', msg: '需要管理员账号' });

        if (req.method === 'GET' && pathname === '/api/admin/overview') {
          return sendJsonRes(res, 200, adminOverview());
        }

        if (req.method === 'POST' && pathname === '/api/admin/room') {
          const body = await readBody(req);
          const name = String(body.name || '').trim().slice(0, 24) || `${db.meta.nextRoomId}号房`;
          const id = db.meta.nextRoomId++;
          const schedule = scheduleStrict(body.schedule || []);
          if (schedule === null) return sendJsonRes(res, 400, { ok: false, code: 'bad_schedule', msg: '开放时间格式不对（例：09:00-23:59）' });
          const room = {
            id,
            name,
            enabled: body.enabled !== false,
            schedule,
            createdAt: Date.now(),
          };
          db.rooms.push(room);
          saveDbSoon();
          sendRoomListToAll();
          return sendJsonRes(res, 200, { ok: true, room: publicRoom(room) });
        }

        if (req.method === 'POST' && pathname === '/api/admin/room-update') {
          const body = await readBody(req);
          const room = getRoom(body.id);
          if (!room) return sendJsonRes(res, 404, { ok: false, code: 'no_room', msg: '房间不存在' });
          if (typeof body.name === 'string' && body.name.trim()) room.name = body.name.trim().slice(0, 24);
          if (Array.isArray(body.schedule)) {
            const ns = scheduleStrict(body.schedule);
            if (ns === null) return sendJsonRes(res, 400, { ok: false, code: 'bad_schedule', msg: '开放时间格式不对（例：09:00-23:59）' });
            room.schedule = ns;
          }
          if (typeof body.enabled === 'boolean') room.enabled = body.enabled;
          saveDbSoon();
          const rt = getRt(room.id);
          const info = roomOpenInfo(room);
          if (!info.open) {
            if (rt.state === 'playing') abortMatch(room, 'room_closed');
            else if (rt.state === 'countdown') cancelCountdown(room);
          }
          broadcastRoom(room);
          sendRoomListToAll();
          return sendJsonRes(res, 200, { ok: true, room: publicRoom(room) });
        }

        if (req.method === 'POST' && pathname === '/api/admin/room-delete') {
          const body = await readBody(req);
          const room = getRoom(body.id);
          if (!room) return sendJsonRes(res, 404, { ok: false, code: 'no_room', msg: '房间不存在' });
          if (db.rooms.length <= 1) return sendJsonRes(res, 400, { ok: false, code: 'last_room', msg: '至少保留一个房间' });
          const rt = getRt(room.id);
          if (rt.state === 'playing') abortMatch(room, 'room_deleted');
          for (const m of [...rt.members.values()]) {
            sendJson(m.ws, { t: 'kicked', reason: 'room_deleted', roomId: room.id });
            m.ws && (wsEntries.get(m.ws) && (wsEntries.get(m.ws).roomId = null));
          }
          rt.members.clear();
          for (const w of [...rt.watchers]) { w.watching.delete(String(room.id)); }
          rt.watchers.clear();
          db.rooms = db.rooms.filter((r) => r.id !== room.id);
          runtimes.delete(String(room.id));
          saveDbSoon();
          sendRoomListToAll();
          return sendJsonRes(res, 200, { ok: true });
        }

        if (req.method === 'POST' && pathname === '/api/admin/kick') {
          const body = await readBody(req);
          const room = getRoom(body.roomId);
          const uid = String(body.uid || '');
          if (!room) return sendJsonRes(res, 404, { ok: false, code: 'no_room', msg: '房间不存在' });
          const rt = getRt(room.id);
          const member = rt.members.get(uid);
          if (!member) return sendJsonRes(res, 404, { ok: false, code: 'not_in_room', msg: '该用户不在这个房间' });
          sendJson(member.ws, { t: 'kicked', reason: 'kicked_by_admin', roomId: room.id, roomName: room.name });
          const ctx = member.ws ? wsEntries.get(member.ws) : null;
          if (ctx) ctx.roomId = null;
          rt.members.delete(uid);
          if (rt.match && rt.match.hostUid === uid) abortMatch(room, 'host_kicked');
          if (rt.state === 'countdown') checkCountdown(room);
          if (rt.state === 'playing' && !rt.members.size) abortMatch(room, 'empty');
          broadcastRoom(room);
          return sendJsonRes(res, 200, { ok: true });
        }

        if (req.method === 'POST' && pathname === '/api/admin/delete-user') {
          const body = await readBody(req);
          const uid = String(body.uid || '');
          const target = db.users[uid];
          if (!target) return sendJsonRes(res, 404, { ok: false, code: 'no_user', msg: '用户不存在' });
          if (target.isAdmin) return sendJsonRes(res, 400, { ok: false, code: 'is_admin', msg: '不能删除管理员账号' });
          // 断开该用户所有连接
          for (const [ws, ctx] of [...wsEntries]) {
            if (ctx.uid === uid) {
              if (ctx.roomId) leaveRoom(ctx, { silent: true });
              sendJson(ws, { t: 'account_deleted' });
              try { ws.close(); } catch (_) {}
              wsEntries.delete(ws);
            }
          }
          // 清理会话
          for (const [tok, s] of Object.entries(db.sessions)) {
            if (String(s.uid) === uid) delete db.sessions[tok];
          }
          // 从历史战绩里去掉（保留其他房间成员记录一致性）
          delete db.users[uid];
          saveDbSoon();
          sendRoomListToAll();
          return sendJsonRes(res, 200, { ok: true });
        }

        return sendJsonRes(res, 404, { ok: false, code: 'not_found' });
      }

      return sendJsonRes(res, 404, { ok: false, code: 'not_found' });
    }

    // ---- Static files ----
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain' });
      return res.end('Method Not Allowed');
    }
    let rel = pathname === '/' ? '/index.html' : pathname;
    const filePath = path.normalize(path.join(WWW_DIR, rel));
    if (!filePath.startsWith(WWW_DIR)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      return res.end('Forbidden');
    }
    fs.stat(filePath, (err, st) => {
      let target = filePath;
      if (err || !st.isFile()) {
        // 目录 → index.html
        if (!err && st.isDirectory()) target = path.join(filePath, 'index.html');
        else {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          return res.end('Not Found');
        }
      }
      fs.readFile(target, (e2, buf) => {
        if (e2) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          return res.end('Not Found');
        }
        const ext = path.extname(target).toLowerCase();
        const type = MIME[ext] || 'application/octet-stream';
        const isHtml = ext === '.html' || ext === '.js' || ext === '.mjs';
        res.writeHead(200, {
          'Content-Type': type,
          'Content-Length': buf.length,
          'Cache-Control': isHtml ? 'no-cache' : 'public, max-age=3600',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(req.method === 'HEAD' ? undefined : buf);
      });
    });
  } catch (err) {
    console.error('[http] error:', err && err.message);
    try { sendJsonRes(res, 500, { ok: false, code: 'server_error' }); } catch (_) {}
  }
});

server.on('upgrade', (req, socket, head) => {
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch (_) { socket.destroy(); return; }
  if (url.pathname !== '/ws') { socket.destroy(); return; }
  const token = url.searchParams.get('token') || '';
  const user = userByToken(token);
  if (!user) {
    socket.write('HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req, user);
  });
});

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
loadDb();
ensureDefaults();
saveDbSoon();

server.listen(PORT, HOST, () => {
  console.log(`[bushangke] server listening on http://${HOST}:${PORT}  www=${WWW_DIR}  data=${DATA_DIR}  countdown=${COUNTDOWN_SEC}s`);
});