import * as Engine from 'crayon/engine';
// ===== ASSET id=schoolhouse-wall label="Kindergarten Wing Wall" role=scenery =====
export function makeSchoolhouseWall() {
  const root = new Engine.Group();
  root.name = 'Kindergarten Wing Wall';
  root.userData.assetId = 'schoolhouse-wall';
  root.userData.collider = 'solid';

  const ramp = new Engine.DataTexture(
    new Uint8Array([84, 139, 198, 250]), 4, 1, Engine.RedFormat
  );
  ramp.minFilter = ramp.magFilter = Engine.NearestFilter;
  ramp.needsUpdate = true;

  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = x => Math.max(0, Math.min(255, x));
  function hash(x, y, seed) {
    let h = Math.imul(x + 23, 0x1f123bb5) ^ Math.imul(y + 57, 0x5f356495) ^ Math.imul(seed, 0x6c8e9cf5);
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function noise(u, v, nx, ny, seed) {
    const x = u * nx, y = v * ny;
    const ix = Math.floor(x), iy = Math.floor(y);
    const a = x - ix, b = y - iy;
    const sx = a * a * (3 - 2 * a), sy = b * b * (3 - 2 * b);
    const at = (i, j) => hash((i % nx + nx) % nx, (j % ny + ny) % ny, seed);
    return mix(mix(at(ix, iy), at(ix + 1, iy), sx),
      mix(at(ix, iy + 1), at(ix + 1, iy + 1), sx), sy);
  }
  function texture(name, paint, wrap = Engine.RepeatWrapping) {
    const n = 128;
    const data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const [r, g, b] = paint((x + 0.5) / n, (y + 0.5) / n, hash(x, y, 131));
        const i = 4 * (y * n + x);
        data[i] = clamp(r); data[i + 1] = clamp(g); data[i + 2] = clamp(b); data[i + 3] = 255;
      }
    }
    const map = new Engine.DataTexture(data, n, n, Engine.RGBAFormat);
    map.name = name;
    map.colorSpace = Engine.SRGBColorSpace;
    map.wrapS = map.wrapT = wrap;
    map.minFilter = Engine.LinearMipmapLinearFilter;
    map.magFilter = Engine.LinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 4;
    map.needsUpdate = true;
    return map;
  }
  const materials = [];
  function toon(name, map, extra = {}) {
    const material = new Engine.MeshToonMaterial({ gradientMap: ramp, map, ...extra });
    material.name = name;
    materials.push(material);
    return material;
  }
  const plaster = toon('Chalky cream stucco', texture('Stucco grain', (u, v, r) => {
    const n = noise(u, v, 5, 6, 8), p = noise(u, v, 41, 38, 2);
    const z = 229 + 22 * n + 8 * p + 9 * (r - 0.5) - (r < 0.017 ? 20 : 0);
    return [z + 3, z + 1, z - 3];
  }));
  const masonry = toon('Dusty concrete and ceramic trim', texture('Sand and lime', (u, v, r) => {
    const n = noise(u, v, 7, 7, 36), p = noise(u, v, 31, 34, 22);
    const z = 215 + 23 * n + 14 * p + 13 * r - (r < 0.024 ? 19 : 0);
    return [z + 4, z + 2, z - 3];
  }));
  const wood = toon('Wear on painted timber', texture('Longitudinal paint wear', (u, v, r) => {
    const grain = noise(u, v, 69, 6, 7);
    const bare = noise(u, v, 17, 8, 11);
    const z = 226 + 24 * grain + 8 * r - (bare > 0.83 ? 21 : 0);
    return [z + 4, z, z - 3 - (bare > 0.83 ? 9 : 0)];
  }));
  const glass = toon('Dust-darkened classroom glass', texture('Faint courtyard reflections', (u, v, r) => {
    const edges = Math.min(1, 9 * Math.min(u, 1 - u, v, 1 - v));
    const streak = Math.max(0, 1 - Math.abs(v - 0.47 - 0.36 * u) * 4.1);
    const haze = noise(u, v, 6, 8, 46);
    const z = 166 + 21 * edges + 23 * v + 16 * streak + 23 * haze + 4 * r;
    return [z - 4, z, z + 5];
  }, Engine.ClampToEdgeWrapping));
  const fabric = toon('Faded linen behind the sash', texture('Soft linen grain', (u, v, r) => {
    const z = 222 + 22 * noise(u, v, 32, 5, 6) + 8 * r;
    return [z + 2, z, z - 3];
  }), { vertexColors: true });
  const iron = toon('Oxidized rainwater iron', texture('Flaked paint and rust', (u, v, r) => {
    const n = noise(u, v, 17, 29, 64);
    const rust = Math.max(0, Math.min(1, (n - 0.42) * 2.3));
    return [mix(239, 187, rust) + 10 * r, mix(239, 134, rust) + 9 * r, mix(230, 101, rust) + 7 * r];
  }));
  const wear = toon('Exposed plaster, cracks and moss', null, { vertexColors: true });

  function bevelBox(w, h, d, r) {
    const s = new Engine.Shape();
    const x = w / 2 - r, y = h / 2 - r;
    s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
    const geo = new Engine.ExtrudeGeometry(s, {
      depth: d - 2 * r, steps: 1, bevelEnabled: true,
      bevelSize: r, bevelThickness: r, bevelSegments: 1
    });
    return geo.translate(0, 0, r - d / 2);
  }

  const unit = new Engine.BoxGeometry(1, 1, 1);
  const batches = [];
  function batch(name, geometry, material) {
    const b = { name, geometry, material, parts: [] };
    batches.push(b);
    return b;
  }
  function part(b, x, y, z, w, h, d, color, rz = 0, ry = 0, west = null) {
    b.parts.push({ x, y, z, w, h, d, color, rz, ry, west });
  }
  function bar(b, x, y, z, length, thick, depth, color, west = null) {
    part(b, x, y, z, thick, length, depth, color, Math.PI / 2, 0, west);
  }

  const wall = batch('Continuous plaster shell and lintels', unit, plaster);
  const caps = batch('Beveled concrete eaves', bevelBox(7.196, 0.42, 2.37, 0.042), plaster);
  const piers = batch('Chamfered classroom piers', bevelBox(0.65, 4.73, 0.43, 0.033), plaster);
  const base = batch('Foundation, mortar and doorsteps', unit, masonry);
  const flags = batch('Worn flags along the foot of the wing', bevelBox(1.42, 0.09, 0.94, 0.023), masonry);
  const frames = batch('Sliding sashes, tracks and rebated rails', unit, wood);
  const panes = batch('Clerestory and classroom panes', unit, glass);
  const lockers = batch('Open shoe cubbies and shelf nosings', unit, wood);
  const shoes = batch('A few small shoes left in the cubbies', bevelBox(0.137, 0.086, 0.265, 0.029), wood);
  const fittings = batch('Sash hardware, class plates and drainpipe mounts', unit, iron);
  const collars = batch('Rainpipe socket collars', new Engine.CylinderGeometry(0.5, 0.5, 1, 8), iron);

  const fadeTints = [];
  const flagColors = [0xb6ad98, 0xc5bda7, 0xb5ad9a, 0xc4bba7, 0xafa795];
  const wallColors = [0xdfd0b3, 0xe3d4b9, 0xe5d5b9, 0xded1b5, 0xe2d1b2];
  const bays = [-14.4, -7.2, 0, 7.2, 14.4];
  for (let i = 0; i < bays.length; i++) {
    const x = bays[i];
    part(base, x, 0.08, 0, 7.2, 0.16, 3, 0x948a77);
    part(base, x, 0.187, 0.61, 7.2, 0.054, 1.48, 0xaba18d);
    part(wall, x, 2.744, -0.54, 7.2, 5.172, 1.92, wallColors[i]);
    part(wall, x, 4.812, 0.505, 7.2, 0.244, 0.39, 0xcdbd9d);
    part(wall, x, 4.972, 0.567, 7.2, 0.10, 0.46, 0xb8a88d);
    part(caps, x, 5.19, -0.315, 1, 1, 1, wallColors[(i + 2) % 5]);
    for (let j = 0; j < 5; j++) {
      part(flags, x - 2.88 + j * 1.44, 0.257, 0.868, 1, 1, 1, flagColors[(i * 2 + j) % 5]);
    }
  }
  const joints = [-17.66, -10.8, -3.6, 3.6, 10.8, 17.66];
  for (let j = 0; j < joints.length; j++) {
    const x = joints[j];
    part(piers, x, 2.667, 0.525, 1, 1, 1, wallColors[j % 5]);
    part(base, x, 0.397, 0.555, 0.665, 0.19, 0.396, 0xaca18c);
  }

  // The shallow reveals are filled with dark, closed windows, not openings in the boundary.
  const curtain = { pos: [], uv: [], index: [], north: [], west: [] };
  function drape(edge, top, bottom, width, side, tint, westTint, pulled) {
    const nu = 7, nv = 5;
    const start = curtain.pos.length / 3;
    const a = new Engine.Color(tint), b = new Engine.Color(westTint);
    for (let j = 0; j <= nv; j++) {
      const t = j / nv;
      const spread = pulled
        ? piecewise(t, 1, 0.29, 0.53)
        : piecewise(t, 1, 0.83, 1.11);
      for (let k = 0; k <= nu; k++) {
        const u = k / nu, span = side === 1 ? u : u - 1;
        const pleat = Math.cos(u * Math.PI * 6 + 0.48 * t);
        const x = edge + span * width * spread + side * 0.03 * Math.sin(Math.PI * t);
        const y = mix(top, bottom, t) + t ** 5 * (0.033 * pleat + 0.026);
        const z = 0.537 + 0.028 * pleat + 0.012 * Math.sin(Math.PI * t);
        curtain.pos.push(x, y, z);
        curtain.uv.push(u, 1 - t);
        const shade = 0.84 + 0.14 * pleat + 0.04 * (1 - t);
        curtain.north.push(a.r * shade, a.g * shade, a.b * shade);
        curtain.west.push(b.r * shade, b.g * shade, b.b * shade);
        if (j < nv && k < nu) {
          const m = start + j * (nu + 1) + k;
          curtain.index.push(m, m + nu + 1, m + 1, m + 1, m + nu + 1, m + nu + 2);
        }
      }
    }
  }
  function piecewise(t, a, b, c) {
    return t < 0.66 ? mix(a, b, t / 0.66) : mix(b, c, (t - 0.66) / 0.34);
  }

  const cuts = [-2.79, -1.42, -0.035, 1.42, 2.79];
  for (let i = 0; i < bays.length; i++) {
    const x = bays[i], door = i === 0 || i === 2 || i === 4;
    const low = door ? 0.395 : 1.94, top = 4.674, transom = 4.0;
    const glassLow = door ? 2.04 : low;
    const putty = i % 2 ? 0xa5a294 : 0xb0ab9d;
    const mint = i % 2 ? 0xa3ac9a : 0xacb2a2;
    part(frames, x, (low + top) * 0.5, 0.439, 5.64, top - low + 0.06, 0.047, 0x5d5850);

    if (!door) {
      part(wall, x, 1.066, 0.456, 5.7, 1.56, 0.148, 0xd6c5a7);
      part(base, x, 1.877, 0.552, 5.78, 0.104, 0.378, 0xbab19f);
      part(base, x, 0.437, 0.488, 5.65, 0.274, 0.12, 0x908c7d);
      for (let j = 0; j < 8; j++) {
        part(base, x + (j - 3.5) * 0.705, 0.438, 0.556, 0.683, 0.23, 0.037,
          flagColors[(i + j) % 5], (hash(i, j, 6) - 0.5) * 0.013);
      }
    } else {
      part(base, x, 0.35, 0.55, 5.71, 0.10, 0.49, 0xc1b7a2);
      bar(frames, x, 0.433, 0.625, 5.62, 0.039, 0.073, 0x797b70);
    }

    for (let j = 0; j < 4; j++) {
      const l = cuts[j], r = cuts[j + 1], mid = x + (l + r) / 2;
      const offset = (j % 2) * 0.011;
      const glazing = [0x61685f, 0x565e55, 0x576364, 0x666960][(i + j) % 4];
      part(panes, mid, (glassLow + transom) / 2, 0.479 + offset,
        r - l - 0.028, transom - glassLow + 0.01, 0.032, glazing);
      part(panes, mid, (transom + top) / 2, 0.479,
        r - l - 0.028, top - transom + 0.01, 0.032, j % 2 ? 0x686b61 : 0x5d665e);
      if (door) {
        part(frames, mid, (low + glassLow) / 2, 0.485 + offset, r - l - 0.018,
          glassLow - low + 0.01, 0.084, j % 2 ? 0xa9a598 : 0xbeb4a1, 0, 0, 0xaab2a5);
        part(frames, mid, (low + glassLow) / 2 - 0.028, 0.53 + offset,
          r - l - 0.24, glassLow - low - 0.26, 0.021,
          j % 2 ? 0xb9b2a3 : 0xc8bda9, 0, 0, j % 2 ? 0xb0b8a8 : 0xbec2b0);
      }
    }

    for (let j = 0; j < cuts.length; j++) {
      const outer = j === 0 || j === cuts.length - 1;
      const frontTrack = j % 2 === 0;
      part(frames, x + cuts[j], (low + top) / 2, frontTrack ? 0.577 : 0.554,
        outer ? 0.121 : 0.081, top - low + 0.10, outer ? 0.168 : 0.115, putty, 0, 0, mint);
    }
    bar(frames, x, top, 0.571, 5.69, 0.117, 0.154, putty, mint);
    bar(frames, x, transom, 0.561, 5.63, 0.110, 0.131, putty, mint);
    bar(frames, x, transom + 0.054, 0.624, 5.60, 0.021, 0.025, 0xc9c1b1, 0xbec6b5);
    bar(frames, x, low, 0.577, 5.66, 0.102, 0.171, putty, mint);
    if (door) {
      bar(frames, x, glassLow, 0.559, 5.64, 0.106, 0.140, putty, mint);
    }

    const pullY = door ? 1.47 : 2.30;
    part(fittings, x - 0.163, pullY, 0.558, 0.091, door ? 0.231 : 0.134, 0.021, 0x675f50);
    part(fittings, x - 0.182, pullY + 0.006, 0.580, 0.030, door ? 0.155 : 0.086, 0.030, 0xb0a28d);

    if (i !== 3) {
      drape(x + cuts[0] + 0.064, 3.943, glassLow + 0.035, 0.47 + 0.07 * (i % 3), 1,
        i === 0 ? 0xa07562 : 0xcbba94, 0xb5b19a, i !== 4);
    }
    drape(x + cuts[4] - 0.063, 3.942, glassLow + 0.038, 0.55 + 0.06 * (i % 2), -1,
      i % 2 ? 0xc2ad87 : 0xb58c78, i % 2 ? 0xbea586 : 0xa3aca0, i !== 1);

    if (i !== 0) {
      const px = x - 3.08, py = i === 4 ? 3.16 : 3.37;
      const tilt = [0, 0.054, -0.084, 0.026, -0.043][i];
      part(frames, px, py, 0.446, 0.40, 0.22, 0.050, 0x756b58, tilt);
      part(frames, px, py + 0.004, 0.478, 0.363, 0.182, 0.027,
        [0, 0xd2b777, 0x9daea0, 0xc39c89, 0xbfb28e][i], tilt, 0, 0xa1b5ad);
      for (let j = -1; j <= 1; j++) {
        const dx = j * 0.077;
        part(frames, px + dx, py + tilt * dx, 0.495, 0.023,
          j === 0 ? 0.072 : 0.048, 0.009, 0x756c54, tilt + j * 0.11);
      }
    }
  }

  function cubby(x, w, seed) {
    const y0 = 0.302, h = 1.36, d = 0.55, z = 0.962, front = z + d / 2;
    part(lockers, x, y0 + h / 2, z - d / 2 + 0.032, w, h, 0.066, 0x69523b);
    for (let row = 0; row < 4; row++) {
      const y = y0 + 0.047 + row * ((h - 0.094) / 3);
      const rim = row === 0 || row === 3;
      bar(lockers, x, y, z, w + (row === 3 ? 0.056 : 0), rim ? 0.094 : 0.066,
        d + (row === 3 ? 0.038 : 0), rim ? 0xb58e62 : 0x9e7753);
      bar(lockers, x, y + 0.012, front + 0.010, w, 0.029, 0.025, 0xcaa578);
    }
    for (let col = 0; col <= 5; col++) {
      const rim = col === 0 || col === 5;
      part(lockers, x + (col / 5 - 0.5) * (w - 0.082), y0 + h * 0.5, z,
        rim ? 0.081 : 0.052, h - 0.117, d - (rim ? 0.018 : 0.051),
        rim ? 0xaf855a : 0xa78158);
    }
    const tones = [0xb8945b, 0x869a8b, 0x92746d, 0xa0a2a0];
    for (let j = 0; j < 5; j++) {
      const col = (j * 2 + seed) % 5, row = (j + seed) % 3;
      const sx = x + (col - 2) * ((w - 0.082) / 5);
      const sy = y0 + 0.121 + row * ((h - 0.094) / 3);
      const angle = (hash(seed, j, 9) - 0.5) * 0.5;
      part(shoes, sx - 0.071, sy + 0.01, 1.056, 1, 1, 1, tones[(seed + j) % 4], 0, angle);
      if (j % 3 === 0) {
        part(shoes, sx + 0.077, sy + 0.01, 1.036, 1, 1, 1, tones[(seed + j) % 4], 0, angle - 0.22);
      }
    }
  }
  cubby(-8.14, 2.44, 1);
  cubby(-1.35, 2.50, 3);
  cubby(13.10, 2.40, 4);

  for (const x of [-10.79, 3.61, 17.67]) {
    const points = [
      [x + 0.006, 4.978, 0.773], [x, 4.860, 0.830],
      [x, 4.690, 0.849], [x, 3.82, 0.852], [x + 0.013, 1.78, 0.857],
      [x + 0.025, 0.64, 0.859], [x + 0.034, 0.455, 0.891],
      [x + 0.051, 0.398, 1.002]
    ].map(p => new Engine.Vector3(...p));
    const path = new Engine.CatmullRomCurve3(points);
    const pipe = new Engine.Mesh(new Engine.TubeGeometry(path, 20, 0.054, 7, false), iron);
    pipe.name = 'Bent rainwater downpipe';
    pipe.castShadow = pipe.receiveShadow = true;
    root.add(pipe);
    for (const [y, dx] of [[0.77, 0.023], [2.51, 0.009], [4.43, 0]]) {
      part(fittings, x + dx, y, 0.757, 0.183, 0.094, 0.057, 0x857260);
      part(collars, x + dx, y, 0.853, 0.132, 0.061, 0.132, 0xb58f70);
    }
  }

  // Actual layers of discoloration, with fine branches at the edges of the larger spalls.
  const patina = { pos: [], rgb: [] };
  function triangle(a, b, c, ca, cb = ca, cc = ca) {
    patina.pos.push(...a, ...b, ...c);
    patina.rgb.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  }
  function patch(x, y, depth, rx, ry, seed, inner, edge, horizontal = false) {
    const a = new Engine.Color(inner), b = new Engine.Color(edge);
    const toPoint = (s, t) => horizontal ? [s, depth, t] : [s, t, depth];
    const n = 9, points = [];
    for (let j = 0; j < n; j++) {
      const angle = 2 * Math.PI * j / n;
      const r = 0.68 + 0.43 * hash(j, seed, 15);
      points.push(toPoint(x + rx * r * Math.cos(angle), y + ry * r * Math.sin(angle)));
    }
    const center = toPoint(x - rx * 0.1, y + ry * 0.045);
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      if (horizontal) triangle(center, points[k], points[j], a, b, b);
      else triangle(center, points[j], points[k], a, b, b);
    }
  }
  function fissure(points, z, width, color) {
    const c = new Engine.Color(color);
    for (let j = 1; j < points.length; j++) {
      const [ax, ay] = points[j - 1], [bx, by] = points[j];
      const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1;
      const w = width * (1 - 0.81 * (j - 1) / (points.length - 1));
      const ox = -dy / l * w, oy = dx / l * w;
      const a = [ax + ox, ay + oy, z], b = [ax - ox, ay - oy, z];
      const q = [bx - ox * 0.66, by - oy * 0.66, z], p = [bx + ox * 0.66, by + oy * 0.66, z];
      triangle(a, b, q, c); triangle(a, q, p, c);
    }
  }

  const chips = [
    [-16.71, 5.084, 0.62, 0.092], [-13.04, 5.304, 0.43, 0.052],
    [-9.24, 5.091, 0.46, 0.095], [-6.58, 5.246, 0.78, 0.074],
    [-1.14, 5.322, 0.50, 0.034], [2.15, 5.093, 0.62, 0.085],
    [6.8, 5.105, 0.60, 0.080], [9.51, 5.307, 0.69, 0.045],
    [13.93, 5.084, 0.40, 0.077], [16.79, 5.258, 0.59, 0.067]
  ];
  for (let i = 0; i < chips.length; i++) {
    const [x, y, w, h] = chips[i];
    patch(x, y, 0.872, w, h, i + 5, 0xb9a486, 0xd2c0a0);
    patch(x - 0.11 * w, y - 0.17 * h, 0.874, 0.57 * w, 0.46 * h, i + 29, 0xa99579, 0xbda98b);
    const dir = i % 2 ? -1 : 1;
    const start = x + 0.46 * w * dir;
    fissure([[start, y], [start + 0.26 * dir, y + 0.026],
      [start + 0.36 * dir, y - 0.019], [start + 0.50 * dir, y + 0.010],
      [start + 0.67 * dir, y - 0.031]], 0.876, 0.012, 0x9f8f76);
  }
  for (let i = 0; i < joints.length; i++) {
    const x = joints[i], y = [1.61, 3.05, 1.22, 2.78, 1.90, 3.54][i];
    patch(x - 0.09, y + 0.14, 0.742, 0.159, 0.155, 37 + i, 0xbca78a, 0xd3c1a2);
    fissure([[x - 0.13, y + 0.24], [x - 0.17, y + 0.09], [x - 0.052, y - 0.01],
      [x - 0.067, y - 0.147], [x + 0.118, y - 0.26], [x + 0.18, y - 0.44]],
    0.745, 0.012, 0x99866b);
    fissure([[x - 0.053, y], [x + 0.05, y + 0.004], [x + 0.123, y - 0.07]],
      0.745, 0.007, 0xb09a7d);
    patch(x - 0.05, 0.54, 0.742, 0.19, 0.069, 74 + i, 0x969374, 0xc3b498);
  }
  for (let i = 0; i < 14; i++) {
    const x = -16.9 + i * 2.5 + 0.79 * hash(i, 3, 5);
    const z = 0.53 + 0.64 * hash(i, 2, 71);
    patch(x, z, 0.304, 0.15 + 0.27 * hash(i, 5, 91), 0.041 + 0.057 * hash(i, 4, 7),
      90 + i, i % 3 ? 0x81875f : 0x939774, 0xa2a385, true);
  }

  const dummy = new Engine.Object3D();
  const color = new Engine.Color();
  for (const b of batches) {
    if (!b.parts.length) continue;
    const mesh = new Engine.InstancedMesh(b.geometry, b.material, b.parts.length);
    mesh.name = b.name;
    mesh.castShadow = mesh.receiveShadow = true;
    b.parts.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.ry, p.rz);
      dummy.scale.set(p.w, p.h, p.d);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color.setHex(p.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    const tinted = b.parts.flatMap((p, i) => p.west === null ? [] : [[i, p.color, p.west]]);
    if (tinted.length) fadeTints.push({ mesh, tinted });
    root.add(mesh);
  }

  const clothGeo = new Engine.BufferGeometry();
  clothGeo.setAttribute('position', new Engine.Float32BufferAttribute(curtain.pos, 3));
  clothGeo.setAttribute('uv', new Engine.Float32BufferAttribute(curtain.uv, 2));
  clothGeo.setAttribute('color', new Engine.Float32BufferAttribute(curtain.north, 3));
  clothGeo.setIndex(curtain.index);
  clothGeo.computeVertexNormals();
  const cloth = new Engine.Mesh(clothGeo, fabric);
  cloth.name = 'Parted classroom curtains';
  cloth.receiveShadow = true;
  root.add(cloth);

  const patchGeo = new Engine.BufferGeometry();
  patchGeo.setAttribute('position', new Engine.Float32BufferAttribute(patina.pos, 3));
  patchGeo.setAttribute('color', new Engine.Float32BufferAttribute(patina.rgb, 3));
  patchGeo.computeVertexNormals();
  const patchMesh = new Engine.Mesh(patchGeo, wear);
  patchMesh.name = 'Plaster spalls and sheltered moss';
  patchMesh.receiveShadow = true;
  root.add(patchMesh);

  // The box lies within the continuous masonry, behind the recesses and the projecting apron.
  const proxy = new Engine.Mesh(new Engine.BoxGeometry(36, 5.33, 1.92), masonry);
  proxy.name = 'Solid courtyard boundary';
  proxy.position.set(0, 2.665, -0.54);
  proxy.visible = false;
  proxy.userData.collisionProxy = true;
  root.add(proxy);

  root.userData.motion = { type: 'static' };
  root.userData.tick = () => {};
  root.userData.variants = ['north', 'west'];
  root.userData.variant = 'north';
  root.userData.selectVariant = id => {
    if (id !== 'north' && id !== 'west') return false;
    if (id === root.userData.variant) return true;
    const west = id === 'west';
    for (const { mesh, tinted } of fadeTints) {
      for (const [i, n, w] of tinted) mesh.setColorAt(i, color.setHex(west ? w : n));
      mesh.instanceColor.needsUpdate = true;
    }
    const attr = clothGeo.getAttribute('color');
    attr.array.set(west ? curtain.west : curtain.north);
    attr.needsUpdate = true;
    root.userData.variant = id;
    return true;
  };

  let cameraOccluded = false;
  function setCameraOccluded(blocksPlayerView = false) {
    const fade = blocksPlayerView === true;
    if (fade === cameraOccluded) return;
    cameraOccluded = fade;
    for (const m of materials) {
      m.transparent = fade;
      m.depthWrite = !fade;
      m.opacity = fade ? 0.24 : 1;
      m.needsUpdate = true;
    }
  }
  root.userData.interactions = {
    blocksMovement: true,
    pickup: false,
    damageable: false,
    hazard: false,
    setCameraOccluded
  };
  root.userData.setCameraOccluded = setCameraOccluded;
  return root;
}
// ===== END ASSET =====