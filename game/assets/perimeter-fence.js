import * as Engine from 'crayon/engine';
// ===== ASSET id=perimeter-fence label="Rusty Yard Fence" role=obstacle =====

const BAY = 5.6;
const HEIGHT = 2.88;
const V = (x, y, z) => new Engine.Vector3(x, y, z);
const C = hex => new Engine.Color(hex).toArray();
const lerp = Engine.MathUtils.lerp;
const gray = k => [k, k, k];
const white = [1, 1, 1];
const shade = (c, k) => c.map(v => v * k);
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hash(x, y, seed) {
  let h = Math.imul(x + 177, 0x1f123bb5) ^ Math.imul(y + 53, 0x5f356495) ^ seed;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(u, v, nx, ny, seed) {
  const x = u * nx, y = v * ny;
  const i = Math.floor(x), j = Math.floor(y);
  const a = x - i, b = y - j;
  const sx = a * a * (3 - 2 * a), sy = b * b * (3 - 2 * b);
  const at = (k, l) => hash(k % nx, l % ny, seed);
  return lerp(lerp(at(i, j), at(i + 1, j), sx),
    lerp(at(i, j + 1), at(i + 1, j + 1), sx), sy);
}

function weatherMap(paint) {
  const w = 128, h = 256, data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w, v = y / h, j = 4 * (x + y * w);
      const a = noise(u, v, 7, 12, 51);
      const b = noise(u, v, 21, 45, 192);
      const f = hash(x, y, 921);
      const wear = .63 * a + .27 * b + .1 * f;
      let col, grain;
      if (paint) {
        const streak = noise(u, v, 56, 9, 45);
        col = wear > .675 ? mix([156, 103, 73], [99, 64, 47], b * .85)
          : wear > .633 ? mix([184, 156, 115], [212, 192, 147], f * .55)
            : mix([139, 167, 149], [181, 197, 173], a * .8 + streak * .2);
        grain = (f - .5) * 11 + (streak - .5) * 8;
        if (wear > .57 && f > .972) grain -= 30;
      } else {
        col = wear > .72 ? mix([170, 166, 133], [133, 141, 98], b)
          : mix([176, 166, 147], [206, 198, 178], a * .82 + b * .18);
        grain = (f - .5) * 22 + (b - .5) * 9;
        if (f < .024) grain -= 29;
      }
      for (let k = 0; k < 3; k++) data[j + k] = Math.max(0, Math.min(255, col[k] + grain));
      data[j + 3] = 255;
    }
  }
  const tex = new Engine.DataTexture(data, w, h, Engine.RGBAFormat);
  tex.colorSpace = Engine.SRGBColorSpace;
  tex.wrapS = tex.wrapT = Engine.RepeatWrapping;
  tex.minFilter = Engine.LinearMipmapLinearFilter;
  tex.magFilter = Engine.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

let maps;
function sharedMaps() {
  if (!maps) {
    const ramp = new Engine.DataTexture(new Uint8Array([96, 158, 213, 255]), 4, 1, Engine.RedFormat);
    ramp.minFilter = ramp.magFilter = Engine.NearestFilter;
    ramp.generateMipmaps = false;
    ramp.needsUpdate = true;
    maps = { ramp, paint: weatherMap(true), stone: weatherMap(false) };
  }
  return maps;
}

// Batch each surface; the rails on a full border still use just one draw mesh.
function batch() {
  const p = [], n = [], c = [], uv = [], ix = [];
  function vertex(pos, norm, col, u = 0, v = 0) {
    const i = p.length / 3;
    p.push(pos.x, pos.y, pos.z);
    n.push(norm.x, norm.y, norm.z);
    c.push(...col);
    uv.push(u, v);
    return i;
  }
  function face(a, b, d, ca, cb = ca, cd = ca, ta = [0, 0], tb = ta, td = ta) {
    const normal = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
    ix.push(vertex(a, normal, ca, ...ta), vertex(b, normal, cb, ...tb),
      vertex(d, normal, cd, ...td));
  }
  function mesh(name, material, parent) {
    if (!ix.length) return;
    const g = new Engine.BufferGeometry();
    g.setAttribute('position', new Engine.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new Engine.Float32BufferAttribute(n, 3));
    g.setAttribute('color', new Engine.Float32BufferAttribute(c, 3));
    g.setAttribute('uv', new Engine.Float32BufferAttribute(uv, 2));
    g.setIndex(ix);
    g.computeBoundingSphere();
    const m = new Engine.Mesh(g, material);
    m.name = name;
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
  }
  return { vertex, face, mesh, ix };
}

