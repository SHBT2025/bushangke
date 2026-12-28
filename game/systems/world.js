// Abandoned Japanese Kindergarten Courtyard: terrain, veranda, walls, fences, landmarks, pickups, stickers, and deferred dressing.
import * as Engine from 'crayon/engine';
import { placeTerrain, placeGround, placeRamp, placeProp, placeRun } from '../lib/platform/level.js';
import { floorTopAt } from '../lib/platform/world.js';
import { makeKindergartenYard } from '../assets/kindergarten-yard.js';
import { makeRecessBellPodium } from '../assets/recess-bell-podium.js';
import { makeYardRock } from '../assets/yard-rock.js';
import { makeClassroomChair } from '../assets/classroom-chair.js';
import { makeRustedSwingSet } from '../assets/rusted-swing-set.js';
import { makeTimberSeesaw } from '../assets/timber-seesaw.js';
import { makeSteelSlide } from '../assets/steel-slide.js';
import { makeSchoolhouseWall } from '../assets/schoolhouse-wall.js';
import { makePerimeterFence } from '../assets/perimeter-fence.js';
import { makeEnvBoulder } from '../assets/env-boulder.js';
import { makePotPlant, makeCactus } from '../assets/garden-pots.js';
import { makeSpinDisc } from '../assets/spin-disc.js';
import { createClassrooms, ROOM_CENTERS } from './classrooms.js';

// 大滑滑梯：把钢制滑梯放大 1.6 倍（高约 4.4 米、滑道约 12 米长），摆在院子东侧
export const BIG_SLIDE = { x: 20.6, z: 12.0, yaw: Math.PI, scale: 1.6 };

function createHopscotchDecal() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 512);
  g.strokeStyle = 'rgba(246, 240, 224, 0.78)';
  g.fillStyle = 'rgba(246, 240, 224, 0.72)';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.font = 'bold 42px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  const boxes = [
    [76, 420, 104, 72, '1'],
    [24, 344, 102, 72, '2'],
    [130, 344, 102, 72, '3'],
    [76, 268, 104, 72, '4'],
    [24, 192, 102, 72, '5'],
    [130, 192, 102, 72, '6'],
    [76, 116, 104, 72, '7'],
  ];
  for (const [x, y, w, h, label] of boxes) {
    g.strokeRect(x, y, w, h);
    g.fillText(label, x + w / 2, y + h / 2);
  }
  // Semicircle top "10"
  g.beginPath();
  g.arc(128, 112, 68, Math.PI, 0);
  g.closePath();
  g.stroke();
  g.fillText('10', 128, 82);

  const tex = new Engine.CanvasTexture(c);
  tex.colorSpace = Engine.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new Engine.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const mesh = new Engine.Mesh(new Engine.PlaneGeometry(3.2, 6.4), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = -0.35;
  mesh.name = 'hopscotch-decal';
  return mesh;
}

function createDirtPatchDecal() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const rad = g.createRadialGradient(128, 128, 18, 128, 128, 120);
  rad.addColorStop(0, 'rgba(138, 108, 76, 0.56)');
  rad.addColorStop(0.68, 'rgba(155, 122, 86, 0.34)');
  rad.addColorStop(1, 'rgba(155, 122, 86, 0.0)');
  g.fillStyle = rad;
  g.fillRect(0, 0, 256, 256);
  const tex = new Engine.CanvasTexture(c);
  tex.colorSpace = Engine.SRGBColorSpace;
  const mat = new Engine.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const mesh = new Engine.Mesh(new Engine.PlaneGeometry(8.5, 8.5), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.name = 'sandbox-scuff-decal';
  return mesh;
}

function createChalkStickerMesh(index) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  const colors = ['#ffe066', '#ff8b74', '#8fd6eb', '#a7de89'];
  g.fillStyle = colors[index % colors.length];
  g.strokeStyle = '#fff9eb';
  g.lineWidth = 5;
  // Five-point kindergarten gold star chalk doodle
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 === 0 ? 50 : 22;
    const px = 64 + Math.cos(a) * r;
    const py = 64 + Math.sin(a) * r;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fill();
  g.stroke();

  const tex = new Engine.CanvasTexture(c);
  tex.colorSpace = Engine.SRGBColorSpace;
  const mat = new Engine.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    side: Engine.DoubleSide,
  });
  const mesh = new Engine.Mesh(new Engine.PlaneGeometry(1.15, 1.15), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.name = `chalk-sticker-${index + 1}`;
  return mesh;
}

