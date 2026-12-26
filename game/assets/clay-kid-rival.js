import * as Engine from 'crayon/engine';
// ===== ASSET id=clay-kid-rival label="Rival Clay Kid" role=enemy =====
export function makeClayKidRival() {
  const root = new Engine.Group();
  root.name = 'Rival Clay Kid';
  const data = root.userData;
  data.assetId = 'clay-kid-rival';
  data.collider = 'solid';

  const TAU = 2 * Math.PI;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const sq = v => v * v;

  const ramp = new Engine.DataTexture(new Uint8Array([98, 151, 207, 255]), 4, 1, Engine.RedFormat);
  ramp.minFilter = ramp.magFilter = Engine.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;

  // Shallow, localized fingerprint ridges rather than an all-over noise finish.
  const dim = 64;
  const normalPixels = new Uint8Array(dim * dim * 4);
  const printPatches = [[.29, .33, .21, .26], [.76, .73, .17, .22]];
  function relief(u, v) {
    let h = .04 * Math.sin(TAU * (7 * u + 4 * v)) * Math.sin(TAU * 9 * v);
    for (const [cx, cy, a, b] of printPatches) {
      const x = (u - cx) / a, y = (v - cy) / b;
      const r = Math.hypot(x + .13 * y * y, y);
      if (r < 1) h += .47 * sq(1 - r * r) * Math.cos(31 * r + 2 * x);
    }
    return h;
  }
  for (let y = 0; y < dim; y++) {
    for (let x = 0; x < dim; x++) {
      const u = (x + .5) / dim, v = (y + .5) / dim, d = .6 / dim;
      const dx = relief(u - d, v) - relief(u + d, v);
      const dy = relief(u, v - d) - relief(u, v + d);
      const n = Math.hypot(dx, dy, 1);
      const i = 4 * (y * dim + x);
      normalPixels.set([128 + 126 * dx / n, 128 + 126 * dy / n, 128 + 126 / n, 255], i);
    }
  }
  const printNormal = new Engine.DataTexture(normalPixels, dim, dim, Engine.RGBAFormat);
  printNormal.wrapS = printNormal.wrapT = Engine.RepeatWrapping;
  printNormal.minFilter = Engine.LinearMipmapLinearFilter;
  printNormal.magFilter = Engine.LinearFilter;
  printNormal.generateMipmaps = true;
  printNormal.needsUpdate = true;

  function toon(name, color, print = 0) {
    const m = new Engine.MeshToonMaterial({ color, gradientMap: ramp, vertexColors: true });
    m.name = name;
    if (print) {
      m.normalMap = printNormal;
      m.normalScale.set(print, print);
    }
    return m;
  }
  const clay = toon('Apricot clay', '#e7b5a0', .36);
  const hair = toon('Pressed terracotta hair', '#c99a84', .26);
  const shorts = toon('Washed seafoam clay', '#91bdaa', .24);
  const crease = toon('Warm incised details', '#734b3d');
  const white = toon('Cream eye clay', '#f8ecda');
  const iris = toon('Grey olive eyes', '#7a8a74');
  const capMat = toon('Sun-faded cap', '#e8b84b', .18);
  const smockMat = toon('Pastel play smock', '#7eb8c9', .22);

  function grid(rows, cols, sample, wrap = false, flip = false) {
    const p = [], uv = [], c = [], ix = [];
    const stride = cols + 1;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const u = i / cols, v = j / rows;
        const s = sample(wrap && i === cols ? 0 : u, v);
        p.push(s[0], s[1], s[2]);
        uv.push(u, v);
        c.push(s[3] ?? 1, s[4] ?? s[3] ?? 1, s[5] ?? s[3] ?? 1);
        if (i < cols && j < rows) {
          const a = j * stride + i, b = a + 1, k = a + stride, d = k + 1;
          if (flip) ix.push(a, k, b, b, k, d);
          else ix.push(a, b, k, b, d, k);
        }
      }
    }
    const g = new Engine.BufferGeometry();
    g.setAttribute('position', new Engine.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new Engine.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new Engine.Float32BufferAttribute(c, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    if (wrap) {
      const n = g.attributes.normal;
      for (let j = 0; j <= rows; j++) {
        const a = j * stride, b = a + cols;
        const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b);
        const h = Math.hypot(x, y, z) || 1;
        n.setXYZ(a, x / h, y / h, z / h);
        n.setXYZ(b, x / h, y / h, z / h);
      }
    }
    return g;
  }

  function piece(parent, name, mat, ...parts) {
    const lists = { position: [], normal: [], uv: [], color: [] };
    const ix = [];
    let offset = 0;
    for (const g of parts.flat()) {
      for (const key in lists) {
        for (const value of g.attributes[key].array) lists[key].push(value);
      }
      for (const index of g.index.array) ix.push(index + offset);
      offset += g.attributes.position.count;
      g.dispose();
    }
    const g = new Engine.BufferGeometry();
    for (const key in lists) {
      g.setAttribute(key, new Engine.Float32BufferAttribute(lists[key], key === 'uv' ? 2 : 3));
    }
    g.setIndex(ix);
    g.computeBoundingSphere();
    const mesh = new Engine.Mesh(g, mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // Profiles are [height, width radius, depth radius, depth offset, width offset].
  const cat = (a, b, c, d, t) =>
    b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  function section(p, i, t) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    return [
      b[0] + (c[0] - b[0]) * t,
      ...[1, 2, 3, 4].map(k => cat(a[k] || 0, b[k] || 0, c[k] || 0, d[k] || 0, t))
    ];
  }
  function at(p, y) {
    let i = 0;
    while (i < p.length - 2 && y > p[i + 1][0]) i++;
    return section(p, i, clamp((y - p[i][0]) / (p[i + 1][0] - p[i][0] || 1), 0, 1));
  }
  function ring(q, a, irregularity = .021) {
    const [y, rx, rz, z, x] = q;
    const w = 1 + irregularity * (Math.sin(5 * a + y * 23) + .45 * Math.sin(9 * a - y * 37));
    return [x + Math.max(0, rx) * Math.sin(a) * w, y, z + Math.max(0, rz) * Math.cos(a) * w];
  }
  function front(p, x, y) {
    const q = at(p, y);
    return ring(q, Math.asin(clamp((x - q[4]) / Math.max(.001, q[1]), -.995, .995)))[2];
  }
  function loft(p, sides, steps = 1, paint, rough = .021) {
    return grid((p.length - 1) * steps, sides, (u, v) => {
      const k = v * (p.length - 1), i = Math.min(p.length - 2, Math.floor(k));
      const a = u * TAU, xyz = ring(section(p, i, k - i), a, rough);
      const shade = .925 + .042 * Math.cos(a - .5) + .026 * v + .016 * Math.sin(8 * a + v * 29) * Math.cos(v * 17);
      return [...xyz, ...(paint ? paint(xyz, u, v, shade) : [shade, shade, shade])];
    }, true);
  }

  // A flattened, tapered clay roll swept along [x,y,z,width,depth] knots.
  function roll(knots, outward, tint, sides = 8, steps = 2) {
    const normalHint = new Engine.Vector3(...outward);
    const point = v => {
      const f = clamp(v, 0, 1) * (knots.length - 1), i = Math.min(knots.length - 2, Math.floor(f));
      return [0, 1, 2, 3, 4].map(k => cat(
        knots[Math.max(0, i - 1)][k], knots[i][k], knots[i + 1][k],
        knots[Math.min(knots.length - 1, i + 2)][k], f - i
      ));
    };
    return grid((knots.length - 1) * steps, sides, (u, v) => {
      const q = point(v), a = u * TAU;
      const tangent = new Engine.Vector3(...point(v + .002).slice(0, 3))
        .sub(new Engine.Vector3(...point(v - .002).slice(0, 3))).normalize();
      const side = tangent.clone().cross(normalHint);
      if (side.lengthSq() < .0001) side.copy(tangent).cross(new Engine.Vector3(0, 1, 0));
      if (side.lengthSq() < .0001) side.copy(tangent).cross(new Engine.Vector3(1, 0, 0));
      side.normalize();
      const normal = side.clone().cross(tangent).normalize();
      const xyz = new Engine.Vector3(...q.slice(0, 3))
        .addScaledVector(side, Math.sin(a) * Math.max(0, q[3]))
        .addScaledVector(normal, Math.cos(a) * Math.max(0, q[4]));
      const w = .9 + .094 * Math.cos(a) + .021 * Math.sin(9 * v + a);
      return [xyz.x, xyz.y, xyz.z, ...tint.map(c => c * w)];
    }, true);
  }

  function blob(x, y, z, rx, ry, rz, color, sides = 14, rows = 8) {
    return grid(rows, sides, (u, v) => {
      const a = TAU * u, b = Math.PI * v, s = Math.sin(b);
      const w = .86 + .11 * v + .025 * Math.cos(a - .5);
      return [
        x + rx * Math.sin(a) * s, y - ry * Math.cos(b), z + rz * Math.cos(a) * s,
        ...color.map(c => c * w)
      ];
    }, true);
  }
  function score(p, xy, width, tint) {
    return roll(xy.map(([x, y], i) => [
      x, y, front(p, x, y) + .0014,
      i === 0 || i === xy.length - 1 ? .0006 : width, .0024
    ]), [0, 0, 1], tint, 6);
  }

  const joints = {}, parents = {}, rest = {};
  function joint(name, parent, x, y, z = 0) {
    const g = new Engine.Group();
    g.name = name;
    (parent ? joints[parent] : root).add(g);
    g.position.set(x, y, z);
    joints[name] = g;
    parents[name] = parent;
    rest[name] = g.position.clone();
    return g;
  }
  const torso = joint('torso', null, 0, .644);
  const head = joint('head', 'torso', 0, .394, .006);
  const bodyP = [
    [-.053, 0, 0], [-.036, .174, .112], [.021, .215, .136, .008],
    [.097, .203, .136, .01], [.173, .207, .133, .008], [.242, .226, .146],
    [.300, .225, .129, -.007], [.340, .182, .109, -.008], [.375, .101, .08],
    [.409, .087, .078, .009], [.433, .069, .063, .011], [.437, 0, 0, .011]
  ];
  piece(torso, 'Hand-shaped chest and neck', clay, loft(bodyP, 24, 2, ([x, y, z], u, v, q) => {
    const f = z > .025 ? .045 * Math.exp(-sq((Math.abs(x) - .107) / .102) - sq((y - .238) / .105)) : 0;
    return [q + f, q + f * .6, q + f * .4];
  }), score(bodyP, [[-.015, .091], [0, .085], [.016, .093]], .006, [.79, .63, .55]));

  const waistP = [
    [-.153, 0, 0], [-.142, .132, .095], [-.117, .213, .145, -.004],
    [-.065, .232, .156], [-.009, .226, .153, .003], [.018, .218, .149, .004],
    [.029, .221, .151, .004], [.049, .211, .144, .004], [.051, 0, 0, .003]
  ];
  piece(torso, 'Gathered seafoam waistband', shorts, loft(waistP, 24, 2,
    ([x, y, z], u, v, q) => {
      const line = Math.exp(-sq((y - .020) / .012));
      const gathers = .043 * Math.cos(u * TAU * 11) * Math.exp(-sq((y - .029) / .037));
      return [q - .095 * line + gathers, q - .064 * line + gathers, q - .077 * line + gathers];
    }),
    score(waistP, [[-.008, -.019], [.013, -.047], [.01, -.092], [-.006, -.111]], .004, [.72, .77, .71]));

  const smockP = [
    [-.045, 0, 0], [-.043, .234, .164, .005], [-.028, .237, .168, .006],
    [.031, .234, .161, .006], [.122, .221, .156, .006], [.226, .234, .166, .004],
    [.285, .241, .153, -.003], [.333, .195, .13, -.007], [.372, .119, .101],
    [.383, .087, .081], [.385, 0, 0]
  ];
  const outfit = [];
  outfit.push(piece(torso, 'Optional smock, collar and pocket', smockMat,
    loft(smockP, 20, 1, null, .034),
    roll([[-.127, .351, .079, 0, 0], [-.116, .321, .112, .035, .014], [-.059, .302, .145, .029, .014],
      [-.009, .326, .137, 0, 0]], [0, 0, 1], [1, 1, .99]),
    roll([[.127, .351, .079, 0, 0], [.116, .321, .112, .035, .014], [.059, .302, .145, .029, .014],
      [.009, .326, .137, 0, 0]], [0, 0, 1], [1, 1, .99]),
    score(smockP, [[.063, .131], [.065, .07], [.096, .055], [.151, .064], [.161, .125]], .006, [.73, .80, .81]),
    [.254, .179, .105].map(y => blob(0, y, front(smockP, 0, y) + .005, .014, .014, .008, [.77, .84, .8], 9, 5))));

  const sides = [['L', 1], ['R', -1]];
  const grips = {};
  for (const [side, s] of sides) {
    const arm = joint('arm' + side, 'torso', s * .232, .340, -.008);
    const elbow = joint('forearm' + side, 'arm' + side, s * .069, -.221, .008);
    const hand = joint('hand' + side, 'forearm' + side, s * .048, -.183, .025);
    const upperP = [
      [-.238, 0, 0, .006, s * .073], [-.219, .054, .056, .005, s * .069],
      [-.195, .059, .060, .004, s * .063], [-.174, .068, .064, .001, s * .053],
      [-.095, .082, .076, -.003, s * .033], [-.045, .084, .082, -.005, s * .013],
      [-.020, .077, .073, -.004, s * .004], [-.012, .069, .070, -.004, s * .002],
      [.016, .069, .064, -.005, -s * .003], [.038, .041, .04, -.004, -s * .004],
      [.049, 0, 0, -.004, -s * .007]
    ];
    piece(arm, 'Clay upper arm ' + side, clay, loft(upperP, 18, 1, ([x, y, z], u, v, q) => {
      const shoulder = .29 * Math.exp(-sq((y + .012) / .010));
      const elbowCrease = .20 * Math.exp(-sq((y + .203) / .010));
      const d = shoulder + elbowCrease;
      return [q - d * .65, q - d, q - d * 1.08];
    }));
    const sleeveP = [
      [-.117, 0, 0, -.004, s * .036], [-.112, .084, .079, -.004, s * .036],
      [-.097, .089, .083, -.004, s * .030], [-.041, .094, .088, -.003, s * .014],
      [.016, .079, .075, -.002], [.05, .048, .047, -.002], [.063, 0, 0, -.002]
    ];
    outfit.push(piece(arm, 'Optional smock sleeve ' + side, smockMat, loft(sleeveP, 14)));

    const foreP = [
      [-.193, 0, 0, .026, s * .050], [-.178, .045, .044, .024, s * .047],
      [-.149, .053, .052, .017, s * .039], [-.097, .063, .064, .010, s * .030],
      [-.044, .068, .068, .003, s * .016], [-.014, .056, .055, .002, s * .003],
      [.013, .049, .047], [.024, 0, 0]
    ];
    piece(elbow, 'Clay forearm ' + side, clay, loft(foreP, 16, 1, (xyz, u, v, q) => {
      const fade = Math.pow(v, 6);
      return [q, q - .042 * fade, q - .055 * fade];
    }));
    const palmP = [
      [-.191, 0, 0, .021, -s * .004], [-.181, .035, .027, .016, s * .003],
      [-.158, .052, .038, .008, s * .010], [-.117, .056, .044, .007, s * .014],
      [-.073, .057, .043, .003, s * .012], [-.035, .049, .040, 0, s * .005],
      [.010, .041, .036], [.020, 0, 0]
    ];
    piece(hand, 'Curled fingers and thumb ' + side, clay,
      loft(palmP, 16),
      roll([[-s * .031, -.050, .012, 0, 0], [-s * .047, -.076, .034, .025, .022],
        [-s * .054, -.109, .038, .022, .022], [-s * .037, -.137, .048, .015, .014],
        [-s * .027, -.142, .051, 0, 0]], [0, 0, 1], [1, .94, .92]),
      [-.010, .010, .029].map(x => score(palmP,
        [[x * s, -.172], [(x + .003) * s, -.157], [(x + .004) * s, -.141]], .0018, [.83, .71, .66])));
    const grip = new Engine.Group();
    grip.name = 'grip' + side;
    grip.position.set(-s * .009, -.123, .055);
    hand.add(grip);
    grips[side] = grip;

    const leg = joint('leg' + side, 'torso', s * .122, -.024);
    const shin = joint('shin' + side, 'leg' + side, s * .011, -.285, .004);
    const thighP = [
      [-.311, 0, 0, .004, s * .010], [-.295, .068, .064, .004, s * .011],
      [-.267, .080, .079, .004, s * .010], [-.219, .082, .079, .003, s * .012],
      [-.116, .089, .09], [-.027, .093, .099], [.032, .068, .064], [.051, 0, 0]
    ];
    const cuffP = [
      [-.280, 0, 0, .004, s * .013], [-.278, .093, .092, .005, s * .014],
      [-.264, .108, .107, .007, s * .015], [-.247, .107, .105, .009, s * .014],
      [-.210, .117, .119, .005, s * .011], [-.143, .121, .125, -.005, s * .007],
      [-.070, .119, .125, -.005, s * .001], [-.017, .109, .111], [.022, .083, .085], [.043, 0, 0]
    ];
    piece(leg, 'Clay thigh ' + side, clay, loft(thighP, 14));
    piece(leg, 'Sculpted shorts leg and hip seam ' + side, shorts,
      loft(cuffP, 18, 2, ([x, y, z], u, v, q) => {
        const hem = .18 * Math.exp(-sq((y + .272) / .010));
        const fold = .045 * Math.sin(TAU * 6 * u + v * 9) * (1 - v);
        const hip = .085 * Math.exp(-sq((y + .067 - .015 * Math.cos(TAU * u)) / .018));
        return [q - hem - hip + fold, q - hem * .8 - hip * .8 + fold, q - hem - hip + fold];
      }, .039),
      score(cuffP, [[s * .051, -.232], [s * .077, -.203], [s * .093, -.163], [s * .101, -.115]],
        .0035, [.77, .82, .77]));

    const footP = [
      [-.335, 0, 0, .066], [-.335, .087, .134, .066, s * .009],
      [-.326, .102, .146, .068, s * .010], [-.305, .107, .145, .066, s * .009],
      [-.284, .101, .130, .058, s * .007], [-.251, .082, .102, .030, s * .004],
      [-.224, .073, .081, .009], [-.181, .068, .068, -.003],
      [-.119, .073, .072, -.010], [-.062, .079, .076, -.009],
      [-.015, .076, .075, .001], [.013, .062, .064, .004], [.025, 0, 0, .003]
    ];
    piece(shin, 'Calf and flattened bare foot ' + side, clay,
      loft(footP, 22, 1, ([x, y, z], u, v, q) => {
        const sole = .24 * (1 - clamp((y + .335) / .055, 0, 1));
        const knee = .17 * Math.exp(-sq((y - .010) / .011));
        return [q - .58 * (sole + knee), q - sole - knee, q - 1.06 * (sole + knee)];
      }),
      [-.035, -.005, .023, .048].map((x, i) => score(footP,
        [[x * s, -.319 + .002 * i], [(x + .003) * s, -.302 + .002 * i],
          [(x + .008) * s, -.289 + .001 * i]], .0023, [.82, .66, .59])));
  }

  const faceP = [
    [0, 0, 0, .026], [.013, .093, .103, .029], [.050, .171, .151, .035],
    [.102, .225, .185, .027], [.163, .275, .209, .013], [.229, .301, .222, .001],
    [.296, .298, .222, -.010], [.366, .294, .218, -.018], [.438, .292, .217, -.022],
    [.498, .280, .208, -.026], [.550, .248, .186, -.033], [.604, .188, .146, -.038],
    [.641, .109, .091, -.037], [.658, 0, 0, -.036]
  ];
  const noseP = [
    [.209, 0, 0, .211], [.215, .024, .023, .217], [.228, .052, .037, .226],
    [.246, .050, .043, .228], [.263, .036, .035, .220], [.278, .026, .024, .213],
    [.310, .021, .016, .204], [.329, 0, 0, .199]
  ];
  const faceClay = [
    loft(faceP, 36, 2, ([x, y, z], u, v, q) => {
      const blush = z > .06 ? Math.exp(-sq((Math.abs(x) - .198) / .074) - sq((y - .204) / .074)) : 0;
      const chinShade = .17 * Math.exp(-sq((y - .025) / .060));
      return [q - chinShade * .58, q - blush * .16 - chinShade, q - blush * .20 - chinShade];
    }),
    loft(noseP, 16, 2, (xyz, u, v, q) => [q, q * .89, q * .85]),
    score(noseP, [[-.039, .230], [-.031, .225], [-.021, .223]], .004, [.74, .55, .49]),
    score(noseP, [[.039, .230], [.032, .225], [.022, .223]], .004, [.74, .55, .49]),
    roll([[-.075, .130, .207, 0, 0], [-.037, .110, .216, .014, .008],
      [.016, .109, .218, .014, .009], [.067, .128, .208, 0, 0]], [0, 0, 1], [1, .91, .87])
  ];
  const faceInk = [
    roll([[-.100, .145, front(faceP, -.100, .145), 0, 0],
      [-.059, .128, front(faceP, -.059, .128) + .004, .0044, .004],
      [.006, .126, front(faceP, .006, .126) + .007, .0050, .0045],
      [.070, .137, front(faceP, .070, .137) + .005, .0058, .0040],
      [.111, .158, front(faceP, .111, .158) + .002, .002, .002]],
    [0, 0, 1], [.91, .72, .66])
  ];
  const whites = [], irises = [], brows = [];
  for (const s of [-1, 1]) {
    faceClay.push(
      blob(s * .296, .249, -.009, .076, .090, .057, [1, .89, .84], 18, 10),
      roll([[s * .311, .297, .031, 0, 0], [s * .342, .287, .036, .013, .010],
        [s * .347, .253, .031, .012, .010], [s * .319, .223, .040, 0, 0]], [0, 0, 1], [.84, .63, .55]),
      blob(s * .313, .238, .044, .022, .023, .013, [1, .88, .80], 10, 6)
    );
    const eyeX = s * .116, eyeY = .295 + (s === 1 ? .001 : .006), eyeW = .088;
    function span(u) {
      const b = Math.pow(Math.max(0, 1 - u * u), .73);
      const line = eyeY + .021 * u;
      return [line - .038 * b, line + .023 * b];
    }
    function eyeDepth(x, y) {
      const u = clamp(s * (x - eyeX) / eyeW, -1, 1);
      const [lo, hi] = span(u);
      const t = clamp((y - lo) / (hi - lo || 1), 0, 1);
      return front(faceP, x, y) + .0035 + .020 * (1 - u * u) * 4 * t * (1 - t);
    }
    whites.push(grid(6, 16, (u, v) => {
      const uu = 2 * u - 1, x = eyeX + s * eyeW * uu;
      const [lo, hi] = span(uu), y = lo + (hi - lo) * v;
      const shade = Math.pow(v, 4);
      return [x, y, eyeDepth(x, y), .95 - .12 * shade, .95 - .12 * shade, .94 - .11 * shade];
    }, false, s < 0));

    function eyeDisc(cx, cy, rx, ry, lift, tint) {
      return grid(4, 18, (u, v) => {
        const a = u * TAU;
        const x = cx + rx * Math.cos(a) * v;
        const [lo, hi] = span(clamp(s * (x - eyeX) / eyeW, -.998, .998));
        const y = clamp(cy + ry * Math.sin(a) * v, lo + .001, hi - .001);
        const q = 1 - .24 * Math.pow(v, 5);
        return [x, y, eyeDepth(x, y) + lift, ...tint.map(c => c * q)];
      }, true, true);
    }

    const ix = eyeX - .009, iy = eyeY + .003;
    irises.push(eyeDisc(ix, iy, .030, .033, .0018, [.91, .95, .88]));
    faceInk.push(eyeDisc(ix - .001, iy + .005, .016, .023, .0035, [.29, .32, .32]));
    whites.push(eyeDisc(ix - .009, iy + .011, .0065, .0065, .0048, [1, 1, 1]));

    const lid = [-1, -.72, -.33, .16, .61, 1].map(u => {
      const x = eyeX + s * eyeW * u, y = span(u)[1];
      return [x, y + .002, front(faceP, x, y) + .005, .003 + .009 * (1 - u * u), .0045];
    });
    faceClay.push(roll(lid, [0, 0, 1], [.85, .68, .62], 8));
    const brow = [[.033, .348], [.064, .351], [.113, .365], [.165, .389], [.211, .396]]
      .map(([ax, y], i) => {
        const x = s * ax;
        y += s === 1 ? -.004 : .004;
        return [x, y, front(faceP, x, y) + .008, [.003, .016, .017, .012, 0][i], [.002, .013, .014, .009, 0][i]];
      });
    brows.push(roll(brow, [0, 0, 1], [.77, .63, .56], 10));
  }
  piece(head, 'Cheeks, ears, nose and pressed eyelids', clay, faceClay);
  piece(head, 'Cream sclera and catchlights', white, whites);
  piece(head, 'Side-glancing olive irises', iris, irises);
  piece(head, 'Smirk and pupils', crease, faceInk);
  piece(head, 'Slanted clay brows', hair, brows);

  const hairP = [
    [.143, .235, .194, -.027], [.213, .294, .220, -.025], [.300, .318, .236, -.021],
    [.396, .322, .246, -.024], [.478, .315, .243, -.029], [.552, .283, .221, -.035],
    [.615, .226, .176, -.039], [.662, .149, .122, -.041], [.697, .071, .061, -.036], [.714, 0, 0, -.034]
  ];
  function shell(p, edge, rows = 14, sides = 28) {
    return grid(rows, sides, (u, v) => {
      const a = u * TAU, low = edge(a), y = low + (p[p.length - 1][0] - low) * v;
      const xyz = ring(at(p, y), a, .018);
      const q = .86 + .105 * v + .04 * Math.cos(a - .4) + .025 * Math.cos(7 * a - 8 * v);
      return [...xyz, q, q * .985, q * .972];
    }, true);
  }

  const frontLocks = [
    [[-.147, .637, .084, .001, .001], [-.191, .582, .153, .078, .050], [-.231, .489, .159, .050, .029], [-.279, .415, .105, 0, 0]],
    [[-.091, .667, .052, 0, 0], [-.120, .580, .183, .077, .046], [-.163, .488, .204, .050, .028], [-.211, .434, .171, 0, 0]],
    [[.013, .682, .032, 0, 0], [-.022, .593, .171, .080, .048], [-.077, .503, .218, .049, .030], [-.121, .450, .211, 0, 0]],
    [[.084, .667, .047, 0, 0], [.080, .588, .180, .064, .048], [.034, .505, .222, .045, .026], [-.028, .447, .215, 0, 0]],
    [[.139, .643, .079, 0, 0], [.169, .567, .176, .068, .043], [.139, .485, .207, .043, .024], [.099, .428, .205, 0, 0]],
    [[.187, .604, .058, 0, 0], [.232, .533, .130, .060, .037], [.244, .451, .162, .038, .023], [.217, .391, .168, 0, 0]],
    [[-.077, .607, -.018, 0, 0], [-.113, .680, .002, .067, .045], [-.162, .712, .013, .046, .028], [-.218, .743, .029, 0, 0]],
    [[.092, .622, -.052, 0, 0], [.146, .669, -.072, .065, .040], [.137, .718, -.082, .042, .028], [.093, .762, -.073, 0, 0]],
    [[-.214, .536, -.037, 0, 0], [-.264, .546, -.006, .063, .036], [-.321, .539, .009, .034, .025], [-.352, .553, .003, 0, 0]],
    [[.213, .533, -.053, 0, 0], [.265, .506, -.029, .056, .041], [.305, .464, -.009, .034, .024], [.347, .447, -.021, 0, 0]]
  ];
  const backLocks = [];
  for (let i = 0; i < 7; i++) {
    const a = 1.37 + i * .586, b = a + (i % 2 ? -.12 : .17);
    const rr = (r, z, y, w, d, angle = a) => [r * Math.sin(angle), y, -.031 + z * Math.cos(angle), w, d];
    backLocks.push(roll([
      rr(.145, .119, .651, 0, 0), rr(.285, .228, .509, .075, .032),
      rr(.318, .244, .347 + .018 * (i % 3), .058, .032, b), rr(.289, .224, .231 + .025 * (i % 2), 0, 0, b)
    ], [Math.sin(a), .17, Math.cos(a)], [.94, .92, .90]));
  }
  const tousle = piece(head, 'Tousled terracotta locks', hair,
    shell(hairP, a => .242 + .194 * Math.max(0, Math.cos(a)) + .014 * Math.sin(a * 5)),
    frontLocks.map((p, i) => roll(p, i === 8 ? [-.7, .3, .7] : i === 9 ? [.7, .3, .7] : [0, .2, 1],
      i % 3 === 1 ? [1, .97, .93] : [.96, .91, .88])),
    backLocks);

  const bob = piece(head, 'Optional clay hair bob', hair,
    shell(hairP, a => .183 + .247 * Math.pow(Math.max(0, Math.cos(a)), 2.5) + .014 * Math.sin(8 * a), 10, 24),
    frontLocks.slice(1, 5).map((p, i) => roll(p.map(([x, y, z, w, d]) =>
      [x + (i - 1.5) * .012, y - .020, z, w * 1.18, d * .77]), [0, .15, 1], [.91, .88, .87])),
    [-1, 1].map(s => roll([[s * .157, .625, -.017, 0, 0], [s * .287, .512, .075, .069, .038],
      [s * .324, .362, .079, .070, .037], [s * .308, .229, .071, .044, .030],
      [s * .270, .204, .092, 0, 0]], [s * .8, 0, .6], [.95, .91, .90])),
    roll([[.067, .653, -.035, 0, 0], [.067, .709, -.040, .079, .028],
      [.027, .739, -.039, .047, .019], [-.037, .762, -.031, 0, 0]], [0, .62, .78], [.95, .92, .91]));

  const capP = [
    [.375, .307, .227, -.025], [.431, .327, .255, -.026], [.502, .331, .254, -.032],
    [.575, .307, .234, -.038], [.639, .259, .197, -.043], [.691, .198, .154, -.047],
    [.725, .111, .089, -.047], [.744, .038, .035, -.046], [.747, 0, 0, -.046]
  ];
  const capEdge = a => .394 + .054 * (.5 + .5 * Math.cos(a));
  const capShortHair = piece(head, 'Cropped hair beneath cap', hair,
    shell(hairP, a => .224 + .198 * Math.max(0, Math.cos(a)) + .010 * Math.sin(6 * a), 8, 24));
  const cap = piece(head, 'Optional ochre recess cap', capMat,
    shell(capP, capEdge, 13),
    roll([[-.298, .455, .163, 0, 0], [-.237, .455, .213, .083, .014],
      [-.134, .447, .247, .114, .016], [0, .445, .254, .129, .016],
      [.134, .448, .247, .113, .015], [.245, .456, .204, .080, .012], [.298, .459, .159, 0, 0]],
    [0, 1, 0], [1, .986, .92], 12),
    blob(0, .748, -.046, .026, .014, .025, [1, .98, .93], 12, 6),
    [0, 1.12, -1.12, Math.PI].map(a => roll(
      [.03, .28, .53, .76, .93].map((v, i) => {
        const y = capEdge(a) + (.747 - capEdge(a)) * v;
        const [x, , z] = ring(at(capP, y), a, .018);
        return [x + .001 * Math.sin(a), y + .001, z + .001 * Math.cos(a), i === 4 ? 0 : .0036, .003];
      }), [Math.sin(a), .24, Math.cos(a)], [.81, .75, .61], 6)));

  const collider = new Engine.Mesh(new Engine.BoxGeometry(.385, 1.55, .267), clay);
  collider.name = 'Body collision proxy';
  collider.position.set(0, .775, .019);
  collider.visible = false;
  collider.userData.collisionProxy = true;
  root.add(collider);

  const palettes = {
    apricot: { clay: '#e7b5a0', hair: '#c99a84', shorts: '#91bdaa', smock: '#7eb8c9', cap: '#e8b84b' },
    warm: { clay: '#d99679', hair: '#a36f59', shorts: '#8ca87a', smock: '#e8b84b', cap: '#e8b84b' },
    biscuit: { clay: '#dfb89b', hair: '#ab806a', shorts: '#7eb8c9', smock: '#d8cdb8', cap: '#d8cdb8' }
  };
  const presets = {
    default: { palette: 'apricot', headwear: 'tousle', clothing: 'shorts' },
    ochre: { palette: 'warm', headwear: 'cap', clothing: 'smock' },
    seafoam: { palette: 'biscuit', headwear: 'bob', clothing: 'smock' }
  };
  const owns = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const variants = {
    palettes: Object.keys(palettes),
    headwear: ['tousle', 'cap', 'bob'],
    clothing: ['shorts', 'smock'],
    presets: Object.keys(presets)
  };
  data.variants = variants;
  data.selectVariant = (selection = 'default') => {
    const current = data.variant || presets.default;
    const next = typeof selection === 'string'
      ? (owns(presets, selection) ? presets[selection]
        : variants.headwear.includes(selection) ? { headwear: selection }
          : owns(palettes, selection) ? { palette: selection }
            : variants.clothing.includes(selection) ? { clothing: selection } : {})
      : selection && typeof selection === 'object' ? selection : {};
    const palette = owns(palettes, next.palette) ? next.palette : current.palette;
    const headwear = variants.headwear.includes(next.headwear) ? next.headwear : current.headwear;
    const clothing = variants.clothing.includes(next.clothing) ? next.clothing : current.clothing;
    const colors = palettes[palette];
    clay.color.set(colors.clay);
    hair.color.set(colors.hair);
    shorts.color.set(colors.shorts);
    smockMat.color.set(colors.smock);
    capMat.color.set(colors.cap);
    tousle.visible = headwear === 'tousle';
    bob.visible = headwear === 'bob';
    cap.visible = capShortHair.visible = headwear === 'cap';
    for (const part of outfit) part.visible = clothing === 'smock';
    data.variant = { palette, headwear, clothing };
    return { ...data.variant };
  };
  data.selectVariant();

  const continuity = {};
  for (const name of Object.keys(joints)) continuity[name] = [];
  for (const [name, parent] of Object.entries(parents)) {
    if (parent) {
      continuity[name].push(parent);
      continuity[parent].push(name);
    }
  }
  const forehead = new Engine.Group();
  forehead.name = 'foreheadContact';
  forehead.position.set(0, .389, .222);
  head.add(forehead);

  const detached = new Set();
  function connected(name) {
    if (!owns(joints, name)) return false;
    for (let object = joints[name]; object; object = object.parent) {
      if (object === root) return true;
    }
    return false;
  }
  function detach(name, destination) {
    if (!owns(joints, name) || detached.has(name)) return null;
    const part = joints[name];
    if (destination?.isObject3D) {
      for (let p = destination; p; p = p.parent) {
        if (p === root || p === part) return null;
      }
      destination.attach(part);
    } else {
      part.updateWorldMatrix(true, false);
      const world = part.matrixWorld.clone();
      part.removeFromParent();
      world.decompose(part.position, part.quaternion, part.scale);
    }
    detached.add(name);
    return part;
  }
  function reattach(name) {
    if (!detached.has(name)) return null;
    const part = joints[name];
    (parents[name] ? joints[parents[name]] : root).add(part);
    part.position.copy(rest[name]);
    part.rotation.set(0, 0, 0);
    part.scale.set(1, 1, 1);
    detached.delete(name);
    return part;
  }
  function makeChunk(surface = 'clay', size = .10) {
    const materials = { clay, hair, shorts, smock: smockMat, cap: capMat };
    const source = owns(materials, surface) ? materials[surface] : clay;
    const r = Number.isFinite(size) ? clamp(size, .025, .35) : .10;
    const chunk = new Engine.Mesh(loft([
      [-.51 * r, 0, 0], [-.46 * r, .52 * r, .41 * r, -.08 * r],
      [-.18 * r, .69 * r, .58 * r, -.04 * r], [.24 * r, .58 * r, .51 * r, .02 * r, .08 * r],
      [.50 * r, .30 * r, .28 * r, .04 * r, -.04 * r], [.58 * r, 0, 0]
    ], 11, 1, null, .10), source);
    chunk.name = 'Soft clay fragment';
    chunk.castShadow = chunk.receiveShadow = true;
    return chunk;
  }

  data.joints = joints;
  data.continuity = continuity;
  data.motion = [
    'walk cycle', 'one-leg hop', 'clay limp', 'attack swing', 'rock throw',
    'armless headbutt lunge', 'dodge roll', 'hit reaction', 'clay chunk splat', 'knockout collapse'
  ];
  data.spawn = { distribution: 'yard', facing: 'inward' };
  data.interactions = {
    verbs: ['move', 'pick up', 'strike', 'throw', 'headbutt', 'dodge', 'trigger hazard'],
    grips, forehead, continuity, detach, reattach, connected, makeChunk,
    capabilities: () => {
      const hands = ['L', 'R'].filter(side => connected('hand' + side));
      const feet = ['L', 'R'].filter(side => connected('shin' + side));
      return {
        hands, feet, canCarry: hands.length > 0, canHeadbutt: connected('head'),
        locomotion: feet.length === 2 ? 'walk' : feet.length === 1 ? 'hop' : 'immobile'
      };
    }
  };

  let phase = 0, breath = 0;
  data.tick = (dt, speed = 0) => {
    const delta = Number.isFinite(dt) ? clamp(dt, 0, .1) : 0;
    const velocity = Number.isFinite(speed) ? clamp(speed, 0, 9) : 0;
    const feet = Number(connected('shinL')) + Number(connected('shinR'));
    const walking = velocity > .1 && feet > 0;
    const weight = walking ? clamp(.30 + velocity * .30, 0, 1) : 0;
    phase = (phase + delta * (walking ? 4.1 + 2.35 * velocity : 0)) % TAU;
    breath = (breath + delta * 2.35) % TAU;
    const stride = Math.sin(phase);
    const rise = Math.sin(breath);
    if (connected('torso')) {
      torso.position.y = rest.torso.y + (walking ? .022 * weight * (1 - Math.cos(2 * phase)) : .006 * rise);
      torso.rotation.set(.087 * weight + .013 * rise, -.11 * stride * weight, .047 * Math.cos(phase) * weight);
    }
    if (connected('head')) {
      head.rotation.set(-.056 * weight + .017 * rise, .095 * stride * weight, -.026 * Math.cos(phase) * weight);
    }
    for (const [side, s] of sides) {
      const swing = s * stride;
      const set = (name, x, y, z) => {
        const key = name + side;
        if (connected(key)) joints[key].rotation.set(x, y, z);
      };
      set('arm', -.55 * swing * weight, -.055 * swing * weight, s * (.024 + .020 * rise));
      set('forearm', -.060 - (.15 + .24 * Math.max(0, swing)) * weight, 0, 0);
      set('hand', .025 * rise - .06 * weight, 0, 0);
      set('leg', .49 * swing * weight, 0, .028 * s * weight);
      set('shin', (.055 + .53 * Math.max(0, -swing)) * weight, 0, 0);
    }
  };
  return root;
}
// ===== END ASSET =====