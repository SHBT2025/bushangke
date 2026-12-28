// 五间教室（北侧教学楼）：砖墙、屋顶、五扇双开门、可被石头/椅子打碎的玻璃窗、黑板、课桌和吊灯。
// 玩法接口：getRoomAt / roomAt / roomCenters / projectileCollide / breakPane / reset / checkBell...
import * as Engine from 'crayon/engine';
import { mergeGeometries } from 'crayon/engine/addons/utils/BufferGeometryUtils.js';
import { placeGround } from '../lib/platform/level.js';
import { addWallSegment } from '../lib/platform/collide.js';
import { t } from '../i18n.js';

export const ROOM_COUNT = 5;
export const ROOM_CENTERS = [-14.4, -7.2, 0, 7.2, 14.4];

const FRONT_Z = -25.2;     // 前墙外表面（朝院子）
const WALL_T = 0.24;       // 墙厚
const FRONT_ZC = FRONT_Z - WALL_T / 2;   // 前墙中心线 -25.32
const FRONT_ZI = FRONT_Z - WALL_T;       // 前墙内表面 -25.44
const BACK_ZI = -31.8;     // 后墙内表面
const BACK_ZO = BACK_ZI - WALL_T;        // 后墙外表面 -32.04
const BACK_ZC = (BACK_ZI + BACK_ZO) / 2; // -31.92
const BLOCK_HALF = 18.12;  // 外墙外沿 x = ±18.12
const WALL_H = 3.7;
const WAINSCOT_Y = 1.05;
const DOOR_HALF = 0.95;
const DOOR_TOP = 2.32;
const WIN_LX = 2.10;       // 窗中心距房间中心 2.10m
const WIN_HALF = 0.95;     // 半宽
const WIN_BOT = 0.98;
const WIN_TOP = 3.04;
const SIDE_IN = 3.48;      // 室内半宽（到隔墙内表面）
const CEIL_Y = 3.6;

const ROOM_INFO = [
  { name: '小一班', color: '#e2a53a',  hex: 0xe2a53a, board: 'red' },
  { name: '小二班', color: '#d96b52',  hex: 0xd96b52, board: 'yellow' },
  { name: '中一班', color: '#4f96b3',  hex: 0x4f96b3, board: 'sky' },
  { name: '大一班', color: '#6c9a5f',  hex: 0x6c9a5f, board: 'green' },
  { name: '美术教室', color: '#9a73b0', hex: 0x9a73b0, board: 'purple' },
];

const WALL_TOP_COL = 0xe4dac6;
const WALL_LOW_COL = 0xcfc2aa;
const WALL_BASE_COL = 0x8f8573;
const ROOF_COL = 0x6b5d52;
const ROOF_TRIM = 0xd8ccb6;
const WOOD_COL = 0x9b7650;
const WOOD_DARK = 0x7a5a3c;
const DESK_TOP = 0xc79a63;

const _colorCache = new Map();
function paintGeo(geo, hex) {
  let c = _colorCache.get(hex);
  if (!c) { c = new Engine.Color(hex); _colorCache.set(hex, c); }
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new Engine.Float32BufferAttribute(arr, 3));
  return geo;
}

function addBox(list, cx, cy, cz, w, h, d, hex) {
  const g = new Engine.BoxGeometry(w, h, d);
  g.translate(cx, cy, cz);
  paintGeo(g, hex);
  list.push(g);
  return g;
}

function makeGlassTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(198, 231, 241, 0.52)');
  grad.addColorStop(0.55, 'rgba(160, 207, 222, 0.38)');
  grad.addColorStop(1, 'rgba(206, 233, 240, 0.55)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  // 斜向反光条
  g.save();
  g.translate(64, 64);
  g.rotate(-0.62);
  g.fillStyle = 'rgba(255, 255, 255, 0.34)';
  g.fillRect(-24, -110, 15, 220);
  g.fillStyle = 'rgba(255, 255, 255, 0.22)';
  g.fillRect(-2, -110, 6, 220);
  g.fillStyle = 'rgba(255, 255, 255, 0.16)';
  g.fillRect(18, -110, 10, 220);
  g.restore();
  // 角落的灰扑扑的雾气/污渍
  const rad = g.createRadialGradient(12, 118, 4, 12, 118, 58);
  rad.addColorStop(0, 'rgba(214, 205, 184, 0.5)');
  rad.addColorStop(1, 'rgba(214, 205, 184, 0)');
  g.fillStyle = rad;
  g.fillRect(0, 0, 128, 128);
  const t = new Engine.CanvasTexture(c);
  t.colorSpace = Engine.SRGBColorSpace;
  return t;
}

