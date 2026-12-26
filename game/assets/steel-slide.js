import * as Engine from 'crayon/engine';
// ===== ASSET id=steel-slide label="Playground Slide" role=hazard =====
export function makeSteelSlide() {
  const root = new Engine.Group();
  root.name = 'Playground Slide';
  root.userData.assetId = 'steel-slide';
  root.userData.collider = 'pass';

  const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
  const finite = (x, fallback = 0) => Number.isFinite(x) ? x : fallback;
  const lerp = (a, b, t) => a + (b - a) * t;
  const sq = x => x * x;
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const V = (x, y, z) => new Engine.Vector3(x, y, z);

  function hash(x, y, seed) {
    let h = Math.imul(x + seed * 47, 374761393) ^ Math.imul(y + seed * 11, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  function noise(x, y, seed) {
    const i = Math.floor(x), j = Math.floor(y);
    const a = smooth(0, 1, x - i), b = smooth(0, 1, y - j);
    return lerp(
      lerp(hash(i, j, seed), hash(i + 1, j, seed), a),
      lerp(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), a), b
    );
  }

  function texture(name, w, h, paint) {
    const data = new Uint8Array(w * h * 4);
    const rgb = [0, 0, 0];
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        paint(rgb, (i + 0.5) / w, (j + 0.5) / h, i, j);
        const k = (j * w + i) * 4;
        for (let c = 0; c < 3; c++) data[k + c] = clamp(Math.round(rgb[c]), 0, 255);
        data[k + 3] = 255;
      }
    }
    const map = new Engine.DataTexture(data, w, h, Engine.RGBAFormat);
    map.name = name;
    map.colorSpace = Engine.SRGBColorSpace;
    map.magFilter = Engine.LinearFilter;
    map.minFilter = Engine.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 4;
    map.needsUpdate = true;
    return map;
  }

  const rear = -2.96;
  const nose = 4.46;
  const run = nose - rear;

  const tin = texture('Faded sky enamel / burnished tin', 256, 512, (rgb, u, v, i, j) => {
    const edge = Math.min(u, 1 - u);
    const z = rear + v * run;
    const broad = noise(u * 9, v * 23, 7);
    const mottle = noise(u * 49, v * 115, 13);
    const dragged = smooth(0.51, 0.9, noise(u * 162, v * 7, 19)) *
      (0.26 + 0.74 * noise(u * 18, v * 45, 20));
    const polish = Math.exp(-sq((u - 0.51) / 0.29)) * (0.25 + 0.38 * broad);
    const flake = smooth(0.62, 0.79, broad * 0.47 + mottle * 0.36 +
      noise(u * 134, v * 305, 23) * 0.17 + 0.23 * Math.exp(-edge * 32));
    const deckWear = z < -1.92
      ? Math.exp(-sq((u - 0.52) / 0.39)) * (0.10 + 0.22 * noise(u * 27, v * 170, 25))
      : 0;
    const dentScuff = Math.exp(-sq((u - 0.32) / 0.13) - sq((z - 0.53) / 0.32)) *
      dragged * 0.31;
    const pale = clamp(polish + dragged * 0.30 + deckWear + dentScuff);
    const grain = (hash(i, j, 111) - 0.5) * 9 + (mottle - 0.5) * 11;
    rgb[0] = lerp(lerp(111, 193, pale), 154 + broad * 46, flake) + grain;
    rgb[1] = lerp(lerp(162, 193, pale), 97 + broad * 54, flake) + grain;
    rgb[2] = lerp(lerp(182, 185, pale), 69 + broad * 53, flake) + grain;
  });

  function chipped(name, base, seed, wear, edgeKind, w = 128, h = 256) {
    return texture(name, w, h, (rgb, u, v, i, j) => {
      const cloud = noise(u * 7.5, v * 16, seed);
      const cells = noise(u * 26, v * 66, seed + 1);
      const fines = noise(u * 98, v * 155, seed + 2);
      let edgeWear = 0;
      if (edgeKind === 'base') edgeWear = 0.20 * Math.exp(-v * 14);
      if (edgeKind === 'fold') edgeWear = 0.13 * Math.pow(u, 4) + 0.09 * Math.exp(-u * 13);
      if (edgeKind === 'step') edgeWear = 0.12 * Math.exp(-Math.min(v, 1 - v) * 14);
      const breakup = cloud * 0.44 + cells * 0.38 + fines * 0.18 + wear + edgeWear;
      const breach = smooth(0.66, 0.805, breakup);
      const exposed = smooth(0.60, 0.73, breakup) * (1 - breach);
      const grain = (hash(i, j, seed + 19) - 0.5) * 9;
      const fade = (cloud - 0.42) * 26 + (cells - 0.5) * 13 +
        (edgeKind === 'fold' ? 15 * u : 0);
      const rustR = 111 + 54 * fines;
      const rustG = 63 + 43 * fines;
      const rustB = 46 + 33 * fines;
      rgb[0] = lerp(lerp(base[0] + fade, 187, exposed), rustR, breach) + grain;
      rgb[1] = lerp(lerp(base[1] + fade, 166, exposed), rustG, breach) + grain;
      rgb[2] = lerp(lerp(base[2] + fade, 134, exposed), rustB, breach) + grain;
    });
  }

  const ramp = new Engine.DataTexture(
    new Uint8Array([94, 153, 207, 255]), 4, 1, Engine.RedFormat
  );
  ramp.name = 'Soft four-step daylight';
  ramp.minFilter = ramp.magFilter = Engine.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;

  const toon = (name, options = {}) => new Engine.MeshToonMaterial({
    name, gradientMap: ramp, ...options
  });
  const bedMat = toon('Blue enamel and rubbed zinc', { map: tin });
  const foldMat = toon('Oxidized folded edges', {
    map: chipped('Fold patina', [145, 159, 153], 39, 0.066, 'fold'),
    side: Engine.DoubleSide
  });
  const railMat = toon('Old ochre safety enamel', {
    map: chipped('Ochre rail enamel', [205, 164, 81], 47, 0.023, 'base')
  });
  const postMat = toon('Faded blue-green pipe paint', {
    map: chipped('Blue-green pipe paint', [104, 153, 151], 53, 0.033, 'base')
  });
  const ladderMat = toon('Warm rust on the step frame', {
    map: chipped('Worn step-frame paint', [151, 112, 84], 68, 0.044, 'step')
  });
  const backMat = toon('Shadowed zinc backing', { color: 0x696761 });
  const hardwareMat = toon('Dull fasteners and sleeves', { color: 0x87725e });

  function mesh(name, geo, mat) {
    const part = new Engine.Mesh(geo, mat);
    part.name = name;
    part.castShadow = true;
    part.receiveShadow = true;
    root.add(part);
    return part;
  }

  // Heights and slopes, in local space. The first section is the level transfer deck.
  const profile = [
    [rear, 2.76, 0], [-1.91, 2.76, 0], [-1.38, 2.63, -0.44],
    [-0.69, 2.24, -0.63], [1.91, 0.65, -0.56], [2.62, 0.34, -0.29],
    [3.28, 0.214, -0.098], [3.91, 0.183, -0.01], [nose, 0.192, 0.029]
  ];

  function elevation(z) {
    z = clamp(z, rear, nose);
    let i = 0;
    while (i < profile.length - 2 && z > profile[i + 1][0]) i++;
    const [a, ya, ma] = profile[i], [b, yb, mb] = profile[i + 1];
    const span = b - a, t = (z - a) / span, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ya + (t3 - 2 * t2 + t) * span * ma
      + (-2 * t3 + 3 * t2) * yb + (t3 - t2) * span * mb;
  }

  function halfWidth(z) {
    return 0.833 + 0.021 * smooth(2.85, 4.2, z) -
      0.028 * smooth(4.29, nose, z) - 0.028 * (1 - smooth(rear, rear + 0.16, z));
  }

  function skinY(x, z) {
    const d0 = sq((x + 0.29 + 0.13 * (z - 0.53)) / 0.30) + sq((z - 0.53) / 0.42);
    const d1 = sq((x - 0.60) / 0.22) + sq((z - 2.27) / 0.25);
    return elevation(z) + 0.016 * Math.pow(x / halfWidth(z), 4)
      - 0.048 * Math.exp(-d0 * 1.8) + 0.011 * Math.exp(-d0 * 0.61)
      - 0.023 * Math.exp(-d1 * 1.4) + 0.006 * Math.exp(-d1 * 0.56);
  }

  function grid(across, along, point, uv, reverse = false) {
    const xyz = [], uvs = [], indices = [];
    for (let j = 0; j <= along; j++) {
      for (let i = 0; i <= across; i++) {
        const s = i / across, t = j / along, p = point(s, t);
        xyz.push(p.x, p.y, p.z);
        uvs.push(...uv(s, t));
        if (j < along && i < across) {
          const a = j * (across + 1) + i, b = a + across + 1;
          if (reverse) indices.push(a, a + 1, b, a + 1, b + 1, b);
          else indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }
    const g = new Engine.BufferGeometry();
    g.setAttribute('position', new Engine.Float32BufferAttribute(xyz, 3));
    g.setAttribute('uv', new Engine.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }

  const thickness = 0.047;
  const surface = (s, t, drop = 0) => {
    const z = lerp(rear, nose, t);
    const x = (2 * s - 1) * halfWidth(z);
    return V(x, skinY(x, z) - drop, z);
  };
  const uv = (s, t) => [s, t];
  mesh('Continuous deck and dented chute', grid(18, 78, surface.bind(null), uv), bedMat);
  mesh('Dark underside of the formed trough',
    grid(8, 78, (s, t) => surface(s, t, thickness), uv, true), backMat);

  class RailCurve extends Engine.Curve {
    constructor(fn) {
      super();
      this.fn = fn;
    }
    getPoint(t, target = new Engine.Vector3()) {
      return target.copy(this.fn(t));
    }
  }

  function tube(name, curve, segments, radius, mat, offset = 0, radial = 8) {
    const g = new Engine.TubeGeometry(curve, segments, radius, radial, false);
    const uvAttr = g.getAttribute('uv');
    for (let i = 0; i < uvAttr.count; i++) {
      const u = uvAttr.getX(i), v = uvAttr.getY(i);
      uvAttr.setXY(i, v, 0.88 * u + offset);
    }
    return mesh(name, g, mat);
  }

  function foldedEdge(side, s, t) {
    const z = lerp(rear, nose, t);
    const x = side * halfWidth(z);
    let height = lerp(0.080, 0.217, smooth(-2.13, -1.25, z));
    height -= 0.123 * smooth(3.96, nose, z);
    height += 0.007 * Math.sin(z * 4.7 + side);
    const kink = (side === 1 ? -0.034 : 0.024) *
      Math.exp(-sq((z - (side === 1 ? 2.42 : 0.66)) / 0.26));
    const round = 0.047 * Math.sin(s * Math.PI * 0.5) + 0.031 * s;
    return V(x + side * (round + kink * s), skinY(x, z) + height * s - thickness * (1 - s), z);
  }

  for (const side of [-1, 1]) {
    const suffix = side < 0 ? 'L' : 'R';
    mesh(`Turned-up trough wall ${suffix}`,
      grid(4, 78, (s, t) => foldedEdge(side, s, t), uv, side > 0), foldMat);
    tube(`Rolled edge ${suffix}`, new RailCurve(t => foldedEdge(side, 1, t)),
      72, 0.024, foldMat, side < 0 ? 0.02 : 0.09);
  }

  for (const t of [0, 1]) {
    mesh(t ? 'Closed exit fold' : 'Closed deck fold',
      grid(12, 1, (s, h) => surface(s, t, thickness * h), uv), foldMat);
    tube(t ? 'Rounded exit hem' : 'Rounded ladder threshold',
      new RailCurve(s => surface(s, t, 0.016)), 16, 0.023, foldMat, t ? 0.1 : 0.03);
  }

  function boxGeometry(w, h, d, bevel, tread = false) {
    const a = w / 2 - bevel, b = h / 2 - bevel;
    const shape = new Engine.Shape();
    shape.moveTo(-a, -b);
    shape.lineTo(a, -b);
    shape.lineTo(a, b);
    shape.lineTo(-a, b);
    shape.closePath();
    const geo = new Engine.ExtrudeGeometry(shape, {
      depth: d - 2 * bevel, bevelEnabled: true, bevelSize: bevel,
      bevelThickness: bevel, bevelSegments: 2, steps: 1, curveSegments: 1
    });
    geo.translate(0, 0, -d / 2 + bevel);
    const p = geo.getAttribute('position'), uvAttr = geo.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      uvAttr.setXY(i, clamp(x / w + 0.5 + (tread ? y / h : z / d) * 0.13),
        clamp(tread ? z / d + 0.5 : y / h + 0.5));
    }
    return geo;
  }

  function box(name, at, w, h, d, bevel, material) {
    const m = mesh(name, boxGeometry(w, h, d, bevel), material);
    m.position.copy(at);
    return m;
  }

  const up = V(0, 1, 0);
  function align(part, a, b) {
    part.position.copy(a).lerp(b, 0.5);
    part.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
  }

  function cylinder(name, a, b, lower, upper, mat, radial = 10) {
    const part = mesh(name,
      new Engine.CylinderGeometry(upper, lower, a.distanceTo(b), radial), mat);
    align(part, a, b);
    return part;
  }

  function proxy(name, a, b, w, d) {
    const m = new Engine.Mesh(new Engine.BoxGeometry(w, a.distanceTo(b), d), backMat);
    m.name = name;
    align(m, a, b);
    m.visible = false;
    m.userData.collisionProxy = true;
    root.add(m);
  }

  // The proxies fit inside the stringers and posts; the steps and ride lane stay open.
  const ladderBottom = side => V(side * 0.958, 0.116, -4.29);
  const ladderTop = side => V(side * 0.879, 2.709, -2.885);
  const ladderAt = (y, side) => {
    const a = ladderBottom(side), b = ladderTop(side);
    return a.lerp(b, clamp((y - a.y) / (b.y - a.y)));
  };

  const hardware = [];
  const bolt = (x, y, z, sx, sy, sz, rx = 0, rz = 0) =>
    hardware.push({ x, y, z, sx, sy, sz, rx, rz });

  const baseFlanges = [];
  for (const side of [-1, 1]) {
    const suffix = side < 0 ? 'L' : 'R';
    const la = ladderBottom(side), lb = ladderTop(side);
    const beam = mesh(`Beveled ladder stringer ${suffix}`,
      boxGeometry(0.154, la.distanceTo(lb), 0.164, 0.020), ladderMat);
    align(beam, la, lb);
    proxy(`Stringer proxy ${suffix}`, la, lb, 0.122, 0.132);
    box(`Ladder shoe ${suffix}`, V(la.x, 0.043, -4.30), 0.252, 0.086, 0.35, 0.018, ladderMat);
    bolt(la.x, 0.087, -4.42, 0.027, 0.012, 0.027);

    const postFoot = V(side * 0.784, 0.061, -1.53);
    const postHead = V(side * 0.742, 2.626, -1.68);
    cylinder(`Blue-green platform leg ${suffix}`, postFoot, postHead, 0.091, 0.076, postMat);
    proxy(`Platform leg proxy ${suffix}`, postFoot, postHead, 0.096, 0.096);
    baseFlanges.push([postFoot.x, 0.035, postFoot.z, 0.148, 0.07]);
    bolt(postFoot.x + side * 0.112, 0.072, postFoot.z, 0.023, 0.012, 0.023);

    const exitA = V(side * 0.658, 0.041, 3.88);
    const exitB = V(side * 0.658, 0.160, 3.88);
    cylinder(`Low runout standoff ${suffix}`, exitA, exitB, 0.059, 0.052, ladderMat);
    proxy(`Low standoff proxy ${suffix}`, exitA, exitB, 0.070, 0.070);
    baseFlanges.push([exitA.x, 0.024, exitA.z, 0.090, 0.048]);

    const x = side * 0.892;
    const zF = -1.70, zB = -2.91;
    const top = 3.908, corner = 0.142;
    const line = (p, a, b) => p.add(new Engine.LineCurve3(a, b));
    const bend = (p, a, b, c) => p.add(new Engine.QuadraticBezierCurve3(a, b, c));
    const hoop = new Engine.CurvePath();
    line(hoop, V(x, 2.76, zF), V(x, top - corner, zF));
    bend(hoop, V(x, top - corner, zF), V(x, top, zF), V(x, top, zF - corner));
    line(hoop, V(x, top, zF - corner), V(x, top, zB + corner));
    bend(hoop, V(x, top, zB + corner), V(x, top, zB), V(x, top - corner, zB));
    line(hoop, V(x, top - corner, zB), V(x, 2.75, zB));
    tube(`Round ochre landing guard ${suffix}`, hoop, 40, 0.052, railMat, side < 0 ? 0 : 0.08);

    for (let k = 1; k <= 3; k++) {
      const z = lerp(zF, zB, k / 4);
      cylinder(`Landing guard picket ${suffix}${k}`,
        V(x, 2.79, z), V(x, top - 0.014, z), 0.024, 0.024, railMat, 8);
    }
    proxy(`Front guard upright proxy ${suffix}`, V(x, 2.80, zF), V(x, 3.75, zF), 0.063, 0.063);
    proxy(`Rear guard upright proxy ${suffix}`, V(x, 2.80, zB), V(x, 3.75, zB), 0.063, 0.063);

    const grab = new Engine.CurvePath();
    line(grab, V(x, 3.29, zB), V(side * 0.959, 1.22, -4.19));
    bend(grab, V(side * 0.959, 1.22, -4.19),
      V(side * 0.966, 1.04, -4.26), V(side * 0.965, 0.94, -4.12));
    line(grab, V(side * 0.965, 0.94, -4.12), ladderAt(0.69, side));
    tube(`Descending hand grip ${suffix}`, grab, 21, 0.029, railMat, 0.1);

    for (const z of [-2.56, -1.75, -0.85, 0.73, 2.48, 4.06]) {
      const xBolt = side * (halfWidth(z) - 0.049);
      const angle = Math.atan2(skinY(xBolt, z - 0.025) - skinY(xBolt, z + 0.025), 0.05);
      bolt(xBolt, skinY(xBolt, z) + 0.004, z, 0.021, 0.012, 0.021, angle);
    }
  }

  box('Platform saddle', V(0, 2.626, -1.68), 1.69, 0.157, 0.238, 0.028, backMat);
  box('Ladder head splice', V(0, 2.666, -2.83), 1.69, 0.124, 0.184, 0.018, ladderMat);
  for (const z of [-0.41, 1.61, 3.88]) {
    const rib = box('Stiffening rib beneath pan', V(0, elevation(z) - 0.087, z),
      1.50, 0.086, 0.141, 0.016, backMat);
    rib.rotation.x = Math.atan2(elevation(z - 0.025) - elevation(z + 0.025), 0.05);
  }

  function instances(name, geometry, mat, count) {
    const m = new Engine.InstancedMesh(geometry, mat, count);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
    return m;
  }

  const dummy = new Engine.Object3D();
  function place(instanced, i, x, y, z, sx, sy, sz, rx = 0, rz = 0) {
    dummy.position.set(x, y, z);
    dummy.scale.set(sx, sy, sz);
    dummy.rotation.set(rx, 0, rz);
    dummy.updateMatrix();
    instanced.setMatrixAt(i, dummy.matrix);
  }

  const flangeBatch = instances('Grounded steel collars',
    new Engine.CylinderGeometry(0.78, 1, 1, 12), ladderMat, baseFlanges.length);
  baseFlanges.forEach(([x, y, z, r, h], i) => place(flangeBatch, i, x, y, z, r, h, r));

  const steps = [];
  const stepBatch = instances('Six open ladder treads',
    boxGeometry(1.80, 0.112, 0.228, 0.019, true), ladderMat, 6);
  const nosingBatch = instances('Foot-polished tread noses',
    boxGeometry(1.56, 0.025, 0.037, 0.008, true), hardwareMat, 6);
  for (let i = 0; i < 6; i++) {
    const top = 0.383 + i * 0.399;
    const c = ladderAt(top - 0.056, 1);
    place(stepBatch, i, 0, c.y, c.z, (c.x - 0.032) / 0.9, 1, 1);
    stepBatch.setColorAt(i, new Engine.Color().setScalar(0.87 + hash(i, 3, 91) * 0.16));
    place(nosingBatch, i, 0, top - 0.013, c.z - 0.102, 1, 1, 1);
    steps.push(V(0, top, c.z));
    for (const side of [-1, 1]) {
      bolt(side * (c.x + 0.075), c.y, c.z, 0.027, 0.012, 0.027, 0, Math.PI / 2);
    }
  }

  const pins = instances('Low-profile rivets and anchor heads',
    new Engine.SphereGeometry(1, 8, 4), hardwareMat, hardware.length);
  hardware.forEach(({ x, y, z, sx, sy, sz, rx, rz }, i) => {
    place(pins, i, x, y, z, sx, sy, sz, rx, rz);
    pins.setColorAt(i, new Engine.Color().setScalar(0.76 + 0.23 * hash(i, 2, 71)));
  });

  const variants = {
    weathered: [0xffffff, 0xffffff, 0xffffff, 0xffffff, 0xffffff],
    'sun-bleached': [0xfff3df, 0xffefd9, 0xffe7b5, 0xd9e4d0, 0xf2d4b7],
    'cool-patina': [0xbde3ef, 0xb5cfcd, 0xead39a, 0x9fd6cb, 0xc8b7aa]
  };
  root.userData.variants = Object.keys(variants);
  root.userData.setVariant = name => {
    if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(variants, name)) return false;
    [bedMat, foldMat, railMat, postMat, ladderMat].forEach((m, i) => m.color.setHex(variants[name][i]));
    root.userData.variant = name;
    return true;
  };
  root.userData.setVariant('weathered');

  // Local-space contact paths. The game owns fighter poses, hit tests and ring rules.
  const slideStart = -1.91;
  const deckEntry = V(0, elevation(slideStart), slideStart);
  const approach = V(0, 0, -4.94);
  const climbWaypoints = [approach.clone(), ...steps.map(p => p.clone()),
    V(0, 2.76, -2.77), deckEntry.clone()];

  function sampleClimb(progress) {
    const f = clamp(finite(progress)) * (climbWaypoints.length - 1);
    const i = Math.min(climbWaypoints.length - 2, Math.floor(f));
    const a = climbWaypoints[i], b = climbWaypoints[i + 1];
    return {
      position: a.clone().lerp(b, f - i),
      tangent: b.clone().sub(a).normalize(),
      facing: V(0, 0, 1)
    };
  }

  const arc = [{ z: slideStart, distance: 0 }];
  let length = 0;
  for (let i = 1; i <= 64; i++) {
    const z = lerp(slideStart, nose, i / 64), prev = arc[i - 1].z;
    length += Math.hypot(z - prev, skinY(0, z) - skinY(0, prev));
    arc.push({ z, distance: length });
  }

  function sampleSlide(progress, laneX = 0) {
    const distance = clamp(finite(progress)) * length;
    let i = 1;
    while (i < arc.length - 1 && arc[i].distance < distance) i++;
    const a = arc[i - 1], b = arc[i];
    const z = lerp(a.z, b.z, clamp((distance - a.distance) / (b.distance - a.distance)));
    const x = clamp(finite(laneX), -0.46, 0.46);
    const y = skinY(x, z);
    const z0 = Math.max(slideStart, z - 0.02), z1 = Math.min(nose, z + 0.02);
    const tangent = V(0, skinY(x, z1) - skinY(x, z0), z1 - z0).normalize();
    const speed = Math.sqrt(2.55 ** 2 + 35.5 * Math.max(0, skinY(x, slideStart) - y));
    return { position: V(x, y, z), tangent, speed, velocity: tangent.clone().multiplyScalar(speed) };
  }

  const exit = sampleSlide(1);
  root.userData.motion = {
    space: 'local',
    climb: { waypoints: climbWaypoints, sample: sampleClimb },
    slide: { length, entrySpeed: 2.55, exitSpeed: exit.speed, sample: sampleSlide }
  };
  root.userData.interactions = {
    climb: {
      approach,
      approachFacing: V(0, 0, 1),
      modes: ['climb', 'hop'],
      steps,
      destination: deckEntry.clone(),
      sample: sampleClimb
    },
    triggerHazard: {
      kind: 'ladder-and-chute',
      entry: deckEntry.clone(),
      activationBounds: new Engine.Box3(V(-0.68, 2.62, -2.54), V(0.68, 3.26, -1.62)),
      sample: sampleSlide,
      exit: exit.position.clone(),
      exitVelocity: exit.velocity.clone(),
      impact: { kind: 'knockdown', targets: 'fighters', halfWidth: 0.92, runout: 1.9 }
    }
  };

  return root;
}
// ===== END ASSET =====