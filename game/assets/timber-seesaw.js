import * as Engine from 'crayon/engine';
// ===== ASSET id=timber-seesaw label="Timber Seesaw" role=hazard =====
export function makeTimberSeesaw() {
  const root = new Engine.Group();
  root.name = 'Timber Seesaw';
  root.userData.assetId = 'timber-seesaw';
  // The space beneath the moving ends is open; only the timber and stand collide.
  root.userData.collider = 'pass';

  const halfLength = 3.5, halfWidth = 0.435, halfThickness = 0.103;
  const timberY = 0.118, gripX = 2.84, gripTop = 0.489, gripRadius = 0.037;
  const rest = 0.13;
  const axleY = 1.62 - gripX * Math.sin(rest) - gripTop * Math.cos(rest) - gripRadius;

  const gradientMap = new Engine.DataTexture(new Uint8Array([
    108, 108, 108, 255, 159, 159, 159, 255,
    209, 209, 209, 255, 255, 255, 255, 255
  ]), 4, 1, Engine.RGBAFormat);
  gradientMap.minFilter = gradientMap.magFilter = Engine.NearestFilter;
  gradientMap.needsUpdate = true;

  function random(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function paintedTexture(width, height, paint) {
    const canvas = typeof document !== 'undefined' ? document.createElement('canvas')
      : typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(width, height) : null;
    if (!canvas) return null;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.scale(0.5, 0.5);
    paint(ctx);
    const texture = new Engine.CanvasTexture(canvas);
    texture.colorSpace = Engine.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  // Atlas: upper face, two long edges, underside, and end grain.
  const panels = [
    [8, 8, 2032, 288], [8, 312, 2032, 100], [8, 428, 2032, 100],
    [8, 544, 2032, 152], [16, 728, 480, 236]
  ];
  const finishes = {
    schoolyard: {
      grain: ['#b08759', '#d1ad7c', '#aa8056'],
      gold: '#d9b66b', red: '#bf8069', blue: '#7fa9a9', pale: '#a4bbb0',
      tint: 0xffffff, iron: 0xffffff
    },
    'sun-bleached': {
      grain: ['#ba9b74', '#dcc6a3', '#bc9e76'],
      gold: '#dbbc79', red: '#cb9a7e', blue: '#a1babc', pale: '#bcc9b7',
      tint: 0xc7b091, iron: 0xffefd4
    },
    'coral repaint': {
      grain: ['#ae8058', '#cfaa7b', '#a17a56'],
      gold: '#d8b369', red: '#ca806b', blue: '#b57564', pale: '#dfa58c',
      tint: 0xc58a70, iron: 0xf3e6c9
    }
  };

  function timberMap(finish) {
    const rand = random(39823);
    return paintedTexture(1024, 512, ctx => {
      function ribbon(w, h, a, b, color, start = 0, end = 1) {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (let i = 0; i <= 60; i++) {
          const u = i / 60, pinched = Math.sin(Math.PI * u) ** 0.32;
          const x = w * (start + u * (end - start));
          const y = h * (a + (b - a) * (1 - pinched) * 0.46
            + (rand() - 0.5) * 0.024 + Math.sin(u * 38) * 0.007);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        for (let i = 60; i >= 0; i--) {
          const u = i / 60, pinched = Math.sin(Math.PI * u) ** 0.32;
          ctx.lineTo(w * (start + u * (end - start)),
            h * (b - (b - a) * (1 - pinched) * 0.46 + (rand() - 0.5) * 0.024));
        }
        ctx.closePath();
        ctx.fill();
      }

      function splinter(x, y, length, breadth, color) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + length * 0.19, y - breadth * 0.43);
        ctx.lineTo(x + length * 0.63, y - breadth * 0.25);
        ctx.lineTo(x + length, y + breadth * 0.1);
        ctx.lineTo(x + length * 0.42, y + breadth * 0.61);
        ctx.lineTo(x + length * 0.1, y + breadth * 0.23);
        ctx.closePath();
        ctx.fill();
      }

      panels.forEach(([px, py, w, h], face) => {
        ctx.save();
        ctx.translate(px, py);
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.clip();

        const ground = ctx.createLinearGradient(0, 0, 0, h);
        ground.addColorStop(0, face === 3 ? '#826046' : finish.grain[0]);
        ground.addColorStop(0.30, face === 3 ? '#a07b55' : finish.grain[1]);
        ground.addColorStop(0.78, face === 0 ? '#c19a6c' : '#ab855c');
        ground.addColorStop(1, face === 0 ? finish.grain[2] : '#79583f');
        ctx.fillStyle = ground;
        ctx.fillRect(0, 0, w, h);

        if (face === 0) {
          ribbon(w, h, 0.035, 0.157, finish.gold, 0.006, 0.99);
          ribbon(w, h, 0.174, 0.251, finish.red, 0.018, 0.988);
          ribbon(w, h, 0.289, 0.517, finish.blue, 0.064, 0.977);
          ribbon(w, h, 0.509, 0.667, finish.pale, 0.02, 0.96);
          ribbon(w, h, 0.659, 0.729, finish.blue, 0.101, 0.94);
          ribbon(w, h, 0.769, 0.829, finish.red, 0.014, 0.989);
          ribbon(w, h, 0.856, 0.940, finish.gold, 0.004, 0.992);
        } else if (face < 3) {
          ribbon(w, h, 0.073, 0.30, face === 1 ? finish.blue : finish.red, 0.01, 0.99);
          ribbon(w, h, 0.34, 0.45, finish.gold, 0.023, 0.98);
          ribbon(w, h, 0.48, 0.55, finish.blue, 0.23, 0.72);
        }

        if (face !== 4) {
          for (let i = 0; i < (face === 0 ? 152 : 80); i++) {
            const seat = i < 48 && face === 0;
            const x = seat
              ? w * ((i % 2 ? 0.885 : 0.099) + (rand() - 0.5) * 0.153)
              : rand() * w;
            const y = rand() * h;
            const len = 7 + rand() ** 2 * (seat ? 131 : 202);
            const breadth = 0.6 + rand() ** 2 * (face === 0 ? 21 : 8);
            splinter(x, y, len, breadth, i % 5 === 0 ? '#976e4c'
              : i % 3 === 0 ? finish.grain[0] : finish.grain[1]);
            if (i % 5 === 0) splinter(x + 3, y + 1, len * 0.73, breadth * 0.46, '#dfbe8d');
          }

          for (let i = 0; i < (face === 0 ? 490 : 235); i++) {
            const x = rand() * w, y = rand() * h, l = 13 + rand() ** 2 * 390;
            const wave = (rand() - 0.5) * h * 0.063;
            ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,224,167,0.28)' : 'rgba(79,49,33,0.23)';
            ctx.lineWidth = 0.6 + rand() * 1.32;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.bezierCurveTo(x + l * 0.34, y + wave, x + l * 0.72, y - wave, x + l, y + wave * 0.35);
            ctx.stroke();
          }

          const knots = face === 0 ? [[0.354, 0.699, 29], [0.818, 0.322, 18]]
            : face === 1 ? [[0.628, 0.6, 43]] : [[0.47, 0.57, 29]];
          knots.forEach(([x, y, size]) => {
            ctx.save();
            ctx.translate(x * w, y * h);
            ctx.rotate(-0.048);
            for (let j = 0; j < 5; j++) {
              ctx.strokeStyle = j % 2 ? 'rgba(237,196,139,0.48)' : 'rgba(105,68,44,0.49)';
              ctx.lineWidth = 1.45;
              ctx.beginPath();
              ctx.ellipse(j * 1.7, -j * 0.22, 4.5 + j * size / 4, 1.5 + j * 1.68, 0, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.restore();
          });

          // Split tails on the sawn tips. The scars die out along the grain.
          for (let i = 0; i < 9; i++) {
            const y = (0.08 + rand() * 0.83) * h, l = 22 + rand() * 94;
            splinter(i % 2 ? w - l + 3 : -3, y, l, 0.8 + rand() * 2, '#73513b');
          }
        } else {
          for (let i = 0; i < 34; i++) {
            const s = i * 12;
            ctx.strokeStyle = i % 3 ? 'rgba(96,66,45,0.37)' : 'rgba(235,194,133,0.46)';
            ctx.lineWidth = 1.4 + rand() * 2.2;
            ctx.beginPath();
            ctx.moveTo(-22, -80 + s);
            ctx.bezierCurveTo(w * 0.29, h * 0.87 + s * 0.56, w * 0.60, h * 0.94 + s * 0.77, w + 24, -38 + s);
            ctx.stroke();
          }
          for (let i = 0; i < 44; i++) splinter(rand() * w, rand() * h, 8 + rand() * 29, 1.3, '#b68c62');
        }

        for (let i = 0; i < 200; i++) {
          ctx.fillStyle = i % 3 ? 'rgba(66,47,33,0.16)' : 'rgba(247,221,174,0.28)';
          ctx.fillRect(rand() * w, rand() * h, 0.7 + rand() * 4.7, 0.8 + rand() * 1.6);
        }
        ctx.restore();
      });
    });
  }

  function cheekMap() {
    const rand = random(7401);
    return paintedTexture(256, 256, ctx => {
      const rust = ctx.createLinearGradient(32, 20, 472, 512);
      rust.addColorStop(0, '#b17a59');
      rust.addColorStop(0.5, '#995c48');
      rust.addColorStop(1, '#604537');
      ctx.fillStyle = rust;
      ctx.fillRect(0, 0, 512, 512);

      const enamel = ctx.createLinearGradient(132, 110, 360, 498);
      enamel.addColorStop(0, '#a1bca8');
      enamel.addColorStop(0.47, '#7baaa2');
      enamel.addColorStop(1, '#648e85');
      ctx.fillStyle = enamel;
      ctx.beginPath();
      for (let side = 0; side < 2; side++) {
        for (let j = 0; j <= 26; j++) {
          const q = (side ? 26 - j : j) / 26;
          const y = 141 + q * 321 + rand() * 9;
          const x = 256 + (side ? 1 : -1) * (53 + 151 * q + (rand() - 0.5) * 22);
          if (!side && !j) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
      }
      ctx.closePath();
      ctx.fill();

      const freckles = ['#aa7759', '#935c46', '#704939', '#c18b61', '#b7c1a5', '#5e8b7f'];
      for (let i = 0; i < 490; i++) {
        const x = rand() * 512, y = rand() * 512;
        const edge = 46 + Math.max(0, y - 122) * 0.45;
        const fringe = Math.abs(Math.abs(x - 256) - edge) < 35 || y > 426 || y < 136;
        const size = 0.85 + rand() ** 2 * (fringe ? 17 : 5);
        ctx.fillStyle = freckles[i % freckles.length];
        ctx.globalAlpha = fringe ? 0.75 : 0.40;
        ctx.beginPath();
        ctx.moveTo(x - size * 0.65, y + size * 0.24);
        ctx.lineTo(x - size * 0.16, y - size * 0.67);
        ctx.lineTo(x + size * 0.69, y - size * 0.34);
        ctx.lineTo(x + size * 0.45, y + size * 0.58);
        ctx.lineTo(x - size * 0.18, y + size * 0.47);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    });
  }

  const maps = { schoolyard: timberMap(finishes.schoolyard) };
  const toon = (color, properties = {}) => new Engine.MeshToonMaterial({ color, gradientMap, ...properties });
  const wood = toon(maps.schoolyard ? 0xffffff : finishes.schoolyard.grain[1], { map: maps.schoolyard });
  const cheekTexture = cheekMap();
  const enamel = toon(cheekTexture ? 0xffffff : 0x83a69a, { map: cheekTexture });
  const oxidized = toon(0xffffff, { vertexColors: true });
  const rust = toon(0x97634e);
  const shadowIron = toon(0x5c493c);
  const wornPin = toon(0xb88d66);

  function mesh(parent, geometry, material, name, x = 0, y = 0, z = 0) {
    const part = new Engine.Mesh(geometry, material);
    part.name = name;
    part.position.set(x, y, z);
    part.castShadow = part.receiveShadow = true;
    parent.add(part);
    return part;
  }

  function repeats(parent, geometry, material, name, locations) {
    const part = new Engine.InstancedMesh(geometry, material, locations.length);
    part.name = name;
    const matrix = new Engine.Matrix4();
    locations.forEach(([x, y, z], i) => {
      part.setMatrixAt(i, matrix.makeTranslation(x, y, z));
    });
    part.instanceMatrix.needsUpdate = true;
    part.castShadow = part.receiveShadow = true;
    parent.add(part);
    return part;
  }

  function uvFor(face, s, t) {
    const [x, y, w, h] = panels[face];
    return [(x + 5 + s * (w - 10)) / 2048, 1 - (y + 5 + t * (h - 10)) / 1024];
  }

  function plankGeometry() {
    // End bevels are lofted in X; the four long corners have round cross-sections.
    const sections = [
      [-3.5, .043, .027, -.94, 0], [-3.488, .02, .013, -.65, 0],
      [-3.458, .004, .002, -.19, 0], [-3.36, 0, 0, 0, -.003],
      [-2.46, .004, 0, 0, -.004], [-1.28, .001, .002, 0, .003],
      [0, 0, 0, 0, .004], [1.37, .003, 0, 0, -.003],
      [2.52, .002, .001, 0, .002], [3.37, .001, 0, 0, .002],
      [3.457, .005, .002, .19, .002], [3.489, .021, .014, .65, .002],
      [3.5, .041, .026, .94, .002]
    ];
    const positions = [], normals = [], uvs = [];
    const ring = sections.map(([x, dw, dt, nx, offset]) => {
      const hw = halfWidth - dw, ht = halfThickness - dt;
      const r = 0.029;
      return Array.from({ length: 16 }, (_, i) => {
        const quadrant = Math.floor(i / 4);
        const a = (quadrant + (i % 4) / 3) * Math.PI / 2;
        const sy = Math.sin(a), sz = Math.cos(a), f = Math.sqrt(1 - nx * nx);
        return {
          x, y: (quadrant < 2 ? 1 : -1) * (ht - r) + r * sy,
          z: (quadrant === 0 || quadrant === 3 ? 1 : -1) * (hw - r) + r * sz + offset,
          n: [nx, sy * f, sz * f]
        };
      });
    });
    function vertex(p, face, capNormal) {
      positions.push(p.x, p.y, p.z);
      normals.push(...(capNormal || p.n));
      const s = face === 4 ? (p.z / halfWidth + 1) * 0.5 : p.x / (2 * halfLength) + 0.5;
      const t = face === 0 || face === 3 ? (1 - p.z / halfWidth) * 0.5
        : (1 - p.y / (face === 4 ? halfThickness : halfThickness - 0.029)) * 0.5;
      uvs.push(...uvFor(face, s, Engine.MathUtils.clamp(t, 0, 1)));
    }
    for (let j = 0; j < ring.length - 1; j++) {
      for (let i = 0; i < 16; i++) {
        const next = (i + 1) % 16;
        const face = i < 7 ? 0 : i === 7 ? 1 : i < 15 ? 3 : 2;
        const a = ring[j][i], b = ring[j + 1][i], c = ring[j + 1][next], d = ring[j][next];
        for (const p of [a, b, c, a, c, d]) vertex(p, face);
      }
    }
    [ring[0], ring[ring.length - 1]].forEach((rim, index) => {
      const center = { x: rim[0].x, y: 0, z: 0 };
      const n = [index ? 1 : -1, 0, 0];
      for (let i = 0; i < 16; i++) {
        const next = (i + 1) % 16;
        for (const p of [center, rim[index ? next : i], rim[index ? i : next]]) vertex(p, 4, n);
      }
    });
    const geometry = new Engine.BufferGeometry();
    geometry.setAttribute('position', new Engine.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new Engine.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new Engine.Float32BufferAttribute(uvs, 2));
    return geometry;
  }

  function extrude(shape, depth, bevel, segments = 5) {
    return new Engine.ExtrudeGeometry(shape, {
      depth, steps: 1, curveSegments: segments, bevelEnabled: true,
      bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2
    });
  }

  function roundedRect(w, h, r) {
    const x = w / 2, y = h / 2, path = new Engine.Shape();
    path.moveTo(-x + r, -y);
    path.lineTo(x - r, -y);
    path.quadraticCurveTo(x, -y, x, -y + r);
    path.lineTo(x, y - r);
    path.quadraticCurveTo(x, y, x - r, y);
    path.lineTo(-x + r, y);
    path.quadraticCurveTo(-x, y, -x, y - r);
    path.lineTo(-x, -y + r);
    path.quadraticCurveTo(-x, -y, -x + r, -y);
    return path;
  }

  function plate(w, d, height, bevel) {
    return extrude(roundedRect(w, d, 0.062), height - bevel * 2, bevel, 3)
      .rotateX(-Math.PI / 2).translate(0, bevel, 0);
  }

  function cylinderZ(r1, r2, depth, sides = 16) {
    return new Engine.CylinderGeometry(r1, r2, depth, sides).rotateX(Math.PI / 2);
  }

  const beam = new Engine.Group();
  beam.name = 'beamPivot';
  beam.position.y = axleY;
  beam.rotation.z = rest;
  root.add(beam);
  mesh(beam, plankGeometry(), wood, 'Sun-worn striped timber', 0, timberY);

  const cheek = new Engine.Shape();
  cheek.moveTo(-0.517, 0.055);
  cheek.quadraticCurveTo(-0.556, 0.056, -0.535, 0.115);
  cheek.lineTo(-0.222, axleY - 0.113);
  cheek.quadraticCurveTo(-0.183, axleY + 0.045, -0.113, axleY + 0.092);
  cheek.bezierCurveTo(-0.052, axleY + 0.138, 0.073, axleY + 0.126, 0.134, axleY + 0.075);
  cheek.quadraticCurveTo(0.187, axleY + 0.031, 0.217, axleY - 0.107);
  cheek.lineTo(0.525, 0.112);
  cheek.quadraticCurveTo(0.548, 0.058, 0.507, 0.055);
  cheek.closePath();

  const cheekDepth = 0.093, cheekZ = 0.38;
  const cheekGeo = extrude(cheek, cheekDepth, 0.018).translate(0, 0, -cheekDepth / 2);
  const cheekPositions = cheekGeo.getAttribute('position'), cheekUV = cheekGeo.getAttribute('uv');
  for (let i = 0; i < cheekUV.count; i++) {
    cheekUV.setXY(i, 0.5 + cheekPositions.getX(i) / 1.145, cheekPositions.getY(i) / 0.90);
  }

  const shoe = plate(1.226, 0.252, 0.077, 0.014);
  const pinCollar = cylinderZ(0.151, 0.151, 0.035);
  const pinBoss = new Engine.LatheGeometry([
    new Engine.Vector2(0, 0), new Engine.Vector2(.114, 0),
    new Engine.Vector2(.114, .034), new Engine.Vector2(.096, .057),
    new Engine.Vector2(.063, .064), new Engine.Vector2(0, .064)
  ], 16).rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const stand = mesh(root, cheekGeo, enamel, 'Flared enamel cheek', 0, 0, side * cheekZ);
    if (side < 0) stand.rotation.y = Math.PI;
    mesh(root, shoe, rust, 'Flared ground shoe', 0, 0, side * cheekZ);
    mesh(root, pinCollar, shadowIron, 'Axle collar', 0, axleY, side * 0.442);
    const boss = mesh(root, pinBoss, rust, 'Rounded axle boss', 0, axleY, side * 0.454);
    if (side < 0) boss.rotation.y = Math.PI;
    mesh(root, cylinderZ(0.053, 0.053, 0.02, 8), wornPin,
      'Peened axle head', 0, axleY, side * 0.520);
  }

  const anchorPositions = [];
  for (const z of [-cheekZ, cheekZ]) {
    for (const x of [-0.521, 0.521]) anchorPositions.push([x, 0.086, z]);
  }
  repeats(root, new Engine.CylinderGeometry(.041, .050, .020, 8), shadowIron, 'Foot fasteners', anchorPositions);
  mesh(root, cylinderZ(.083, .083, .93), shadowIron, 'Through pin', 0, axleY);
  mesh(beam, cylinderZ(.127, .127, .618), rust, 'Moving axle sleeve');
  mesh(beam, plate(.658, .566, .073, .014), shadowIron, 'Timber saddle', 0, -.041);

  const grip = new Engine.CurvePath();
  const g = (y, z) => new Engine.Vector3(0, y, z);
  grip.add(new Engine.LineCurve3(g(.211, -.283), g(.414, -.283)));
  grip.add(new Engine.QuadraticBezierCurve3(g(.414, -.283), g(gripTop, -.283), g(gripTop, -.209)));
  grip.add(new Engine.LineCurve3(g(gripTop, -.209), g(gripTop, .209)));
  grip.add(new Engine.QuadraticBezierCurve3(g(gripTop, .209), g(gripTop, .283), g(.414, .283)));
  grip.add(new Engine.LineCurve3(g(.414, .283), g(.211, .283)));
  const gripTube = new Engine.TubeGeometry(grip, 36, gripRadius, 8);
  const gripPos = gripTube.getAttribute('position'), gripNorm = gripTube.getAttribute('normal');
  const metalColors = [];
  const bare = new Engine.Color(0xb78e6c), oxide = new Engine.Color(0x855643), pit = new Engine.Color(0x553d34);
  const rand = random(687);
  for (let i = 0; i < gripPos.count; i++) {
    const y = gripPos.getY(i), z = gripPos.getZ(i);
    const polished = y > 0.455 && Math.abs(z) < 0.195 ? 0.53 : 0.045;
    const c = oxide.clone().lerp(bare,
      Engine.MathUtils.clamp(polished + gripNorm.getY(i) * 0.14 + rand() * 0.25, 0, 1));
    if (rand() > 0.86) c.lerp(pit, 0.33);
    metalColors.push(c.r, c.g, c.b);
  }
  gripTube.setAttribute('color', new Engine.Float32BufferAttribute(metalColors, 3));
  repeats(beam, gripTube, oxidized, 'Rusty bent grab bars', [[-gripX, 0, 0], [gripX, 0, 0]]);

  const washers = [], timberPins = [];
  for (const side of [-1, 1]) {
    for (const z of [-0.283, 0.283]) washers.push([side * gripX, 0.222, z]);
    for (const z of [-0.256, 0.256]) timberPins.push([side * 3.28, 0.222, z]);
    for (const z of [-0.197, 0.197]) timberPins.push([side * 0.241, 0.222, z]);
  }
  repeats(beam, new Engine.CylinderGeometry(.061, .077, .023, 12), rust, 'Grab bar sockets', washers);
  repeats(beam, new Engine.CylinderGeometry(.022, .029, .013, 9), wornPin, 'Flush timber rivets', timberPins);

  const stop = new Engine.Shape();
  stop.moveTo(-0.215, 0.026);
  stop.bezierCurveTo(-0.209, -0.366, 0.209, -0.366, 0.215, 0.026);
  stop.lineTo(0.151, 0.026);
  stop.bezierCurveTo(0.139, -0.273, -0.139, -0.273, -0.151, 0.026);
  stop.closePath();
  const stopGeo = extrude(stop, 0.166, 0.012, 9).translate(0, 0, -0.083);
  repeats(beam, stopGeo, shadowIron, 'Curved under-end bumpers', [[-3.174, 0, 0], [3.174, 0, 0]]);
  repeats(beam, plate(.479, .245, .032, .008), rust, 'Bumper mounting straps',
    [[-3.174, -.012, 0], [3.174, -.012, 0]]);

  function proxy(parent, name, w, h, d, x, y, z) {
    const part = new Engine.Mesh(new Engine.BoxGeometry(w, h, d), shadowIron);
    part.name = name;
    part.position.set(x, y, z);
    part.visible = false;
    part.userData.collisionProxy = true;
    parent.add(part);
  }

  proxy(beam, 'Moving timber collision', 6.884, 0.193, 0.807, 0, timberY, 0);
  for (const side of [-1, 1]) {
    proxy(root, 'Shoe collision', 1.13, .068, .225, 0, .034, side * cheekZ);
    proxy(root, 'Lower cheek collision', .723, .257, .091, 0, .196, side * cheekZ);
    proxy(root, 'Upper cheek collision', .359, .462, .091, 0, .555, side * cheekZ);
  }

  const data = root.userData;
  data.variants = Object.keys(finishes);
  data.variant = 'schoolyard';
  data.setVariant = name => {
    if (!data.variants.includes(name) || !Object.hasOwn(finishes, name)) return false;
    if (name === data.variant) return true;
    const finish = finishes[name];
    if (!Object.hasOwn(maps, name)) maps[name] = timberMap(finish);
    wood.map = maps[name];
    wood.color.set(wood.map ? 0xffffff : finish.grain[1]);
    wood.needsUpdate = true;
    enamel.color.set(finish.iron);
    rust.color.set(0x97634e).multiply(new Engine.Color(finish.tint));
    data.variant = name;
    return true;
  };

  const endZone = 1.86;
  let raised = 1;
  let stroke = null;
  const worldRotation = new Engine.Quaternion();
  const zAxis = new Engine.Vector3(0, 0, 1);

  function deckPoint(x = 0, z = 0, target = new Engine.Vector3()) {
    return beam.localToWorld(target.set(
      Number.isFinite(x) ? x : 0, timberY + halfThickness, Number.isFinite(z) ? z : 0
    ));
  }

  // Call step/slam on new contact, not every overlap frame. Pass beam-local x.
  // Riders are the bodies currently supported by the timber: [{ body, x, z? }].
  // The launch event supplies world-space position and velocity for the game to apply.
  function start(mode, contact, scripted) {
    if (stroke || !contact || typeof contact !== 'object') return false;
    const x = scripted && contact.x === undefined ? raised * gripX : contact.x;
    if (!Number.isFinite(x) || x * raised < endZone || Math.abs(x) > halfLength + 0.08) return false;
    const low = -raised;
    const riders = [], seen = new Set();
    for (const rider of Array.isArray(contact.riders) ? contact.riders : []) {
      if (!rider || rider.body == null || seen.has(rider.body) || !Number.isFinite(rider.x)
        || rider.x * low < endZone || Math.abs(rider.x) > halfLength + 0.08) continue;
      const z = Number.isFinite(rider.z) ? rider.z : 0;
      if (Math.abs(z) > halfWidth + 0.09) continue;
      seen.add(rider.body);
      riders.push({ body: rider.body, x: rider.x, z });
    }
    const flip = mode === 'slam' ? 0.151 : 0.225;
    stroke = {
      mode, riders, low, flip, time: 0,
      settle: 0.245, release: flip * 0.65, released: false,
      from: raised * rest, to: low * rest,
      onLaunch: typeof contact.onLaunch === 'function' ? contact.onLaunch : null
    };
    return true;
  }

  function strokeAngle(s, time) {
    if (time <= s.flip) {
      const t = time / s.flip;
      return Engine.MathUtils.lerp(s.from, s.to, t * t * (3 - 2 * t));
    }
    // A small inward rebound keeps the bumper from sinking below the dirt.
    const t = Math.min(1, (time - s.flip) / s.settle);
    return s.to * (1 - 0.13 * Math.sin(Math.PI * 2 * t) ** 2 * (1 - t) ** 2);
  }

  function tick(dt) {
    if (!stroke || !Number.isFinite(dt) || dt <= 0) return;
    const s = stroke;
    const duration = s.flip + s.settle;
    s.time = Math.min(duration, s.time + dt);
    beam.rotation.z = strokeAngle(s, s.time);

    if (!s.released && s.time >= s.release) {
      s.released = true;
      const releaseAngle = strokeAngle(s, s.release);
      root.getWorldQuaternion(worldRotation);
      for (const rider of s.riders) {
        const reach = Engine.MathUtils.clamp((Math.abs(rider.x) - endZone) / (halfLength - endZone), 0, 1);
        const hard = s.mode === 'slam';
        const position = new Engine.Vector3(rider.x, timberY + halfThickness, rider.z)
          .applyAxisAngle(zAxis, releaseAngle).add(beam.position);
        root.localToWorld(position);
        const velocity = new Engine.Vector3(
          s.low * (hard ? 1.8 : 1.16), (hard ? 10.8 : 8.2) + reach * 1.35, 0
        ).applyQuaternion(worldRotation);
        const event = { type: 'launch', body: rider.body, position, velocity, mode: s.mode };
        if (s.onLaunch) s.onLaunch(event);
        root.dispatchEvent(event);
      }
    }

    if (stroke === s && s.time >= duration) {
      raised = s.low;
      beam.rotation.z = raised * rest;
      stroke = null;
    }
  }

  data.tick = tick;
  data.motion = {
    pivot: beam,
    axis: 'z',
    restAngle: rest,
    endZone,
    get angle() { return beam.rotation.z; },
    get raisedEnd() { return (stroke ? stroke.low : raised) > 0 ? 'east' : 'west'; },
    get moving() { return stroke !== null; },
    deckPoint,
    reset() {
      stroke = null;
      raised = 1;
      beam.rotation.z = rest;
    }
  };
  data.interactions = {
    step: contact => start('step', contact, false),
    slam: contact => start('slam', contact, false),
    trigger: (contact = {}) => start(contact?.mode === 'slam' ? 'slam' : 'step', contact, true)
  };

  return root;
}
// ===== END ASSET =====