function makeWoodFloorMaterial() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#b5875c';
  g.fillRect(0, 0, 512, 512);
  const rows = 8;
  const rh = 512 / rows;
  let seed = 1337;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  for (let r = 0; r < rows; r++) {
    const l = 46 + Math.floor(rnd() * 9);
    g.fillStyle = `hsl(29, 34%, ${l}%)`;
    g.fillRect(0, r * rh, 512, rh - 2);
    g.fillStyle = 'rgba(74, 44, 24, 0.34)';
    g.fillRect(0, r * rh + rh - 2, 512, 2);
    const off = (r % 2) * 128 + Math.floor(rnd() * 40);
    for (let k = 0; k < 4; k++) {
      g.fillStyle = 'rgba(74, 44, 24, 0.3)';
      g.fillRect((off + k * 128) % 512, r * rh, 2.5, rh);
    }
    g.strokeStyle = 'rgba(96, 60, 32, 0.16)';
    g.lineWidth = 1.4;
    for (let k = 0; k < 7; k++) {
      const y = r * rh + 4 + rnd() * (rh - 8);
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(160, y + (rnd() - 0.5) * 9, 330, y + (rnd() - 0.5) * 9, 512, y + (rnd() - 0.5) * 6);
      g.stroke();
    }
  }
  const t = new Engine.CanvasTexture(c);
  t.wrapS = t.wrapT = Engine.RepeatWrapping;
  t.repeat.set(6, 1.4);
  t.colorSpace = Engine.SRGBColorSpace;
  t.anisotropy = 4;
  return new Engine.MeshStandardMaterial({ map: t, roughness: 0.84, metalness: 0.0 });
}

