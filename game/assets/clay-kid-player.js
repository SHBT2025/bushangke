import * as Engine from 'crayon/engine';
// ===== ASSET id=clay-kid-player label="Player Clay Kid" role=player =====
export function makeClayKidPlayer() {
  const root = new Engine.Group();
  root.name = 'Player Clay Kid';
  root.userData.assetId = 'clay-kid-player';
  root.userData.collider = 'solid';

  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const sq = x => x * x;
  const bell = x => Math.exp(-x * x);
  const C = hex => new Engine.Color(hex);
  const V = (x = 0, y = 0, z = 0) => new Engine.Vector3(x, y, z);

  const ramp = new Engine.DataTexture(
    new Uint8Array([106, 155, 207, 255]), 4, 1, Engine.RedFormat
  );
  ramp.minFilter = ramp.magFilter = Engine.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;

  // A fine clay tooth with a few rubbed impressions, in relief rather than ink.
  const n = 128;
  const relief = new Uint8Array(n * n);
  const prints = [
    [.23, .28, .15, .105, .24],
    [.76, .63, .13, .19, -.71],
    [.37, .88, .18, .09, .95]
  ];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const u = i / n, v = j / n;
      let h = 127 + 5 * Math.sin(TAU * (11 * u + 7 * v))
        + 3 * Math.cos(TAU * (37 * u - 19 * v));
      for (const [cx, cy, rx, ry, a] of prints) {
        let x = u - cx, y = v - cy;
        x -= Math.round(x);
        y -= Math.round(y);
        const p = (x * Math.cos(a) - y * Math.sin(a)) / rx;
        const q = (x * Math.sin(a) + y * Math.cos(a)) / ry;
        const r = Math.hypot(p + .43, q + .29);
        h += 13 * Math.sin(41 * r + .8 * q) * Math.exp(-3.5 * (p * p + q * q));
      }
      relief[j * n + i] = clamp(Math.round(h), 0, 255);
    }
  }
  const bump = new Engine.DataTexture(relief, n, n, Engine.RedFormat);
  bump.wrapS = bump.wrapT = Engine.RepeatWrapping;
  bump.minFilter = Engine.LinearMipmapLinearFilter;
  bump.magFilter = Engine.LinearFilter;
  bump.generateMipmaps = true;
  bump.needsUpdate = true;

  function clay(name, bumpScale) {
    return new Engine.MeshToonMaterial({
      name, color: 0xffffff, vertexColors: true, gradientMap: ramp,
      ...(bumpScale ? { bumpMap: bump, bumpScale } : {})
    });
  }
  const skin = clay('Fired coral clay', .0037);
  const ochre = clay('Matte sunflower clay', .0032);
  const blue = clay('Faded playground blue clay', .0035);
  const umber = clay('Brown slip', .0022);
  const ivory = clay('Ivory clay', 0);
  const proxyMaterial = new Engine.MeshBasicMaterial({ visible: false });

  const terracotta = C(0xd9795d);
  const sunClay = C(0xe7b84f);
  const blueClay = C(0x5088ab);
  const cocoa = C(0x49332c);
  function rubbed(hex, u, v, gain = 1) {
    const a = Math.sin(TAU * (3 * u + 1.3 * v));
    const b = Math.cos(TAU * (7 * u - 2.1 * v));
    const c = Math.sin(TAU * (13 * u + 3.9 * v)) * Math.cos(TAU * (4 * u - 8 * v));
    return hex.clone().multiplyScalar(gain * (1 + .037 * a + .024 * b + .018 * c));
  }

  // Batch only within a rigid part: an elbow or a removed limb stays independent.
  const batches = new Map();
  function queue(node, material, geometry) {
    if (!batches.has(node)) batches.set(node, new Map());
    const byMaterial = batches.get(node);
    if (!byMaterial.has(material)) byMaterial.set(material, []);
    byMaterial.get(material).push(geometry);
  }
  function flush() {
    for (const [node, byMaterial] of batches) {
      for (const [material, list] of byMaterial) {
        let vertices = 0, indices = 0;
        for (const g of list) {
          const count = g.attributes.position.count;
          vertices += count;
          indices += g.index ? g.index.count : count;
        }
        const attrs = {
          position: new Float32Array(3 * vertices),
          normal: new Float32Array(3 * vertices),
          color: new Float32Array(3 * vertices),
          uv: new Float32Array(2 * vertices)
        };
        const idx = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
        let p = 0, k = 0;
        for (const g of list) {
          for (const key of Object.keys(attrs)) {
            attrs[key].set(g.attributes[key].array, p * g.attributes[key].itemSize);
          }
          const count = g.index ? g.index.count : g.attributes.position.count;
          for (let i = 0; i < count; i++) idx[k++] = p + (g.index ? g.index.array[i] : i);
          p += g.attributes.position.count;
          g.dispose();
        }
        const geo = new Engine.BufferGeometry();
        for (const [key, array] of Object.entries(attrs)) {
          geo.setAttribute(key, new Engine.BufferAttribute(array, key === 'uv' ? 2 : 3));
        }
        geo.setIndex(new Engine.BufferAttribute(idx, 1));
        geo.computeBoundingSphere();
        const mesh = new Engine.Mesh(geo, material);
        mesh.name = `${node.name} / ${material.name}`;
        mesh.castShadow = mesh.receiveShadow = true;
        node.add(mesh);
      }
    }
    batches.clear();
  }

  function grid(w, h, sample, wrap = false, flip = false) {
    const p = [], uv = [], colors = [], index = [];
    for (let j = 0; j <= h; j++) {
      for (let i = 0; i <= w; i++) {
        const u = i / w, v = j / h;
        const q = sample(u, v);
        p.push(q[0], q[1], q[2]);
        colors.push(q[3].r, q[3].g, q[3].b);
        uv.push(u, v);
        if (i < w && j < h) {
          const a = j * (w + 1) + i, b = a + 1, c = a + w + 1, d = c + 1;
          if (flip) index.push(a, c, b, b, c, d);
          else index.push(a, b, c, b, d, c);
        }
      }
    }
    const g = new Engine.BufferGeometry();
    g.setIndex(index);
    g.setAttribute('position', new Engine.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new Engine.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new Engine.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    if (wrap) {
      const normals = g.attributes.normal;
      for (let j = 0; j <= h; j++) {
        const a = j * (w + 1), b = a + w;
        const normal = V(normals.getX(a) + normals.getX(b),
          normals.getY(a) + normals.getY(b), normals.getZ(a) + normals.getZ(b)).normalize();
        normals.setXYZ(a, normal.x, normal.y, normal.z);
        normals.setXYZ(b, normal.x, normal.y, normal.z);
      }
    }
    return g;
  }

  function samples(rows, y) {
    let j = 0;
    while (j < rows.length - 2 && y > rows[j + 1][0]) j++;
    const a = rows[j], b = rows[j + 1], l = rows[Math.max(0, j - 1)];
    const r = rows[Math.min(rows.length - 1, j + 2)];
    const d = b[0] - a[0], t = clamp((y - a[0]) / d, 0, 1);
    const out = [];
    for (let k = 1; k <= 4; k++) {
      const A = a[k] || 0, B = b[k] || 0;
      const m = d * (B - (l[k] || 0)) / (b[0] - l[0][0] || b[0] - l[0]);
      const p = d * ((r[k] || 0) - A) / (r[0] - a[0]);
      const value = A + t * (m + t * (3 * (B - A) - 2 * m - p + t * (2 * (A - B) + m + p)));
      out.push(k <= 2 ? Math.max(.0005, value) : value);
    }
    return out;
  }

  function profilePoint(rows, a, y, flat = 1) {
    const [rx, rz, cx, cz] = samples(rows, y);
    const f = Math.cos(a);
    return [cx + rx * Math.sin(a), y, cz + rz * (f < 0 ? f : Math.pow(f, flat))];
  }

  function front(rows, x, y, flat = 1) {
    const [rx, rz, cx, cz] = samples(rows, y);
    return cz + rz * Math.pow(Math.sqrt(Math.max(0, 1 - sq((x - cx) / rx))), flat);
  }

  function form(node, mat, rows, w, h, tint, warp, flat = 1) {
    const start = rows[0][0], end = rows[rows.length - 1][0];
    queue(node, mat, grid(w, h, (u, v) => {
      const a = TAU * u;
      const p = profilePoint(rows, a, mix(start, end, v), flat);
      if (warp) warp(p, a, v);
      return [...p, tint(p, a, u, v)];
    }, true));
  }

  function sphereGeo(w, h, base) {
    const g = new Engine.SphereGeometry(1, w, h);
    const p = g.attributes.position, uv = g.attributes.uv, colors = [];
    for (let i = 0; i < p.count; i++) {
      const c = rubbed(base, uv.getX(i), uv.getY(i), .87 + .18 * uv.getY(i));
      colors.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new Engine.Float32BufferAttribute(colors, 3));
    return g;
  }

  function blob(node, mat, xyz, radii, base, w = 12, h = 8, rotation = [0, 0, 0]) {
    const g = sphereGeo(w, h, base);
    g.scale(...radii);
    g.rotateX(rotation[0]);
    g.rotateY(rotation[1]);
    g.rotateZ(rotation[2]);
    g.translate(...xyz);
    queue(node, mat, g);
  }

  function beads(node, mat, name, entries, w = 10, h = 6) {
    const mesh = new Engine.InstancedMesh(sphereGeo(w, h, C(0xffffff)), mat, entries.length);
    const o = new Engine.Object3D();
    entries.forEach(([xyz, size, color], i) => {
      o.position.set(...xyz);
      o.scale.set(...size);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    node.add(mesh);
  }

  // Softly tapered clay strokes, used for creases, rolled edges and knuckles.
  function stroke(node, mat, points, base, steps = 10, sides = 6, depth = 1) {
    const curve = new Engine.CatmullRomCurve3(points.map(p => V(p[0], p[1], p[2])));
    const frames = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, q = curve.getPoint(t), tangent = curve.getTangent(t);
      const normal = V(tangent.y, -tangent.x, 0);
      if (normal.lengthSq() < .00001) normal.set(1, 0, 0);
      normal.normalize();
      const binormal = tangent.clone().cross(normal).normalize();
      const s = t * (points.length - 1), k = Math.min(points.length - 2, Math.floor(s));
      frames.push([q, normal, binormal, mix(points[k][3], points[k + 1][3], s - k)]);
    }
    queue(node, mat, grid(sides, steps, (u, t) => {
      const [q, normal, binormal, r] = frames[Math.round(t * steps)];
      const p = q.clone().addScaledVector(normal, r * Math.cos(TAU * u))
        .addScaledVector(binormal, depth * r * Math.sin(TAU * u));
      return [p.x, p.y, p.z, rubbed(base, u, t, .95 + .07 * Math.sin(Math.PI * u))];
    }, true));
  }

  function panel(node, mat, outline, zAt, base, lift) {
    let area = 0, cx = 0, cy = 0;
    outline.forEach(([x, y], i) => {
      const next = outline[(i + 1) % outline.length];
      area += x * next[1] - y * next[0];
      cx += x / outline.length;
      cy += y / outline.length;
    });
    const curve = new Engine.CatmullRomCurve3(outline.map(([x, y]) => V(x, y)), true);
    queue(node, mat, grid(20, 4, (u, v) => {
      const edge = curve.getPoint(u);
      const t = [.001, .48, .81, .96, 1][Math.round(v * 4)];
      const x = mix(cx, edge.x, t), y = mix(cy, edge.y, t);
      const z = zAt(x, y) + .002 + lift * Math.pow(1 - t * t, .44);
      return [x, y, z, rubbed(base, u, v, 1.04 - .15 * Math.pow(v, 5))];
    }, true, area > 0));
  }

  function group(name, parent, x = 0, y = 0, z = 0) {
    const g = new Engine.Group();
    g.name = name;
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }

  const joints = {}, sockets = {}, modules = {};
  function module(name, parent, x, y, z) {
    const socket = sockets[name] = group(`${name}Socket`, parent, x, y, z);
    const joint = joints[name] = group(name, socket);
    modules[name] = { socket, joint };
    return joint;
  }
  function joint(name, parent, x, y, z) {
    return joints[name] = group(name, parent, x, y, z);
  }

  const torso = module('torso', root, 0, .535, 0);
  const head = module('head', torso, 0, .509, .006);
  const cap = sockets.cap = group('yellowCap', head);

  const coat = [
    [-.060, .001, .001], [-.055, .248, .156], [-.034, .310, .194],
    [.010, .326, .204], [.105, .315, .205], [.217, .291, .195],
    [.329, .277, .182], [.426, .263, .166],
    [.483, .213, .135], [.508, .145, .110], [.518, .098, .080], [.525, .001, .001]
  ];
  const coatZ = (x, y) => front(coat, x, y, .83);
  form(torso, ochre, coat, 32, 21, (p, a, u, v) => {
    const fold = .09 * bell((Math.abs(p[0]) - .23) / .038) * bell((p[1] - .08) / .15);
    return rubbed(sunClay, u, v, .84 + .23 * v - fold + .035 * Math.cos(a));
  }, (p, a, v) => {
    const [x, y] = p;
    p[1] += .045 * bell(x / .042) * Math.max(0, Math.cos(a)) * (1 - clamp(v * 7, 0, 1));
    p[2] += Math.sin(a * 7 + 8 * y) * .004 * Math.sin(Math.PI * v);
  }, .83);

  blob(head, skin, [0, .034, -.005], [.122, .093, .107], C(0xc4654c), 14, 8);
  const coatBack = [
    [.456, .135, .112], [.471, .178, .128], [.487, .167, .123],
    [.500, .133, .109], [.508, .108, .097]
  ];
  form(torso, ochre, coatBack, 24, 5, (p, a, u, v) => rubbed(C(0xe8bc58), u, v, .96 + .09 * v));
  for (const s of [-1, 1]) {
    panel(torso, ochre, [
      [.001 * s, .445], [.065 * s, .493], [.133 * s, .504],
      [.205 * s, .467], [.181 * s, .420], [.112 * s, .394], [.035 * s, .412]
    ], coatZ, C(0xeec667), .025);
    panel(torso, ochre, [
      [.131 * s, .119], [.250 * s, .124], [.268 * s, .087],
      [.260 * s, .035], [.231 * s, .018], [.163 * s, .026], [.139 * s, .051]
    ], coatZ, C(0xe4b24d), .016);
    stroke(torso, ochre, [[.129, .120], [.174, .114], [.221, .117], [.252, .127]]
      .map(([x, y], i) => [s * x, y, coatZ(s * x, y) + .011, [.002, .006, .006, .002][i]]),
    C(0xc28e33), 9, 5, .65);
  }
  stroke(torso, ochre, [
    [.012, -.005], [.016, .064], [.015, .145], [.015, .240], [.011, .342], [.006, .425]
  ].map(([x, y], i) => [x, y, coatZ(x, y) + .0035, [.001, .005, .004, .004, .003, .001][i]]),
  C(0xb88a3b), 15, 6, .55);
  beads(torso, ochre, 'Three clay smock buttons', [.385, .246, .108].map((y, i) =>
    [[.035, y, coatZ(.035, y) + .006], [.023, .023, .015], C(i === 0 ? 0xedbd5d : 0xe6b24e)]));

  const skull = [
    [.005, .001, .001, 0, .043], [.022, .115, .119, 0, .036],
    [.056, .203, .182, 0, .020], [.109, .266, .225, 0, .008],
    [.169, .296, .249, 0, .003], [.232, .307, .260, 0, -.004],
    [.296, .300, .251, 0, -.012], [.359, .293, .241, 0, -.020],
    [.421, .276, .230, 0, -.030], [.474, .248, .210, 0, -.037],
    [.521, .194, .170, 0, -.042], [.559, .111, .108, 0, -.046],
    [.580, .001, .001, 0, -.048]
  ];
  const mouthY = x => .135 - .021 * sq(x / .077);
  function faceRelief(x, y) {
    return .033 * bell((Math.abs(x) - .185) / .077) * bell((y - .212) / .067)
      - .023 * bell((Math.abs(x) - .125) / .062) * bell((y - .306) / .054)
      + .012 * bell(x / .106) * bell((y - .071) / .040)
      - .008 * bell(x / .084) * bell((y - mouthY(x)) / .012)
      + .010 * bell(x / .066) * bell((y - .115) / .020);
  }
  function faceZ(x, y) {
    const [rx] = samples(skull, y);
    const f = Math.sqrt(Math.max(0, 1 - sq(x / rx)));
    return front(skull, x, y, .75) + Math.min(1, 3 * f) * faceRelief(x, y);
  }
  const cheek = C(0xd66a54), lowerLip = C(0xe28a70), shadowClay = C(0xbc604b);
  form(head, skin, skull, 40, 27, (p, a, u, v) => {
    const [x, y] = p, f = Math.max(0, Math.cos(a));
    const warm = .60 * f * bell((Math.abs(x) - .190) / .105) * bell((y - .210) / .092);
    const lip = .65 * f * bell(x / .072) * bell((y - .111) / .011);
    return rubbed(terracotta.clone().lerp(cheek, warm).lerp(lowerLip, lip)
      .lerp(shadowClay, .33 * bell((y - .027) / .051)), u, v, .95 + .10 * v);
  }, (p, a) => {
    p[2] += faceRelief(p[0], p[1]) * clamp(3 * Math.cos(a), 0, 1);
    p[0] += .0025 * Math.sin(4 * a + 25 * p[1]) * sq(Math.sin(a));
  }, .75);

  for (const s of [-1, 1]) {
    const e = group(s > 0 ? 'earL' : 'earR', head, s * .300, .255, -.021);
    e.rotation.z = -s * .16;
    blob(e, skin, [s * .014, 0, 0], [.075, .103, .067], C(0xd9775f), 14, 10);
    blob(e, skin, [s * .032, .006, .051], [.041, .060, .018], C(0xb55542));
    stroke(e, skin, [
      [s * .008, .049, .060, .003], [s * .035, .057, .060, .010],
      [s * .059, .026, .061, .011], [s * .054, -.019, .063, .011],
      [s * .027, -.040, .064, .005]
    ], C(0xdc7961), 9, 6);
    blob(e, skin, [s * .011, -.020, .062], [.023, .033, .017], C(0xdb7c63), 10, 6);

    const x = s * .123, y = .303;
    const eye = group(s > 0 ? 'eyeL' : 'eyeR', head, x, y, faceZ(x, y) + .000);
    eye.rotation.y = s * .21;
    eye.rotation.z = s * .14;
    blob(eye, skin, [0, -.004, -.007], [.078, .069, .032], C(0xb65e4b), 14, 9);
    blob(eye, ivory, [0, 0, .002], [.064, .057, .040], C(0xf6e8d0), 16, 10);
    blob(eye, umber, [-s * .009, -.004, .037], [.031, .034, .013], C(0x63463a), 14, 8);
    blob(eye, umber, [-s * .009, -.004, .048], [.018, .022, .006], C(0x261c1a), 12, 7);
    beads(eye, ivory, 'Eye reflections', [
      [[-s * .009 - .008, .007, .052], [.0075, .008, .0025], C(0xfff6e6)],
      [[-s * .009 + .008, -.013, .054], [.003, .003, .0015], C(0xffeee0)]
    ], 8, 5);
    stroke(eye, skin, [
      [-.061, .014, .012, .003], [-.043, .041, .024, .006],
      [.002, .057, .022, .006], [.046, .039, .021, .006], [.061, .017, .015, .002]
    ], C(0xc36550), 9, 6);
    stroke(head, umber, [
      [s * .051, .357, .011], [s * .079, .369, .024], [s * .120, .382, .025],
      [s * .161, .397, .021], [s * .193, .402, .009]
    ].map(([x0, y0, r]) => [x0, y0, faceZ(x0, y0) + .013, r]),
    C(0x51382c), 11, 7, .77);
  }

  blob(head, skin, [0, .268, .241], [.040, .065, .038], C(0xd7795e));
  blob(head, skin, [0, .236, .271], [.056, .050, .063], C(0xe08263), 16, 11);
  for (const s of [-1, 1]) {
    blob(head, skin, [s * .035, .218, .273], [.028, .026, .039], C(0xd07158), 10, 7);
    blob(head, skin, [s * .030, .202, .299], [.010, .005, .007], C(0xa94e3e), 8, 5);
  }
  stroke(head, skin, [-.081, -.061, -.029, .008, .045, .078].map((x, i) => {
    const y = mouthY(x) + (i === 2 ? .002 : 0);
    return [x, y, faceZ(x, y) + .0015, [.0012, .004, .006, .006, .004, .0012][i]];
  }), C(0x853d31), 15, 6, .69);

  // Close cropped hair, with a shaped nape and little pressed-in locks.
  queue(head, umber, grid(40, 17, (u, v) => {
    const a = TAU * u, f = Math.cos(a);
    const side = bell((Math.abs(Math.sin(a)) - .96) / .12);
    const low = mix(.156, .465, Math.pow((1 + f) / 2, .93)) + .055 * side
      - .046 * bell((Math.abs(Math.atan2(Math.sin(a), f)) - 1.14) / .16)
      + .013 * Math.cos(13 * a) + .008 * Math.sin(9 * a + .2);
    const y = mix(low, .598, v);
    const p = profilePoint(skull, a, Math.min(.5799, y - .015 * v), .86);
    const swell = (.007 + .020 * Math.sin(Math.PI * Math.pow(v, .60)))
      * Math.sqrt(Math.max(0, 1 - v)) + .005 * Math.sin(11 * a + 5 * v) * Math.sin(Math.PI * v);
    return [p[0] + swell * Math.sin(a), y, p[2] + swell * f,
      rubbed(cocoa, u, v, .78 + .28 * v + .09 * Math.cos(11 * a + 3 * v))];
  }, true));
  for (const [x, y, lean] of [[-.171, .431, -.030], [-.071, .432, .030], [.025, .430, .030],
    [.158, .427, -.026]]) {
    const p = [[x + lean, y + .062, .005], [x + lean * .25, y + .029, .028],
      [x, y + .007, .021], [x - lean * .15, y, .002]];
    stroke(head, umber, p.map(([xx, yy, r]) => [xx, yy, faceZ(xx, yy) + .012, r]),
      C(0x4e382d), 9, 7, .64);
  }

  // Six-piece cap crown, peaked visor and a real rear opening above the strap.
  function crown(a, t) {
    const f = Math.cos(a);
    const d = Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI)));
    const arch = d < .385 ? .077 * Math.pow(Math.max(0, 1 - sq(d / .385)), .60) : 0;
    const theta = t * Math.PI / 2;
    const r = Math.pow(Math.cos(theta), .80) * (1 + .022 * Math.sin(6 * a) * Math.sin(Math.PI * t));
    const floor = .438 + .038 * f + arch;
    return [
      .335 * r * Math.sin(a),
      mix(floor, .740, Math.sin(theta)) + .006 * Math.sin(3 * a + .7) * Math.sin(Math.PI * t),
      -.026 + .310 * r * f + .013 * t
    ];
  }
  queue(cap, ochre, grid(48, 16, (u, v) => {
    const p = crown(TAU * u, v);
    const g = .86 + .19 * v + .043 * Math.cos(TAU * u * 6);
    return [...p, rubbed(C(0xe8b84b), u, v, g)];
  }, true));
  for (let i = 0; i < 6; i++) {
    const a = TAU * (i + .5) / 6, points = [];
    for (let k = 0; k <= 7; k++) {
      const t = .035 + .895 * k / 7;
      const p = crown(a, t);
      p[0] += .0035 * Math.sin(a);
      p[2] += .0035 * Math.cos(a);
      points.push([...p, k === 7 ? .001 : .0035]);
    }
    stroke(cap, ochre, points, C(0xd4a445), 10, 5, .74);
  }
  const binding = [];
  for (let j = 0; j <= 40; j++) {
    const a = j / 40 * TAU, p = crown(a, .004);
    binding.push([...p, .007]);
  }
  stroke(cap, ochre, binding, C(0xdcae47), 52, 6, .92);
  stroke(cap, ochre, [[-.126, .406, -.308, .006], [-.071, .404, -.329, .017],
    [0, .405, -.337, .018], [.075, .406, -.327, .016], [.126, .409, -.305, .006]],
  C(0xd4a13b), 14, 7, .58);
  blob(cap, ochre, [.040, .407, -.339], [.026, .014, .009], C(0xe9bd56), 10, 6);
  blob(cap, ochre, [0, .742, -.012], [.028, .014, .026], C(0xefc968), 12, 8);

  function visor(u, v, face) {
    const w = Math.sqrt(Math.max(0, 1 - u * u));
    const back = .074 + .143 * w;
    return [
      .306 * u * (1 + .045 * Math.sin(Math.PI * v) * w),
      .468 + .020 * w - .027 * u * u - v * (.020 - .013 * w) + face * .017 * w,
      back + v * (.007 + .224 * Math.pow(w, 1.08))
    ];
  }
  queue(cap, ochre, grid(30, 12, (u, t) => {
    const a = t * TAU, v = (1 - Math.cos(a)) / 2;
    return [...visor(mix(-1, 1, u), v, Math.sin(a)),
      rubbed(C(0xeabd55), u, t, .88 + .17 * Math.sin(a) + .035 * v)];
  }, false, true));
  for (const v of [.82, .94]) {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const p = visor(mix(-.956, .956, i / 10), v, 2 * Math.sqrt(v * (1 - v)));
      pts.push([p[0], p[1] + .0016, p[2], i === 0 || i === 10 ? .001 : .0026]);
    }
    stroke(cap, ochre, pts, C(v > .9 ? 0xe5b64b : 0xd8aa4b), 18, 5, .56);
  }

  // The two shoulder chains share the costume cut, not any mutable transform.
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const arm = module(`arm${side}`, torso, s * .257, .424, -.006);
    const elbow = joint(`forearm${side}`, arm, 0, -.174, 0);
    const hand = joint(`hand${side}`, elbow, 0, -.180, .006);
    const sleeveTint = (p, a, u, v) => rubbed(sunClay, u, v,
      .84 + .19 * v + .050 * Math.cos(a) - .07 * bell((p[1] + .14) / .011));
    form(arm, ochre, [
      [-.219, .002, .002], [-.194, .082, .087], [-.153, .110, .108],
      [-.075, .118, .112], [-.009, .102, .096], [.035, .066, .068], [.053, .002, .002]
    ], 18, 11, sleeveTint, (p, a, v) => { p[2] += .004 * Math.sin(5 * a + 12 * v); });
    form(elbow, ochre, [
      [-.186, .071, .073], [-.177, .094, .095], [-.157, .106, .103],
      [-.132, .109, .105], [-.088, .101, .101], [-.035, .098, .097],
      [.012, .090, .088], [.054, .057, .061], [.074, .001, .001]
    ], 18, 12, sleeveTint, (p, a, v) => {
      p[1] += .010 * Math.sin(a + .9 * s) * (1 - v);
      p[2] += .005 * Math.cos(5 * a) * Math.sin(Math.PI * v);
    });
    blob(hand, skin, [0, -.003, 0], [.064, .069, .061], C(0xc76a51));
    blob(hand, skin, [s * .003, -.081, .009], [.072, .086, .064], terracotta, 14, 10);
    for (let i = 0; i < 4; i++) {
      const x = s * (-.028 + i * .023);
      const y = -.171 + [.007, 0, .007, .022][i];
      stroke(hand, skin, [
        [x, -.082 + .008 * i, .014, .020],
        [x + s * .005, y + .029, .027, .021 - .0017 * i],
        [x - s * .001, y + .011, .051, .0185 - .0013 * i],
        [x - s * .007, y + .023, .065, .0020]
      ], C(0xd77a60), 7, 6);
    }
    stroke(hand, skin, [
      [-s * .041, -.054, .007, .017], [-s * .067, -.079, .017, .027],
      [-s * .068, -.108, .044, .023], [-s * .050, -.126, .069, .017],
      [-s * .033, -.121, .075, .002]
    ], C(0xdb8064), 9, 7);
    sockets[`grip${side}`] = group(`grip${side}`, hand, -s * .011, -.123, .081);
  }

  const shorts = group('shortsWaist', root, 0, .451, -.006);
  const denim = (p, a, u, v) => rubbed(blueClay, u, v,
    .78 + .26 * v + .085 * Math.cos(3 * a + 6 * v) + .054 * Math.cos(a));
  form(shorts, blue, [
    [-.076, .001, .001], [-.062, .217, .130], [-.028, .294, .178],
    [.022, .320, .199], [.069, .306, .191], [.104, .265, .167], [.114, .001, .001]
  ], 26, 10, denim);
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const leg = module(`leg${side}`, root, s * .160, .461, 0);
    const shin = joint(`shin${side}`, leg, 0, -.163, 0);
    const foot = joint(`foot${side}`, shin, 0, -.207, .007);
    foot.rotation.y = s * .10;
    form(leg, blue, [
      [-.152, .116, .126], [-.142, .148, .152], [-.115, .159, .171],
      [-.067, .155, .174], [-.005, .157, .167], [.046, .138, .144],
      [.077, .091, .106], [.094, .001, .001]
    ], 22, 12, denim, (p, a, v) => {
      p[1] += (1 - v) * (.008 * Math.sin(3 * a + s) + .010 * s * Math.sin(a));
      p[2] += .007 * Math.sin(4 * a + 5 * v) * Math.sin(Math.PI * v);
    });
    form(shin, skin, [
      [-.226, .001, .001], [-.206, .087, .091], [-.162, .090, .093],
      [-.107, .101, .103], [-.046, .107, .105], [.005, .105, .104],
      [.047, .081, .082], [.079, .001, .001]
    ], 18, 10, (p, a, u, v) => rubbed(terracotta, u, v, .92 + .105 * v + .046 * Math.cos(a)));
    form(foot, skin, [
      [-.091, .076, .119, 0, .042], [-.085, .110, .147, 0, .045],
      [-.060, .122, .155, 0, .046], [-.030, .109, .147, 0, .042],
      [-.004, .091, .103, 0, .004], [.033, .082, .088, 0, -.010],
      [.053, .001, .001, 0, -.011]
    ], 22, 10, (p, a, u, v) => rubbed(terracotta, u, v,
      .79 + .25 * clamp(v * 2.5, 0, 1) + .033 * Math.cos(a)));
    const sizes = [.031, .025, .023, .020, .0175];
    beads(foot, skin, 'Sculpted toes', sizes.map((r, i) => [
      [s * (-.079 + .043 * i), -.057 - .001 * i, [.165, .177, .167, .147, .116][i]],
      [r, .028 - i * .0018, .044 - i * .0037], C(i < 2 ? 0xdd8267 : 0xd77a5e)
    ]), 10, 7);
  }

  flush();

  const proxy = new Engine.Mesh(new Engine.BoxGeometry(.60, 1.72, .41), proxyMaterial);
  proxy.name = 'Player collision proxy';
  proxy.position.set(0, .86, .006);
  proxy.visible = false;
  proxy.userData.collisionProxy = true;
  root.add(proxy);

  // Grip +Z points out of the palm. The bimanual grip has +X toward the left hand.
  const twoHand = sockets.twoHandGrip = group('twoHandGrip', root);
  const gripPoints = { right: sockets.gripR, left: sockets.gripL, twoHand };
  const rPos = V(), lPos = V(), fPos = V(), xAxis = V(), yAxis = V(), zAxis = V();
  const basis = new Engine.Matrix4();
  const moduleNodes = new Map(Object.values(modules).map(m => [m.joint, m.socket]));

  function mounted(node) {
    for (let p = node; p; p = p.parent) {
      if (p === root) return true;
      if (moduleNodes.has(p) && p.parent !== moduleNodes.get(p)) return false;
    }
    return false;
  }

  // The game can call this again after applying its action pose.
  function updateGripPoints() {
    if (!mounted(sockets.gripL) || !mounted(sockets.gripR)) return false;
    root.worldToLocal(sockets.gripR.getWorldPosition(rPos));
    root.worldToLocal(sockets.gripL.getWorldPosition(lPos));
    root.worldToLocal(sockets.gripR.localToWorld(fPos.set(0, 0, 1)));
    twoHand.position.copy(rPos).lerp(lPos, .5);
    xAxis.subVectors(lPos, rPos);
    if (xAxis.lengthSq() < 1e-7) return false;
    xAxis.normalize();
    zAxis.subVectors(fPos, rPos);
    zAxis.addScaledVector(xAxis, -zAxis.dot(xAxis));
    if (zAxis.lengthSq() < 1e-7) {
      zAxis.set(0, 0, 1).addScaledVector(xAxis, -xAxis.z);
      if (zAxis.lengthSq() < 1e-7) zAxis.set(0, 1, 0).addScaledVector(xAxis, -xAxis.y);
    }
    zAxis.normalize();
    yAxis.crossVectors(zAxis, xAxis).normalize();
    twoHand.quaternion.setFromRotationMatrix(basis.makeBasis(xAxis, yAxis, zAxis));
    return true;
  }

  function detach(name, debrisParent) {
    const m = modules[name];
    if (!m || m.joint.parent !== m.socket) return null;
    const piece = m.joint;
    if (debrisParent && !debrisParent.isObject3D) return null;
    for (let p = debrisParent; p; p = p.parent) if (p === piece) return null;
    if (debrisParent === m.socket) return null;
    piece.updateWorldMatrix(true, false);
    if (debrisParent) {
      debrisParent.attach(piece);
    } else {
      const world = piece.matrixWorld.clone();
      piece.removeFromParent();
      world.decompose(piece.position, piece.quaternion, piece.scale);
    }
    return piece;
  }

  function reattach(name) {
    const m = modules[name];
    if (!m) return null;
    m.socket.add(m.joint);
    m.joint.position.set(0, 0, 0);
    m.joint.rotation.set(0, 0, 0);
    m.joint.scale.set(1, 1, 1);
    updateGripPoints();
    return m.joint;
  }

  const variants = ['default', 'cap-off', 'cap-backward'];
  function setVariant(name) {
    if (!variants.includes(name)) return false;
    cap.visible = name !== 'cap-off';
    cap.rotation.y = name === 'cap-backward' ? Math.PI : 0;
    cap.position.y = name === 'cap-backward' ? .022 : 0;
    root.userData.variant = name;
    return true;
  }

  const moves = [
    'walk cycle', 'one-leg hop', 'clay limp', 'attack swing', 'rock throw',
    'armless headbutt lunge', 'dodge roll', 'hit reaction', 'clay chunk splat',
    'knockout collapse'
  ];
  let phase = 0, breathing = 0;
  function tick(dt = 0, speed = 0) {
    const d = Number.isFinite(dt) ? clamp(dt, 0, .12) : 0;
    const rate = Number.isFinite(speed) ? clamp(speed, 0, 12) : 0;
    const walk = rate > .1 ? clamp(.20 + rate * .34, 0, 1) : 0;
    breathing = (breathing + d * 2.75) % TAU;
    if (walk > 0) phase = (phase + d * (5 + 3 * rate)) % TAU;
    const sway = Math.sin(phase), bob = Math.cos(2 * phase);
    const breath = Math.sin(breathing);
    if (mounted(torso)) {
      torso.position.set(0, walk * (.014 - .014 * bob) + .004 * breath, 0);
      torso.rotation.set(.045 * walk + .012 * breath, -.10 * sway * walk, .04 * sway * walk);
    }
    if (mounted(head)) head.rotation.set(-.033 * walk - .021 * breath, .044 * sway * walk, -.024 * sway * walk);
    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const swing = s * sway;
      const lift = Math.max(0, s * Math.cos(phase));
      const arm = joints[`arm${side}`], elbow = joints[`forearm${side}`], hand = joints[`hand${side}`];
      const leg = joints[`leg${side}`], shin = joints[`shin${side}`], foot = joints[`foot${side}`];
      if (mounted(arm)) arm.rotation.set(.56 * swing * walk - .055, 0, s * (.28 + .037 * breath + .041 * walk));
      if (mounted(elbow)) elbow.rotation.set(-.085 - (.15 + Math.max(0, -swing) * .36) * walk, 0, -s * .065);
      if (mounted(hand)) hand.rotation.set(.02 - .095 * swing * walk, -s * .12, s * .03);
      if (mounted(leg)) leg.rotation.set(-.55 * swing * walk, 0, 0);
      if (mounted(shin)) shin.rotation.set(.78 * sq(lift) * walk, 0, 0);
      if (mounted(foot)) foot.rotation.set((.20 * swing - .36 * lift) * walk, s * .10, 0);
    }
    updateGripPoints();
  }

  root.userData.joints = joints;
  root.userData.sockets = sockets;
  root.userData.modules = modules;
  root.userData.props = { cap };
  root.userData.gripPoints = gripPoints;
  root.userData.variants = variants;
  root.userData.setVariant = setVariant;
  root.userData.motion = { moves, tick };
  root.userData.tick = tick;
  root.userData.interactions = {
    verbs: ['move', 'pick up', 'strike', 'throw', 'headbutt', 'dodge', 'trigger hazard'],
    detachableParts: Object.keys(modules),
    gripPoints,
    updateGripPoints,
    detach,
    reattach
  };
  setVariant('default');
  tick(0, 0);
  return root;
}
// ===== END ASSET =====