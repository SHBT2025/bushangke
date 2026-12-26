import * as Engine from 'crayon/engine';
// ===== ASSET id=classroom-chair label="Wooden Classroom Chair" role=pickup =====
export function makeClassroomChair() {
  const root = new Engine.Group();
  root.name = 'Wooden Classroom Chair';
  root.userData.assetId = 'classroom-chair';
  root.userData.collider = 'solid';

  const rest = new Engine.Group();
  rest.name = 'Placement';
  root.add(rest);
  const pivot = new Engine.Group();
  pivot.name = 'Carry and tumble pivot';
  pivot.position.set(0, 0.472, 0.006);
  rest.add(pivot);
  const recoil = new Engine.Group();
  pivot.add(recoil);
  const body = new Engine.Group();
  body.position.copy(pivot.position).negate();
  recoil.add(body);

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const fade = (v) => v * v * (3 - 2 * v);
  const smooth = (a, b, v) => fade(clamp((v - a) / (b - a), 0, 1));
  function hash(x, y, seed) {
    let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }
  function noise(x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const a = fade(x - ix), b = fade(y - iy);
    return mix(mix(hash(ix, iy, seed), hash(ix + 1, iy, seed), a),
      mix(hash(ix, iy + 1, seed), hash(ix + 1, iy + 1, seed), a), b);
  }

  function finish(isSeat) {
    const size = 256, seed = isSeat ? 63 : 117;
    const data = new Uint8Array(size * size * 4);
    const base = isSeat ? [230, 180, 68] : [235, 186, 72];
    const rubs = isSeat
      ? [[0.22, 0.25, 0.16, 0.105, 0.52], [0.69, 0.46, 0.15, 0.12, 0.48], [0.43, 0.77, 0.30, 0.16, 0.25]]
      : [[0.33, 0.81, 0.22, 0.14, 0.58], [0.73, 0.63, 0.16, 0.20, 0.36], [0.21, 0.15, 0.13, 0.10, 0.40]];
    for (let y = 0; y < size; y++) {
      const v = (y + 0.5) / size;
      for (let x = 0; x < size; x++) {
        const u = (x + 0.5) / size;
        const cloud = noise(u * 7, v * 9, seed);
        const mottling = noise(u * 32, v * 28, seed + 1);
        const grain = noise(u * 9, v * 109 + 2.7 * noise(u * 3, v * 7, seed), seed + 4);
        const grit = hash(x, y, seed + 3);
        const qx = Math.abs(u - 0.5) - 0.40;
        const qy = Math.abs(v - 0.5) - 0.40;
        const edge = 0.10 - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0);
        const rim = 1 - smooth(0.006, 0.068, edge);
        let rubbed = 0;
        for (const [a, b, rx, ry, gain] of rubs) {
          rubbed += gain * (1 - smooth(0.26, 1.36,
            ((u - a) / rx) ** 2 + ((v - b) / ry) ** 2 + (cloud - 0.48) * 0.74));
        }
        const pale = clamp(rubbed + rim * (0.18 + 0.46 * mottling), 0, 0.81);
        const chips = smooth(0.63, 0.83, mottling * 0.65 + grain * 0.24 + grit * 0.11 + rim * 0.12);
        const raw = chips * (0.16 + rim * 0.57 + rubbed * 0.18);
        const lift = 12 * (cloud - 0.5) + 6 * (grain - 0.5) + 4 * (grit - 0.5);
        const i = 4 * (x + y * size);
        data[i] = clamp(mix(base[0] + 12 * pale + lift, 165, raw), 0, 255);
        data[i + 1] = clamp(mix(base[1] + 18 * pale + lift, 124, raw), 0, 255);
        data[i + 2] = clamp(mix(base[2] + 34 * pale + lift, 81, raw), 0, 255);
        data[i + 3] = 255;
      }
    }

    function dab(cx, cy, rx, ry, color, opacity) {
      for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(size, Math.ceil(cy + ry + 1)); y++) {
        for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(size, Math.ceil(cx + rx + 1)); x++) {
          const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
          if (d >= 1) continue;
          const a = opacity * (1 - smooth(0.15, 1, d)) * (0.70 + 0.30 * hash(x, y, seed));
          const i = 4 * (x + size * y);
          for (let k = 0; k < 3; k++) data[i + k] = mix(data[i + k], color[k], a);
        }
      }
    }
    const scuffs = isSeat
      ? [[0.72, 0.54, 13, 6], [0.27, 0.34, 12, 4], [0.70, 0.16, 6, 3], [0.40, 0.78, 7, 3]]
      : [[0.27, 0.65, 9, 4], [0.72, 0.80, 6, 2], [0.56, 0.25, 8, 3]];
    for (const [u, v, rx, ry] of scuffs) {
      for (let j = 0; j < 12; j++) {
        const a = hash(j, rx, seed), b = hash(j, ry, seed + 11);
        dab(u * size + (a - 0.5) * rx * 1.65, v * size + (b - 0.5) * ry * 1.65,
          1 + b * 3.2, 0.8 + a * 2, [111, 105, 88], isSeat ? 0.28 : 0.17);
      }
    }

    const scars = isSeat
      ? [[0.20, 0.39, 0.32, 0.43], [0.63, 0.51, 0.74, 0.47], [0.75, 0.24, 0.82, 0.27], [0.45, 0.10, 0.52, 0.10], [0.21, 0.71, 0.27, 0.69]]
      : [[0.37, 0.49, 0.48, 0.61], [0.48, 0.61, 0.55, 0.63], [0.65, 0.32, 0.73, 0.36], [0.18, 0.72, 0.25, 0.78], [0.71, 0.86, 0.81, 0.89]];
    for (const [u, v, a, b] of scars) {
      const steps = Math.ceil(size * Math.hypot(a - u, b - v));
      for (let j = 0; j <= steps; j++) {
        const t = j / steps;
        const x = size * mix(u, a, t), y = size * mix(v, b, t) + 0.65 * Math.sin(t * 6.4);
        const strength = Math.sin(Math.PI * t);
        dab(x, y, 1.30, 1.12, [128, 96, 49], 0.43 * strength);
        dab(x, y - 1.30, 1.16, 0.88, [251, 218, 132], 0.55 * strength);
      }
    }
    const tex = new Engine.DataTexture(data, size, size, Engine.RGBAFormat);
    tex.colorSpace = Engine.SRGBColorSpace;
    tex.magFilter = Engine.LinearFilter;
    tex.minFilter = Engine.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  }

  const ramp = new Engine.DataTexture(new Uint8Array([102, 159, 214, 255]), 4, 1, Engine.RedFormat);
  ramp.minFilter = ramp.magFilter = Engine.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  const seatMat = new Engine.MeshToonMaterial({ map: finish(true), gradientMap: ramp, vertexColors: true });
  const backMat = new Engine.MeshToonMaterial({ map: finish(false), gradientMap: ramp, vertexColors: true });
  const partsMat = new Engine.MeshToonMaterial({ gradientMap: ramp, vertexColors: true });

  // A sculpted plank: inset face loops, rounded shoulders and a gently cupped face.
  function plank(w, h, r, thickness, bevel, isSeat, split = false) {
    const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    function ring(inset) {
      const result = [], radius = r - inset;
      for (let q = 0; q < 4; q++) {
        const [sx, sy] = corners[q];
        const cx = sx * (w / 2 - r), cy = sy * (h / 2 - r);
        for (let k = 0; k <= 7; k++) {
          const a = (q + k / 7) * Math.PI / 2;
          result.push([cx + radius * Math.cos(a), cy + radius * Math.sin(a), q * 23 + k, 0]);
        }
        const [ex, ey] = result[result.length - 1];
        const [nx, ny] = corners[(q + 1) % 4];
        const angle = (q + 1) * Math.PI / 2;
        const tx = nx * (w / 2 - r) + radius * Math.cos(angle);
        const ty = ny * (h / 2 - r) + radius * Math.sin(angle);
        for (let k = 1; k < 16; k++) {
          const bite = split && q === 3
            ? ({ 3: 0.005, 4: 0.031, 5: 0.019, 6: 0.052, 7: 0.010, 8: 0.004 }[k] || 0)
            : 0;
          result.push([mix(ex, tx, k / 16) - bite, mix(ey, ty, k / 16), q * 23 + 7 + k, bite]);
        }
      }
      return result;
    }
    const P = [], UV = [], C = [], I = [], half = thickness / 2;
    function point(x, y, z, shade, phase, bite) {
      const u = x / w, v = y / h;
      x *= 1 + (isSeat ? -0.096 : 0.066) * v;
      const edge = Math.max(Math.abs(u), Math.abs(v)) * 2;
      x += edge * 0.0016 * Math.sin(phase * 0.44 + 0.6);
      y += edge * 0.0015 * Math.sin(phase * 0.27 - 0.6);
      const cup = Math.max(0, 1 - 4 * u * u) * Math.max(0, 1 - 4 * v * v);
      z += -cup * (isSeat ? 0.004 : 0.009) + edge * 0.0017 * Math.sin(phase * 0.18);
      shade *= 1 + 0.028 * Math.sin(phase * 0.50);
      const exposed = smooth(0.005, 0.039, bite) * clamp((half - z) / thickness + 0.37, 0, 1);
      P.push(x, y, z);
      UV.push(u + 0.5, v + 0.5);
      C.push(shade * mix(1, 0.80, exposed), shade * mix(1, 0.61, exposed), shade * mix(1, 0.74, exposed));
    }
    const profile = [
      [bevel, 0.33, -half, 0.77], [bevel, 0.67, -half, 0.77],
      [bevel, 1, -half, 0.78], [bevel * 0.293, 1, -half + bevel * 0.293, 0.80],
      [0, 1, -half + bevel, 0.85], [0, 1, half - bevel, 0.91],
      [bevel * 0.293, 1, half - bevel * 0.293, 1.04], [bevel, 1, half, 1.02],
      [bevel, 0.67, half, 1], [bevel, 0.33, half, 0.99]
    ];
    const count = ring(0).length;
    for (const [inset, scale, z, shade] of profile) {
      for (const [x, y, phase, bite] of ring(inset)) point(x * scale, y * scale, z, shade, phase, bite * scale ** 4);
    }
    for (let j = 0; j < profile.length - 1; j++) {
      for (let i = 0; i < count; i++) {
        const a = j * count + i, b = j * count + (i + 1) % count;
        I.push(a, b, a + count, b, b + count, a + count);
      }
    }
    const center = P.length / 3, last = (profile.length - 1) * count;
    point(0, 0, -half, 0.77, 0, 0);
    point(0, 0, half, 0.99, 0, 0);
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      I.push(center, j, i, center + 1, last + i, last + j);
    }
    const g = new Engine.BufferGeometry();
    g.setAttribute('position', new Engine.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new Engine.Float32BufferAttribute(UV, 2));
    g.setAttribute('color', new Engine.Float32BufferAttribute(C, 3));
    g.setIndex(I);
    g.computeVertexNormals();
    return g;
  }

  const seatShape = () => plank(0.609, 0.510, 0.075, 0.062, 0.013, true, broken);
  let broken = false;
  const intactSeat = seatShape();
  let splitSeat;
  const seat = new Engine.Mesh(intactSeat, seatMat);
  seat.name = 'Rounded mustard lacquer seat';
  seat.position.set(0, 0.469, 0.028);
  seat.rotation.x = -Math.PI / 2;
  body.add(seat);

  const back = new Engine.Mesh(plank(0.556, 0.278, 0.057, 0.048, 0.011, false), backMat);
  back.name = 'Four-rivet backrest';
  back.rotation.x = -0.154;
  const backPos = back.geometry.attributes.position;
  let top = -Infinity;
  for (let i = 0; i < backPos.count; i++) {
    top = Math.max(top, Math.cos(back.rotation.x) * backPos.getY(i) - Math.sin(back.rotation.x) * backPos.getZ(i));
  }
  back.position.set(0, 0.99 - top, -0.237);
  body.add(back);

  function colorVertices(geometry, fn) {
    const p = geometry.attributes.position, rgb = [];
    for (let i = 0; i < p.count; i++) {
      const c = fn(p.getX(i), p.getY(i), p.getZ(i), i);
      rgb.push(c.r, c.g, c.b);
    }
    geometry.setAttribute('color', new Engine.Float32BufferAttribute(rgb, 3));
    return geometry;
  }

  const gray = new Engine.Color(0xa1aaa9), wornSteel = new Engine.Color(0xbfc0b6);
  const oxide = new Engine.Color(0x986c52), soil = new Engine.Color(0x675745);
  function tubing(points, radius, seed) {
    const curve = new Engine.CatmullRomCurve3(points.map((p) => new Engine.Vector3(...p)));
    const segments = 32, sides = 12, ringSize = sides + 1;
    const g = new Engine.TubeGeometry(curve, segments, radius, sides, false);
    colorVertices(g, (x, y, z, i) => {
      const ring = Math.floor(i / ringSize), side = (i % ringSize) % sides;
      const flake = noise(side * 1.13 + seed, ring * 0.42, seed);
      const streak = noise(side * 0.66 + 9, ring * 0.16, seed + 3);
      const dirt = 1 - smooth(0.052, 0.194, y);
      return gray.clone().lerp(wornSteel, 0.58 * streak)
        .lerp(oxide, smooth(0.60, 0.88, flake) * (0.30 + 0.57 * dirt))
        .lerp(soil, 0.45 * dirt).multiplyScalar(0.91 + 0.18 * streak);
    });
    return new Engine.Mesh(g, partsMat);
  }

  const cap = colorVertices(new Engine.LatheGeometry([
    new Engine.Vector2(0, 0), new Engine.Vector2(0.024, 0),
    new Engine.Vector2(0.0305, 0.0025), new Engine.Vector2(0.032, 0.010),
    new Engine.Vector2(0.0303, 0.037), new Engine.Vector2(0.0288, 0.048),
    new Engine.Vector2(0.0264, 0.051), new Engine.Vector2(0, 0.051)
  ], 16), (x, y, z) => new Engine.Color(0x73502e).lerp(new Engine.Color(0xb38d52),
    clamp(0.19 + 0.66 * smooth(0.003, 0.046, y) + 0.12 * Math.sin(Math.atan2(z, x) * 3), 0, 1)));
  const shoes = new Engine.InstancedMesh(cap, partsMat, 4);
  shoes.name = 'Dirt-darkened ferrules';
  body.add(shoes);

  const tmp = new Engine.Object3D();
  let shoe = 0;
  for (const s of [-1, 1]) {
    const x = (n) => n * s;
    const front = tubing([
      [x(0.218), 0.453, 0.159], [x(0.234), 0.418, 0.183],
      [x(0.252), 0.235, 0.216], [x(0.269), 0.028, 0.254]
    ], 0.0238, s + 12);
    front.name = s < 0 ? 'Front left steel leg' : 'Front right steel leg';
    body.add(front);
    const rear = tubing([
      [x(0.205), 0.916, -0.260], [x(0.210), 0.871, -0.262],
      [x(0.219), 0.714, -0.237], [x(0.227), 0.522, -0.195],
      [x(0.235), 0.419, -0.175], [x(0.251), 0.221, -0.211],
      [x(0.269), 0.028, -0.252]
    ], 0.0214, s + 29);
    rear.name = s < 0 ? 'Left rear leg and back stay' : 'Right rear leg and back stay';
    body.add(rear);
    const endPlug = colorVertices(new Engine.SphereGeometry(0.0211, 10, 6),
      () => new Engine.Color(0x929a96));
    const end = new Engine.Mesh(endPlug, partsMat);
    end.scale.y = 0.54;
    end.position.set(x(0.205), 0.915, -0.260);
    body.add(end);

    for (const z of [0.256, -0.253]) {
      tmp.position.set(x(0.27), 0, z);
      tmp.rotation.set(0, shoe * 0.93, 0);
      tmp.updateMatrix();
      shoes.setMatrixAt(shoe++, tmp.matrix);
    }
    const rail = new Engine.Mesh(colorVertices(new Engine.CapsuleGeometry(0.016, 0.327, 3, 8),
      (a, b, c) => new Engine.Color(0x7e8075).multiplyScalar(0.9 + 0.1 * Math.sin(b * 62 + c * 180))), partsMat);
    rail.name = 'Under-seat mounting rail';
    rail.rotation.x = Math.PI / 2;
    rail.position.set(x(0.225), 0.429, -0.007);
    body.add(rail);
  }
  shoes.instanceMatrix.needsUpdate = true;
  shoes.computeBoundingBox();

  const rivet = colorVertices(new Engine.LatheGeometry([
    new Engine.Vector2(0, -0.002), new Engine.Vector2(0.0098, -0.002),
    new Engine.Vector2(0.0108, 0.0004), new Engine.Vector2(0.0091, 0.0017),
    new Engine.Vector2(0.0075, 0.0042), new Engine.Vector2(0.0048, 0.0057),
    new Engine.Vector2(0, 0.006)
  ], 12), (x, y, z) => new Engine.Color(0x867b65).lerp(new Engine.Color(0xd0d1bd),
    smooth(0, 0.005, y) * (0.87 + 0.13 * Math.sin(Math.atan2(z, x)))));
  function fasteners(parent, sites, size) {
    const m = new Engine.InstancedMesh(rivet, partsMat, sites.length);
    m.name = 'Dulled steel fasteners';
    for (let i = 0; i < sites.length; i++) {
      tmp.position.set(...sites[i]);
      tmp.rotation.set(Math.PI / 2, 0, i * 0.8);
      tmp.scale.setScalar(size);
      tmp.updateMatrix();
      m.setMatrixAt(i, tmp.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingBox();
    parent.add(m);
  }
  fasteners(back, [
    [-0.208, 0.086, 0.0228], [0.208, 0.086, 0.0226],
    [-0.203, -0.084, 0.0219], [0.203, -0.084, 0.0230]
  ], 1);
  fasteners(seat, [
    [-0.222, -0.163, 0.0294], [0.222, -0.163, 0.0294],
    [-0.219, 0.156, 0.0290], [0.219, 0.156, 0.0290]
  ], 0.52);

  // Socket transforms are local to the model and follow its placement and pose.
  function socket(parent, name, x, y, z) {
    const s = new Engine.Group();
    s.name = name;
    s.position.set(x, y, z);
    parent.add(s);
    return s;
  }
  const grips = {
    single: socket(back, 'Backrest center grip', 0, 0.120, 0.031),
    left: socket(back, 'Backrest left grip', -0.182, 0.123, 0.029),
    right: socket(back, 'Backrest right grip', 0.182, 0.123, 0.029)
  };
  const splinterOrigin = socket(seat, 'Splinter effect origin', 0.283, -0.063, 0.002);

  // Match the occupied lower footprint, not the empty space below the backrest.
  const proxy = new Engine.Mesh(new Engine.BoxGeometry(1, 1, 1), partsMat);
  proxy.name = 'Chair collision proxy';
  proxy.visible = false;
  proxy.userData.collisionProxy = true;
  root.add(proxy);
  const tip = -1.589;
  rest.rotation.x = tip;
  rest.updateMatrixWorld(true);
  const tipLift = -new Engine.Box3().setFromObject(rest, true).min.y;

  function selectVariant(name) {
    if (name !== 'upright' && name !== 'tipped') return false;
    const tipped = name === 'tipped';
    rest.rotation.x = tipped ? tip : 0;
    rest.position.y = tipped ? tipLift : 0;
    if (tipped) {
      proxy.scale.set(0.443, 0.132, 0.493);
      proxy.position.set(0, 0.066, -0.707);
    } else {
      proxy.scale.set(0.464, 0.498, 0.417);
      proxy.position.set(0, 0.249, 0.023);
    }
    root.userData.variant = name;
    return true;
  }

  let held = false, wear = 0, pulse = 0;
  const durability = 4;
  function pickUp(mode = 'twoHand') {
    if (mode !== 'twoHand' && mode !== 'single') return null;
    held = true;
    return mode === 'single' ? [grips.single] : [grips.left, grips.right];
  }
  function drop(placement) {
    held = false;
    pulse = 0;
    recoil.rotation.z = 0;
    if (placement !== undefined) selectVariant(placement);
  }
  function strike(wearAmount = 1) {
    const amount = Number.isFinite(wearAmount) ? clamp(wearAmount, 0, durability) : 0;
    if (held && amount > 0) pulse = 0.18;
    wear = Math.min(durability, wear + amount);
    const justBroke = !broken && wear >= durability;
    if (justBroke) {
      broken = true;
      if (!splitSeat) splitSeat = seatShape();
      seat.geometry = splitSeat;
    }
    return { wear, broken, justBroke, splinterOrigin: justBroke ? splinterOrigin : null };
  }
  function resetWear() {
    wear = 0;
    broken = false;
    pulse = 0;
    recoil.rotation.z = 0;
    seat.geometry = intactSeat;
  }
  function tick(dt) {
    if (pulse === 0 || !Number.isFinite(dt) || dt <= 0) return;
    pulse = Math.max(0, pulse - dt);
    recoil.rotation.z = 0.039 * (pulse / 0.18) * Math.sin((0.18 - pulse) * 62);
  }

  root.userData.variants = ['upright', 'tipped'];
  root.userData.selectVariant = selectVariant;
  root.userData.tick = tick;
  root.userData.motion = {
    pivot,
    swingAxis: new Engine.Vector3(0, 1, 0),
    tumbleAxis: new Engine.Vector3(1, 0, 0),
    tick
  };
  root.userData.interactions = {
    grips, pickUp, drop, strike, resetWear, durability,
    weightClass: 'heavy',
    swingProfile: 'wideHorizontal',
    throw() {
      drop();
      return pivot;
    },
    get held() { return held; },
    get broken() { return broken; }
  };
  selectVariant('upright');
  root.updateMatrixWorld(true);
  return root;
}
// ===== END ASSET =====