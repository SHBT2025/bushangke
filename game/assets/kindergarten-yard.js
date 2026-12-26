import * as Engine from 'crayon/engine';
// ===== ASSET id=kindergarten-yard label="Abandoned Kindergarten Yard" role=ground =====
export function makeKindergartenYard() {
  const size = 512;
  const tau = Math.PI * 2;
  const surfaces = Object.freeze(['dirt', 'veranda']);
  const materials = new Map();

  const gradient = new Engine.DataTexture(
    new Uint8Array([112, 162, 210, 255]), 4, 1, Engine.RedFormat, Engine.UnsignedByteType
  );
  gradient.minFilter = Engine.NearestFilter;
  gradient.magFilter = Engine.NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;

  function seededRandom(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function periodicField(cells, random) {
    const values = Float32Array.from({ length: cells * cells }, () => random());
    const scale = cells / size;
    return (x, y) => {
      const u = x * scale;
      const v = y * scale;
      const i = Math.floor(u);
      const j = Math.floor(v);
      const fx = u - i;
      const fy = v - j;
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const i1 = (i + 1) % cells;
      const row = j * cells;
      const nextRow = ((j + 1) % cells) * cells;
      const a = values[row + i] * (1 - sx) + values[row + i1] * sx;
      const b = values[nextRow + i] * (1 - sx) + values[nextRow + i1] * sx;
      return a * (1 - sy) + b * sy - 0.5;
    };
  }

  function paintSurface(slab) {
    const random = seededRandom(slab ? 0x351b9247 : 0x7b8e24f1);
    const canvas = typeof document !== 'undefined'
      ? document.createElement('canvas')
      : new OffscreenCanvas(size, size);
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const pixels = ctx.createImageData(size, size);
    const bedding = periodicField(11, random);
    const dust = periodicField(29, random);
    const grit = periodicField(107, random);
    const warmth = periodicField(19, random);
    const base = slab ? [203, 194, 178] : [190, 171, 140];

    for (let y = 0, k = 0; y < size; y++) {
      for (let x = 0; x < size; x++, k += 4) {
        const u = x + 0.5;
        const v = y + 0.5;
        const luma = (slab ? 7 : 10) * bedding(u, v)
          + 11 * dust(u, v) + (slab ? 10 : 15) * grit(u, v)
          + (random() - 0.5) * (slab ? 8 : 11);
        const tone = warmth(u, v) * (slab ? 9 : 7);
        pixels.data[k] = base[0] + luma + tone;
        pixels.data[k + 1] = base[1] + luma + tone * 0.25;
        pixels.data[k + 2] = base[2] + luma - tone * 0.65;
        pixels.data[k + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);

    // Stamp the same detail on the opposite edge whenever it crosses the seam.
    function stamp(x, y, pad, draw) {
      for (let j = y > size - pad ? -1 : 0; j <= (y < pad ? 1 : 0); j++) {
        for (let i = x > size - pad ? -1 : 0; i <= (x < pad ? 1 : 0); i++) {
          ctx.save();
          ctx.translate(x + i * size, y + j * size);
          draw();
          ctx.restore();
        }
      }
    }

    // Short, soft scuffs over the packed earth or worn concrete.
    for (let i = 0; i < (slab ? 320 : 470); i++) {
      const r = 1.4 + random() ** 1.8 * 5.6;
      const angle = random() * tau;
      const aspect = 0.24 + random() * 0.48;
      const ink = random() < 0.34 ? '123,103,79' : '232,217,190';
      stamp(random() * size, random() * size, r + 1, () => {
        ctx.rotate(angle);
        ctx.scale(1, aspect);
        const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        fade.addColorStop(0, `rgba(${ink},0.21)`);
        fade.addColorStop(1, `rgba(${ink},0)`);
        ctx.fillStyle = fade;
        ctx.fillRect(-r, -r, r * 2, r * 2);
      });
    }

    const aggregate = slab
      ? ['rgba(133,124,109,.40)', 'rgba(229,224,210,.54)', 'rgba(161,153,139,.49)']
      : ['rgba(124,106,82,.44)', 'rgba(222,203,172,.55)', 'rgba(157,149,132,.52)'];

    for (let i = 0; i < (slab ? 690 : 960); i++) {
      const r = 0.42 + random() ** 3 * (slab ? 1.32 : 2.05);
      const angle = random() * tau;
      const fill = aggregate[Math.floor(random() * aggregate.length)];
      const points = Array.from({ length: 5 }, (_, n) => {
        const a = n * tau / 5;
        const reach = r * (0.72 + random() * 0.31);
        return [Math.cos(a) * reach, Math.sin(a) * reach * 0.78];
      });
      stamp(random() * size, random() * size, r + 2, () => {
        ctx.rotate(angle);
        ctx.fillStyle = 'rgba(90,72,53,.17)';
        ctx.beginPath();
        ctx.ellipse(0.27, 0.34, r, r * 0.70, 0, 0, tau);
        ctx.fill();
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(...points[0]);
        for (let n = 1; n < points.length; n++) ctx.lineTo(...points[n]);
        ctx.closePath();
        ctx.fill();
        if (r > 1) {
          ctx.strokeStyle = 'rgba(240,225,198,.39)';
          ctx.lineWidth = 0.45;
          ctx.beginPath();
          ctx.moveTo(...points[3]);
          ctx.lineTo(...points[4]);
          ctx.stroke();
        }
      });
    }

    function trace(points, offset = 0) {
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1] + offset);
      for (let k = 1; k < points.length; k++) {
        ctx.lineTo(points[k][0], points[k][1] + offset);
      }
      ctx.stroke();
    }

    // Small drying checks, with just a few flattened olive shoots in the dirt.
    for (let i = 0; i < (slab ? 47 : 124); i++) {
      const length = 3 + random() ** 1.5 * 9;
      const angle = random() * tau;
      const kink = (random() - 0.5) * 2.8;
      const join = [length * 0.53, -kink * 0.3];
      const points = [[0, 0], [length * 0.27, kink], join,
        [length * 0.78, kink * 0.24], [length, -kink * 0.71]];
      const fork = random() < 0.39
        ? [join, [join[0] + 1.2, join[1] - 1.1], [join[0] + 2.7, join[1] - 1.5]]
        : null;
      const shoots = !slab && random() < 0.23
        ? Array.from({ length: 2 + Math.floor(random() * 3) }, () => ({
          dx: (random() - 0.5) * 6, dy: 1.15 + random() * 2.8
        }))
        : [];

      stamp(random() * size, random() * size, length + 6, () => {
        ctx.rotate(angle);
        ctx.lineCap = ctx.lineJoin = 'round';
        ctx.lineWidth = 0.58;
        ctx.strokeStyle = 'rgba(232,213,182,.36)';
        trace(points, 0.65);
        ctx.strokeStyle = slab ? 'rgba(120,111,95,.43)' : 'rgba(113,91,66,.51)';
        trace(points);
        if (fork) {
          ctx.lineWidth = 0.47;
          trace(fork);
        }
        const olive = ['rgba(111,140,94,.65)', 'rgba(100,116,72,.61)', 'rgba(150,150,96,.59)'];
        shoots.forEach(({ dx, dy }, n) => {
          const [x, y] = join;
          ctx.fillStyle = olive[n % olive.length];
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + dx * 0.16, y - dy * 0.64, x + dx, y - dy);
          ctx.quadraticCurveTo(x + dx * 0.38, y - dy * 0.41, x + 0.43, y);
          ctx.closePath();
          ctx.fill();
        });
      });
    }

    // Only powder remains in the repeat; rings and hopscotch are level decals.
    const chalk = [
      'rgba(239,231,208,.51)', 'rgba(232,184,75,.33)',
      'rgba(217,107,82,.25)', 'rgba(126,184,201,.33)'
    ];
    for (let i = 0; i < (slab ? 88 : 193); i++) {
      const color = chalk[random() < 0.84 ? 0 : 1 + Math.floor(random() * 3)];
      const grains = Array.from({ length: 2 + Math.floor(random() * 5) }, () => [
        (random() - 0.5) * 4.6, (random() - 0.5) * 3.6, 0.32 + random() * 0.69
      ]);
      stamp(random() * size, random() * size, 4, () => {
        ctx.fillStyle = color;
        for (const [x, y, r] of grains) ctx.fillRect(x, y, r, r * 0.83);
      });
    }

    const map = new Engine.CanvasTexture(canvas);
    map.wrapS = map.wrapT = Engine.RepeatWrapping;
    map.colorSpace = Engine.SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  }

  // Assign the returned material to the slab; selection never changes the dirt material.
  function selectSurface(name = 'dirt') {
    const surface = name === 'veranda' ? 'veranda' : 'dirt';
    if (materials.has(surface)) return materials.get(surface);

    const slab = surface === 'veranda';
    const material = new Engine.MeshToonMaterial({ map: paintSurface(slab), gradientMap: gradient });
    material.name = slab ? 'Abandoned Kindergarten Yard / Veranda' : 'Abandoned Kindergarten Yard';
    material.userData = {
      assetId: 'kindergarten-yard',
      tileSize: 4, // One UV repeat per four world units on each axis.
      surface,
      defaultSurface: 'dirt',
      surfaces,
      selectSurface,
      variants: surfaces,
      selectVariant: selectSurface,
      motion: 'static',
      interactions: {
        traversable: true,
        supportsPickups: true,
        receivesDecals: true,
        receivesClaySplatters: true
      }
    };
    materials.set(surface, material);
    return material;
  }

  return selectSurface();
}
// ===== END ASSET =====