function makeSignTexture(name, bg) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 88;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 88);
  // 圆角木牌底色
  const r = 16;
  g.beginPath();
  g.moveTo(r, 2); g.lineTo(256 - r, 2); g.quadraticCurveTo(254, 2, 254, 2 + r);
  g.lineTo(254, 86 - r); g.quadraticCurveTo(254, 86, 256 - r, 86);
  g.lineTo(r, 86); g.quadraticCurveTo(2, 86, 2, 86 - r);
  g.lineTo(2, 2 + r); g.quadraticCurveTo(2, 2, r, 2);
  g.closePath();
  g.fillStyle = 'rgba(255,250,236,0.94)';
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = bg;
  g.stroke();
  g.fillStyle = bg;
  g.font = 'bold 44px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(name, 128, 47);
  const t = new Engine.CanvasTexture(c);
  t.colorSpace = Engine.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeBoardTexture(kind, name) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 232;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 512, 232);
  grad.addColorStop(0, '#2c4a3b');
  grad.addColorStop(0.5, '#30513f');
  grad.addColorStop(1, '#294336');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 232);
  // 粉笔擦痕
  for (let i = 0; i < 12; i++) {
    g.strokeStyle = `rgba(240, 238, 222, ${0.03 + Math.random() * 0.05})`;
    g.lineWidth = 10 + Math.random() * 16;
    const y = 20 + Math.random() * 190;
    g.beginPath();
    g.moveTo(Math.random() * 120, y);
    g.lineTo(300 + Math.random() * 200, y + (Math.random() - 0.5) * 22);
    g.stroke();
  }
  g.strokeStyle = 'rgba(246, 243, 230, 0.9)';
  g.fillStyle = 'rgba(246, 243, 230, 0.92)';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  if (kind === 'red') {
    g.font = 'bold 64px "Microsoft YaHei", sans-serif';
    g.fillText('今天不上课！', 256, 88);
    // 太阳 + 云
    g.beginPath(); g.arc(72, 190, 20, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      g.beginPath(); g.moveTo(72 + Math.cos(a) * 26, 190 + Math.sin(a) * 26); g.lineTo(72 + Math.cos(a) * 36, 190 + Math.sin(a) * 36); g.stroke();
    }
    g.font = 'bold 40px "Microsoft YaHei", sans-serif';
    g.fillText('1 2 3 4 5', 360, 186);
  } else if (kind === 'yellow') {
    g.font = 'bold 56px "Microsoft YaHei", sans-serif';
    g.fillText('互相帮助', 256, 76);
    g.font = 'bold 38px "Microsoft YaHei", sans-serif';
    g.fillText('团结友爱 最棒啦', 256, 168);
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5 - Math.PI / 2;
      const rr = i % 2 === 0 ? 22 : 9;
      const px = 62 + Math.cos(a) * rr, py = 60 + Math.sin(a) * rr;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath(); g.stroke();
  } else if (kind === 'sky') {
    g.font = 'bold 58px "Microsoft YaHei", sans-serif';
    g.fillText('快乐的课间', 256, 78);
    // 小房子 + 气球
    g.strokeRect(64, 128, 62, 48);
    g.beginPath(); g.moveTo(56, 128); g.lineTo(95, 98); g.lineTo(134, 128); g.stroke();
    g.beginPath(); g.arc(380, 132, 17, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(380, 149); g.lineTo(380, 196); g.stroke();
    g.font = 'bold 40px "Microsoft YaHei", sans-serif';
    g.fillText('唱一唱 跳一跳', 256, 190);
  } else if (kind === 'green') {
    g.font = 'bold 58px "Microsoft YaHei", sans-serif';
    g.fillText('好好学习', 172, 74);
    g.font = 'bold 40px "Microsoft YaHei", sans-serif';
    g.fillText('天天向上', 356, 160);
    g.beginPath(); g.moveTo(64, 178); g.lineTo(104, 122); g.lineTo(144, 178); g.stroke();
    g.beginPath(); g.moveTo(104, 122); g.lineTo(104, 178); g.stroke();
  } else {
    g.font = 'bold 58px "Microsoft YaHei", sans-serif';
    g.fillText('我们的画展', 256, 82);
    // 彩虹
    const cols = ['#f08a7a', '#f3c463', '#f6ea9a', '#9fd08a', '#84bfe0', '#b294d0'];
    g.lineWidth = 8;
    cols.forEach((col, i) => {
      g.strokeStyle = col;
      g.beginPath();
      g.arc(256, 216, 96 - i * 10, Math.PI * 1.06, Math.PI * 1.94);
      g.stroke();
    });
  }
  const t = new Engine.CanvasTexture(c);
  t.colorSpace = Engine.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makePosterTexture(i) {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 120;
  const g = c.getContext('2d');
  const bg = ['#f6e7c8', '#e8f0d8', '#dbeaf2', '#f7dfd8', '#ece0f2'][i % 5];
  g.fillStyle = bg;
  g.fillRect(0, 0, 96, 120);
  const cols = ['#e07856', '#e7b13e', '#5a9bb5', '#6f9a62', '#9a73b0', '#e8c74a'];
  const rnd = (k) => { const x = Math.sin((i + 1) * 37.7 + k * 91.3) * 43758.5453; return x - Math.floor(x); };
  // 蜡笔画：小花 / 小房子 / 太阳 / 小猫脸
  const type = i % 4;
  if (type === 0) {
    g.strokeStyle = '#6f9a62'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(48, 108); g.lineTo(48, 58); g.stroke();
    g.fillStyle = cols[i % cols.length];
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3;
      g.beginPath(); g.arc(48 + Math.cos(a) * 17, 46 + Math.sin(a) * 17, 11, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#f3c463'; g.beginPath(); g.arc(48, 46, 10, 0, Math.PI * 2); g.fill();
  } else if (type === 1) {
    g.fillStyle = cols[i % cols.length];
    g.fillRect(22, 58, 52, 40);
    g.fillStyle = '#c8553d';
    g.beginPath(); g.moveTo(14, 60); g.lineTo(48, 28); g.lineTo(82, 60); g.closePath(); g.fill();
    g.fillStyle = '#f6e7c8'; g.fillRect(40, 72, 16, 26);
    g.fillStyle = '#e7b13e'; g.beginPath(); g.arc(76, 26, 11, 0, Math.PI * 2); g.fill();
  } else if (type === 2) {
    g.fillStyle = cols[i % cols.length];
    g.beginPath(); g.arc(48, 62, 24, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(26, 46); g.lineTo(32, 24); g.lineTo(44, 42); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(70, 46); g.lineTo(64, 24); g.lineTo(52, 42); g.closePath(); g.fill();
    g.fillStyle = '#33291f';
    g.beginPath(); g.arc(39, 58, 3.4, 0, Math.PI * 2); g.arc(57, 58, 3.4, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(48, 66); g.lineTo(44, 71); g.lineTo(52, 71); g.closePath(); g.fill();
  } else {
    // 手掌印 / 涂鸦
    for (let k = 0; k < 5; k++) {
      g.fillStyle = cols[(i + k) % cols.length];
      g.beginPath();
      g.ellipse(20 + rnd(k) * 58, 26 + rnd(k + 9) * 68, 10 + rnd(k + 3) * 12, 7 + rnd(k + 5) * 9, rnd(k + 7) * 3, 0, Math.PI * 2);
      g.fill();
    }
  }
  const t = new Engine.CanvasTexture(c);
  t.colorSpace = Engine.SRGBColorSpace;
  return t;
}

export function createClassrooms(ctx) {
  const { scene } = ctx;
  const group = new Engine.Group();
  group.name = 'five-classrooms';

  const structGeos = [];  // 墙体 / 屋顶 / 檐口
  const woodGeos = [];    // 门、门窗框、课桌、黑板框
  const glowGeos = [];    // 吊灯
  const panes = [];       // 10 块可打碎的玻璃（每间教室左右各一）
  const rooms = [];

  const glassTex = makeGlassTexture();
  const glassMat = new Engine.MeshStandardMaterial({
    map: glassTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.86,
    roughness: 0.06,
    metalness: 0.35,
    side: Engine.DoubleSide,
    depthWrite: false,
    emissive: 0x1c3944,
    emissiveIntensity: 0.35,
  });

  for (let r = 0; r < ROOM_COUNT; r++) {
    const cx = ROOM_CENTERS[r];
    const info = ROOM_INFO[r];
    const themeHex = info.hex;

    // ---------- 前墙（朝院子，z 中心 -25.32，厚 0.24） ----------
    // 实心墙垛（全高，分上下两段颜色：下段护墙板色，上段奶油墙面）
    const piers = [
      [cx - 3.6, cx - 3.05],
      [cx - 1.15, cx - 0.95],
      [cx + 0.95, cx + 1.15],
      [cx + 3.05, cx + 3.6],
    ];
    for (const [x0, x1] of piers) {
      const w = x1 - x0;
      const mx = (x0 + x1) / 2;
      addBox(structGeos, mx, WAINSCOT_Y / 2, FRONT_ZC, w, WAINSCOT_Y, WALL_T, WALL_LOW_COL);
      addBox(structGeos, mx, (WAINSCOT_Y + WALL_H) / 2, FRONT_ZC, w, WALL_H - WAINSCOT_Y, WALL_T, WALL_TOP_COL);
    }
    // 窗下墙（含窗台）+ 窗上墙
    for (const side of [-1, 1]) {
      const wx0 = cx + side * WIN_LX - WIN_HALF;
      const wx1 = cx + side * WIN_LX + WIN_HALF;
      const w = wx1 - wx0;
      const mx = (wx0 + wx1) / 2;
      addBox(structGeos, mx, WIN_BOT / 2, FRONT_ZC, w, WIN_BOT, WALL_T, WALL_LOW_COL);
      addBox(structGeos, mx, (WIN_TOP + WALL_H) / 2, FRONT_ZC, w, WALL_H - WIN_TOP, WALL_T, WALL_TOP_COL);
      // 窗台板（略微突出）
      addBox(woodGeos, mx, WIN_BOT - 0.035, FRONT_ZC + 0.02, w + 0.08, 0.07, WALL_T + 0.16, 0xbfa886);
    }
    // 门上过梁
    addBox(structGeos, cx, (DOOR_TOP + WALL_H) / 2, FRONT_ZC, DOOR_HALF * 2, WALL_H - DOOR_TOP, WALL_T, WALL_TOP_COL);
    // 外墙底部踢脚线（院子一侧，略突出）
    addBox(structGeos, cx - 2.29, 0.15, FRONT_Z + 0.02, 2.62, 0.3, 0.05, WALL_BASE_COL);
    addBox(structGeos, cx + 2.29, 0.15, FRONT_Z + 0.02, 2.62, 0.3, 0.05, WALL_BASE_COL);

    // ---------- 门框 + 门楣 + 敞开的双开门 ----------
    // 门框立柱
    addBox(woodGeos, cx - DOOR_HALF - 0.045, (DOOR_TOP + 0.06) / 2, FRONT_ZC, 0.11, DOOR_TOP + 0.06, WALL_T + 0.08, WOOD_DARK);
    addBox(woodGeos, cx + DOOR_HALF + 0.045, (DOOR_TOP + 0.06) / 2, FRONT_ZC, 0.11, DOOR_TOP + 0.06, WALL_T + 0.08, WOOD_DARK);
    // 门楣
    addBox(woodGeos, cx, DOOR_TOP + 0.06, FRONT_ZC, DOOR_HALF * 2 + 0.2, 0.12, WALL_T + 0.08, WOOD_DARK);
    // 门槛（木条，略高出地面一点点）
    addBox(woodGeos, cx, 0.045, FRONT_ZC, DOOR_HALF * 2, 0.05, WALL_T + 0.04, 0x8a6a48);

    // 双开门：两扇门都朝教室里敞开约 98°，像在欢迎小朋友跑进去
    const leafW = 0.92;
    const leafH = 2.24;
    const leafT = 0.05;
    const openAng = 1.72;
    for (const side of [-1, 1]) {
      const hingeX = cx + side * (DOOR_HALF - 0.01);
      const hingeZ = FRONT_ZI + 0.06;
      const dir = -side; // 门扇从铰链向门洞中间延伸的方向 (+1 向右 / -1 向左)
      const cy = leafH / 2 + 0.04;
      // 左扇绕 Y 转 +openAng、右扇转 -openAng，自由边朝教室里（-Z）敞开
      const leafRot = -side * openAng;
      const leaf = new Engine.BoxGeometry(leafW, leafH, leafT);
      leaf.rotateY(leafRot);
      // 旋转后门扇中心
      const dxx = dir * leafW * 0.5 * Math.cos(openAng);
      const dzz = -leafW * 0.5 * Math.sin(openAng);
      leaf.translate(hingeX + dxx, cy, hingeZ + dzz);
      paintGeo(leaf, themeHex);
      woodGeos.push(leaf);
      // 门扇上的两块凹板装饰（前后各一块，颜色略深）
      const panelW = leafW * 0.66;
      for (const py of [cy + 0.5, cy - 0.48]) {
        const pg = new Engine.BoxGeometry(panelW, 0.62, leafT + 0.028);
        pg.rotateY(leafRot);
        pg.translate(hingeX + dxx, py, hingeZ + dzz);
        paintGeo(pg, new Engine.Color(themeHex).multiplyScalar(0.86).getHex());
        woodGeos.push(pg);
      }
      // 门把手（小铜球）
      const knobG = new Engine.SphereGeometry(0.045, 8, 6);
      const kx = hingeX + dir * (leafW - 0.14) * Math.cos(openAng);
      const kz = hingeZ - (leafW - 0.14) * Math.sin(openAng);
      knobG.translate(kx, cy + 0.02, kz);
      paintGeo(knobG, 0xc9a24a);
      woodGeos.push(knobG);
    }

    // ---------- 窗框 + 可打碎的玻璃 ----------
    for (const side of [-1, 1]) {
      const wx = cx + side * WIN_LX;
      // 四周木窗框
      const fT = 0.075, fD = WALL_T + 0.05;
      addBox(woodGeos, wx - WIN_HALF + fT / 2, (WIN_BOT + WIN_TOP) / 2, FRONT_ZC, fT, WIN_TOP - WIN_BOT, fD, WOOD_DARK);
      addBox(woodGeos, wx + WIN_HALF - fT / 2, (WIN_BOT + WIN_TOP) / 2, FRONT_ZC, fT, WIN_TOP - WIN_BOT, fD, WOOD_DARK);
      addBox(woodGeos, wx, WIN_TOP - fT / 2, FRONT_ZC, WIN_HALF * 2, fT, fD, WOOD_DARK);
      addBox(woodGeos, wx, WIN_BOT + fT / 2, FRONT_ZC, WIN_HALF * 2, fT, fD, WOOD_DARK);
      // 十字窗棂
      addBox(woodGeos, wx, (WIN_BOT + WIN_TOP) / 2 + 0.02, FRONT_ZC, 0.055, WIN_TOP - WIN_BOT - fT * 2, WALL_T - 0.02, WOOD_COL);
      addBox(woodGeos, wx, 2.18, FRONT_ZC, WIN_HALF * 2 - fT * 2, 0.055, WALL_T - 0.02, WOOD_COL);

      // 玻璃
      const glass = new Engine.Mesh(new Engine.PlaneGeometry(WIN_HALF * 2 - 0.1, WIN_TOP - WIN_BOT - 0.1), glassMat.clone());
      glass.position.set(wx, (WIN_BOT + WIN_TOP) / 2, FRONT_ZC);
      glass.name = `classroom-glass-${r + 1}-${side < 0 ? 'L' : 'R'}`;
      glass.renderOrder = 2;
      group.add(glass);
      const pane = {
        index: panes.length,
        room: r,
        roomName: info.name,
        side,
        cx: wx,
        cy: (WIN_BOT + WIN_TOP) / 2,
        cz: FRONT_ZC,
        mesh: glass,
        broken: false,
      };
      panes.push(pane);
    }

    // ---------- 教室名牌（门上方） ----------
    const sign = new Engine.Mesh(
      new Engine.PlaneGeometry(1.34, 0.46),
      new Engine.MeshBasicMaterial({ map: makeSignTexture(info.name, info.color), transparent: true })
    );
    sign.position.set(cx, 3.24, FRONT_Z + 0.012);
    sign.name = `classroom-sign-${r + 1}`;
    group.add(sign);

    // ---------- 室内：黑板 / 讲台 / 课桌 / 吊灯 / 画作 ----------
    const boardMat = new Engine.MeshBasicMaterial({ map: makeBoardTexture(info.board, info.name) });
    const board = new Engine.Mesh(new Engine.PlaneGeometry(2.5, 1.12), boardMat);
    board.position.set(cx, 2.12, BACK_ZI + 0.012);
    board.name = `classroom-blackboard-${r + 1}`;
    group.add(board);
    // 黑板木框 + 粉笔槽
    addBox(woodGeos, cx, 2.12 + 0.585, BACK_ZI + 0.035, 2.62, 0.07, 0.07, WOOD_DARK);
    addBox(woodGeos, cx, 2.12 - 0.585, BACK_ZI + 0.035, 2.62, 0.07, 0.07, WOOD_DARK);
    addBox(woodGeos, cx - 1.275, 2.12, BACK_ZI + 0.035, 0.07, 1.12, 0.07, WOOD_DARK);
    addBox(woodGeos, cx + 1.275, 2.12, BACK_ZI + 0.035, 0.07, 1.12, 0.07, WOOD_DARK);
    addBox(woodGeos, cx, 1.50, BACK_ZI + 0.09, 2.5, 0.05, 0.14, WOOD_COL);

    // 讲台（靠后墙角落，避开中间通道）
    const tdX = cx + (r % 2 === 0 ? -2.35 : 2.35);
    addBox(woodGeos, tdX, 0.76, -31.32, 1.25, 0.07, 0.58, DESK_TOP);
    addBox(woodGeos, tdX - 0.52, 0.38, -31.32, 0.08, 0.72, 0.5, WOOD_DARK);
    addBox(woodGeos, tdX + 0.52, 0.38, -31.32, 0.08, 0.72, 0.5, WOOD_DARK);
    addBox(woodGeos, tdX, 0.28, -31.54, 1.08, 0.5, 0.05, 0xb98f5c);

    // 四张小课桌（分列两侧，中间留出从门口到黑板的“混战跑道”）
    const deskSpots = [
      [cx - 2.3, -29.35], [cx + 2.3, -29.35],
      [cx - 2.3, -30.55], [cx + 2.3, -30.55],
    ];
    for (const [dx, dz] of deskSpots) {
      addBox(woodGeos, dx, 0.53, dz, 0.98, 0.055, 0.54, DESK_TOP);
      for (const sxn of [-1, 1]) {
        for (const szn of [-1, 1]) {
          addBox(woodGeos, dx + sxn * 0.42, 0.26, dz + szn * 0.21, 0.055, 0.52, 0.055, 0x7d838a);
        }
      }
      // 桌肚横撑
      addBox(woodGeos, dx, 0.4, dz, 0.86, 0.035, 0.035, 0x7d838a);
      // 桌上小书本
      addBox(woodGeos, dx + (dx < cx ? -0.16 : 0.16), 0.575, dz, 0.3, 0.045, 0.22, [0xd96b52, 0x4f96b3, 0xe2a53a, 0x6c9a5f][(r + (dz > -30 ? 1 : 2)) % 4]);
    }

    // 墙上小画作（后墙黑板两侧各一幅）
    for (const side of [-1, 1]) {
      const poster = new Engine.Mesh(
        new Engine.PlaneGeometry(0.56, 0.7),
        new Engine.MeshBasicMaterial({ map: makePosterTexture(r * 2 + (side > 0 ? 1 : 0)) })
      );
      poster.position.set(cx + side * 2.92, 2.1, BACK_ZI + 0.015);
      group.add(poster);
      addBox(woodGeos, cx + side * 2.92, 2.1 + 0.375, BACK_ZI + 0.03, 0.64, 0.055, 0.05, WOOD_DARK);
      addBox(woodGeos, cx + side * 2.92, 2.1 - 0.375, BACK_ZI + 0.03, 0.64, 0.055, 0.05, WOOD_DARK);
    }

    // 吊灯（发光面板 + 吊杆 + 暖光点光源）
    addBox(glowGeos, cx, CEIL_Y - 0.1, -28.45, 1.0, 0.05, 0.3, 0xfff2d2);
    addBox(woodGeos, cx - 0.36, CEIL_Y - 0.035, -28.45, 0.03, 0.14, 0.03, 0x555049);
    addBox(woodGeos, cx + 0.36, CEIL_Y - 0.035, -28.45, 0.03, 0.14, 0.03, 0x555049);
    const lamp = new Engine.PointLight(0xffe6be, 26, 9.5, 1.7);
    lamp.position.set(cx, CEIL_Y - 0.55, -28.45);
    lamp.name = `classroom-lamp-${r + 1}`;
    group.add(lamp);

    rooms.push({
      index: r,
      cx,
      name: info.name,
      color: info.hex,
      doorX: cx,
      doorZ: FRONT_ZC,
      glassL: panes[r * 2],
      glassR: panes[r * 2 + 1],
    });
  }

  // ---------- 后墙 / 左右外墙 / 隔墙 ----------
  addBox(structGeos, 0, WALL_H / 2, BACK_ZC, BLOCK_HALF * 2, WALL_H, WALL_T, 0xdccfb9);
  // 后墙内侧墙裙
  addBox(structGeos, 0, WAINSCOT_Y / 2, BACK_ZI + 0.03, BLOCK_HALF * 2 - 0.2, WAINSCOT_Y, 0.06, WALL_LOW_COL);
  const dividerXs = [-18.0, -10.8, -3.6, 3.6, 10.8, 18.0];
  const wallDepth = FRONT_Z - BACK_ZO; // 6.84
  const wallZC = (FRONT_Z + BACK_ZO) / 2;
  for (const x of dividerXs) {
    const isOuter = Math.abs(x) > 17.9;
    addBox(structGeos, x, WALL_H / 2, wallZC, WALL_T, WALL_H, wallDepth, isOuter ? 0xdccfb9 : 0xd6c9b2);
    // 内墙面底部墙裙（两侧各一条薄板）
    if (!isOuter) {
      addBox(structGeos, x - WALL_T / 2 - 0.025, WAINSCOT_Y / 2, wallZC - 0.02, 0.05, WAINSCOT_Y, wallDepth - 0.3, WALL_LOW_COL);
      addBox(structGeos, x + WALL_T / 2 + 0.025, WAINSCOT_Y / 2, wallZC - 0.02, 0.05, WAINSCOT_Y, wallDepth - 0.3, WALL_LOW_COL);
    }
  }

  // ---------- 屋顶 + 檐口 ----------
  addBox(structGeos, 0, WALL_H + 0.15, (BACK_ZO - 0.34 + FRONT_Z + 0.26) / 2, BLOCK_HALF * 2 + 0.5, 0.3, (FRONT_Z + 0.26) - (BACK_ZO - 0.34), ROOF_COL);
  // 正面檐口板（奶油色，压住屋顶边）
  addBox(structGeos, 0, WALL_H + 0.04, FRONT_Z + 0.13, BLOCK_HALF * 2 + 0.56, 0.2, 0.1, ROOF_TRIM);
  // 屋顶上一条浅色压顶（女儿墙）
  addBox(structGeos, 0, WALL_H + 0.33, FRONT_Z + 0.2, BLOCK_HALF * 2 + 0.5, 0.08, 0.14, ROOF_TRIM);
  addBox(structGeos, 0, WALL_H + 0.33, BACK_ZO - 0.28, BLOCK_HALF * 2 + 0.5, 0.08, 0.14, ROOF_TRIM);

  // ---------- 合并几何体，减少 draw call ----------
  function buildMerged(list, mat) {
    if (!list.length) return null;
    const merged = mergeGeometries(list, false);
    const mesh = new Engine.Mesh(merged, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
  const structMat = new Engine.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0.0 });
  const woodMat = new Engine.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.0 });
  const glowMat = new Engine.MeshBasicMaterial({ vertexColors: true });
  const structMesh = buildMerged(structGeos, structMat);
  structMesh.name = 'classroom-walls-and-roof';
  const woodMesh = buildMerged(woodGeos, woodMat);
  woodMesh.name = 'classroom-woodwork';
  const glowMesh = buildMerged(glowGeos, glowMat);
  glowMesh.name = 'classroom-lamps';
  glowMesh.castShadow = false;
  for (const g of structGeos) g.dispose();
  for (const g of woodGeos) g.dispose();
  for (const g of glowGeos) g.dispose();
  group.add(structMesh, woodMesh, glowMesh);

  // ---------- 教室木地板（高 0.03 的平板，registered floor） ----------
  const floorMat = makeWoodFloorMaterial();
  const floor = placeGround(floorMat, [0, -0.12, (FRONT_Z - 0.05 + BACK_ZO) / 2], [BLOCK_HALF * 2, 0.3, (FRONT_Z - 0.05) - BACK_ZO], 'classroom-floor');
  group.add(floor);
  scene.add(group);

  // 注：整栋楼是一个合并网格，若交给 look 的淡出遮挡会把整栋楼变透明，所以不用遮挡淡出，靠室内镜头夹紧解决

  // ---------- 碰撞墙（给角色走路用）：前墙留门洞、后墙、6 道隔墙 ----------
  const WALL_THICK = 0.26;
  for (let r = 0; r < ROOM_COUNT; r++) {
    const cx = ROOM_CENTERS[r];
    addWallSegment(cx - 3.62, FRONT_ZC, cx - (DOOR_HALF + 0.02), FRONT_ZC, WALL_THICK, WALL_H, 'classroom-front', null, null);
    addWallSegment(cx + (DOOR_HALF + 0.02), FRONT_ZC, cx + 3.62, FRONT_ZC, WALL_THICK, WALL_H, 'classroom-front', null, null);
  }
  addWallSegment(-BLOCK_HALF, BACK_ZC, BLOCK_HALF, BACK_ZC, WALL_THICK, WALL_H, 'classroom-back', null, null);
  for (const x of dividerXs) {
    addWallSegment(x, BACK_ZO + 0.02, x, FRONT_Z + 0.02, WALL_THICK, WALL_H, 'classroom-side', null, null);
  }

  // ---------- 玻璃 & 投射物碰撞逻辑 ----------
  let brokenCount = 0;
  const tmpV = new Engine.Vector3();

  function roomOfX(x) {
    if (Math.abs(x) > BLOCK_HALF - 0.02) return -1;
    let bi = 0, bd = 1e9;
    for (let i = 0; i < ROOM_COUNT; i++) {
      const d = Math.abs(x - ROOM_CENTERS[i]);
      if (d < bd) { bd = d; bi = i; }
    }
    return bi;
  }

  // 角色是否在教室里（返回 0..4，院子/外面返回 -1）
  function getRoomAt(x, z) {
    if (z > FRONT_ZI + 0.01 || z < BACK_ZI - 0.05) return -1;
    if (Math.abs(x) > 18.0) return -1;
    const i = roomOfX(x);
    return i >= 0 && Math.abs(x - ROOM_CENTERS[i]) <= SIDE_IN + 0.05 ? i : -1;
  }

  function breakPane(pane, hitPos) {
    if (!pane || pane.broken) return false;
    pane.broken = true;
    pane.mesh.visible = false;
    brokenCount++;
    const pos = hitPos || tmpV.set(pane.cx, pane.cy, pane.cz);
    if (ctx.effects && typeof ctx.effects.burstGlass === 'function') {
      ctx.effects.burstGlass(pos, 0, 0.45, 36);
    }
    if (ctx.audio) ctx.audio.play('glassSmash', { pos, vol: 1.05 });
    if (ctx.hud && ctx.player) {
      const dx = ctx.player.position.x - pos.x;
      const dz = ctx.player.position.z - pos.z;
      if (Math.hypot(dx, dz) < 18) {
        ctx.hud.showToast(t('toast.glass', { room: pane.roomName }), 1.6);
      }
    }
    return true;
  }

  // 给 fighters.js 的投掷物物理调用：在翅膀飞行中处理前墙(门洞/玻璃/实墙)、隔墙、后墙、天花板
  function projectileCollide(p, px, py, pz) {
    const pos = p.root.position;
    const x = pos.x, y = pos.y, z = pos.z;
    if (Math.abs(x) > BLOCK_HALF) return;

    const FRONT_EPS = 0.001;
    // 1) 穿过前墙平面（内外双向）
    const crossInto = pz > FRONT_ZC + FRONT_EPS && z <= FRONT_ZC + FRONT_EPS;
    const crossOut = pz < FRONT_ZC - FRONT_EPS && z >= FRONT_ZC - FRONT_EPS;
    if (crossInto || crossOut) {
      const t = (FRONT_ZC - pz) / ((z - pz) || 1e-6);
      const xAt = px + (x - px) * t;
      const yAt = py + (y - py) * t;
      if (Math.abs(xAt) <= BLOCK_HALF) {
        const room = roomOfX(xAt);
        const lx = xAt - ROOM_CENTERS[room];
        const throughDoor = Math.abs(lx) < DOOR_HALF - 0.08 && yAt < DOOR_TOP - 0.04;
        if (!throughDoor) {
          const inWinX = Math.abs(lx) > WIN_LX - WIN_HALF + 0.06 && Math.abs(lx) < WIN_LX + WIN_HALF - 0.06;
          const inWinY = yAt > WIN_BOT - 0.02 && yAt < WIN_TOP + 0.02;
          if (inWinX && inWinY) {
            // 玻璃窗：没碎就打碎，然后继续飞进/飞出教室
            const pane = panes[room * 2 + (lx < 0 ? 0 : 1)];
            if (pane && !pane.broken) {
              breakPane(pane, new Engine.Vector3(xAt, yAt, FRONT_ZC));
            }
            p.vx *= 0.82;
            p.vy *= 0.86;
            return;
          }
          // 实墙：弹回
          if (crossInto) {
            pos.z = FRONT_ZC + WALL_T / 2 + 0.2;
            p.vz = Math.abs(p.vz) * 0.42;
          } else {
            pos.z = FRONT_ZC - WALL_T / 2 - 0.2;
            p.vz = -Math.abs(p.vz) * 0.42;
          }
          p.vx *= 0.6;
          p.vy = Math.max(p.vy, 1.7);
          if (ctx.effects) ctx.effects.puffDust(pos, 0.7, 2);
          if (ctx.audio) ctx.audio.play('thwack', { pos, vol: 0.3 });
          return;
        }
      }
    }

    // 2) 已经在教室里：隔墙 / 后墙 / 天花板 / 地板以上的侧向反弹
    if (z < FRONT_ZI + 0.05 && z > BACK_ZI - 0.6) {
      const room = roomOfX(x);
      if (room < 0) return;
      const cx = ROOM_CENTERS[room];
      let lx = x - cx;
      const lim = SIDE_IN - 0.18;
      if (lx > lim) { pos.x = cx + lim; p.vx = -Math.abs(p.vx) * 0.5; }
      else if (lx < -lim) { pos.x = cx - lim; p.vx = Math.abs(p.vx) * 0.5; }
      if (z < BACK_ZI + 0.18) { pos.z = BACK_ZI + 0.18; p.vz = Math.abs(p.vz) * 0.5; }
      if (y > CEIL_Y - 0.18) { pos.y = CEIL_Y - 0.18; p.vy = -Math.abs(p.vy) * 0.4; }
    }
  }

  function reset() {
    brokenCount = 0;
    for (const pane of panes) {
      pane.broken = false;
      pane.mesh.visible = true;
    }
    if (ctx.state) ctx.state.glassBroken = 0;
  }

  return {
    group,
    rooms,
    panes,
    roomCenters: ROOM_CENTERS,
    getRoomAt,
    roomOfX,
    breakPane,
    projectileCollide,
    glassBrokenCount: () => brokenCount,
    glassTotalCount: () => panes.length,
    reset,
    roomInfo: ROOM_INFO,
  };
}