function sweep(b, points, sides, radius, color, phase = 0, cap = false) {
  let frame, length = 0;
  const rings = [], tangents = [];
  const last = points.length - 1;
  for (let k = 0; k <= last; k++) {
    const p = points[k], t = k / last;
    if (k) length += p.distanceTo(points[k - 1]);
    const axis = points[Math.min(k + 1, last)].clone()
      .sub(points[Math.max(0, k - 1)]).normalize();
    if (!frame) frame = Math.abs(axis.x) < .8 ? V(1, 0, 0) : V(0, 0, 1);
    frame.addScaledVector(axis, -frame.dot(axis));
    if (frame.lengthSq() < .00001) {
      frame = Math.abs(axis.y) < .8 ? V(0, 1, 0) : V(0, 0, 1);
      frame.addScaledVector(axis, -frame.dot(axis));
    }
    frame.normalize();
    const cross = axis.clone().cross(frame);
    const ring = [];
    for (let j = 0; j <= sides; j++) {
      const a = j / sides * Math.PI * 2;
      const normal = frame.clone().multiplyScalar(Math.cos(a)).addScaledVector(cross, Math.sin(a));
      ring.push(b.vertex(p.clone().addScaledVector(normal, radius(t)), normal, color(t, normal),
        j / sides + phase, phase + length * .62));
    }
    if (k) {
      const prev = rings[k - 1];
      for (let j = 0; j < sides; j++) {
        b.ix.push(prev[j], prev[j + 1], ring[j + 1], prev[j], ring[j + 1], ring[j]);
      }
    }
    rings.push(ring);
    tangents.push(axis);
  }
  if (cap) {
    const center = b.vertex(points[last], tangents[last], color(1, tangents[last]), phase + .5, phase + length * .62);
    for (let j = 0; j < sides; j++) b.ix.push(center, rings[last][j], rings[last][j + 1]);
  }
}

function sampleCurve(points, segments) {
  return new Engine.CatmullRomCurve3(points).getPoints(segments);
}

