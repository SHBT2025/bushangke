import * as Engine from 'crayon/engine';
// ===== ASSET id=yard-rock label="Yard Rock" role=projectile =====
export function makeYardRock() {
  const root = new Engine.Group();
  root.name = 'Yard Rock';
  root.userData.assetId = 'yard-rock';
  root.userData.collider = 'solid';

  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => {
    const t = Engine.MathUtils.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const hash = (x, y, z) => {
    let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 987643211)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  function noise(x, y, z) {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    const u = smooth(0, 1, x - i), v = smooth(0, 1, y - j), w = smooth(0, 1, z - k);
    const row = (dy, dz) => mix(hash(i, j + dy, k + dz), hash(i + 1, j + dy, k + dz), u);
    return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w);
  }

  // Broad broken planes, offset in bands so the shoulder is higher on one side.
  const cuts = [
    [-12, -12, 1.04], [26, -4, .965], [60, 4, .975], [101, -14, 1.085],
    [141, 1, .965], [177, -8, 1.025], [216, 5, 1.035], [255, -5, .994],
    [295, -8, 1.04], [333, 3, .987],
    [2, 37, .999], [38, 51, .974], [75, 38, .969], [115, 42, 1.005],
    [156, 46, 1.025], [193, 43, .976], [234, 37, .995], [270, 48, .945],
    [314, 45, 1.014], [348, 72, 1.022], [79, 79, .999], [156, 67, .963],
    [228, 76, 1.026], [284, 69, .984],
    [14, -43, .952], [53, -60, .99], [89, -37, .994], [132, -51, .969],
    [183, -49, .993], [228, -59, .947], [272, -38, .988], [321, -53, .959],
    [46, 24, .998], [310, 15, 1.006]
  ];
  const radius = .0062;
  const planes = cuts.map(([yaw, tilt, offset], i) => {
    const a = Engine.MathUtils.degToRad(yaw), b = Engine.MathUtils.degToRad(tilt);
    const n = new Engine.Vector3(
      Math.sin(a) * Math.cos(b) / .214,
      Math.sin(b) / .199,
      Math.cos(a) * Math.cos(b) / .177
    );
    const length = n.length();
    return { n: n.divideScalar(length), d: offset / length - radius, tint: hash(i, 17, 23) };
  });
  planes.push({ n: new Engine.Vector3(0, -1, 0), d: .153 - radius, tint: .24 });

  // Intersect an inset hull, then round its ridges and corners back out.
  const corners = [];
  for (let i = 0; i < planes.length - 2; i++) {
    const a = planes[i];
    for (let j = i + 1; j < planes.length - 1; j++) {
      const b = planes[j];
      const ab = new Engine.Vector3().crossVectors(a.n, b.n);
      for (let k = j + 1; k < planes.length; k++) {
        const c = planes[k], det = ab.dot(c.n);
        if (Math.abs(det) < 1e-7) continue;
        const p = new Engine.Vector3().crossVectors(b.n, c.n).multiplyScalar(a.d)
          .addScaledVector(new Engine.Vector3().crossVectors(c.n, a.n), b.d)
          .addScaledVector(ab, c.d).divideScalar(det);
        if (planes.every(f => f.n.dot(p) <= f.d + 1e-7) &&
            !corners.some(q => q.distanceToSquared(p) < 1e-12)) corners.push(p);
      }
    }
  }

  const hullBox = new Engine.Box3().setFromPoints(corners).expandByScalar(radius);
  const ash = new Engine.Color('#97958e');
  const flint = new Engine.Color('#676b67');
  const sand = new Engine.Color('#a18b71');
  const dust = new Engine.Color('#c1b8a7');
  const paint = new Engine.Color();
  const positions = [], normals = [], colors = [], uvs = [], indices = [];
  function vertex(p, n, tint, rim = 0) {
    return { p: p.clone().addScaledVector(n, radius), n, tint, rim };
  }
  function triangle(a, b, c, divisions) {
    const cross = new Engine.Vector3().subVectors(b.p, a.p).cross(
      new Engine.Vector3().subVectors(c.p, a.p)
    );
    if (cross.lengthSq() < 1e-18) return;
    if (cross.dot(a.n.clone().add(b.n).add(c.n)) < 0) [b, c] = [c, b];

    const rows = [];
    const p = new Engine.Vector3(), n = new Engine.Vector3();
    for (let i = 0; i <= divisions; i++) {
      rows.push(positions.length / 3);
      for (let j = 0; j <= divisions - i; j++) {
        const v = i / divisions, w = j / divisions, u = 1 - v - w;
        p.copy(a.p).multiplyScalar(u).addScaledVector(b.p, v).addScaledVector(c.p, w);
        n.copy(a.n).multiplyScalar(u).addScaledVector(b.n, v).addScaledVector(c.n, w).normalize();
        const { x, y, z } = p;
        const h = (y - hullBox.min.y) / (hullBox.max.y - hullBox.min.y);
        const tint = a.tint * u + b.tint * v + c.tint * w;
        const rim = a.rim * u + b.rim * v + c.rim * w;
        const cloud = noise(x * 13 + 7, y * 15 + 9, z * 14 - 4);
        const grain = noise(x * 49 - 5, y * 46 + 5, z * 50 + 1);
        const rub = noise(x * 25, y * 21 - 4, z * 29 + 1);
        const stain = smooth(.43, .79, .65 * cloud + .35 * rub + .15 * n.x + .10 * (1 - h));
        const seam = 1 - smooth(.006, .026, Math.abs(.51 * x + .77 * y - .32 * z + .036 * cloud));
        paint.copy(ash).lerp(flint, .11 + .36 * smooth(.76, .23, cloud))
          .lerp(sand, stain * .66)
          .lerp(dust, .17 * smooth(.37, .96, h) + seam * smooth(.39, .72, rub) * .29 + rim * .095);
        paint.multiplyScalar(
          (.71 + .29 * smooth(0, .31, h)) *
          (.92 + .18 * tint + .11 * (grain - .5) + .067 * n.y - .042 * n.x)
        );
        positions.push(x, y, z);
        normals.push(n.x, n.y, n.z);
        colors.push(paint.r, paint.g, paint.b);
        uvs.push(.52 + 1.76 * x + .53 * z + .15 * y, .5 + 1.8 * y + .69 * z - .26 * x);
      }
    }
    for (let i = 0; i < divisions; i++) {
      for (let j = 0; j < divisions - i; j++) {
        const k = rows[i] + j, l = rows[i + 1] + j;
        indices.push(k, l, k + 1);
        if (j < divisions - i - 1) indices.push(l, l + 1, k + 1);
      }
    }
  }

  const edges = new Map();
  for (const face of planes) {
    const ids = [];
    corners.forEach((p, i) => { if (Math.abs(face.n.dot(p) - face.d) < 2e-7) ids.push(i); });
    if (ids.length < 3) continue;
    const center = new Engine.Vector3();
    for (const i of ids) center.add(corners[i]);
    center.divideScalar(ids.length);
    const axis = corners[ids[0]].clone().sub(center).normalize();
    const cross = new Engine.Vector3().crossVectors(face.n, axis);
    const angle = i => Math.atan2(corners[i].clone().sub(center).dot(cross), corners[i].clone().sub(center).dot(axis));
    ids.sort((i, j) => angle(i) - angle(j));
    const middle = vertex(center, face.n, face.tint);
    ids.forEach((i, k) => {
      const j = ids[(k + 1) % ids.length];
      triangle(middle, vertex(corners[i], face.n, face.tint), vertex(corners[j], face.n, face.tint), 6);
      const key = i < j ? `${i}:${j}` : `${j}:${i}`;
      if (edges.has(key)) edges.get(key).faces.push(face);
      else edges.set(key, { i, j, faces: [face] });
    });
  }

  const cornerBands = corners.map(() => []);
  for (const { i, j, faces } of edges.values()) {
    if (faces.length !== 2) continue;
    const [f, g] = faces;
    let prevA, prevB;
    for (let k = 0; k <= 3; k++) {
      const t = k / 3;
      const n = f.n.clone().lerp(g.n, t).normalize();
      const tint = mix(f.tint, g.tint, t), rim = Math.sin(Math.PI * t);
      const a = vertex(corners[i], n, tint, rim), b = vertex(corners[j], n, tint, rim);
      if (k > 0) {
        triangle(prevA, prevB, b, 2);
        triangle(prevA, b, a, 2);
        cornerBands[i].push([prevA, a]);
        cornerBands[j].push([prevB, b]);
      }
      prevA = a;
      prevB = b;
    }
  }
  cornerBands.forEach((bands, i) => {
    if (!bands.length) return;
    const n = new Engine.Vector3();
    let tint = 0;
    for (const [a, b] of bands) {
      n.add(a.n).add(b.n);
      tint += a.tint + b.tint;
    }
    const middle = vertex(corners[i], n.normalize(), tint / (2 * bands.length), 1);
    for (const [a, b] of bands) triangle(middle, a, b, 2);
  });

  const geometry = new Engine.BufferGeometry();
  geometry.setAttribute('position', new Engine.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Engine.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new Engine.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new Engine.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  const center = bounds.getCenter(new Engine.Vector3());
  const size = bounds.getSize(new Engine.Vector3());
  const stretch = new Engine.Vector3(.445 / size.x, .36 / size.y, .362 / size.z);
  const pivotY = .164;
  center.y = bounds.min.y + pivotY / stretch.y;
  geometry.translate(-center.x, -center.y, -center.z);
  geometry.scale(stretch.x, stretch.y, stretch.z);
  const supports = corners.map(p => p.clone().sub(center).multiply(stretch));

  // Fine matte pores and a faint pressed-clay rub, without a repeated large mark.
  const texSize = 128;
  const pixels = new Uint8Array(texSize * texSize * 4);
  function tileNoise(u, v, frequency, seed) {
    const x = u * frequency, y = v * frequency;
    const i = Math.floor(x), j = Math.floor(y);
    const a = i % frequency, b = (i + 1) % frequency;
    const c = j % frequency, d = (j + 1) % frequency;
    const s = smooth(0, 1, x - i), t = smooth(0, 1, y - j);
    return mix(mix(hash(a, c, seed), hash(b, c, seed), s), mix(hash(a, d, seed), hash(b, d, seed), s), t);
  }
  for (let j = 0; j < texSize; j++) {
    for (let i = 0; i < texSize; i++) {
      const u = i / texSize, v = j / texSize, k = 4 * (j * texSize + i);
      const pore = tileNoise(u, v, 61, 3), grit = tileNoise(u, v, 29, 11);
      const r = Math.hypot((u - .64) * 1.35, (v - .59) * .91);
      const print = (1 - smooth(.025, .148, r)) * Math.sin(390 * r + grit * 1.5);
      const val = Math.round(248 - 12 * grit - 17 * smooth(.70, .98, pore) + 4 * print);
      pixels[k] = pixels[k + 1] = pixels[k + 2] = val;
      pixels[k + 3] = 255;
    }
  }
  const skin = new Engine.DataTexture(pixels, texSize, texSize, Engine.RGBAFormat);
  skin.wrapS = skin.wrapT = Engine.RepeatWrapping;
  skin.magFilter = Engine.LinearFilter;
  skin.minFilter = Engine.LinearMipmapLinearFilter;
  skin.generateMipmaps = true;
  skin.needsUpdate = true;

  const ramp = new Engine.DataTexture(new Uint8Array([90, 145, 197, 247]), 4, 1, Engine.RedFormat);
  ramp.minFilter = ramp.magFilter = Engine.NearestFilter;
  ramp.needsUpdate = true;

  const stone = new Engine.MeshToonMaterial({
    vertexColors: true, gradientMap: ramp, map: skin, bumpMap: skin, bumpScale: .011
  });
  const spin = new Engine.Group();
  spin.name = 'rockSpin';
  spin.position.y = pivotY;
  const rock = new Engine.Mesh(geometry, stone);
  rock.name = 'Weathered Cobble';
  rock.castShadow = rock.receiveShadow = true;
  spin.add(rock);
  root.add(spin);

  const proxy = new Engine.Mesh(new Engine.BoxGeometry(.323, .304, .248), new Engine.MeshBasicMaterial());
  proxy.name = 'Yard Rock Collider';
  proxy.position.y = .152;
  proxy.visible = false;
  proxy.userData.collisionProxy = true;
  root.add(proxy);

  const finishes = { weathered: [1, 1, 1], chalk: [1.19, 1.17, 1.11], slate: [.76, .85, .96] };
  root.userData.variant = 'weathered';
  root.userData.variants = Object.freeze(Object.keys(finishes));
  root.userData.setVariant = id => {
    if (!Object.prototype.hasOwnProperty.call(finishes, id)) return false;
    stone.color.setRGB(...finishes[id]);
    root.userData.variant = id;
    return true;
  };

  const velocity = new Engine.Vector3(), angular = new Engine.Vector3();
  const axis = new Engine.Vector3(), up = new Engine.Vector3(), forward = new Engine.Vector3();
  const turn = new Engine.Quaternion(), inverse = new Engine.Quaternion();
  const settleFrom = new Engine.Quaternion(), settleTo = new Engine.Quaternion();
  const yAxis = new Engine.Vector3(0, 1, 0);
  let state = 'rest', yardParent = null, groundY = 0, floorHeight = null;
  let onImpact = null, gravity = 9.81, bounces = 0, settleTime = 0;

  const validVector = v => v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
  function validParent(parent) {
    if (parent === null) return true;
    if (!parent?.isObject3D) return false;
    for (let p = parent; p; p = p.parent) if (p === root) return false;
    return true;
  }
  function reparent(parent) {
    if (parent === root.parent) return;
    if (parent) parent.attach(root);
    else {
      root.updateWorldMatrix(true, false);
      const world = root.matrixWorld.clone();
      root.removeFromParent();
      world.decompose(root.position, root.quaternion, root.scale);
    }
  }
  function floorAt() {
    const y = floorHeight?.(root.position.x, root.position.z);
    return Number.isFinite(y) ? y : groundY;
  }
  function supportHeight() {
    up.set(0, 1, 0).applyQuaternion(inverse.copy(spin.quaternion).invert());
    let low = Infinity;
    for (const p of supports) low = Math.min(low, p.dot(up));
    return -low + radius * Math.hypot(up.x * stretch.x, up.y * stretch.y, up.z * stretch.z);
  }
  function tumble(w, dt) {
    const rate = w.length();
    if (rate > 1e-6) {
      axis.copy(w).divideScalar(rate);
      spin.quaternion.premultiply(turn.setFromAxisAngle(axis, rate * dt)).normalize();
    }
  }
  function report(hit, incoming, surface) {
    const detail = {
      surface,
      hitTarget: hit.target ?? null,
      point: validVector(hit.point) ? new Engine.Vector3().copy(hit.point) : root.position.clone(),
      velocity: incoming,
      speed: incoming.length()
    };
    onImpact?.(detail);
    root.dispatchEvent({ type: 'impact', ...detail });
  }
  const canPickUp = () => state === 'rest' || state === 'rolling' || state === 'settling';

  // Offset is relative to the socket. By default the socket holds the rock at its center.
  function pickUp(socket, offset) {
    if (!canPickUp() || !socket || !validParent(socket) || (offset != null && !validVector(offset))) return false;
    yardParent = root.parent;
    groundY = root.position.y;
    socket.attach(root);
    root.position.set(0, -pivotY * root.scale.y, 0);
    if (offset) root.position.copy(offset);
    root.quaternion.identity();
    spin.quaternion.identity();
    spin.position.y = pivotY;
    velocity.set(0, 0, 0);
    angular.set(0, 0, 0);
    state = 'held';
    return true;
  }

  // Flight vectors, floorHeight(x,z), and hit data use the release parent's coordinates.
  function throwRock(initialVelocity, options = {}) {
    if (!validVector(initialVelocity) || !Number.isFinite(Math.hypot(initialVelocity.x, initialVelocity.y, initialVelocity.z))) return false;
    options = options ?? {};
    const parent = options.parent === undefined ? (state === 'held' ? yardParent : root.parent) : options.parent;
    if (!validParent(parent)) return false;
    if (state !== 'held' && state !== 'airborne') groundY = root.position.y;
    reparent(parent);

    const centerInParent = spin.position.clone().multiply(root.scale)
      .applyQuaternion(root.quaternion).add(root.position);
    spin.quaternion.premultiply(root.quaternion).normalize();
    root.quaternion.identity();
    spin.position.y = pivotY;
    root.position.copy(centerInParent);
    root.position.y -= pivotY * root.scale.y;
    if (Number.isFinite(options.groundY)) groundY = options.groundY;
    floorHeight = typeof options.floorHeight === 'function' ? options.floorHeight : null;
    onImpact = typeof options.onImpact === 'function' ? options.onImpact : null;
    gravity = Number.isFinite(options.gravity) && options.gravity > 0 ? options.gravity : 9.81;

    velocity.copy(initialVelocity).clampLength(0, 80);
    if (validVector(options.spin) && Number.isFinite(Math.hypot(options.spin.x, options.spin.y, options.spin.z))) {
      angular.copy(options.spin).clampLength(0, 55);
    } else angular.set(velocity.z, .27 * Math.hypot(velocity.x, velocity.z), -velocity.x).multiplyScalar(3.1).clampLength(0, 55);
    bounces = 0;
    state = 'airborne';
    return true;
  }

  // The level supplies contact with clay fighters and handles their fracture response.
  function impact(hit = {}) {
    if (state !== 'airborne') return false;
    hit = hit ?? {};
    const incoming = velocity.clone();
    const n = validVector(hit.normal) ? new Engine.Vector3().copy(hit.normal).normalize() : incoming.clone().normalize().negate();
    const into = velocity.dot(n);
    if (into < 0) velocity.addScaledVector(n, -1.34 * into);
    velocity.multiplyScalar(.71);
    angular.addScaledVector(axis.crossVectors(n, incoming), 1.7).clampLength(0, 42);
    report(hit, incoming, hit.surface ?? 'target');
    return true;
  }

  function step(dt) {
    if (state === 'airborne') {
      root.position.addScaledVector(velocity, dt);
      root.position.y -= .5 * gravity * dt * dt;
      velocity.y -= gravity * dt;
      tumble(angular, dt);
      const floor = floorAt(), support = supportHeight();
      const contactY = floor + (support - pivotY) * root.scale.y;
      if (velocity.y <= 0 && root.position.y <= contactY) {
        const incoming = velocity.clone();
        root.position.y = contactY;
        velocity.x *= .73;
        velocity.z *= .73;
        velocity.y *= -.29;
        angular.multiplyScalar(.66);
        if (++bounces > 2 || velocity.y < .59) {
          velocity.y = 0;
          state = 'rolling';
          root.position.y = floor;
          spin.position.y = support;
        }
        if (incoming.length() > .26) {
          report({ point: new Engine.Vector3(root.position.x, floor, root.position.z) }, incoming, 'ground');
        }
      }
    } else if (state === 'rolling') {
      root.position.addScaledVector(velocity, dt);
      root.position.y = floorAt();
      angular.set(velocity.z, 0, -velocity.x).multiplyScalar(1 / pivotY);
      tumble(angular, dt);
      spin.position.y = supportHeight();
      velocity.multiplyScalar(Math.exp(-4.3 * dt));
      if (velocity.lengthSq() < .018) {
        velocity.set(0, 0, 0);
        settleTime = 0;
        settleFrom.copy(spin.quaternion);
        forward.set(0, 0, 1).applyQuaternion(settleFrom);
        settleTo.setFromAxisAngle(yAxis, Math.atan2(forward.x, forward.z));
        state = 'settling';
      }
    } else if (state === 'settling') {
      settleTime += dt;
      spin.quaternion.slerpQuaternions(settleFrom, settleTo, smooth(0, .24, settleTime));
      spin.position.y = supportHeight();
      if (settleTime >= .24) {
        root.quaternion.copy(settleTo);
        spin.quaternion.identity();
        spin.position.y = pivotY;
        state = 'rest';
      }
    }
  }

  function tick(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    for (let remaining = Math.min(dt, .20); remaining > 1e-6;) {
      if (state === 'rest' || state === 'held') break;
      const h = Math.min(remaining, 1 / 100);
      step(h);
      remaining -= h;
    }
  }
  function randomizeYaw(rng = Math.random) {
    if (state !== 'rest' || typeof rng !== 'function') return false;
    const t = rng();
    if (!Number.isFinite(t)) return false;
    root.quaternion.setFromAxisAngle(yAxis, (t - Math.floor(t)) * Math.PI * 2);
    return true;
  }

  root.userData.tick = tick;
  root.userData.motion = {
    get state() { return state; },
    get velocity() { return velocity.clone(); },
    tick
  };
  root.userData.interactions = {
    canPickUp,
    pickUp,
    throw: throwRock,
    drop: options => throwRock(new Engine.Vector3(), options),
    impact,
    randomizeYaw
  };
  return root;
}
// ===== END ASSET =====