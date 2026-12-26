import * as Engine from 'crayon/engine';
// ===== ASSET id=recess-bell-podium label="Recess Bell Podium" role=goal =====
export function makeRecessBellPodium() {
  const root = new Engine.Group();
  root.name = 'Recess Bell Podium';
  root.userData.assetId = 'recess-bell-podium';
  root.userData.collider = 'solid';
  root.userData.indestructible = true;

  const TAU = Math.PI * 2;
  const clamp = Engine.MathUtils.clamp;
  const mix = Engine.MathUtils.lerp;
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  function hash(x, y) {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }
  function noise(x, y, px = 0, py = 0) {
    const i = Math.floor(x), j = Math.floor(y);
    let a = i, b = i + 1, c = j, d = j + 1;
    if (px) { a = ((a % px) + px) % px; b = (a + 1) % px; }
    if (py) { c = ((c % py) + py) % py; d = (c + 1) % py; }
    const f = x - i, g = y - j;
    const s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g);
    return mix(mix(hash(a, c), hash(b, c), s), mix(hash(a, d), hash(b, d), s), t);
  }
  function map(w, h, paint, repeatS = false, repeatT = false) {
    const rgba = new Uint8Array(w * h * 4);
    const rgb = [0, 0, 0];
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i += 4) {
        paint(rgb, x, y);
        rgba[i] = clamp(rgb[0], 0, 255);
        rgba[i + 1] = clamp(rgb[1], 0, 255);
        rgba[i + 2] = clamp(rgb[2], 0, 255);
        rgba[i + 3] = 255;
      }
    }
    const tex = new Engine.DataTexture(rgba, w, h, Engine.RGBAFormat);
    tex.colorSpace = Engine.SRGBColorSpace;
    tex.wrapS = repeatS ? Engine.RepeatWrapping : Engine.ClampToEdgeWrapping;
    tex.wrapT = repeatT ? Engine.RepeatWrapping : Engine.ClampToEdgeWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = Engine.LinearMipmapLinearFilter;
    tex.magFilter = Engine.LinearFilter;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  const gradientMap = new Engine.DataTexture(
    new Uint8Array([104, 151, 201, 249]), 4, 1, Engine.RedFormat
  );
  gradientMap.minFilter = gradientMap.magFilter = Engine.NearestFilter;
  gradientMap.needsUpdate = true;

  const bands = [[2, 157], [162, 317], [322, 413], [418, 509]];
  const fissures = [
    [
      [[.695, 1.02], [.680, .951], [.687, .903], [.656, .846], [.663, .803]],
      [[.687, .903], [.724, .872], [.732, .822]],
      [[.074, .986], [.103, .915], [.098, .852], [.137, .79]],
      [[.89, .06], [.862, .125], [.873, .181]]
    ],
    [
      [[.657, 1.02], [.641, .932], [.658, .862], [.630, .808], [.618, .726], [.585, .671]],
      [[.630, .808], [.675, .787], [.700, .728]],
      [[-.01, .63], [.038, .617], [.071, .655], [.115, .642], [.153, .680]],
      [[.83, -.02], [.812, .084], [.769, .133], [.759, .201]],
      [[.812, .084], [.852, .118], [.87, .173]]
    ],
    [
      [[.616, 1.02], [.621, .82], [.612, .66], [.615, .46], [.604, .31]],
      [[.745, .97], [.736, .78], [.730, .50]]
    ],
    [
      [[.626, 1.02], [.627, .88], [.617, .74], [.621, .59], [.613, .41], [.614, .26]],
      [[.78, .8], [.789, .63], [.787, .40]],
      [[.336, .99], [.330, .76], [.337, .64]]
    ]
  ];
  function fissureDistance(lines, u, v) {
    let best = .00032;
    for (const line of lines) {
      for (let i = 1; i < line.length; i++) {
        const [ax, ay] = line[i - 1], [bx, by] = line[i];
        if (u < Math.min(ax, bx) - .02 || u > Math.max(ax, bx) + .02) continue;
        const dx = bx - ax, dy = by - ay;
        const t = clamp(((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy), 0, 1);
        const ex = u - ax - dx * t, ey = v - ay - dy * t;
        best = Math.min(best, ex * ex + ey * ey);
      }
    }
    return Math.sqrt(best);
  }
  const stoneMap = map(512, 512, (rgb, x, y) => {
    const band = y < 160 ? 0 : y < 320 ? 1 : y < 416 ? 2 : 3;
    const [low, high] = bands[band];
    const u = x / 511, v = clamp((y - low) / (high - low), 0, 1);
    const seed = 16 * band;
    const broad = noise(u * 9 + seed, v * 7 + 15);
    const mottled = noise(u * 34 + seed, v * 25 + 26);
    const grit = noise(u * 193 + 31, v * 131 + seed);
    const pin = hash(x + 100, y + 7);
    const side = band > 1, upper = band === 1 || band === 3;
    const pits = smooth(.90, 1, pin) * smooth(.49, .88, grit);
    const shade = (broad - .5) * 21 + (mottled - .5) * 17 + (grit - .5) * 17 + (pin - .5) * 8 - pits * 33;
    const damp = side ? (1 - v) * 10 : 0;
    let r = (side ? 188 : 203) + (upper ? 6 : 0) + shade - damp;
    let g = (side ? 181 : 196) + (upper ? 4 : 0) + shade - damp;
    let b = (side ? 165 : 179) + (upper ? 3 : 0) + shade - damp;

    let moss;
    if (band === 0) {
      const seam = 1 - smooth(.025, .102, Math.abs(v - .78 - .021 * Math.sin(u * 22)));
      moss = seam * (.24 + .53 * noise(u * 7 + 16, 3)) + .29 * mottled + .25 * grit;
    } else if (band === 1) {
      const post = (cx) => Math.hypot((u - cx) * 1.15, (v - .468) * .70);
      const d = Math.min(post(.148), post(.852));
      const bleed = (1 - smooth(.015, .115, d)) * (.41 + .58 * mottled);
      r = mix(r, 148 + grit * 19, bleed * .75);
      g = mix(g, 102 + grit * 21, bleed * .80);
      b = mix(b, 66 + grit * 22, bleed * .77);
      const margins = 1 - smooth(.018, .16, Math.min(u, 1 - u, v, 1 - v));
      moss = margins * (.16 + .55 * broad) + .26 * mottled + .22 * grit +
        .25 * (1 - smooth(.02, .098, d));
    } else {
      const leach = noise(u * 47, v * 1.65 + seed);
      r -= 12 * leach;
      g -= 11 * leach;
      b -= 7 * leach;
      moss = (1 - smooth(.025, .51, v)) * (.21 + .41 * broad) + .24 * mottled + .22 * grit;
    }
    const green = smooth(.65, .87, moss) * .91;
    r = mix(r, 89 + grit * 52, green);
    g = mix(g, 105 + grit * 49, green);
    b = mix(b, 61 + grit * 39, green);

    const jitterU = u + (grit - .5) * .0017;
    const d = fissureDistance(fissures[band], jitterU, v);
    if (d < .011) {
      const lip = 1 - smooth(.001, .005, fissureDistance(fissures[band], jitterU + .0028, v - .003));
      const cut = (1 - smooth(.0008, .0036, d)) * (.44 + .29 * mottled);
      r = mix(r + 18 * lip, 80 + grit * 18, cut);
      g = mix(g + 17 * lip, 72 + grit * 18, cut);
      b = mix(b + 14 * lip, 56 + grit * 17, cut);
    }
    rgb[0] = r; rgb[1] = g; rgb[2] = b;
  });

  const ironMap = map(512, 128, (rgb, x, y) => {
    const u = x / 511, v = y / 128;
    const flake = noise(u * 42 + 17, v * 7, 0, 7);
    const oxide = noise(u * 94 + 30, v * 16, 0, 16);
    const powder = noise(u * 233, v * 41, 0, 41);
    const foot = 1 - smooth(0, .055, Math.min(u, 1 - u));
    const rust = smooth(.33, .72, .68 * flake + .32 * oxide + .26 * foot);
    const remnant = smooth(.51, .78, oxide) * (1 - rust);
    const wash = 15 * Math.cos(TAU * (v - .62)) + (powder - .5) * 36;
    const scale = smooth(.78, 1, powder * .62 + oxide * .38);
    rgb[0] = mix(141 - remnant * 23, 145, rust) + wash - 32 * scale;
    rgb[1] = mix(137 + remnant * 3, 85, rust) + wash - 28 * scale;
    rgb[2] = mix(123 + remnant * 7, 57, rust) + wash - 23 * scale;
  }, false, true);

  const brassMap = map(256, 256, (rgb, x, y) => {
    const u = x / 256, v = y / 255;
    const tarnish = noise(u * 11, v * 7 + 6, 11);
    const pores = noise(u * 83, v * 112 + 7, 83);
    const patina = smooth(.56, .87, tarnish * .66 + pores * .34) *
      (.70 + .29 * Math.cos(v * 12));
    const turned = Math.sin(v * 274) * (1.1 + noise(u * 18, 8, 18) * 1.8);
    const glint = Math.pow(.5 + .5 * Math.cos(TAU * (u - .90)), 7) * 27;
    const variation = (tarnish - .5) * 26 + (pores - .5) * 25 + turned;
    rgb[0] = mix(178 + glint + variation, 104, patina * .68);
    rgb[1] = mix(139 + glint + variation, 101, patina * .50);
    rgb[2] = mix(74 + glint * .72 + variation, 65, patina * .40);
  }, true);

  const toon = (name, params) => {
    const m = new Engine.MeshToonMaterial({ gradientMap, ...params });
    m.name = name;
    return m;
  };
  const stone = toon('Chalky aggregate and moss', { map: stoneMap, vertexColors: true });
  const iron = toon('Sun-faded paint and iron oxide', { map: ironMap });
  const brass = toon('Cast brass, turned rim', { map: brassMap, vertexColors: true });
  const hardware = toon('Weathered forged hardware', { color: 0x71523a });
  const hemp = toon('Dry twisted hemp', { color: 0xab9069 });
  const mossMat = toon('Low moss at the joints', {});
  function mesh(parent, name, geometry, material) {
    const m = new Engine.Mesh(geometry, material);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  // Two chipped pours, with a wide tread on the south (+Z) side.
  function slab(name, width, depth, cz, y0, height, band, seed) {
    const plan = [
      [-.91, -1], [.77, -.99], [.956, -.91], [1, -.63], [.99, .60],
      [.93, .88], [.79, .988], [.31, 1], [.21, .979], [.15, .997],
      [-.67, .982], [-.915, .91], [-.997, .72], [-1, -.67]
    ];
    const rings = [
      [.964, 0], [1, .21], [.994, .75], [.947, 1]
    ].map(([s, yy], k) => plan.map(([x, z], i) => [
      x * s * width / 2,
      y0 + height * yy + (k ? (hash(i + seed, k + seed) - .5) * .012 : 0),
      cz + z * s * depth / 2
    ]));
    const perimeter = [0];
    for (let i = 0; i < plan.length; i++) {
      const a = rings[1][i], b = rings[1][(i + 1) % plan.length];
      perimeter.push(perimeter[i] + Math.hypot(a[0] - b[0], a[2] - b[2]));
    }
    const total = perimeter[plan.length];
    const pos = [], uv = [], color = [];
    function vert(p, u, v, layer, value) {
      const [start, end] = bands[layer];
      pos.push(...p);
      uv.push((.5 + clamp(u, 0, 1) * 511) / 512, (.5 + mix(start, end, clamp(v, 0, 1))) / 512);
      color.push(value, value, value * .98);
    }
    const top = (p, shade) => vert(p, p[0] / width + .5, (p[2] - cz) / depth + .5, band, shade);
    const mid = [0, y0 + height, cz];
    for (let i = 0; i < plan.length; i++) {
      const j = (i + 1) % plan.length;
      const facet = .955 + .083 * hash(seed, i);
      top(mid, 1.02); top(rings[3][j], 1); top(rings[3][i], 1);
      vert([0, y0, cz], .5, 0, band + 2, .64);
      vert(rings[0][i], perimeter[i] / total, 0, band + 2, .64);
      vert(rings[0][j], perimeter[i + 1] / total, 0, band + 2, .64);
      for (let k = 0; k < 3; k++) {
        const lo = rings[k], hi = rings[k + 1];
        const face = (p, t, row) => {
          if (k === 2) {
            top(p, facet * (row === 3 ? 1.05 : .94));
          } else {
            vert(p, perimeter[t] / total, (p[1] - y0) / (height * .75),
              band + 2, facet * [.71, .86, .96][row]);
          }
        };
        face(lo[i], i, k); face(hi[i], i, k + 1); face(lo[j], i + 1, k);
        face(hi[i], i, k + 1); face(hi[j], i + 1, k + 1); face(lo[j], i + 1, k);
      }
    }
    const g = new Engine.BufferGeometry();
    g.setAttribute('position', new Engine.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new Engine.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new Engine.Float32BufferAttribute(color, 3));
    g.computeVertexNormals();
    return mesh(root, name, g, stone);
  }
  slab('Spalled foundation step', 1.73, 1.21, .020, 0, .164, 0, 6);
  slab('Inset concrete plinth', 1.59, .94, -.09, .156, .164, 1, 13);

  const mossPatches = [
    [-.55, .164, .400, .110, .028], [-.40, .164, .394, .087, .018],
    [.29, .164, .391, .115, .022], [.54, .164, .376, .09, .027],
    [-.72, .164, .211, .026, .060], [.54, .320, -.167, .060, .033],
    [-.58, .320, -.081, .058, .027], [-.30, .320, -.493, .095, .022]
  ];
  const moss = new Engine.InstancedMesh(new Engine.IcosahedronGeometry(1, 0), mossMat, mossPatches.length * 5);
  moss.name = 'Moss caught in the step seam';
  moss.receiveShadow = true;
  const dummy = new Engine.Object3D();
  const leaf = new Engine.Color();
  for (let n = 0; n < moss.count; n++) {
    const [x, y, z, sx, sz] = mossPatches[Math.floor(n / 5)];
    const r = hash(n, 35), t = hash(n, 91);
    dummy.position.set(x + (r - .5) * sx, y + .0003, z + (t - .5) * sz);
    dummy.rotation.set(0, n * 1.83, 0);
    dummy.scale.set(.012 + .016 * t, .004 + .008 * r, .009 + .013 * r);
    dummy.updateMatrix();
    moss.setMatrixAt(n, dummy.matrix);
    leaf.setHex(r < .38 ? 0x687747 : r < .73 ? 0x819057 : 0x9ca46a);
    moss.setColorAt(n, leaf);
  }
  moss.instanceMatrix.needsUpdate = true;
  moss.instanceColor.needsUpdate = true;
  root.add(moss);

  const zFrame = -.12, halfSpan = .56, pipeRadius = .046;
  const spring = 2.70 - halfSpan - pipeRadius;
  const pipeStart = .332;
  const leg = spring - pipeStart, crown = Math.PI * halfSpan;
  class Arch extends Engine.Curve {
    getPoint(t, out = new Engine.Vector3()) {
      const s = t * (2 * leg + crown);
      if (s < leg) return out.set(-halfSpan, pipeStart + s, zFrame);
      if (s > leg + crown) return out.set(halfSpan, spring - (s - leg - crown), zFrame);
      const a = (s - leg) / halfSpan;
      return out.set(-halfSpan * Math.cos(a), spring + halfSpan * Math.sin(a), zFrame);
    }
    getPointAt(t, out) { return this.getPoint(t, out); }
    getTangentAt(t, out = new Engine.Vector3()) {
      const s = t * (2 * leg + crown);
      if (s < leg) return out.set(0, 1, 0);
      if (s > leg + crown) return out.set(0, -1, 0);
      const a = (s - leg) / halfSpan;
      return out.set(Math.sin(a), Math.cos(a), 0);
    }
  }
  mesh(root, 'Bent schoolyard iron hoop', new Engine.TubeGeometry(new Arch(), 104, pipeRadius, 16, false), iron);

  const shoe = new Engine.LatheGeometry([
    [0, 0], [.075, 0], [.084, .009], [.083, .020], [.071, .025],
    [.061, .027], [.057, .068], [.050, .076], [.041, .074], [.041, .013]
  ].map(([r, y]) => new Engine.Vector2(r, y)), 20);
  for (const sign of [-1, 1]) {
    const foot = mesh(root, 'Rust-swollen socket', shoe, hardware);
    foot.position.set(sign * halfSpan, .314, zFrame);
  }
  const studs = new Engine.InstancedMesh(new Engine.CylinderGeometry(.011, .013, .011, 6), hardware, 6);
  studs.name = 'Flush socket studs';
  for (let i = 0; i < 6; i++) {
    const a = TAU * (i % 3) / 3 + .4;
    dummy.position.set((i < 3 ? -halfSpan : halfSpan) + .069 * Math.cos(a), .340, zFrame + .069 * Math.sin(a));
    dummy.rotation.set(0, a, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    studs.setMatrixAt(i, dummy.matrix);
  }
  studs.instanceMatrix.needsUpdate = true;
  root.add(studs);

  const eye = mesh(root, 'Welded crown eye', new Engine.TorusGeometry(.038, .013, 8, 20), hardware);
  eye.position.set(0, 2.568, zFrame);

  const pivot = new Engine.Group();
  pivot.name = 'bellPivot';
  pivot.position.set(0, 2.535, zFrame);
  root.add(pivot);
  const upperLink = mesh(pivot, 'Crosswise suspension link', new Engine.TorusGeometry(.052, .011, 8, 20), hardware);
  upperLink.position.y = -.039;
  upperLink.rotation.y = Math.PI / 2;
  upperLink.scale.y = 1.15;
  const lowerLink = mesh(pivot, 'Link to bell crown', new Engine.TorusGeometry(.037, .011, 8, 18), hardware);
  lowerLink.position.y = -.132;
  lowerLink.rotation.y = -.20;
  lowerLink.scale.y = 1.27;

  // One continuous revolved casting: dark inner cup, rolled lip, skirt and crown.
  const profile = [
    [0, .584, .32], [.051, .584, .34], [.101, .559, .37], [.137, .509, .40],
    [.155, .451, .43], [.174, .380, .46], [.190, .305, .50], [.209, .231, .54],
    [.232, .164, .57], [.263, .104, .61], [.293, .061, .65], [.323, .029, .71],
    [.332, .012, .75], [.342, .002, .84], [.353, 0, .90], [.365, .007, 1.02],
    [.373, .020, 1.07], [.373, .036, .99], [.367, .050, 1.08], [.355, .057, 1.11],
    [.349, .062, .87], [.344, .075, .90], [.338, .086, 1.04], [.326, .102, 1],
    [.308, .124, 1], [.286, .157, .99], [.264, .200, .98], [.248, .241, .96],
    [.233, .292, .95], [.222, .344, .95], [.212, .402, .96], [.205, .451, .97],
    [.201, .473, .91], [.204, .482, 1.06], [.204, .493, 1.09], [.197, .502, .91],
    [.191, .520, .99], [.185, .549, 1], [.174, .572, 1.02], [.154, .598, 1.04],
    [.130, .619, 1.05], [.101, .635, 1.06], [.073, .646, 1.06], [.050, .651, 1],
    [.045, .663, .94], [.052, .671, 1.02], [.060, .683, 1.07], [.058, .699, 1.04],
    [.046, .716, 1.04], [.027, .727, 1.07], [0, .730, 1.07]
  ];
  const slices = 46;
  const bellGeo = new Engine.LatheGeometry(profile.map(([r, y]) => new Engine.Vector2(r, y)), slices);
  const bp = bellGeo.getAttribute('position'), bt = bellGeo.getAttribute('uv');
  const bellColor = [];
  for (let i = 0; i <= slices; i++) {
    const a = TAU * i / slices;
    for (let j = 0; j < profile.length; j++) {
      const k = i * profile.length + j;
      const [, h, value] = profile[j];
      const cast = 1 + .006 * Math.cos(3 * a + h * 5) + .0035 * Math.sin(7 * a - h * 8);
      bp.setXYZ(k, bp.getX(k) * cast, h, bp.getZ(k) * cast);
      bt.setY(k, h / .730);
      bellColor.push(value, value * (j < 13 ? .91 : .99), value * (j < 13 ? .78 : .96));
    }
  }
  bellGeo.setAttribute('color', new Engine.Float32BufferAttribute(bellColor, 3));
  // Keep the lathe's seamless normals; the cast variation is slight.
  const mouthY = -.915;
  const bell = mesh(pivot, 'Hollow brass handbell', bellGeo, brass);
  bell.position.y = mouthY;

  const clapper = new Engine.Group();
  clapper.name = 'clapperPivot';
  clapper.position.y = mouthY + .565;
  pivot.add(clapper);
  const stem = mesh(clapper, 'Clapper stem', new Engine.CylinderGeometry(.013, .020, .505, 10), hardware);
  stem.position.y = -.271;
  const hammer = mesh(clapper, 'Clapper hammer', new Engine.SphereGeometry(.051, 14, 10), hardware);
  hammer.position.y = -.537;
  hammer.scale.y = 1.32;

  const pullCord = new Engine.Group();
  pullCord.name = 'pullCord';
  pullCord.position.y = -.588;
  clapper.add(pullCord);
  class Strand extends Engine.Curve {
    constructor(phase, radius) { super(); this.phase = phase; this.radius = radius; }
    getPoint(t, out = new Engine.Vector3()) {
      const a = this.phase + t * TAU * 7.5;
      const r = this.radius * (1 - .28 * t);
      return out.set(.025 * Math.sin(t * 4.25) + r * Math.cos(a),
        -.341 * t, .014 * Math.sin(t * 3.4) + r * Math.sin(a));
    }
  }
  mesh(pullCord, 'Cord core', new Engine.TubeGeometry(new Strand(0, 0), 22, .009, 6, false), hemp);
  for (let i = 0; i < 3; i++) {
    mesh(pullCord, 'Twisted hemp strand', new Engine.TubeGeometry(new Strand(TAU * i / 3, .008), 64, .0047, 5, false), hemp);
  }
  const knot = mesh(pullCord, 'Stopper knot', new Engine.SphereGeometry(.016, 9, 7), hemp);
  knot.position.copy(new Strand(0, 0).getPoint(.93));
  knot.scale.set(.88, 1.22, .93);
  const end = new Strand(0, 0).getPoint(1);
  for (let i = 0; i < 4; i++) {
    const a = i * TAU / 4 + .4, x = Math.sin(a), z = Math.cos(a);
    const path = new Engine.CatmullRomCurve3([
      end.clone().add(new Engine.Vector3(.005 * x, .005, .005 * z)),
      end.clone().add(new Engine.Vector3(.011 * x, -.017, .011 * z)),
      end.clone().add(new Engine.Vector3(.018 * x, -.034 - .005 * (i % 2), .017 * z))
    ]);
    mesh(pullCord, 'Frayed fibre', new Engine.TubeGeometry(path, 6, .0029, 4, false), hemp);
  }

  const collider = new Engine.Mesh(
    new Engine.BoxGeometry(1.36, .308, .74),
    new Engine.MeshBasicMaterial()
  );
  collider.name = 'Plinth collision proxy';
  collider.position.set(0, .154, -.09);
  collider.visible = false;
  collider.userData.collisionProxy = true;
  root.add(collider);

  const finishes = {
    default: [[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]],
    sunBleached: [[1.13, 1.10, 1.04], [1.15, 1.11, 1.06], [1.12, 1.05, .94], [1.04, .99, .76]],
    rainStained: [[.74, .82, .77], [.78, .80, .77], [.76, .85, .75], [.79, .96, .73]]
  };
  root.userData.variants = Object.keys(finishes);
  root.userData.setVariant = (name) => {
    if (!Object.prototype.hasOwnProperty.call(finishes, name)) return false;
    [stone, iron, brass, mossMat].forEach((m, i) => m.color.setRGB(...finishes[name][i]));
    root.userData.variant = name;
    return true;
  };
  root.userData.setVariant('default');

  let angle = 0, velocity = 0;
  const tick = (dt) => {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const h = Math.min(dt, 12);
    const damping = 1.02, frequency = 4.65;
    const b = (velocity + damping * angle) / frequency;
    const c = Math.cos(frequency * h), s = Math.sin(frequency * h), decay = Math.exp(-damping * h);
    const wave = angle * c + b * s;
    velocity = decay * (frequency * (b * c - angle * s) - damping * wave);
    angle = decay * wave;
    if (Math.abs(angle) + Math.abs(velocity) < .001) angle = velocity = 0;
    pivot.rotation.set(angle, 0, .055 * angle);
    clapper.rotation.set(clamp(-.61 * angle + .043 * velocity, -.32, .32), 0, -.09 * angle);
    pullCord.rotation.set(clamp(-.42 * angle - .062 * velocity, -.36, .36), 0, .045 * velocity);
  };
  root.userData.tick = tick;
  root.userData.motion = { pivot, clapper, pullCord, tick };

  let audio, pending = 0, resuming = false;
  function strikeSound(level) {
    // A host mixer can handle the cue itself and set event.handled to suppress the fallback.
    const event = { type: 'bellring', cue: 'recess-bell', strength: level, source: bell, handled: false };
    root.dispatchEvent(event);
    if (event.handled || typeof window === 'undefined') return;

    function play(strength) {
      const partials = [
        [445, .141, 1.65], [886, .125, 1.36], [897, .044, 1.12], [1074, .093, .86],
        [1349, .075, .66], [1802, .054, .43], [2513, .038, .25], [3389, .025, .12]
      ];
      const start = audio.currentTime + .008;
      for (const [hz, gain, tail] of partials) {
        const osc = audio.createOscillator();
        const env = audio.createGain();
        osc.frequency.value = hz;
        env.gain.setValueAtTime(.0001, start);
        env.gain.exponentialRampToValueAtTime(gain * strength, start + .004);
        env.gain.exponentialRampToValueAtTime(.0001, start + tail);
        osc.connect(env);
        env.connect(audio.destination);
        osc.onended = () => { osc.disconnect(); env.disconnect(); };
        osc.start(start);
        osc.stop(start + tail + .02);
      }
    }

    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      if (!audio || audio.state === 'closed') audio = new Audio();
      if (audio.state === 'running') {
        pending = 0;
        play(level);
      } else {
        pending = level;
        if (resuming) return;
        resuming = true;
        audio.resume().then(() => {
          resuming = false;
          const strength = pending;
          pending = 0;
          if (strength > 0 && audio.state === 'running') play(strength);
        }).catch(() => { resuming = false; pending = 0; });
      }
    } catch {
      resuming = false;
      pending = 0;
    }
  }
  const ring = (strength = 1) => {
    const level = Number.isFinite(strength) ? clamp(strength, .15, 1.40) : 1;
    const sign = angle > .10 ? -1 : 1;
    velocity = sign * Math.min(3.05, 2.47 * level + .19 * Math.abs(velocity));
    strikeSound(level);
  };
  // Invoke boundaryTighten once for each new chalk-ring contraction.
  root.userData.interactions = { ring, boundaryTighten: ring };

  return root;
}
// ===== END ASSET =====