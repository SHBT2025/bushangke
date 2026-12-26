// Lighting, sky dome, PMREM environment, fog, selective bloom, camera occlusion fade, and adaptive quality.
import * as Engine from 'crayon/engine';
import { EffectComposer } from 'crayon/engine/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'crayon/engine/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'crayon/engine/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'crayon/engine/addons/postprocessing/OutputPass.js';

function createGradientSky(THREE_NS) {
  const geo = new THREE_NS.SphereGeometry(240, 28, 18);
  const mat = new THREE_NS.ShaderMaterial({
    side: THREE_NS.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE_NS.Color(0x5598cc) },
      uMid: { value: new THREE_NS.Color(0x9bc7e1) },
      uHorizon: { value: new THREE_NS.Color(0xf0e1c6) },
      uGround: { value: new THREE_NS.Color(0xcab797) },
      uSunDir: { value: new THREE_NS.Vector3(0.52, 0.62, 0.58).normalize() },
      uSunColor: { value: new THREE_NS.Color(0xfff4d6) },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec3 vWorldDir;
      void main() {
        vec3 d = normalize(vWorldDir);
        float h = d.y;
        vec3 col;
        if (h >= 0.0) {
          float t1 = smoothstep(0.0, 0.16, h);
          float t2 = smoothstep(0.12, 0.52, h);
          col = mix(uHorizon, uMid, t1);
          col = mix(col, uZenith, t2);
        } else {
          col = mix(uHorizon, uGround, smoothstep(0.0, -0.35, h));
        }
        float sunAmt = max(dot(d, uSunDir), 0.0);
        col += uSunColor * (pow(sunAmt, 14.0) * 0.22 + pow(sunAmt, 180.0) * 0.55);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE_NS.Mesh(geo, mat);
  mesh.name = 'sky-dome';
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

function createGradientEnv(renderer) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 32);
  grad.addColorStop(0.0, '#72a8cf');
  grad.addColorStop(0.45, '#eadcc4');
  grad.addColorStop(0.55, '#d1be9f');
  grad.addColorStop(1.0, '#6c5a44');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 32);
  // Subtle warm sun hotspot
  const rad = g.createRadialGradient(46, 9, 1, 46, 9, 10);
  rad.addColorStop(0, 'rgba(255, 246, 214, 0.85)');
  rad.addColorStop(1, 'rgba(255, 246, 214, 0.0)');
  g.fillStyle = rad;
  g.fillRect(0, 0, 64, 32);

  const tex = new Engine.CanvasTexture(c);
  tex.mapping = Engine.EquirectangularReflectionMapping;
  tex.colorSpace = Engine.SRGBColorSpace;
  const pmrem = new Engine.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(tex);
  tex.dispose();
  pmrem.dispose();
  return envRT;
}

function createClouds(THREE_NS, lite) {
  const group = new THREE_NS.Group();
  group.name = 'summer-clouds';
  const count = lite ? 5 : 10;
  const mat = new THREE_NS.MeshBasicMaterial({
    color: 0xfbf5e8,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    fog: false,
  });
  const puffGeo = new THREE_NS.SphereGeometry(1, 8, 6);
  const clouds = [];
  for (let i = 0; i < count; i++) {
    const cg = new THREE_NS.Group();
    const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.3;
    const dist = 92 + (i % 4) * 18;
    cg.position.set(Math.cos(angle) * dist, 38 + (i % 3) * 9, Math.sin(angle) * dist);
    const puffs = 3 + (i % 2);
    for (let p = 0; p < puffs; p++) {
      const m = new THREE_NS.Mesh(puffGeo, mat);
      const s = 5.5 + (p === 1 ? 3.2 : 0) + (i % 3) * 1.1;
      m.scale.set(s * 1.45, s * 0.52, s * 0.9);
      m.position.set((p - 1) * 5.2, (p === 1 ? 1.4 : 0), (p % 2) * 1.5);
      cg.add(m);
    }
    cg.lookAt(0, cg.position.y, 0);
    group.add(cg);
    clouds.push({ obj: cg, angle, dist, speed: 0.008 + (i % 3) * 0.003 });
  }
  return { group, clouds };
}

