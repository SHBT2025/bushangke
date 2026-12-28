// 飞碟转椅玩具：一个会转的圆盘（UFO 造型）。站上去会被转飞，除非按住右键死死抓住。
import * as Engine from 'crayon/engine';

export function makeSpinDisc() {
  const root = new Engine.Group();
  root.name = 'UFO Spin Disc';
  root.userData.assetId = 'spin-disc';
  root.userData.collider = 'none';

  const spin = new Engine.Group();
  spin.name = 'spin-disc-rotor';
  root.add(spin);

  // 固定底座
  const baseMat = new Engine.MeshToonMaterial({ color: 0x7a7268 });
  const base = new Engine.Mesh(new Engine.CylinderGeometry(0.42, 0.55, 0.16, 16), baseMat);
  base.position.y = 0.08;
  root.add(base);

  // 旋转的转盘
  const discMat = new Engine.MeshToonMaterial({ color: 0x64b7c9 });
  const disc = new Engine.Mesh(new Engine.CylinderGeometry(2.05, 1.85, 0.20, 28), discMat);
  disc.position.y = 0.46;
  spin.add(disc);

  // 飞碟边缘一圈圆环（黄色软垫边）
  const rimMat = new Engine.MeshToonMaterial({ color: 0xf0c24a });
  const rim = new Engine.Mesh(new Engine.TorusGeometry(2.0, 0.12, 8, 28), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.50;
  spin.add(rim);

  // 圆盘上的彩色扇形块，转起来看得出在转
  const cols = [0xd96b52, 0xf4ead6, 0x7eb8c9, 0xe8b84b];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const seg = new Engine.Mesh(new Engine.BoxGeometry(0.42, 0.035, 1.15), new Engine.MeshToonMaterial({ color: cols[i % 4] }));
    seg.position.set(Math.sin(a) * 1.15, 0.575, Math.cos(a) * 1.15);
    seg.rotation.y = a;
    spin.add(seg);
  }

  // 中央飞碟驾驶舱 / 扶手柱：小朋友抓住这里
  const domeMat = new Engine.MeshToonMaterial({ color: 0x9fd6df, transparent: true, opacity: 0.85 });
  const dome = new Engine.Mesh(new Engine.SphereGeometry(0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), domeMat);
  dome.position.y = 0.58;
  spin.add(dome);
  const poleMat = new Engine.MeshToonMaterial({ color: 0x5b6670 });
  const pole = new Engine.Mesh(new Engine.CylinderGeometry(0.07, 0.09, 0.75, 10), poleMat);
  pole.position.y = 0.92;
  spin.add(pole);
  const handleMat = new Engine.MeshToonMaterial({ color: 0xe8b84b });
  const handle = new Engine.Mesh(new Engine.TorusGeometry(0.3, 0.05, 6, 14), handleMat);
  handle.rotation.x = Math.PI / 2;
  handle.position.y = 1.26;
  spin.add(handle);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const bar = new Engine.Mesh(new Engine.BoxGeometry(0.06, 0.06, 0.95), handleMat);
    bar.position.set(Math.sin(a) * 0.68, 1.26, Math.cos(a) * 0.68);
    bar.rotation.y = a;
    spin.add(bar);
    const post = new Engine.Mesh(new Engine.CylinderGeometry(0.04, 0.04, 0.72, 6), poleMat);
    post.position.set(Math.sin(a) * 1.1, 0.92, Math.cos(a) * 1.1);
    spin.add(post);
  }

  // 小警示灯
  const lightMat = new Engine.MeshBasicMaterial({ color: 0xff6b5a });
  const lamp = new Engine.Mesh(new Engine.SphereGeometry(0.1, 8, 6), lightMat);
  lamp.position.set(0, 1.36, 0);
  spin.add(lamp);

  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  root.userData.rotor = spin;
  return root;
}