export function makePerimeterFence() {
  const root = new Engine.Group();
  root.name = 'Rusty Yard Fence';

  const { ramp, paint, stone } = sharedMaps();
  const toon = options => new Engine.MeshToonMaterial({ gradientMap: ramp, vertexColors: true, ...options });
  const pipeMat = toon({ map: paint });
  const curbMat = toon({ map: stone });
  const earthMat = toon({});
  const foliageMat = toon({ side: Engine.DoubleSide });

  const shell = new Engine.Group();
  const climbers = new Engine.Group();
  shell.name = 'Pipe fence and footing';
  climbers.name = 'Dried morning glory';
  root.add(shell, climbers);

  const proxyHeight = 2.65, proxyDepth = .24;
  const proxy = new Engine.Mesh(new Engine.BoxGeometry(BAY, proxyHeight, proxyDepth), curbMat);
  proxy.name = 'Continuous perimeter collision';
  proxy.position.y = proxyHeight * .5;
  proxy.visible = false;
  proxy.userData.collisionProxy = true;
  root.add(proxy);

  const variants = Object.freeze(['yard', 'sun-bleached', 'vine-wrapped']);
  let span = BAY, variant = 'yard';
  const rust = C(0x95684c), darkRust = C(0x624837);
  const twine = C(0x816644), paleTwine = C(0xab8e5e);
  const leafColors = [C(0x89764c), C(0xa89460), C(0x818658), C(0x9b955e), C(0x746a42)];
  const grassColors = [C(0x687b48), C(0x899356), C(0xa79d62), C(0x7d8853)];
  const soil = C(0x9e8969), soilTop = C(0xb3a17e);
  const crack = C(0x746d59);

  function clear(group) {
    for (const child of [...group.children]) {
      child.geometry.dispose();
      group.remove(child);
    }
  }

  function build() {
    clear(shell);
    clear(climbers);
    const bays = Math.round(span / BAY);
    const close = bays === 1;
    const rnd = rng(12983);
    const range = (a, b) => lerp(a, b, rnd());
    const pipes = batch(), concrete = batch(), fittings = batch(), groundLeaves = batch();
    const vines = batch(), vineLeaves = batch();
    const half = span * .5, endInset = .19;
    const wrap = variant === 'vine-wrapped', bleached = variant === 'sun-bleached';
    pipeMat.color.setHex(bleached ? 0xfff3dd : 0xffffff);
    curbMat.color.setHex(bleached ? 0xfff7e9 : 0xffffff);

    // The curb is cast in short lengths with chipped corners and dark joints.
    const slabs = close ? 3 : bays * 2;
    for (let i = 0; i < slabs; i++) {
      const a = -half + span * i / slabs + (i === 0 ? 0 : .011);
      const b = -half + span * (i + 1) / slabs - (i === slabs - 1 ? 0 : .011);
      const d = range(.29, .344), dz = range(-.026, .024), h = range(.344, .374);
      const l = range(.054, .106), r = range(.056, .112);
      const outline = [
        [a + l, dz - d], [a, dz - d + l * .82], [a, dz + d - l],
        [a + l, dz + d], [b - r, dz + d + .012], [b, dz + d - r],
        [b, dz - d + r * .78], [b - r, dz - d]
      ];
      const mid = (a + b) * .5;
      const profile = (y, inset) => outline.map(([x, z]) => V(
        x + Math.sign(mid - x) * inset * .66, y, lerp(z, dz, inset / d)));
      const rings = [profile(0, .012), profile(h - .064, 0), profile(h, .049)];
      const light = range(.94, 1.04);
      const shades = [gray(.64 * light), gray(.92 * light), gray(1.05 * light)];
      let u = range(0, 1);
      for (let j = 0; j < 8; j++) {
        const k = (j + 1) % 8;
        const nextU = u + rings[0][j].distanceTo(rings[0][k]) * .83;
        for (let row = 0; row < 2; row++) {
          const p = rings[row][j], q = rings[row][k], r0 = rings[row + 1][k], s = rings[row + 1][j];
          const pa = [u, p.y], qa = [nextU, q.y], ra = [nextU, r0.y], sa = [u, s.y];
          concrete.face(p, q, r0, shades[row], shades[row], shades[row + 1], pa, qa, ra);
          concrete.face(p, r0, s, shades[row], shades[row + 1], shades[row + 1], pa, ra, sa);
        }
        u = nextU;
        const uv = p => [p.x * .83, p.z * .83];
        const m = V(mid, h, dz), p = rings[2][j], q = rings[2][k];
        concrete.face(m, p, q, shades[2], shades[2], shades[2], uv(m), uv(p), uv(q));
      }
      if (close || i % 3 === 1) {
        const x = mid + range(-.19, .19);
        const pts = [V(x, h + .0015, dz + d - .056), V(x + .032, h + .0015, dz + .13),
          V(x - .04, h + .0015, dz + .06), V(x - .018, h + .0015, dz - .057)];
        for (let k = 1; k < pts.length; k++) {
          const p = pts[k - 1], q = pts[k];
          const r0 = p.clone().add(V(.014 / k, 0, 0));
          const s = q.clone().add(V(.01 / (k + 1), 0, 0));
          fittings.face(p, r0, q, crack);
          fittings.face(r0, s, q, crack);
        }
      }
    }

    // Thick capped uprights, slightly different leans, lighter skinny infill.
    const posts = [];
    for (let i = 0; i <= bays; i++) {
      const x = lerp(-half + endInset, half - endInset, i / bays);
      const lean = range(-.093, .093), twist = range(-.065, .078);
      const z = range(-.019, .02);
      const top = i === 0 ? HEIGHT : HEIGHT - range(.018, .072);
      const post = [
        V(x, .274, z), V(x + lean * .17, 1.03, z + twist * .36),
        V(x - lean * .37, 2.03, z - twist * .35),
        V(x + lean, top - .043, z + twist), V(x + lean, top, z + twist)
      ];
      if (close) post.splice(3, 0, V(x + lean * .49, 2.53, z + twist * .6));
      posts.push({
        x, z,
        at(y) {
          let j = 1;
          while (j < post.length - 1 && y > post[j].y) j++;
          return post[j - 1].clone().lerp(post[j],
            (y - post[j - 1].y) / (post[j].y - post[j - 1].y));
        }
      });
      const rad = range(.09, .105);
      sweep(pipes, post, close ? 10 : 7, t => t === 1 ? rad * .77 : rad,
        (t, n) => mix([.67, .48, .32], gray(.93 + .09 * n.z), Math.min(1, t * 6 + .28)), rnd());
      sweep(fittings, [V(x, .326, z), V(x, .371, z), V(x, .423, z)],
        close ? 9 : 6, t => lerp(rad * 1.38, rad * .99, t), t => mix(darkRust, rust, t));
    }

    for (let i = 0; i < bays; i++) {
      const A = posts[i], B = posts[i + 1];
      const ay = range(2.567, 2.634), by = range(2.557, 2.628);
      const low = range(.614, .688);
      const topA = A.at(ay), topB = B.at(by);
      const lowA = A.at(low), lowB = B.at(low + range(-.044, .044));
      const sag = range(.027, .083), wave = range(.026, .073);
      function rail(t, upper) {
        const p = (upper ? topA : lowA).clone().lerp(upper ? topB : lowB, t);
        p.y -= Math.sin(Math.PI * t) * sag * (upper ? 1 : .52);
        p.z += Math.sin(t * Math.PI * 2) * wave * (upper ? 1 : -.72);
        return p;
      }
      for (const upper of [true, false]) {
        const count = close ? 8 : 3;
        const pts = Array.from({ length: count + 1 }, (_, j) => rail(j / count, upper));
        const rad = upper ? .078 : .065;
        sweep(pipes, pts, close ? 9 : 6, t => rad * (1 + .035 * Math.sin(t * 17)),
          (t, n) => mix([.71, .53, .39], gray(.93 + .13 * n.y),
            Math.min(1, .40 + Math.min(t, 1 - t) * 10)), rnd());
        if (close) {
          for (const t of [.035, .57, .965]) {
            sweep(pipes, [rail(t - .009, upper), rail(t, upper), rail(t + .009, upper)], 9,
              s => rad * (s === .5 ? 1.16 : 1.015),
              s => mix([.70, .51, .35], [.88, .79, .63], s), rnd());
          }
        }
      }
      const num = close ? 10 : 9;
      for (let j = 1; j <= num; j++) {
        const t = (j + range(-.08, .08)) / (num + 1);
        const p = rail(t, false), q = rail(t, true);
        q.x += range(-.045, .062);
        const bow = range(-.078, .076) + (j === 3 ? .056 : 0);
        const kick = range(-.060, .063) + (j === 7 ? .066 : 0);
        const h = close ? 5 : 3;
        const pts = Array.from({ length: h + 1 }, (_, k) => {
          const s = k / h, bend = Math.sin(s * Math.PI);
          return p.clone().lerp(q, s).add(V(bow * bend, 0, kick * bend));
        });
        const rad = range(.034, .045), tint = range(.88, 1.05);
        sweep(pipes, pts, close ? 7 : 5, () => rad,
          (s, n) => mix([.68, .44, .30], gray(tint * (.94 + n.z * .06)), Math.min(1, .53 + 3.1 * s)), rnd());
      }
    }

    function leaf(b, point, direction, size, col) {
      const tip = direction.clone().normalize();
      const side = tip.clone().cross(V(0, 0, 1)).normalize();
      const normal = side.clone().cross(tip);
      // Notched base, rounded shoulders and a dry, folded heart-shaped tip.
      const outline = [[0, 0], [-.23, -.11], [-.49, .09], [-.49, .36], [-.23, .68],
        [.11, 1], [.32, .67], [.51, .29], [.42, .025], [.21, -.11]];
      const ring = outline.map(([s, t], i) => point.clone().addScaledVector(side, size * s * .8)
        .addScaledVector(tip, size * t).addScaledVector(normal, size * (i === 5 ? -.21 : .035 * Math.sin(i * 1.6))));
      const fold = point.clone().addScaledVector(tip, size * .33).addScaledVector(normal, size * .14);
      for (let i = 0; i < ring.length; i++) {
        b.face(fold, ring[i], ring[(i + 1) % ring.length], shade(col, 1.12),
          shade(col, i < 5 ? .89 : 1.04), shade(col, i < 5 ? .82 : .98));
      }
    }

    const stem = (pts, segments, rad, sides) => {
      const path = sampleCurve(pts, segments);
      sweep(vines, path, sides, s => rad * (1 - .80 * s),
        (s, n) => mix(twine, paleTwine, .25 + s * .34 + n.z * .14));
      return new Engine.CatmullRomCurve3(pts);
    };

    function leavesAlong(curve, count, size, dir) {
      for (let j = 0; j < count; j++) {
        const t = (j + range(.38, .85)) / (count + .13);
        const p = curve.getPoint(t);
        p.z += range(.008, .03);
        leaf(vineLeaves, p, V((j % 2 ? -dir : dir) * range(.35, 1), range(-1, -.23),
          range(-.36, .86)), size * range(.68, 1.25), leafColors[Math.floor(rnd() * leafColors.length)]);
      }
    }

    for (let i = 0; i <= bays; i++) {
      const p = posts[i];
      const dir = i === bays ? -1 : i === 0 ? 1 : i % 2 ? -1 : 1;
      if (!close && (i === 0 || (bleached && i % 3 === 1))) continue;
      const { x, z } = p;
      const main = stem([
        V(x + .34 * dir, .02, z + .40), V(x + .19 * dir, .34, z + .36),
        V(x - .075 * dir, .72, z + .11), V(x - .12 * dir, 1.09, z - .054),
        V(x + .12 * dir, 1.40, z - .115), V(x + .24 * dir, 1.73, z + .096),
        V(x - .065 * dir, 2.03, z + .145), V(x - .058 * dir, 2.35, z - .10),
        V(x + .102 * dir, 2.65, z - .084), V(x + .36 * dir, 2.684, z + .154),
        V(x + .54 * dir, 2.49, z + .18)
      ], close ? 30 : 11, .022, close ? 5 : 4);
      leavesAlong(main, close ? (bleached ? 6 : 10) : 4, .153, dir);
      const branches = close ? (wrap ? 6 : 4) : 2;
      for (let j = 0; j < branches; j++) {
        const p0 = main.getPoint(range(.12, .24) + j * .61 / branches);
        const l = dir * range(.18, .45);
        const q = p0.clone().add(V(l, range(-.09, .18), range(.018, .13)));
        const r = q.clone().add(V(l * range(.2, .73), range(-.23, -.08), .018));
        const sprig = stem([p0, q, r], close ? 6 : 2, .013, close ? 4 : 3);
        leavesAlong(sprig, close ? 2 : 1, .133, dir);
      }
      if ((close && (i === bays || wrap)) || (!close && i % (wrap ? 3 : 4) === 2)) {
        const festoon = stem([
          main.getPoint(.95), V(x + .70 * dir, 2.62, z + .08),
          V(x + .88 * dir, 2.715, z - .091), V(x + 1.11 * dir, 2.67, z + .09),
          V(x + 1.35 * dir, 2.48, z + .17), V(x + 1.59 * dir, 2.46, z + .09),
          V(x + 1.71 * dir, 2.54, z + .025), V(x + 1.76 * dir, 2.62, z + .095)
        ], close ? 22 : 9, .016, 4);
        leavesAlong(festoon, close ? 7 : 3, .14, dir);
      }
    }

    // A little bank of dusty roots and weeds against the front of the curb.
    const tufts = close ? 7 : bays + 2;
    for (let i = 0; i < tufts; i++) {
      const x = lerp(-half + .42, half - .43, i / (tufts - 1)) + range(-.12, .12);
      const z = i % 5 === 3 ? range(-.43, -.33) : range(.32, .45);
      const p = V(x, range(.036, .071), z);
      const rim = [];
      for (let j = 0; j < 9; j++) {
        const a = -j * Math.PI * 2 / 9;
        rim.push(V(x + Math.cos(a) * range(.14, .29), 0, z + Math.sin(a) * range(.12, .19)));
      }
      for (let j = 0; j < 9; j++) fittings.face(p, rim[j], rim[(j + 1) % 9], soilTop, soil, soil);
      for (let j = 0; j < (close ? 9 : 6); j++) {
        const ox = range(-.105, .105), oz = range(-.073, .073);
        const a = V(x + ox, .031, z + oz);
        const h = range(.085, .365), lean = range(-.22, .22), dz = range(-.105, .135);
        const m = a.clone().add(V(lean * .39, h * .64, dz * .33));
        const t = a.clone().add(V(lean, h, dz));
        const w = range(.012, .031);
        const lat = V(w, 0, range(-.65, .65) * w);
        const b = a.clone().sub(lat), d = a.clone().add(lat), e = m.clone().addScaledVector(lat, -.67);
        const f = m.clone().addScaledVector(lat, .67);
        const col = grassColors[Math.floor(rnd() * grassColors.length)];
        groundLeaves.face(b, d, f, shade(col, .69), shade(col, .75), col);
        groundLeaves.face(b, f, e, shade(col, .69), col, col);
        groundLeaves.face(e, f, t, col, col, shade(col, 1.22));
      }
    }

    concrete.mesh('Chipped concrete curb', curbMat, shell);
    pipes.mesh('Bent mint tubes and pickets', pipeMat, shell);
    fittings.mesh('Oxidized sockets, fissures and root banks', earthMat, shell);
    groundLeaves.mesh('Curbside weeds', foliageMat, shell);
    vines.mesh('Winding dry stems', earthMat, climbers);
    vineLeaves.mesh('Curled morning-glory leaves', foliageMat, climbers);
  }

  let shake = 0, time = 0;
  function nudge(strength = .7) {
    if (!Number.isFinite(strength) || strength <= 0) return;
    shake = Math.max(shake, Math.min(1, strength));
    time = 0;
  }

  const restitution = .74;
  root.userData.assetId = 'perimeter-fence';
  root.userData.collider = 'solid';
  root.userData.span = span;
  root.userData.variants = variants;
  root.userData.variant = variant;
  root.userData.motion = { idle: 'still', onImpact: 'vine-rattle' };
  root.userData.tick = dt => {
    const step = Number.isFinite(dt) ? Engine.MathUtils.clamp(dt, 0, .1) : 0;
    if (shake > .001) {
      time += step;
      shake *= Math.exp(-6.2 * step);
      climbers.rotation.x = .023 * shake * Math.sin(34 * time);
    } else {
      climbers.rotation.x = 0;
      shake = 0;
    }
  };
  root.userData.interactions = {
    blocksFighters: true,
    pickUp: false,
    cameraOccluder: true,
    ricochetsThrownRocks: true,
    restitution,
    onImpact: nudge,
    // World-space outward contact normal; the caller retains ownership of its vectors.
    ricochet(velocity, normal) {
      if (!velocity || !normal || ![velocity.x, velocity.y, velocity.z,
        normal.x, normal.y, normal.z].every(Number.isFinite)) return null;
      const result = V(velocity.x, velocity.y, velocity.z);
      const n = V(normal.x, normal.y, normal.z);
      if (n.lengthSq() < 1e-8 || !Number.isFinite(n.lengthSq())) return result;
      n.normalize();
      const incoming = result.dot(n);
      if (incoming < 0 && Number.isFinite(incoming)) {
        result.addScaledVector(n, -(1 + restitution) * incoming);
        nudge(Math.min(1, -incoming * .12));
      }
      return [result.x, result.y, result.z].every(Number.isFinite) ? result : null;
    }
  };
  root.userData.setVariant = name => {
    if (!variants.includes(name)) return false;
    if (variant !== name) {
      variant = name;
      root.userData.variant = variant;
      build();
    }
    return true;
  };
  // Use 56 or 28 for the yard borders, then rotate the local X run into place.
  // This adds bays instead of stretching the pipes, vine leaves and curb joints.
  root.userData.setSpan = length => {
    if (!Number.isFinite(length) || length < BAY || length > 56) return false;
    if (length !== span) {
      span = length;
      root.userData.span = span;
      proxy.geometry.dispose();
      proxy.geometry = new Engine.BoxGeometry(span, proxyHeight, proxyDepth);
      build();
    }
    return true;
  };

  build();
  return root;
}
// ===== END ASSET =====