export function setupLook(ctx) {
  const { scene, renderer, camera, config } = ctx;

  renderer.toneMapping = Engine.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = Engine.PCFSoftShadowMap;

  // Sky surface + PMREM environment + matched horizon fog starting past playfield
  const sky = createGradientSky(Engine);
  scene.add(sky);

  const envRT = createGradientEnv(renderer);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.42;

  scene.fog = new Engine.Fog(config.palette.fogColor, 62, 168);

  // Key sun light (warm late-afternoon Japanese summer sun, matches key art shadows)
  const sun = new Engine.DirectionalLight(0xfff0d2, 2.35);
  sun.position.set(28, 36, 30);
  sun.castShadow = true;
  const mapSize = config.lite ? 512 : 1024;
  sun.shadow.mapSize.set(mapSize, mapSize);
  sun.shadow.camera.near = 6;
  sun.shadow.camera.far = 110;
  const d = 34;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.025;
  scene.add(sun);

  // Soft sky-ground hemisphere fill (kept well below key so shadows stay rich)
  const hemi = new Engine.HemisphereLight(0x9bc6e3, 0x7b6346, 0.58);
  scene.add(hemi);

  // Cool-warm rim directional light (no shadow) to separate clay silhouettes from the dirt
  const rim = new Engine.DirectionalLight(0xd9ecff, 0.55);
  rim.position.set(-24, 18, -26);
  scene.add(rim);

  // Subtle drifting summer clouds in the distant sky
  const cloudRig = createClouds(Engine, config.lite);
  scene.add(cloudRig.group);

  // Selective half-resolution bloom on non-lite devices (threshold above bright lit dirt/stucco)
  let composer = null;
  let bloomPass = null;
  let useBloom = !config.lite && !config.reducedMotion;
  if (useBloom) {
    try {
      composer = new EffectComposer(renderer);
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new Engine.Vector2(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5))),
        0.22,
        0.4,
        1.08
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    } catch (_) {
      composer = null;
      useBloom = false;
    }
  }

  // Adaptive quality monitor (steps pixel ratio, shadows, then bloom down if frame budget slips)
  const maxDpr = Math.min(window.devicePixelRatio || 1, config.lite ? 1.25 : 1.5);
  let qualityLevel = 2; // 2 = full, 1 = reduced dpr + no bloom, 0 = min dpr + shadows off
  let slowAccum = 0;
  let fastAccum = 0;

  function applyQuality(level) {
    qualityLevel = level;
    if (level === 2) {
      renderer.setPixelRatio(maxDpr);
      sun.castShadow = true;
      if (bloomPass) bloomPass.enabled = !config.lite && !config.reducedMotion;
    } else if (level === 1) {
      renderer.setPixelRatio(Math.min(1.0, maxDpr));
      sun.castShadow = true;
      if (bloomPass) bloomPass.enabled = false;
    } else {
      renderer.setPixelRatio(0.85);
      sun.castShadow = false;
      if (bloomPass) bloomPass.enabled = false;
    }
    handleResize();
  }

  function handleResize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    if (composer) {
      composer.setSize(w, h);
      if (bloomPass) {
        bloomPass.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
      }
    }
  }
  handleResize();

  // Translucent wall occlusion: keep walls transparent ONLY if they block camera -> player sightline
  const occRay = new Engine.Raycaster();
  const occOrigin = new Engine.Vector3();
  const occTarget = new Engine.Vector3();
  const occDir = new Engine.Vector3();
  const fadedMeshes = new Map(); // mesh -> { origOpacity, origTransparent }
  const occludables = [];

  function registerOccludable(root) {
    if (!root) return;
    root.traverse((o) => {
      if ((o.isMesh || o.isInstancedMesh) && !(o.userData && o.userData.collisionProxy)) {
        occludables.push(o);
      }
    });
  }

  function updateOcclusion() {
    // Restore previous frame's faded wall meshes
    for (const [mesh, saved] of fadedMeshes) {
      if (mesh.material) {
        mesh.material.opacity = saved.origOpacity;
        mesh.material.transparent = saved.origTransparent;
      }
    }
    fadedMeshes.clear();

    if (!ctx.player || !occludables.length || ctx.state.phase !== 'playing') return;
    occOrigin.copy(camera.position);
    occTarget.copy(ctx.player.position);
    occTarget.y += 1.05;
    occDir.subVectors(occTarget, occOrigin);
    const dist = occDir.length();
    if (dist < 0.5) return;
    occDir.divideScalar(dist);
    occRay.set(occOrigin, occDir);
    occRay.far = dist - 0.35;

    const hits = occRay.intersectObjects(occludables, false);
    for (const h of hits) {
      const m = h.object;
      if (!m || !m.material || Array.isArray(m.material) || fadedMeshes.has(m)) continue;
      // Clone once if shared so we don't fade unrelated walls
      if (!m.userData.__occMatCloned) {
        m.material = m.material.clone();
        m.userData.__occMatCloned = true;
      }
      fadedMeshes.set(m, {
        origOpacity: m.material.opacity,
        origTransparent: m.material.transparent,
      });
      m.material.transparent = true;
      m.material.opacity = 0.28;
    }
  }

  function render() {
    if (composer && useBloom && qualityLevel === 2) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  const lookApi = {
    sky,
    sun,
    clouds: cloudRig.clouds,
    registerOccludable,
    handleResize,
    render,
    update(dt, frameWorkMs = 0) {
      // Gentle cloud drift
      for (const c of cloudRig.clouds) {
        c.angle += c.speed * dt;
        c.obj.position.x = Math.cos(c.angle) * c.dist;
        c.obj.position.z = Math.sin(c.angle) * c.dist;
        c.obj.lookAt(0, c.obj.position.y, 0);
      }

      // Keep sky centered on camera
      sky.position.copy(camera.position);

      updateOcclusion();

      // Adaptive quality step-down / slow step-up
      if (frameWorkMs > 20) {
        slowAccum += dt;
        fastAccum = 0;
        if (slowAccum > 1.8 && qualityLevel > 0) {
          slowAccum = 0;
          applyQuality(qualityLevel - 1);
        }
      } else if (frameWorkMs > 0 && frameWorkMs < 10) {
        fastAccum += dt;
        slowAccum = Math.max(0, slowAccum - dt * 0.5);
        if (fastAccum > 6.5 && qualityLevel < 2) {
          fastAccum = 0;
          applyQuality(qualityLevel + 1);
        }
      }
    },
  };

  ctx.look = lookApi;
  return lookApi;
}

export function updateLook(ctx, dt, frameWorkMs) {
  if (ctx.look) ctx.look.update(dt, frameWorkMs);
}