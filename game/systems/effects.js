// Pre-allocated InstancedMesh effects pools for Clayground Brawl.
// All materials created once at load so warmup.js compiles shaders before the first frame.
import * as Engine from 'crayon/engine';
import { floorTopAt } from '../lib/platform/world.js';

function createSoftPuffTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  const rad = g.createRadialGradient(32, 32, 4, 32, 32, 30);
  rad.addColorStop(0, 'rgba(255, 250, 236, 0.95)');
  rad.addColorStop(0.55, 'rgba(232, 214, 182, 0.55)');
  rad.addColorStop(1, 'rgba(232, 214, 182, 0.0)');
  g.fillStyle = rad;
  g.fillRect(0, 0, 64, 64);
  const t = new Engine.CanvasTexture(c);
  t.colorSpace = Engine.SRGBColorSpace;
  return t;
}

export function createEffects(ctx) {
  const { scene, config } = ctx;
  const dummy = new Engine.Object3D();
  const colorTmp = new Engine.Color();

  // 1. Clay chunks pool (bouncy blobs that squash on landing and stick to the yard dirt!)
  const clayCap = config.budgets.clayPool;
  const clayGeo = new Engine.IcosahedronGeometry(0.085, 1);
  // Slightly hand-pinched clay silhouette
  const pAttr = clayGeo.attributes.position;
  for (let i = 0; i < pAttr.count; i++) {
    const x = pAttr.getX(i), y = pAttr.getY(i), z = pAttr.getZ(i);
    const n = 0.85 + 0.28 * Math.sin(x * 19 + y * 13 + z * 17);
    pAttr.setXYZ(i, x * n, y * n * 0.88, z * n);
  }
  clayGeo.computeVertexNormals();
  const clayMat = new Engine.MeshToonMaterial({ color: 0xffffff });
  const clayMesh = new Engine.InstancedMesh(clayGeo, clayMat, clayCap);
  clayMesh.instanceMatrix.setUsage(Engine.DynamicDrawUsage);
  clayMesh.frustumCulled = false;
  clayMesh.castShadow = false;
  clayMesh.receiveShadow = true;
  scene.add(clayMesh);

  const clayItems = Array.from({ length: clayCap }, () => ({
    active: false,
    stuck: false,
    x: 0, y: -99, z: 0,
    vx: 0, vy: 0, vz: 0,
    rx: 0, ry: 0, rz: 0,
    vrx: 0, vry: 0,
    sx: 1, sy: 1, sz: 1,
    bounces: 0,
    age: 0,
    life: 28,
  }));
  let clayCursor = 0;

  // Initialize hidden matrices and white colors
  dummy.position.set(0, -100, 0);
  dummy.scale.set(0.001, 0.001, 0.001);
  dummy.updateMatrix();
  colorTmp.setHex(0xd96b52);
  for (let i = 0; i < clayCap; i++) {
    clayMesh.setMatrixAt(i, dummy.matrix);
    clayMesh.setColorAt(i, colorTmp);
  }
  clayMesh.instanceMatrix.needsUpdate = true;
  if (clayMesh.instanceColor) clayMesh.instanceColor.needsUpdate = true;

  // 2. Foot chalk dust & impact puffs (billboarded soft sprites via InstancedMesh)
  const dustCap = config.budgets.dustPool;
  const dustGeo = new Engine.PlaneGeometry(0.75, 0.75);
  const dustTex = createSoftPuffTexture();
  const dustMat = new Engine.MeshBasicMaterial({
    map: dustTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const dustMesh = new Engine.InstancedMesh(dustGeo, dustMat, dustCap);
  dustMesh.instanceMatrix.setUsage(Engine.DynamicDrawUsage);
  dustMesh.frustumCulled = false;
  scene.add(dustMesh);

  const dustItems = Array.from({ length: dustCap }, () => ({
    active: false,
    x: 0, y: -99, z: 0,
    vx: 0, vy: 0, vz: 0,
    age: 0, life: 0.55,
    baseScale: 0.7,
  }));
  let dustCursor = 0;
  for (let i = 0; i < dustCap; i++) dustMesh.setMatrixAt(i, dummy.matrix);
  dustMesh.instanceMatrix.needsUpdate = true;

  // 3. Victory confetti & gold clay stars
  const confCap = config.budgets.confettiPool;
  const confGeo = new Engine.BoxGeometry(0.16, 0.04, 0.16);
  const confMat = new Engine.MeshBasicMaterial({ color: 0xffffff });
  const confMesh = new Engine.InstancedMesh(confGeo, confMat, confCap);
  confMesh.instanceMatrix.setUsage(Engine.DynamicDrawUsage);
  confMesh.frustumCulled = false;
  scene.add(confMesh);
  const confItems = Array.from({ length: confCap }, () => ({
    active: false, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, age: 0, life: 3.5,
  }));
  const confPalette = [0xe8b84b, 0xd96b52, 0x7eb8c9, 0x8ea972, 0xf6eedc];
  for (let i = 0; i < confCap; i++) {
    confMesh.setMatrixAt(i, dummy.matrix);
    colorTmp.setHex(confPalette[i % confPalette.length]);
    confMesh.setColorAt(i, colorTmp);
  }
  confMesh.instanceMatrix.needsUpdate = true;
  if (confMesh.instanceColor) confMesh.instanceColor.needsUpdate = true;

  // 4. Drifting sunlit dust motes (ambient life across the courtyard)
  const moteCap = config.budgets.motesCount;
  const moteGeo = new Engine.SphereGeometry(0.055, 5, 4);
  const moteMat = new Engine.MeshBasicMaterial({
    color: 0xfff5dc,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const moteMesh = new Engine.InstancedMesh(moteGeo, moteMat, moteCap);
  moteMesh.frustumCulled = false;
  scene.add(moteMesh);
  const motes = Array.from({ length: moteCap }, (_, i) => ({
    x: (Math.random() - 0.5) * 48,
    y: 0.9 + Math.random() * 4.5,
    z: (Math.random() - 0.5) * 48,
    phase: i * 0.73 + Math.random() * 6.28,
    speed: 0.4 + Math.random() * 0.5,
  }));

  // 5. Expanding recess-bell pulse ring (golden chalk shockwave)
  const pulseGeo = new Engine.RingGeometry(0.85, 1.15, 36);
  pulseGeo.rotateX(-Math.PI / 2);
  const pulseMat = new Engine.MeshBasicMaterial({
    color: 0xffe07c,
    transparent: true,
    opacity: 0,
    side: Engine.DoubleSide,
    depthWrite: false,
  });
  const bellPulse = new Engine.Mesh(pulseGeo, pulseMat);
  bellPulse.position.set(0, 0.14, 0);
  bellPulse.visible = false;
  scene.add(bellPulse);
  let bellPulseT = 0;

  // 6. 受击星爆 / 冲击环（受击反馈：被击中瞬间弹出漫画式星形闪光 + 冲击环）
  function makeHitStarTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d');
    const cx = 64, cy = 64;
    // 外层暖色描边
    const drawStar = (points, rOuter, rInner, fill, rot = 0) => {
      g.beginPath();
      for (let i = 0; i < points * 2; i++) {
        const a = rot + (i * Math.PI) / points - Math.PI / 2;
        const r = i % 2 === 0 ? rOuter : rInner;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
      g.fillStyle = fill;
      g.fill();
    };
    drawStar(9, 62, 24, '#ff8a3c', 0.22);
    drawStar(9, 52, 20, '#ffe066', 0.22);
    drawStar(8, 34, 14, '#fffbe8', -0.1);
    // 四周小飞溅点
    const dot = (x, y, r, col) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = col; g.fill(); };
    dot(14, 26, 5, '#ffb347'); dot(112, 22, 4, '#ffe066'); dot(114, 98, 5, '#ff8a3c');
    dot(20, 106, 4, '#ffe066'); dot(66, 8, 3.5, '#fff3c4'); dot(8, 66, 3.5, '#fff3c4');
    const t = new Engine.CanvasTexture(c);
    t.colorSpace = Engine.SRGBColorSpace;
    return t;
  }
  function makeShockRingTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d');
    const cx = 64, cy = 64;
    const grad = g.createRadialGradient(cx, cy, 26, cx, cy, 62);
    grad.addColorStop(0, 'rgba(255,250,230,0)');
    grad.addColorStop(0.62, 'rgba(255,246,214,0.35)');
    grad.addColorStop(0.82, 'rgba(255,255,255,0.95)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const t = new Engine.CanvasTexture(c);
    t.colorSpace = Engine.SRGBColorSpace;
    return t;
  }

  function createHitSpritePool(cap, tex, tintHex) {
    const geo = new Engine.PlaneGeometry(1, 1);
    const mat = new Engine.MeshBasicMaterial({
      map: tex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      side: Engine.DoubleSide,
    });
    const mesh = new Engine.InstancedMesh(geo, mat, cap);
    mesh.instanceMatrix.setUsage(Engine.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    scene.add(mesh);
    const items = Array.from({ length: cap }, () => ({
      active: false, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0,
      age: 0, life: 0.22, baseScale: 1, spin: 0, spinSpeed: 0, hex: tintHex,
    }));
    dummy.position.set(0, -100, 0);
    dummy.scale.set(0.001, 0.001, 0.001);
    dummy.updateMatrix();
    colorTmp.setHex(tintHex);
    for (let i = 0; i < cap; i++) {
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, colorTmp);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return { mesh, items, cursor: 0 };
  }

  const hitStarPool = createHitSpritePool(config.lite ? 14 : 28, makeHitStarTexture(), 0xffffff);
  const hitRingPool = createHitSpritePool(config.lite ? 10 : 20, makeShockRingTexture(), 0xfff1c9);

  function hitSpark(pos, power = 1.2, heavy = false) {
    if (!pos) return;
    const camQuat = ctx.camera.quaternion;
    const star = hitStarPool;
    {
      const idx = star.cursor;
      star.cursor = (star.cursor + 1) % star.items.length;
      const it = star.items[idx];
      it.active = true;
      it.x = pos.x + (Math.random() - 0.5) * 0.12;
      it.y = pos.y + (Math.random() - 0.5) * 0.12;
      it.z = pos.z + (Math.random() - 0.5) * 0.12;
      it.vx = (Math.random() - 0.5) * 0.5;
      it.vy = 0.5 + Math.random() * 0.4;
      it.vz = (Math.random() - 0.5) * 0.5;
      it.age = 0;
      it.life = 0.2 + power * 0.035;
      it.baseScale = 0.8 + power * 0.42;
      it.spin = Math.random() * 0.9 - 0.45;
      it.spinSpeed = (Math.random() - 0.5) * 1.8;
      it.hex = power >= 2.2 ? 0xffb24d : (power >= 1.4 ? 0xffe08a : 0xfff6cf);
      colorTmp.setHex(it.hex);
      star.mesh.setColorAt(idx, colorTmp);
      if (star.mesh.instanceColor) star.mesh.instanceColor.needsUpdate = true;
    }
    const ring = hitRingPool;
    {
      const idx = ring.cursor;
      ring.cursor = (ring.cursor + 1) % ring.items.length;
      const it = ring.items[idx];
      it.active = true;
      it.x = pos.x;
      it.y = pos.y;
      it.z = pos.z;
      it.vx = 0; it.vy = 0; it.vz = 0;
      it.age = 0;
      it.life = 0.24 + power * 0.03;
      it.baseScale = 0.72 + power * 0.46;
      it.spin = 0;
      it.spinSpeed = 0;
      it.hex = heavy ? 0xffc978 : 0xfff3d4;
      colorTmp.setHex(it.hex);
      ring.mesh.setColorAt(idx, colorTmp);
      if (ring.mesh.instanceColor) ring.mesh.instanceColor.needsUpdate = true;
    }
  }

  // 7. 玻璃碎片池（教室玻璃窗被石头/椅子打碎时飞溅）
  const glassCap = config.lite ? 40 : 90;
  const glassGeo = new Engine.PlaneGeometry(0.17, 0.24);
  const glassMat = new Engine.MeshBasicMaterial({
    color: 0xd6eef7,
    transparent: true,
    opacity: 0.82,
    side: Engine.DoubleSide,
    depthWrite: false,
  });
  const glassMesh = new Engine.InstancedMesh(glassGeo, glassMat, glassCap);
  glassMesh.instanceMatrix.setUsage(Engine.DynamicDrawUsage);
  glassMesh.frustumCulled = false;
  scene.add(glassMesh);
  const glassItems = Array.from({ length: glassCap }, () => ({
    active: false, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0,
    rx: 0, ry: 0, rz: 0, vrx: 0, vry: 0, vrz: 0, s: 1, age: 0, life: 1.6, bounced: 0,
  }));
  let glassCursor = 0;
  dummy.position.set(0, -100, 0);
  dummy.scale.set(0.001, 0.001, 0.001);
  dummy.updateMatrix();
  for (let i = 0; i < glassCap; i++) glassMesh.setMatrixAt(i, dummy.matrix);
  glassMesh.instanceMatrix.needsUpdate = true;

  function burstGlass(pos, nx = 0, nz = 1, count = 30) {
    const n = config.reducedMotion ? Math.max(8, Math.floor(count * 0.5)) : count;
    for (let i = 0; i < n; i++) {
      const idx = glassCursor;
      glassCursor = (glassCursor + 1) % glassCap;
      const it = glassItems[idx];
      it.active = true;
      it.x = pos.x + (Math.random() - 0.5) * 1.5;
      it.y = pos.y + (Math.random() - 0.5) * 1.7;
      it.z = pos.z + (Math.random() - 0.5) * 0.16;
      const ox = (Math.random() - 0.5) * 2.6, oy = Math.random() * 2.8 + 0.4, oz = (Math.random() - 0.5) * 2.6;
      it.vx = nx * (2.4 + Math.random() * 4.0) + ox;
      it.vy = 1.4 + oy;
      it.vz = nz * (2.4 + Math.random() * 4.0) + oz;
      it.rx = Math.random() * 6.28; it.ry = Math.random() * 6.28; it.rz = Math.random() * 6.28;
      it.vrx = (Math.random() - 0.5) * 16;
      it.vry = (Math.random() - 0.5) * 16;
      it.vrz = (Math.random() - 0.5) * 16;
      it.s = 0.55 + Math.random() * 0.95;
      it.age = 0;
      it.life = 1.2 + Math.random() * 0.9;
      it.bounced = 0;
    }
  }

  function burstClay(pos, hexColor = 0xd96b52, count = 8, big = false) {
    const n = config.reducedMotion ? Math.max(2, Math.floor(count * 0.4)) : count;
    colorTmp.setHex(hexColor);
    for (let i = 0; i < n; i++) {
      const idx = clayCursor;
      clayCursor = (clayCursor + 1) % clayCap;
      const it = clayItems[idx];
      const ang = Math.random() * Math.PI * 2;
      const spd = (big ? 3.2 : 1.8) + Math.random() * (big ? 5.2 : 3.6);
      it.active = true;
      it.stuck = false;
      it.x = pos.x + (Math.random() - 0.5) * 0.35;
      it.y = Math.max(floorTopAt(pos.x, pos.z) + 0.25, pos.y + (Math.random() - 0.3) * 0.45);
      it.z = pos.z + (Math.random() - 0.5) * 0.35;
      it.vx = Math.cos(ang) * spd;
      it.vy = (big ? 4.4 : 2.6) + Math.random() * 3.2;
      it.vz = Math.sin(ang) * spd;
      it.rx = Math.random() * 6;
      it.ry = Math.random() * 6;
      it.rz = Math.random() * 6;
      it.vrx = (Math.random() - 0.5) * 12;
      it.vry = (Math.random() - 0.5) * 12;
      const s = (big ? 0.95 : 0.62) + Math.random() * 0.48;
      it.sx = s;
      it.sy = s;
      it.sz = s;
      it.bounces = 0;
      it.age = 0;
      it.life = 22 + Math.random() * 14;
      clayMesh.setColorAt(idx, colorTmp);
    }
    if (clayMesh.instanceColor) clayMesh.instanceColor.needsUpdate = true;
  }

  function puffDust(pos, scale = 0.8, count = 3) {
    const n = config.reducedMotion ? 1 : count;
    for (let i = 0; i < n; i++) {
      const idx = dustCursor;
      dustCursor = (dustCursor + 1) % dustCap;
      const it = dustItems[idx];
      const ang = Math.random() * Math.PI * 2;
      it.active = true;
      it.x = pos.x + Math.cos(ang) * 0.2;
      it.y = pos.y + 0.14 + Math.random() * 0.12;
      it.z = pos.z + Math.sin(ang) * 0.2;
      it.vx = Math.cos(ang) * (0.6 + Math.random() * 0.9);
      it.vy = 0.55 + Math.random() * 0.65;
      it.vz = Math.sin(ang) * (0.6 + Math.random() * 0.9);
      it.age = 0;
      it.life = 0.38 + Math.random() * 0.26;
      it.baseScale = scale * (0.75 + Math.random() * 0.45);
    }
  }

  function ringBellPulse() {
    bellPulse.visible = true;
    bellPulseT = 0.001;
    bellPulse.position.y = floorTopAt(0, 0) + 0.18;
  }

  function spawnConfetti(origin) {
    const ox = origin ? origin.x : 0;
    const oy = origin ? origin.y + 2.1 : 2.5;
    const oz = origin ? origin.z : 0;
    for (let i = 0; i < confCap; i++) {
      const it = confItems[i];
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 6.5;
      it.active = true;
      it.x = ox + (Math.random() - 0.5) * 0.8;
      it.y = oy + Math.random() * 0.8;
      it.z = oz + (Math.random() - 0.5) * 0.8;
      it.vx = Math.cos(ang) * spd;
      it.vy = 5.5 + Math.random() * 5.0;
      it.vz = Math.sin(ang) * spd;
      it.rx = Math.random() * 6;
      it.ry = Math.random() * 6;
      it.age = 0;
      it.life = 3.2 + Math.random() * 1.8;
    }
  }

  function reset() {
    dummy.position.set(0, -100, 0);
    dummy.scale.set(0.001, 0.001, 0.001);
    dummy.updateMatrix();
    for (let i = 0; i < clayCap; i++) {
      clayItems[i].active = false;
      clayItems[i].stuck = false;
      clayMesh.setMatrixAt(i, dummy.matrix);
    }
    clayMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < dustCap; i++) {
      dustItems[i].active = false;
      dustMesh.setMatrixAt(i, dummy.matrix);
    }
    dustMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < confCap; i++) {
      confItems[i].active = false;
      confMesh.setMatrixAt(i, dummy.matrix);
    }
    confMesh.instanceMatrix.needsUpdate = true;
    bellPulse.visible = false;
    bellPulseT = 0;
    for (const pool of [hitStarPool, hitRingPool]) {
      for (let i = 0; i < pool.items.length; i++) {
        pool.items[i].active = false;
        pool.mesh.setMatrixAt(i, dummy.matrix);
      }
      pool.mesh.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < glassCap; i++) {
      glassItems[i].active = false;
      glassMesh.setMatrixAt(i, dummy.matrix);
    }
    glassMesh.instanceMatrix.needsUpdate = true;
  }

  let clock = 0;
  function update(dt) {
    clock += dt;

    // 1. Clay chunks physics + squash-and-stick on dirt
    let clayDirty = false;
    for (let i = 0; i < clayCap; i++) {
      const it = clayItems[i];
      if (!it.active) continue;
      clayDirty = true;
      it.age += dt;
      if (it.age >= it.life) {
        it.active = false;
        dummy.position.set(0, -100, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
        dummy.updateMatrix();
        clayMesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      if (!it.stuck) {
        it.vy -= 21 * dt;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.z += it.vz * dt;
        it.rx += it.vrx * dt;
        it.ry += it.vry * dt;
        const groundY = floorTopAt(it.x, it.z) + 0.06;
        if (it.y <= groundY) {
          it.y = groundY;
          if (it.bounces < 1 && Math.abs(it.vy) > 2.4) {
            it.vy = -it.vy * 0.34;
            it.vx *= 0.5;
            it.vz *= 0.5;
            it.bounces++;
          } else {
            // Splat flat onto the dirt!
            it.stuck = true;
            it.sx *= 1.38;
            it.sz *= 1.38;
            it.sy *= 0.34;
            it.rx = 0;
            it.rz = 0;
          }
        }
      }
      const fade = it.age > it.life - 2 ? Math.max(0.01, (it.life - it.age) / 2) : 1;
      // Keep flying clay chunks from ever blocking the camera lens up close
      const camPos = ctx.camera.position;
      const camDist = Math.hypot(it.x - camPos.x, it.y - camPos.y, it.z - camPos.z);
      const lensClear = camDist < 1.8 ? Math.max(0.001, (camDist - 0.8) / 1.0) : 1;
      const k = fade * lensClear;
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(it.rx, it.ry, it.rz);
      dummy.scale.set(it.sx * k, it.sy * k, it.sz * k);
      dummy.updateMatrix();
      clayMesh.setMatrixAt(i, dummy.matrix);
    }
    if (clayDirty) clayMesh.instanceMatrix.needsUpdate = true;

    // 2. Dust puffs (billboard to camera)
    let dustDirty = false;
    const camQuat = ctx.camera.quaternion;
    for (let i = 0; i < dustCap; i++) {
      const it = dustItems[i];
      if (!it.active) continue;
      dustDirty = true;
      it.age += dt;
      if (it.age >= it.life) {
        it.active = false;
        dummy.position.set(0, -100, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
        dummy.updateMatrix();
        dustMesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const u = it.age / it.life;
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      it.z += it.vz * dt;
      it.vx *= 0.92;
      it.vz *= 0.92;
      const sc = it.baseScale * (0.65 + u * 1.1) * (1 - u * 0.85);
      dummy.position.set(it.x, it.y, it.z);
      dummy.quaternion.copy(camQuat);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      dustMesh.setMatrixAt(i, dummy.matrix);
    }
    if (dustDirty) dustMesh.instanceMatrix.needsUpdate = true;

    // 3. Confetti
    let confDirty = false;
    for (let i = 0; i < confCap; i++) {
      const it = confItems[i];
      if (!it.active) continue;
      confDirty = true;
      it.age += dt;
      if (it.age >= it.life) {
        it.active = false;
        dummy.position.set(0, -100, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
        dummy.updateMatrix();
        confMesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      it.vy -= 9.5 * dt;
      it.vx *= 0.985;
      it.vz *= 0.985;
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      it.z += it.vz * dt;
      it.rx += 5.5 * dt;
      it.ry += 4.2 * dt;
      const s = Math.max(0.01, 1 - Math.max(0, it.age - (it.life - 0.8)) / 0.8);
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(it.rx, it.ry, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      confMesh.setMatrixAt(i, dummy.matrix);
    }
    if (confDirty) confMesh.instanceMatrix.needsUpdate = true;

    // 4. Drifting sunlight motes
    for (let i = 0; i < moteCap; i++) {
      const m = motes[i];
      const t = clock * m.speed + m.phase;
      dummy.position.set(
        m.x + Math.sin(t * 0.7) * 0.8,
        m.y + Math.cos(t * 0.9) * 0.45,
        m.z + Math.cos(t * 0.6) * 0.8
      );
      dummy.rotation.set(0, 0, 0);
      const pulse = 0.75 + 0.35 * Math.sin(t * 1.4);
      dummy.scale.set(pulse, pulse, pulse);
      dummy.updateMatrix();
      moteMesh.setMatrixAt(i, dummy.matrix);
    }
    moteMesh.instanceMatrix.needsUpdate = true;

    // 5. Bell ring pulse
    if (bellPulseT > 0) {
      bellPulseT += dt * 1.25;
      if (bellPulseT >= 1) {
        bellPulseT = 0;
        bellPulse.visible = false;
      } else {
        const sc = 1.5 + bellPulseT * 26;
        bellPulse.scale.set(sc, sc, sc);
        pulseMat.opacity = (1 - bellPulseT) * 0.72;
      }
    }

    // 6. Hit sparks (billboarded comic starburst + shock ring)
    for (const pool of [hitStarPool, hitRingPool]) {
      const isStar = pool === hitStarPool;
      let dirty = false;
      for (let i = 0; i < pool.items.length; i++) {
        const it = pool.items[i];
        if (!it.active) continue;
        dirty = true;
        it.age += dt;
        if (it.age >= it.life) {
          it.active = false;
          dummy.position.set(0, -100, 0);
          dummy.scale.set(0.001, 0.001, 0.001);
          dummy.updateMatrix();
          pool.mesh.setMatrixAt(i, dummy.matrix);
          continue;
        }
        const u = it.age / it.life;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.z += it.vz * dt;
        it.vx *= 0.86; it.vy *= 0.86; it.vz *= 0.86;
        it.spin += it.spinSpeed * dt;
        // 弹出：先迅速放大再回缩消失
        const pop = isStar
          ? (u < 0.28 ? (0.45 + 1.95 * Math.sin((u / 0.28) * Math.PI * 0.5)) : (1.0 - 0.86 * ((u - 0.28) / 0.72)))
          : (0.5 + u * 1.15) * (u > 0.6 ? Math.max(0, (1 - u) / 0.4) : 1);
        const sc = Math.max(0.001, it.baseScale * pop);
        dummy.position.set(it.x, it.y, it.z);
        dummy.quaternion.copy(camQuat);
        if (it.spin) dummy.rotateZ(it.spin);
        dummy.scale.set(sc * (isStar ? 1 : 1.15), sc * (isStar ? 1 : 1.15), 1);
        dummy.updateMatrix();
        pool.mesh.setMatrixAt(i, dummy.matrix);
      }
      if (dirty) pool.mesh.instanceMatrix.needsUpdate = true;
    }

    // 7. Glass shards physics
    {
      let dirty = false;
      for (let i = 0; i < glassCap; i++) {
        const it = glassItems[i];
        if (!it.active) continue;
        dirty = true;
        it.age += dt;
        if (it.age >= it.life) {
          it.active = false;
          dummy.position.set(0, -100, 0);
          dummy.scale.set(0.001, 0.001, 0.001);
          dummy.updateMatrix();
          glassMesh.setMatrixAt(i, dummy.matrix);
          continue;
        }
        it.vy -= 15 * dt;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.z += it.vz * dt;
        it.rx += it.vrx * dt; it.ry += it.vry * dt; it.rz += it.vrz * dt;
        const gy = floorTopAt(it.x, it.z) + 0.02;
        if (it.y <= gy && it.vy < 0) {
          it.y = gy;
          if (it.bounced < 1 && Math.abs(it.vy) > 2.6) {
            it.vy = -it.vy * 0.28;
            it.vx *= 0.55; it.vz *= 0.55;
            it.vrx *= 0.5; it.vry *= 0.5; it.vrz *= 0.5;
            it.bounced++;
          } else {
            it.vx = it.vy = it.vz = 0;
            it.vrx = it.vry = it.vrz = 0;
          }
        }
        const fade = it.age > it.life - 0.35 ? Math.max(0.01, (it.life - it.age) / 0.35) : 1;
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(it.rx, it.ry, it.rz);
        dummy.scale.set(it.s * fade, it.s * fade, it.s * fade);
        dummy.updateMatrix();
        glassMesh.setMatrixAt(i, dummy.matrix);
      }
      if (dirty) glassMesh.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    burstClay,
    burstGlass,
    hitSpark,
    puffDust,
    ringBellPulse,
    spawnConfetti,
    reset,
    update,
  };
}