export function createWorld(ctx) {
  const { scene, config } = ctx;

  // 1. Ground terrain (roll 0.25, rim 3 from 32 to 48) with the 56x56 yard & pads levelled flat
  const dirtMat = makeKindergartenYard();
  const verandaMat = dirtMat.userData.selectSurface('veranda');

  const terrain = placeTerrain(dirtMat, [0, -0.5, 0], [config.arena.terrainSize, 1, config.arena.terrainSize], {
    roll: 0.25,
    rim: { height: 3, from: 32, to: 48 },
    seed: 17,
    flat: [
      { center: [0, 0, 0], size: [58, 1, 58] },
      { center: [0, 0, -22], size: [26, 1, 8] },
      [0, 18, 4.5],
      [0, 0, 4.5],
      [-12, 6, 6],
      [12, 8, 5],
      [-10, -10, 5],
      [14, -8, 6],
      [20.6, 12, 7],
      { center: [0, 0, -28.8], size: [44, 1, 11] }, // 五间教室楼基座
    ],
  });
  scene.add(terrain);

  const yardY = terrain.userData.heightAt(0, 0) ?? 0;

  // 2. Raised north veranda slab + twin ramps so even one-legged kids hop smoothly up & down
  const veranda = placeGround(verandaMat, [0, yardY + 0.3, -22], [24, 0.6, 6], 'north-veranda');
  scene.add(veranda);

  const rampL = placeRamp(verandaMat, [-6.5, yardY, -17.4], [-6.5, yardY + 0.6, -19.0], 5.5);
  const rampR = placeRamp(verandaMat, [6.5, yardY, -17.4], [6.5, yardY + 0.6, -19.0], 5.5);
  scene.add(rampL, rampR);

  // 3. 五间教室（北侧教学楼：5 扇门 + 10 块可打碎的玻璃窗 + 黑板课桌）+ 西侧校舍墙
  const classrooms = createClassrooms(ctx);

  const westWall = makeSchoolhouseWall();
  westWall.userData.selectVariant?.('west');
  westWall.scale.x = 24 / 36; // Matches blueprint 3 x 5 x 24 along Z after yaw PI/2
  placeProp(westWall, -26.5, -10, Math.PI / 2);
  scene.add(westWall);

  if (ctx.look) {
    ctx.look.registerOccludable(westWall);
  }

  // 4. Perimeter Fences sealing east, south, southwest, and north corners (never stretched)
  const fenceRuns = [
    placeRun(makePerimeterFence, [27.5, -26.5], [27.5, 27.5]),
    placeRun(makePerimeterFence, [-27.5, 27.5], [27.5, 27.5]),
    placeRun(makePerimeterFence, [-27.5, 1.8], [-27.5, 27.5]),
    placeRun(makePerimeterFence, [18.0, -26.5], [27.5, -26.5]),
    placeRun(makePerimeterFence, [-26.5, -26.5], [-18.0, -26.5]),
    placeRun(makePerimeterFence, [-26.5, -26.5], [-26.5, -22.0]),
  ];
  for (const run of fenceRuns) {
    scene.add(run);
    if (ctx.look) ctx.look.registerOccludable(run);
  }

  // 5. Central Recess Bell Podium (indestructible goal landmark at 0, 0)
  const bellPodium = makeRecessBellPodium();
  bellPodium.addEventListener('bellring', (evt) => {
    // Route audio through our own mixer so mute toggle works cleanly
    evt.handled = true;
  });
  placeProp(bellPodium, 0, 0, 0);
  scene.add(bellPodium);

  // 6. Interactive Playground Hazards from Blueprint
  const swingSet = makeRustedSwingSet();
  placeProp(swingSet, -12, 6, 0);
  scene.add(swingSet);

  const seesawEast = makeTimberSeesaw();
  seesawEast.userData.setVariant?.('schoolyard');
  placeProp(seesawEast, 12, 8, 0);
  scene.add(seesawEast);

  const seesawWest = makeTimberSeesaw();
  seesawWest.userData.setVariant?.('coral repaint');
  placeProp(seesawWest, -10, -10, 0);
  scene.add(seesawWest);

  const steelSlide = makeSteelSlide();
  steelSlide.userData.setVariant?.('weathered');
  placeProp(steelSlide, 14, -8, 0);
  scene.add(steelSlide);

  // 大滑滑梯（1.6 倍大的钢滑梯，蓝绿新漆）：从南侧梯子爬上去，朝北一路滑下来
  const bigSlide = makeSteelSlide();
  bigSlide.userData.setVariant?.('cool-patina');
  bigSlide.name = 'Big Slide';
  bigSlide.userData.isBigSlide = true;
  placeProp(bigSlide, BIG_SLIDE.x, BIG_SLIDE.z, BIG_SLIDE.yaw, { scale: BIG_SLIDE.scale });
  scene.add(bigSlide);

  // 6b. 飞碟转椅（会转的 UAV 圆盘）：在操场西南角
  const rotary = makeSpinDisc();
  placeProp(rotary, -19.0, 19.5, 0);
  scene.add(rotary);

  // 7. Ground story decals (hopscotch + sandbox dirt depression from top-down map)
  const hopscotch = createHopscotchDecal();
  hopscotch.position.set(13.5, yardY + 0.03, 17.5);
  scene.add(hopscotch);

  const dirtPatch = createDirtPatchDecal();
  dirtPatch.position.set(0, yardY + 0.025, 12.2);
  scene.add(dirtPatch);

  // 8. Pickups (reusable yard rocks & classroom chairs; dynamic so not static solids)
  const rockSpawnCoords = [
    [-2.4, 13.5], [2.6, 12.0], [-4.8, 4.5], [5.4, 3.8],
    [-16.5, 14.5], [-8.5, 17.0], [8.5, 16.5], [17.5, 14.0],
    [-18.0, -2.5], [18.5, 1.5], [-4.5, -6.5], [5.5, -7.5],
    [-16.0, -16.0], [18.0, -16.5], [-7.5, -21.5], [7.5, -21.5],
    // 教室楼前（砸玻璃窗用）和教室里
    [9.3, -22.6], [-16.4, -22.4], [-7.4, -21.9], [3.2, -24.2],
    [14.6, -23.0], [-9.4, -29.6], [9.8, -29.2],
  ];
  const chairSpawnCoords = [
    [2.8, 14.2, 'tipped'], [-5.5, 10.5, 'upright'], [6.5, 11.2, 'upright'],
    [-15.5, -5.5, 'tipped'], [17.5, -2.0, 'upright'], [-3.0, -21.2, 'upright'],
    [3.2, -21.0, 'upright'], [10.0, -21.2, 'tipped'], [-11.0, 15.5, 'tipped'],
    // 每间教室里面各放一把椅子，方便在教室里直接抄起来混战
    [-16.2, -27.2, 'upright'], [-5.2, -27.2, 'tipped'], [1.9, -27.2, 'upright'],
    [9.0, -27.2, 'upright'], [12.6, -27.2, 'tipped'],
  ];

  const pickups = [];
  const rockVariants = ['weathered', 'chalk', 'slate'];

  for (let i = 0; i < Math.min(config.budgets.rockCount, rockSpawnCoords.length); i++) {
    const [x, z] = rockSpawnCoords[i];
    const root = makeYardRock();
    root.userData.setVariant?.(rockVariants[i % rockVariants.length]);
    root.userData.collider = 'none';
    const y = floorTopAt(x, z);
    root.position.set(x, y, z);
    root.userData.interactions?.randomizeYaw?.();
    scene.add(root);
    pickups.push({
      id: `rock-${i}`,
      kind: 'rock',
      root,
      spawn: new Engine.Vector3(x, y, z),
      holder: null,
      state: 'ground', // 'ground' | 'held' | 'thrown' | 'broken'
      vx: 0, vy: 0, vz: 0,
      owner: null,
      uses: 99,
      spinX: 0, spinZ: 0,
      hitCooldown: 0,
    });
  }

  for (let i = 0; i < Math.min(config.budgets.chairCount, chairSpawnCoords.length); i++) {
    const [x, z, variant] = chairSpawnCoords[i];
    const root = makeClassroomChair();
    root.userData.selectVariant?.(variant);
    root.userData.collider = 'none';
    const y = floorTopAt(x, z);
    root.position.set(x, y, z);
    root.rotation.y = (i * 1.37) % (Math.PI * 2);
    scene.add(root);
    pickups.push({
      id: `chair-${i}`,
      kind: 'chair',
      root,
      spawn: new Engine.Vector3(x, y, z),
      defaultVariant: variant,
      holder: null,
      state: 'ground',
      vx: 0, vy: 0, vz: 0,
      owner: null,
      uses: config.combat.chairMaxUses,
      spinX: 0, spinZ: 0,
      hitCooldown: 0,
    });
  }

  // 8b. 教室旁的盆栽和仙人掌：可以右键拿起来当道具砸人 / 扔出去（和椅子一样）
  const plantSpawnCoords = [
    [-15.9, -24.45, 'pot'], [-5.7, -24.45, 'cactus'], [-1.55, -24.45, 'pot'],
    [1.55, -24.45, 'cactus'], [8.65, -24.45, 'pot'], [15.9, -24.45, 'cactus'],
    [-11.6, -18.7, 'pot'], [11.6, -18.7, 'cactus'],
  ];
  for (let i = 0; i < plantSpawnCoords.length; i++) {
    const [x, z, kind] = plantSpawnCoords[i];
    const root = kind === 'cactus' ? makeCactus() : makePotPlant();
    root.userData.collider = 'none';
    const y = floorTopAt(x, z);
    root.position.set(x, y, z);
    root.rotation.y = (i * 1.11) % (Math.PI * 2);
    scene.add(root);
    pickups.push({
      id: `${kind}-${i}`,
      kind,
      root,
      spawn: new Engine.Vector3(x, y, z),
      holder: null,
      state: 'ground',
      vx: 0, vy: 0, vz: 0,
      owner: null,
      uses: 8,
      spinX: 0, spinZ: 0,
      hitCooldown: 0,
    });
  }

  // 9. Four hidden chalk-doodle stickers tucked behind landmarks
  const stickerCoords = [
    [-19.5, 9.5],    // Behind rusted swings
    [-10.5, -22.2],  // West corner of north veranda
    [17.5, -14.5],   // Behind steel slide ladder
    [22.5, 22.0],    // Southeast dandelion fence corner
  ];
  const stickers = stickerCoords.map(([x, z], i) => {
    const mesh = createChalkStickerMesh(i);
    const y = floorTopAt(x, z) + 0.05;
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return { mesh, x, y, z, found: false };
  });
  ctx.state.stickersTotal = stickers.length;

  function resetPickups() {
    for (const p of pickups) {
      if (p.root.parent !== scene) scene.add(p.root);
      p.root.visible = true;
      p.root.scale.set(1, 1, 1);
      p.root.position.copy(p.spawn);
      p.root.rotation.set(0, Math.random() * Math.PI * 2, 0);
      p.holder = null;
      p.owner = null;
      p.state = 'ground';
      p.vx = p.vy = p.vz = 0;
      p.hitCooldown = 0;
      if (p.kind === 'pot' || p.kind === 'cactus') p.uses = 8;
      if (p.kind === 'chair') {
        p.uses = config.combat.chairMaxUses;
        p.root.userData.interactions?.resetWear?.();
        p.root.userData.interactions?.drop?.(p.defaultVariant || 'upright');
      }
    }
    for (const st of stickers) {
      st.found = false;
      st.mesh.visible = true;
    }
    bellCombo = 0;
    bellComboT = 0;
    bellHitCd = 0;
    classrooms.reset(); // 被打碎的玻璃窗全部复原
  }

  function checkStickers(pos) {
    let newlyFound = false;
    for (const st of stickers) {
      if (st.found) continue;
      if (Math.hypot(pos.x - st.x, pos.z - st.z) < 1.55) {
        st.found = true;
        st.mesh.visible = false;
        newlyFound = true;
      }
    }
    return newlyFound;
  }

  // 10. Deferred World Dressing (staggered across frames after title appears)
  let dressingStep = 0;
  let dressingActive = false;
  const swayItems = []; // grass blades or distant tree canopies for wind movement

  function addYardWeeds() {
    const bladeCount = config.budgets.weedClumps * 3;
    const bladeGeo = new Engine.ConeGeometry(0.09, 0.44, 4);
    bladeGeo.translate(0, 0.22, 0);
    const bladeMat = new Engine.MeshToonMaterial({ color: 0xffffff });
    const blades = new Engine.InstancedMesh(bladeGeo, bladeMat, bladeCount);
    blades.receiveShadow = true;

    const flowerCount = Math.floor(config.budgets.weedClumps * 0.45);
    const flowerGeo = new Engine.SphereGeometry(0.085, 6, 5);
    const flowerMat = new Engine.MeshToonMaterial({ color: 0xf4c947 });
    const flowers = new Engine.InstancedMesh(flowerGeo, flowerMat, flowerCount);

    const dummy = new Engine.Object3D();
    const col = new Engine.Color();
    const greens = [0x6f8c5e, 0x5d7a4e, 0x829b64, 0x768a52];

    let bIdx = 0;
    let fIdx = 0;
    let seed = 419;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let c = 0; c < config.budgets.weedClumps; c++) {
      // Cluster heavily along fence edges, veranda foot, and outer rim; keep center yard & spawn clear
      let cx, cz;
      const band = rand();
      if (band < 0.62) {
        // Inside yard perimeter edges
        const side = Math.floor(rand() * 4);
        if (side === 0) { cx = 22.5 + rand() * 4.3; cz = -24 + rand() * 50; }
        else if (side === 1) { cx = -25 + rand() * 50; cz = 22.8 + rand() * 4.0; }
        else if (side === 2) { cx = -25.8 + rand() * 3.8; cz = -20 + rand() * 45; }
        else { cx = -22 + rand() * 44; cz = -25.0 + rand() * 6.5; }
      } else if (band < 0.85) {
        // Outside fence on surrounding grassy rim
        const a = rand() * Math.PI * 2;
        const r = 30 + rand() * 24;
        cx = Math.cos(a) * r;
        cz = Math.sin(a) * r;
      } else {
        // Sparse weed tufts near playground corners (away from spawn & bell)
        cx = (rand() - 0.5) * 44;
        cz = (rand() - 0.5) * 44;
        if (Math.hypot(cx, cz - 18) < 6 || Math.hypot(cx, cz) < 7) { cx = 24; cz = -15 + rand() * 30; }
      }

      // Skip raised veranda slab top
      if (Math.abs(cx) < 12.4 && cz > -25.4 && cz < -18.5) continue;
      const baseY = floorTopAt(cx, cz);

      for (let k = 0; k < 3 && bIdx < bladeCount; k++) {
        const ox = cx + (rand() - 0.5) * 0.6;
        const oz = cz + (rand() - 0.5) * 0.6;
        const s = 0.65 + rand() * 0.9;
        dummy.position.set(ox, baseY - 0.02, oz);
        dummy.rotation.set((rand() - 0.5) * 0.45, rand() * 6.28, (rand() - 0.5) * 0.45);
        dummy.scale.set(s, s * (0.8 + rand() * 0.6), s);
        dummy.updateMatrix();
        blades.setMatrixAt(bIdx, dummy.matrix);
        col.setHex(greens[bIdx % greens.length]);
        blades.setColorAt(bIdx, col);
        bIdx++;
      }

      if (rand() < 0.42 && fIdx < flowerCount) {
        dummy.position.set(cx + (rand() - 0.5) * 0.45, baseY + 0.32 + rand() * 0.14, cz + (rand() - 0.5) * 0.45);
        dummy.rotation.set(0, rand() * 6.28, 0);
        const fs = 0.8 + rand() * 0.55;
        dummy.scale.set(fs, fs * 0.65, fs);
        dummy.updateMatrix();
        flowers.setMatrixAt(fIdx++, dummy.matrix);
      }
    }
    blades.count = bIdx;
    blades.instanceMatrix.needsUpdate = true;
    if (blades.instanceColor) blades.instanceColor.needsUpdate = true;
    flowers.count = fIdx;
    flowers.instanceMatrix.needsUpdate = true;
    scene.add(blades, flowers);
    swayItems.push(blades);
  }

  function addYardPebbles() {
    const count = config.budgets.pebbleCount;
    const geo = new Engine.DodecahedronGeometry(0.11, 0);
    const mat = new Engine.MeshToonMaterial({ color: 0xffffff });
    const mesh = new Engine.InstancedMesh(geo, mat, count);
    mesh.receiveShadow = true;
    const dummy = new Engine.Object3D();
    const col = new Engine.Color();
    const palette = [0x9c9689, 0x847e72, 0xb2a58e, 0xd98a6c, 0x7eb8c9, 0xe8b84b];
    let seed = 881;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      const x = (rand() - 0.5) * 50;
      const z = (rand() - 0.5) * 50;
      const y = floorTopAt(x, z);
      dummy.position.set(x, y + 0.03, z);
      dummy.rotation.set(rand() * 3, rand() * 6, rand() * 3);
      const sx = 0.55 + rand() * 1.1;
      dummy.scale.set(sx, sx * 0.55, sx * (0.7 + rand() * 0.5));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      // Scatter a few bright modeling-clay crumbs near the sandbox scuff like the key art
      const nearSandbox = Math.hypot(x, z - 12.2) < 5.5;
      col.setHex(palette[nearSandbox ? (3 + (i % 3)) : (i % 3)]);
      mesh.setColorAt(i, col);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    scene.add(mesh);
  }

  function addBackgroundTreesAndBoulders() {
    // Stylized Japanese neighborhood trees & distant bedded boulders outside the fence (scenery only)
    const trunkGeo = new Engine.CylinderGeometry(0.28, 0.42, 3.6, 7);
    trunkGeo.translate(0, 1.8, 0);
    const trunkMat = new Engine.MeshToonMaterial({ color: 0x6f533c });
    const leafGeo = new Engine.IcosahedronGeometry(1.9, 1);
    const leafMat = new Engine.MeshToonMaterial({ color: 0xffffff });

    const treeCoords = [
      [25, -34], [32, -22], [33, -6], [33, 14], [24, 33],
      [-32, 18], [-33, -4], [-31, -26], [-13, -37], [1, -38], [12, -36.5], [21, -33],
      [-18, 33], [6, 34], [-22, -33],
    ];
    const useTrees = config.lite ? treeCoords.slice(0, 7) : treeCoords;
    const trunks = new Engine.InstancedMesh(trunkGeo, trunkMat, useTrees.length);
    const canopies = new Engine.InstancedMesh(leafGeo, leafMat, useTrees.length * 3);
    const dummy = new Engine.Object3D();
    const col = new Engine.Color();
    const greens = [0x5e7d4a, 0x6f8c5e, 0x4f6d3f, 0x7b985f];

    let cIdx = 0;
    useTrees.forEach(([x, z], i) => {
      const y = terrain.userData.heightAt(x, z) ?? yardY;
      const sc = 0.85 + (i % 4) * 0.18;
      dummy.position.set(x, y - 0.15, z);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      for (let p = 0; p < 3; p++) {
        const ang = i * 1.3 + p * 2.1;
        dummy.position.set(
          x + Math.cos(ang) * 0.9 * sc,
          y + (3.6 + p * 0.7) * sc,
          z + Math.sin(ang) * 0.9 * sc
        );
        dummy.rotation.set(p * 0.4, ang, 0);
        const ls = sc * (0.95 - p * 0.14);
        dummy.scale.set(ls * 1.15, ls * 0.85, ls);
        dummy.updateMatrix();
        canopies.setMatrixAt(cIdx, dummy.matrix);
        col.setHex(greens[(i + p) % greens.length]);
        canopies.setColorAt(cIdx, col);
        cIdx++;
      }
    });
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    scene.add(trunks, canopies);
    swayItems.push(canopies);

    // Distant bedded boulders using delivered env-boulder factory (collider = 'none', embed = true)
    const boulderCoords = [
      [36, -28, 1.4], [38, 6, 1.7], [34, 28, 1.3],
      [-36, 26, 1.5], [-38, -14, 1.6], [0, 39, 1.8],
    ];
    const useBoulders = config.lite ? boulderCoords.slice(0, 3) : boulderCoords;
    useBoulders.forEach(([x, z, sc], i) => {
      const b = makeEnvBoulder({
        seed: 41 + i * 17,
        palette: { stone: '#9e9788', moss: '#6f8c5e' },
      });
      b.userData.collider = 'none';
      placeProp(b, x, z, i * 1.4, { scale: sc, embed: true });
      scene.add(b);
    });
  }

  function queueDressing() {
    dressingActive = true;
    dressingStep = 0;
  }

  function ringBell() {
    bellPodium.userData.interactions?.boundaryTighten?.(1.1);
  }

  // ---- 铜铃铛被物体撞响 ----
  const BELL_POS = new Engine.Vector3(0, 1.95, -0.12); // 铃铛球心（世界坐标）
  let bellHitCd = 0;
  let bellHitCount = 0;
  let bellCombo = 0;
  let bellComboT = 0;
  const BELL_COMBO_NEED = 5;
  const BELL_COMBO_WINDOW = 7.0;
  function ringBellFromHit(strength = 1) {
    if (bellHitCd > 0) return false;
    bellHitCd = 0.22;
    bellHitCount++;
    bellCombo++;
    bellComboT = BELL_COMBO_WINDOW;
    bellPodium.userData.interactions?.ring?.(strength);
    if (ctx.audio) ctx.audio.play('bell', { pos: BELL_POS, vol: 1.05 });
    if (ctx.effects && typeof ctx.effects.ringBellPulse === 'function') ctx.effects.ringBellPulse();
    if (ctx.hud && bellCombo >= 2 && bellCombo < BELL_COMBO_NEED) {
      ctx.hud.showToast('🔔 叮叮叮！ ' + bellCombo + '/' + BELL_COMBO_NEED, 1.1);
    }
    if (bellCombo >= BELL_COMBO_NEED) {
      bellCombo = 0;
      bellComboT = 0;
      if (ctx.teacher) ctx.teacher.onBellRung();
    }
    return true;
  }
  // 飞来的石头 / 椅子撞到铃铛（fighters.js 调用）
  function hitBell(pos, strength = 1) {
    return ringBellFromHit(strength);
  }
  // 挥拳 / 椅子横扫够到铃铛（hazards.applyImpact 调用）
  function hitBellAt(worldPos, force = 6) {
    if (!worldPos) return false;
    const dx = worldPos.x - BELL_POS.x;
    const dy = worldPos.y - BELL_POS.y;
    const dz = worldPos.z - BELL_POS.z;
    // 铃铛挂得高（球心 y≈1.95），而挥击点在胸口高度（y≈0.9），所以竖向放宽为"够得着"的范围
    if (dy < -1.35 || dy > 0.8) return false;
    const hr = 0.8 + Math.min(0.28, force * 0.02); // 水平够得着的半径
    if (dx * dx + dz * dz > hr * hr) return false;
    const strength = Math.max(0.4, Math.min(1.3, 0.55 + force / 12));
    return ringBellFromHit(strength);
  }

  // 右键拉铃绳：直接敲一下
  function pullBell() {
    return ringBellFromHit(0.9);
  }

  let windTime = 0;
  function update(dt) {
    windTime += dt;
    if (bellHitCd > 0) bellHitCd = Math.max(0, bellHitCd - dt);
    if (bellComboT > 0) {
      bellComboT -= dt;
      if (bellComboT <= 0) bellCombo = 0;
    }

    // Stagger dressing work over 3 frames after the title first appears
    if (dressingActive) {
      if (dressingStep === 0) addYardWeeds();
      else if (dressingStep === 1) addYardPebbles();
      else if (dressingStep === 2) {
        addBackgroundTreesAndBoulders();
        dressingActive = false;
      }
      dressingStep++;
    }

    // Tick the central brass recess bell animation
    bellPodium.userData.tick?.(dt);

    // Subtle sticker pulse so hidden doodles catch the eye when close
    for (const st of stickers) {
      if (!st.found) {
        st.mesh.rotation.z = Math.sin(windTime * 1.8 + st.x) * 0.14;
      }
    }

    // Gentle wind sway on weeds/canopies (tiny scale/rotation breath)
    if (!config.reducedMotion) {
      for (let i = 0; i < swayItems.length; i++) {
        swayItems[i].rotation.z = Math.sin(windTime * 1.4 + i) * 0.012;
      }
    }
  }

  function getManifest() {
    return {
      terrain,
      yardY,
      bellPodium,
      swings: [swingSet],
      seesaws: [seesawEast, seesawWest],
      slides: [steelSlide, bigSlide],
      rotary,
      classrooms,
      pickups,
      stickers,
      playerSpawn: new Engine.Vector3(0, floorTopAt(0, 18), 18),
    };
  }

  return {
    getManifest,
    queueDressing,
    resetPickups,
    checkStickers,
    ringBell,
    hitBell,
    hitBellAt,
    pullBell,
    bellPos: BELL_POS,
    bellHitCount: () => bellHitCount,
    // 五间教室相关（fighters.js 导航 / 镜头 / 投掷物 / 玻璃破碎都用它）
    classrooms,
    roomCenters: ROOM_CENTERS,
    getRoomAt: classrooms.getRoomAt,
    roomOfX: classrooms.roomOfX,
    projectileCollide: classrooms.projectileCollide,
    breakPane: classrooms.breakPane,
    glassBrokenCount: classrooms.glassBrokenCount,
    glassTotalCount: classrooms.glassTotalCount,
    update,
  };
}