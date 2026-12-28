import * as Engine from 'crayon/engine';
// ===== ASSET id=rusted-swing-set label="Rusted Swing Set" role=hazard =====
export function makeRustedSwingSet() {
  const root = new Engine.Group();
  root.name = 'Rusted Swing Set';
  root.userData.assetId = 'rusted-swing-set';
  root.userData.collider = 'pass';

  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const hash = (x, y, salt) => {
    let h = Math.imul(x + 37, 374761393) ^ Math.imul(y + 71, 668265263) ^
      Math.imul(salt, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  function noise(u, v, nx, ny, salt) {
    const x = u * nx, y = v * ny;
    const i = Math.floor(x), j = Math.floor(y);
    const s = smooth(0, 1, x - i), t = smooth(0, 1, y - j);
    const a = (i % nx + nx) % nx, b = (j % ny + ny) % ny;
    const c = (a + 1) % nx, d = (b + 1) % ny;
    return mix(mix(hash(a, b, salt), hash(c, b, salt), s),
      mix(hash(a, d, salt), hash(c, d, salt), s), t);
  }
  const tint = (a, b, t) => a.map((n, i) => mix(n, b[i], t));

  function texture(w, h, pixel, repeat = false) {
    const data = new Uint8Array(w * h * 4);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const c = pixel((i + 0.5) / w, (j + 0.5) / h, i, j);
        const k = (j * w + i) * 4;
        data[k] = clamp(c[0], 0, 255);
        data[k + 1] = clamp(c[1], 0, 255);
        data[k + 2] = clamp(c[2], 0, 255);
        data[k + 3] = 255;
      }
    }
    const map = new Engine.DataTexture(data, w, h, Engine.RGBAFormat);
    map.colorSpace = Engine.SRGBColorSpace;
    if (repeat) map.wrapS = map.wrapT = Engine.RepeatWrapping;
    map.magFilter = Engine.LinearFilter;
    map.minFilter = Engine.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.needsUpdate = true;
    return map;
  }

  const steps = new Engine.DataTexture(
    new Uint8Array([102, 155, 207, 255]), 4, 1, Engine.RedFormat
  );
  steps.minFilter = steps.magFilter = Engine.NearestFilter;
  steps.generateMipmaps = false;
  steps.needsUpdate = true;
  const toon = (options) => new Engine.MeshToonMaterial({
    gradientMap: steps, ...options
  });

  const paintMap = texture(128, 256, (u, v, i, j) => {
    const cloud = noise(u, v, 4, 9, 3);
    const edge = noise(u, v, 13, 43, 19);
    const grain = noise(u, v, 34, 92, 27);
    const peel = cloud * 0.57 + edge * 0.32 + grain * 0.11;
    let rgb = tint([158, 66, 50], [211, 121, 96], noise(u, v, 5, 12, 11));
    if (peel > 0.587) {
      const warm = tint([100, 56, 43], [153, 82, 56], grain);
      const bare = tint([110, 102, 92], [166, 154, 138], edge);
      rgb = tint(warm, bare, smooth(0.634, 0.744, peel));
    } else if (peel > 0.565) {
      rgb = tint(rgb, [226, 147, 114], 0.43);
    }
    const pin = hash(i, j, 25);
    const mottle = (grain - 0.5) * 13 + (pin - 0.5) * 9 - (pin < 0.037 ? 22 : 0);
    return rgb.map(n => n + mottle);
  }, true);

  function plankMap(paint, seed) {
    return texture(256, 128, (u, v, i, j) => {
      const grain = noise(u, v, 4, 44, seed);
      const fine = noise(u, v, 11, 86, seed + 1);
      const wear = noise(u, v, 8, 13, seed + 2);
      const rim = Math.min(u * 1.75, (1 - u) * 1.75, v, 1 - v);
      const alongGrain = v + 0.013 * Math.sin(u * 11 + seed);
      const checking = noise(u, alongGrain, 3, 55, seed + 3);
      const wood = tint([116, 78, 51], [193, 152, 103], grain * 0.75 + wear * 0.25);
      const rub = Math.max(
        1 - smooth(0.014, 0.10, rim + (wear - 0.5) * 0.10),
        smooth(0.57, 0.84, 0.7 * wear + 0.3 * fine)
      );
      const rgb = tint(paint, wood, rub * 0.94);
      const scratch = checking > 0.765 && grain < 0.51 ? 23 : 0;
      const tone = (grain - 0.5) * 27 + (fine - 0.5) * 11 +
        (hash(i, j, seed) - 0.5) * 8 - scratch;
      return rgb.map(n => n + tone);
    });
  }

  const red = toon({ map: paintMap, vertexColors: true });
  const iron = toon({ color: 0x765747 });
  const base = toon({ color: 0x695044 });
  const zinc = toon({ color: 0xb4a798 });
  const planks = [
    toon({ map: plankMap([181, 102, 80], 51), vertexColors: true }),
    toon({ map: plankMap([129, 158, 157], 65), vertexColors: true }),
    toon({ map: plankMap([180, 144, 90], 75), vertexColors: true })
  ];

  const up = new Engine.Vector3(0, 1, 0);
  const alongX = new Engine.Vector3(1, 0, 0);
  const turnX = new Engine.Quaternion().setFromUnitVectors(up, alongX);
  const dummy = new Engine.Object3D();
  function mesh(parent, name, geometry, material) {
    const item = new Engine.Mesh(geometry, material);
    item.name = name;
    item.castShadow = item.receiveShadow = true;
    parent.add(item);
    return item;
  }
  function instances(parent, name, geometry, material, count) {
    const item = new Engine.InstancedMesh(geometry, material, count);
    item.name = name;
    item.castShadow = item.receiveShadow = true;
    parent.add(item);
    return item;
  }
  function stamp(item, i, x, y, z, rotation = null, sx = 1, sy = 1, sz = 1) {
    dummy.position.set(x, y, z);
    if (rotation) dummy.quaternion.copy(rotation);
    else dummy.quaternion.identity();
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    item.setMatrixAt(i, dummy.matrix);
  }
  function lathe(profile, segments) {
    return new Engine.LatheGeometry(profile.map(([r, y]) => new Engine.Vector2(r, y)), segments);
  }
  function pipe(name, a, b, r0, r1, phase, dirt = false, material = red, sides = 12) {
    const length = a.distanceTo(b);
    const g = new Engine.CylinderGeometry(r1, r0, length, sides, dirt ? 3 : 1);
    const uv = g.getAttribute('uv');
    const p = g.getAttribute('position');
    const normals = g.getAttribute('normal');
    const colors = [];
    for (let i = 0; i < uv.count; i++) {
      const h = p.getY(i) / length + 0.5;
      uv.setXY(i, uv.getX(i) + phase, uv.getY(i) + phase * 0.73);
      const shadow = dirt ? mix(0.46, 1, smooth(0, 0.35, h)) : 1;
      const crest = 0.88 + 0.12 * smooth(-0.7, 0.8, normals.getZ(i));
      colors.push(shadow * crest, shadow * crest, shadow * crest);
    }
    g.setAttribute('color', new Engine.Float32BufferAttribute(colors, 3));
    const item = mesh(root, name, g, material);
    item.position.copy(a).lerp(b, 0.5);
    item.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
    return item;
  }

  const axleY = 4.14;
  const vec = (x, y, z) => new Engine.Vector3(x, y, z);
  pipe('Sun-faded crossbar', vec(-4, axleY, 0), vec(4, axleY, 0), 0.122, 0.122, 0.17);

  const headGeometry = lathe([
    [0, -0.139], [0.150, -0.139], [0.180, -0.079],
    [0.180, 0.078], [0.150, 0.139], [0, 0.139]
  ], 12);
  const footGeometry = lathe([
    [0, 0], [0.193, 0], [0.218, 0.025], [0.208, 0.049],
    [0.177, 0.076], [0.126, 0.089], [0, 0.089]
  ], 10);
  const hex = new Engine.CylinderGeometry(1, 1, 1, 6);
  const heads = instances(root, 'Pressed axle sockets', headGeometry, red, 2);
  const endPlugs = instances(root, 'Dark beam end plugs',
    new Engine.CylinderGeometry(0.112, 0.118, 0.032, 10), iron, 2);
  const feet = instances(root, 'Four dirt-darkened anchor flanges', footGeometry, base, 4);
  const cuffs = instances(root, 'Ground line ferrules',
    new Engine.CylinderGeometry(0.110, 0.119, 0.22, 10), base, 4);
  const anchors = instances(root, 'Anchor and socket fasteners', hex, zinc, 12);
  let legIndex = 0;
  let boltIndex = 0;
  for (const side of [-1, 1]) {
    const sideIndex = (side + 1) / 2;
    stamp(heads, sideIndex, side * 3.80, axleY, 0, turnX);
    stamp(endPlugs, sideIndex, side * 4.012, axleY, 0, turnX);
    for (const d of [-1, 1]) {
      stamp(anchors, boltIndex++, side * 3.80, axleY - 0.016, d * 0.170,
        new Engine.Quaternion().setFromAxisAngle(alongX, Math.PI / 2),
        0.044, 0.047, 0.044);
    }
    const braceEnds = [];
    for (const depth of [-1, 1]) {
      const heel = vec(side * 4.26, 0.082, depth * 2.27);
      const head = vec(side * 3.80, 4.095, depth * 0.075);
      const leg = pipe(`Splayed leg ${legIndex + 1}`, heel, head, 0.107, 0.092,
        0.31 + legIndex * 0.173, true);
      stamp(feet, legIndex, heel.x, 0, heel.z);
      const cuff = heel.clone().lerp(head, 0.024);
      stamp(cuffs, legIndex, cuff.x, cuff.y, cuff.z, leg.quaternion);
      for (const d of [-1, 1]) {
        stamp(anchors, boltIndex++, heel.x + d * 0.155, 0.089, heel.z,
          null, 0.033, 0.049, 0.033);
      }

      const proxy = new Engine.Mesh(new Engine.BoxGeometry(0.124, heel.distanceTo(head), 0.124), base);
      proxy.name = `Leg collision ${legIndex + 1}`;
      proxy.position.copy(leg.position);
      proxy.quaternion.copy(leg.quaternion);
      proxy.visible = false;
      proxy.userData.collisionProxy = true;
      root.add(proxy);

      braceEnds.push(heel.clone().lerp(head, (1.54 - heel.y) / (head.y - heel.y)));
      legIndex++;
    }
    pipe('Welded side stay', braceEnds[0], braceEnds[1], 0.057, 0.057,
      0.2 + sideIndex * 0.49, false, red, 10);
  }

  function seatGeometry(w, d, h, corner, bevel) {
    const s = new Engine.Shape();
    const x = w / 2 - bevel, y = d / 2 - bevel;
    const r = corner - bevel;
    s.moveTo(-x + r, -y);
    s.lineTo(x - r, -y);
    s.quadraticCurveTo(x, -y, x, -y + r);
    s.lineTo(x, y - r);
    s.quadraticCurveTo(x, y, x - r, y);
    s.lineTo(-x + r, y);
    s.quadraticCurveTo(-x, y, -x, y - r);
    s.lineTo(-x, -y + r);
    s.quadraticCurveTo(-x, -y, -x + r, -y);
    const depth = h - 2 * bevel;
    const g = new Engine.ExtrudeGeometry(s, {
      depth, steps: 1, curveSegments: 3, bevelEnabled: true,
      bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1
    });
    g.translate(0, 0, -depth / 2);
    g.rotateX(-Math.PI / 2);
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    const colors = [];
    for (let i = 0; i < p.count; i++) {
      uv.setXY(i, clamp(p.getX(i) / w + 0.5, 0, 1), clamp(p.getZ(i) / d + 0.5, 0, 1));
      const value = mix(0.65, 1, smooth(-0.75, 0.32, n.getY(i)));
      colors.push(value, value, value);
    }
    g.setAttribute('color', new Engine.Float32BufferAttribute(colors, 3));
    return g;
  }

  class LinkPath extends Engine.Curve {
    getPoint(t, target = new Engine.Vector3()) {
      const r = 0.043, c = 0.046, arc = Math.PI * r;
      let k = t * (2 * arc + 4 * c);
      if (k < arc) return target.set(r * Math.cos(k / r), c + r * Math.sin(k / r), 0);
      k -= arc;
      if (k < 2 * c) return target.set(-r, c - k, 0);
      k -= 2 * c;
      if (k < arc) {
        const a = Math.PI + k / r;
        return target.set(r * Math.cos(a), -c + r * Math.sin(a), 0);
      }
      return target.set(r, -c + k - arc, 0);
    }
  }

  const boardW = 1.62, boardD = 0.69, drop = 3.29;
  const tops = seatGeometry(boardW, boardD, 0.136, 0.105, 0.027);
  const trays = seatGeometry(1.56, 0.645, 0.063, 0.094, 0.013);
  const linkGeometry = new Engine.TubeGeometry(new LinkPath(), 12, 0.0135, 4, true);
  const bearing = lathe([
    [0, -0.087], [0.137, -0.087], [0.152, -0.064], [0.143, -0.040],
    [0.143, 0.051], [0.153, 0.072], [0.137, 0.088], [0, 0.088]
  ], 10);
  const seats = [];
  const chainRotation = new Engine.Quaternion();
  const linkEuler = new Engine.Euler(0, 0, 0, 'ZYX');
  const chainColor = new Engine.Color();
  const linksPerSide = 21;

  for (let index = 0; index < 3; index++) {
    const x = (index - 1) * 2.43;
    const pivot = new Engine.Group();
    pivot.name = ['swingL', 'swingC', 'swingR'][index];
    pivot.position.set(x, axleY, 0);
    root.add(pivot);
    const sleeves = instances(pivot, 'Revolving hanger sleeves', bearing, iron, 2);
    const chains = instances(pivot, 'Interlocked chain pairs', linkGeometry, iron, 2 * linksPerSide);
    const bolts = instances(pivot, 'Recessed seat fasteners', hex, zinc, 4);
    const board = mesh(pivot, 'Weathered seat plank', tops, planks[index]);
    board.position.y = -drop;
    mesh(pivot, 'Rolled iron seat backing', trays, iron).position.y = -drop - 0.084;

    for (let sideIndex = 0; sideIndex < 2; sideIndex++) {
      const side = 2 * sideIndex - 1;
      stamp(sleeves, sideIndex, side * 0.569, 0, 0, turnX);
      for (let j = 0; j < linksPerSide; j++) {
        const i = sideIndex * linksPerSide + j;
        const u = j / (linksPerSide - 1);
        const mottling = hash(i, index, 143);
        linkEuler.set(0, (j % 2) * Math.PI / 2 + 0.21 +
          0.13 * Math.sin(j * 0.52 + sideIndex + index), side * 0.028);
        chainRotation.setFromEuler(linkEuler);
        stamp(chains, i, side * mix(0.569, 0.649, u), mix(-0.207, -3.123, u),
          0.005 * Math.sin(j * 0.56 + index), chainRotation);
        chainColor.setRGB(mix(0.68, 1.28, mottling), mix(0.64, 1.26, mottling),
          mix(0.61, 1.22, mottling));
        chains.setColorAt(i, chainColor);
      }
      stamp(bolts, 2 * sideIndex, side * 0.649, -drop + 0.074, 0, null, 0.052, 0.056, 0.052);
      stamp(bolts, 2 * sideIndex + 1, side * 0.650, -drop + 0.065, -0.177,
        null, 0.031, 0.024, 0.031);
    }
    const restAngle = [-0.018, 0.024, -0.013][index];
    pivot.rotation.x = -restAngle;
    seats.push({ pivot, board, restAngle, angle: restAngle, previous: restAngle, rate: 0 });
  }

  const variants = {
    reference: [0, 1, 2],
    'sun-bleached': [2, 2, 2],
    'old-blue-repaint': [1, 1, 1]
  };
  function setVariant(name = 'reference') {
    if (!Object.prototype.hasOwnProperty.call(variants, name)) return false;
    seats.forEach((seat, i) => { seat.board.material = planks[variants[name][i]]; });
    root.userData.variant = name;
    return true;
  }
  root.userData.variants = Object.keys(variants);
  root.userData.setVariant = setVariant;
  setVariant();

  const maxAngle = 1.24;
  const maxRate = 3.5;
  const seatAt = index => Number.isInteger(index) && index >= 0 && index < seats.length
    ? seats[index] : null;

  // Positive angles and impulses move a hanging seat toward local +Z.
  function tick(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const elapsed = Math.min(dt, 0.12);
    const substeps = Math.ceil(elapsed * 120);
    const step = elapsed / substeps;
    for (const seat of seats) {
      seat.previous = seat.angle;
      for (let i = 0; i < substeps; i++) {
        const acceleration = -2.96 * Math.sin(seat.angle) - 0.24 * seat.rate;
        seat.rate = clamp(seat.rate + acceleration * step, -maxRate, maxRate);
        seat.angle += seat.rate * step;
        if (Math.abs(seat.angle) > maxAngle) {
          seat.angle = Math.sign(seat.angle) * maxAngle;
          seat.rate *= -0.26;
        }
      }
      if (Math.abs(seat.angle) + Math.abs(seat.rate) < 0.0015) {
        seat.angle = 0;
        seat.rate = 0;
      }
      seat.pivot.rotation.x = -seat.angle;
    }
  }
  function pump(index = 1, angularImpulse = 0.9) {
    const seat = seatAt(index);
    if (!seat || !Number.isFinite(angularImpulse)) return false;
    seat.rate = clamp(seat.rate + clamp(angularImpulse, -maxRate, maxRate), -maxRate, maxRate);
    return true;
  }
  function trigger(index = 1, direction = 1, strength = 1) {
    if (!Number.isFinite(direction) || !Number.isFinite(strength)) return false;
    return pump(index, Math.sign(direction) * clamp(strength, 0, 1) * 2.65);
  }
  // Feed a fighter or prop impact in world space; only the tangent component pumps the swing.
  function hit(index, impulse) {
    const seat = seatAt(index);
    if (!seat || !impulse || ![impulse.x, impulse.y, impulse.z].every(Number.isFinite)) return false;
    root.updateWorldMatrix(true, false);
    const tangent = vec(0, Math.sin(seat.angle), Math.cos(seat.angle)).transformDirection(root.matrixWorld);
    return pump(index, tangent.dot(impulse) * 0.31);
  }
  function setAngle(index, angle, rate = 0) {
    const seat = seatAt(index);
    if (!seat || !Number.isFinite(angle)) return false;
    seat.angle = clamp(angle, -maxAngle * 0.94, maxAngle * 0.94);
    seat.previous = seat.angle;
    seat.rate = Number.isFinite(rate) ? clamp(rate, -maxRate, maxRate) : 0;
    seat.pivot.rotation.x = -seat.angle;
    return true;
  }
  function reset() {
    for (const seat of seats) {
      seat.angle = seat.previous = seat.restAngle;
      seat.rate = 0;
      seat.pivot.rotation.x = -seat.angle;
    }
  }
  // Runtime contact query: sweep the seat between these two world-space centers.
  // The static collision boxes deliberately cover only the four frame legs.
  function getSeatState(index) {
    const seat = seatAt(index);
    if (!seat) return null;
    root.updateWorldMatrix(true, false);
    const world = root.matrixWorld;
    const centerAt = a => vec(seat.pivot.position.x, axleY - drop * Math.cos(a),
      drop * Math.sin(a)).applyMatrix4(world);
    const velocity = vec(0, drop * Math.sin(seat.angle) * seat.rate,
      drop * Math.cos(seat.angle) * seat.rate).applyMatrix3(new Engine.Matrix3().setFromMatrix4(world));
    seat.pivot.updateWorldMatrix(false, false);
    return {
      center: centerAt(seat.angle),
      previousCenter: centerAt(seat.previous),
      velocity,
      orientation: seat.pivot.getWorldQuaternion(new Engine.Quaternion()),
      localHalfExtents: vec(boardW / 2, 0.11, boardD / 2),
      angle: seat.angle,
      dangerous: velocity.lengthSq() > 7.84
    };
  }

  root.userData.tick = tick;
  root.userData.motion = {
    kind: 'independentPendulums',
    pivots: seats.map(seat => seat.pivot),
    localSweepAxis: [0, 0, 1],
    eastWestPlacementYaw: Math.PI / 2,
    maxAngle,
    tick,
    getSeatState
  };
  root.userData.interactions = { trigger, pump, hit, reset, getSeatState, setAngle };
  return root;
}
// ===== END ASSET =====