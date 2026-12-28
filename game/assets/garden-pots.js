// 教室旁的盆栽与仙人掌：可以用右键拿起来当道具砸人 / 扔出去（和椅子一样）。
import * as Engine from 'crayon/engine';

function toon(hex) {
  return new Engine.MeshToonMaterial({ color: hex });
}

// 盆栽：陶土花盆 + 一团绿色灌木 + 几朵小花
export function makePotPlant() {
  const root = new Engine.Group();
  root.name = 'Potted Plant';
  root.userData.assetId = 'pot-plant';
  root.userData.collider = 'none';

  const pot = new Engine.Mesh(new Engine.CylinderGeometry(0.30, 0.22, 0.42, 12), toon(0xc4683f));
  pot.position.y = 0.21;
  const rim = new Engine.Mesh(new Engine.CylinderGeometry(0.34, 0.32, 0.09, 12), toon(0xd57c50));
  rim.position.y = 0.42;
  const soil = new Engine.Mesh(new Engine.CylinderGeometry(0.27, 0.27, 0.04, 12), toon(0x5a4030));
  soil.position.y = 0.455;

  const bush = new Engine.Group();
  bush.position.y = 0.16; // 盆栽整体加高一点，抱起来更有分量
  const greens = [0x5f8a4a, 0x6f9c56, 0x4f7a3e];
  const offs = [[0, 0.78, 0, 0.36], [-0.22, 0.7, 0.08, 0.26], [0.2, 0.72, -0.08, 0.27], [0.04, 1.0, 0.02, 0.24]];
  offs.forEach(([x, y, z, r], i) => {
    const m = new Engine.Mesh(new Engine.IcosahedronGeometry(r, 1), toon(greens[i % greens.length]));
    m.position.set(x, y, z);
    bush.add(m);
  });
  const petals = [0xf2c94c, 0xf28b82, 0xf7e6b5];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    const fl = new Engine.Mesh(new Engine.SphereGeometry(0.07, 6, 5), toon(petals[i % 3]));
    fl.position.set(Math.cos(a) * 0.26, 0.86 + (i % 2) * 0.14, Math.sin(a) * 0.22);
    bush.add(fl);
  }
  root.add(pot, rim, soil, bush);
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return root;
}

// 仙人掌：陶盆 + 绿色肉柱 + 两只小胳膊 + 小刺 + 顶花
export function makeCactus() {
  // 加高版仙人掌：花盆 + 粗壮肉柱 + 两只小胳膊 + 小刺 + 顶花，
  // 总高约 1.6m，比小朋友（约 1.8m）矮一点，差不多到肩膀位置。
  const root = new Engine.Group();
  root.name = 'Potted Cactus';
  root.userData.assetId = 'potted-cactus';
  root.userData.collider = 'none';

  const pot = new Engine.Mesh(new Engine.CylinderGeometry(0.25, 0.19, 0.36, 10), toon(0xb85f3c));
  pot.position.y = 0.18;
  const rim = new Engine.Mesh(new Engine.CylinderGeometry(0.275, 0.255, 0.075, 10), toon(0xcf7248));
  rim.position.y = 0.36;
  const soil = new Engine.Mesh(new Engine.CylinderGeometry(0.215, 0.215, 0.04, 10), toon(0x59402f));
  soil.position.y = 0.405;

  const green = toon(0x4f9a5a);
  const light = toon(0x62b06c);
  const body = new Engine.Mesh(new Engine.CapsuleGeometry(0.165, 0.78, 4, 10), green);
  body.position.y = 0.955;
  const armL = new Engine.Mesh(new Engine.CapsuleGeometry(0.09, 0.30, 3, 8), light);
  armL.position.set(-0.25, 0.98, 0);
  armL.rotation.z = 0.9;
  const armL2 = new Engine.Mesh(new Engine.CapsuleGeometry(0.085, 0.24, 3, 8), light);
  armL2.position.set(-0.35, 1.20, 0);
  const armR = new Engine.Mesh(new Engine.CapsuleGeometry(0.09, 0.24, 3, 8), light);
  armR.position.set(0.24, 0.84, 0);
  armR.rotation.z = -1.05;

  root.add(pot, rim, soil, body, armL, armL2, armR);

  // 小刺（用细小圆锥，便宜又显眼）
  const spikeMat = toon(0xf3e8c8);
  for (let i = 0; i < 20; i++) {
    const a = i * 2.4;
    const y = 0.55 + (i % 10) * 0.095;
    const s = new Engine.Mesh(new Engine.ConeGeometry(0.022, 0.11, 5), spikeMat);
    s.position.set(Math.cos(a) * 0.185, y, Math.sin(a) * 0.185);
    s.rotation.z = -Math.cos(a) * 1.3;
    s.rotation.x = Math.sin(a) * 1.3;
    root.add(s);
  }
  // 顶上的小粉花
  const flower = new Engine.Mesh(new Engine.SphereGeometry(0.08, 8, 6), toon(0xf29bb5));
  flower.position.y = 1.53;
  root.add(flower);

  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return root;
}