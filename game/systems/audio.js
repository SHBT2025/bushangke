// Procedural Web Audio sound effects for Clayground Brawl.
// 另加载 audio/voice/ 下预生成的黏土人分级叫声（轻轻叫 / 大声喊疼 / 惨叫“妈妈妈妈~” / 哇哇大哭）。

const VOICE_TIERS = {
  light: ['light_1', 'light_2', 'light_3'],
  yelp: ['yelp_1', 'yelp_2', 'yelp_3'],
  scream: ['scream_1', 'scream_2', 'scream_3'],
  cry: ['cry_1', 'cry_2', 'cry_3'],
};
let VOICE_BASE = './audio/voice/';
try {
  VOICE_BASE = new URL('../../audio/voice/', import.meta.url).href;
} catch (_) {}

export function createAudio(ctx) {
  let ac = null;
  let master = null;
  let muted = false;
  let noiseBuf = null;
  const voiceBuffers = Object.create(null);
  let voicesRequested = false;

  function loadVoices(a) {
    if (voicesRequested || !a || typeof fetch !== 'function') return;
    voicesRequested = true;
    const names = [];
    for (const tier of Object.keys(VOICE_TIERS)) names.push(...VOICE_TIERS[tier]);
    for (const nm of names) {
      fetch(VOICE_BASE + nm + '.wav')
        .then((r) => {
          if (!r.ok) throw new Error('voice ' + r.status);
          return r.arrayBuffer();
        })
        .then((ab) => new Promise((resolve, reject) => a.decodeAudioData(ab, resolve, reject)))
        .then((buf) => { voiceBuffers[nm] = buf; })
        .catch(() => {});
    }
  }

  function ensureContext() {
    if (muted) return null;
    if (!ac && typeof window !== 'undefined') {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      try {
        ac = new Ctx();
        master = ac.createGain();
        master.gain.value = 0.34;
        master.connect(ac.destination);
        // Short reusable noise buffer for clay slaps, dust, and wood impacts.
        const len = Math.floor(ac.sampleRate * 0.4);
        noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        loadVoices(ac);
      } catch (_) {
        return null;
      }
    }
    if (ac && ac.state === 'suspended') {
      ac.resume().catch(() => {});
    }
    return ac;
  }

  function unlock() {
    ensureContext();
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', unlock, { passive: true, once: true });
    window.addEventListener('keydown', unlock, { passive: true, once: true });
  }

  function tone(freq0, freq1, dur, type = 'sine', vol = 0.25, delay = 0) {
    const a = ensureContext();
    if (!a || !master) return;
    const t = a.currentTime + delay;
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freq0), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, freq, q = 1.2, vol = 0.2, delay = 0) {
    const a = ensureContext();
    if (!a || !master || !noiseBuf) return;
    const t = a.currentTime + delay;
    const src = a.createBufferSource();
    src.buffer = noiseBuf;
    const flt = a.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(freq, t);
    flt.Q.setValueAtTime(q, t);
    const g = a.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // Distance attenuation relative to player so nearby chaos pops and distant fights stay subtle.
  function gainFor(opts = {}) {
    let v = opts.vol ?? 1;
    if (opts.pos && ctx.player) {
      const dx = opts.pos.x - ctx.player.position.x;
      const dz = opts.pos.z - ctx.player.position.z;
      const dist = Math.hypot(dx, dz);
      v *= Math.max(0, 1 - dist / 34);
    }
    return Math.min(1, Math.max(0, v));
  }

  function play(name, opts = {}) {
    if (muted) return;
    const v = gainFor(opts);
    if (v < 0.04) return;
    const pitch = 0.9 + Math.random() * 0.2;

    switch (name) {
      case 'thwack':
        // Wet rubbery clay thwack
        tone(220 * pitch, 72 * pitch, 0.14, 'triangle', 0.34 * v);
        noise(0.09, 680 * pitch, 1.4, 0.22 * v);
        break;
      case 'chairHit':
        // Heavy wooden classroom chair smack
        tone(310 * pitch, 88 * pitch, 0.17, 'square', 0.22 * v);
        tone(170 * pitch, 65, 0.16, 'triangle', 0.3 * v);
        noise(0.11, 1100 * pitch, 1.8, 0.28 * v);
        break;
      case 'rockSplat':
        // Chunky cobblestone + modeling clay splat
        tone(185 * pitch, 58, 0.15, 'sine', 0.32 * v);
        noise(0.12, 520 * pitch, 1.0, 0.26 * v);
        break;
      case 'headbutt':
        // Booming hollow clay skull bonk
        tone(270 * pitch, 120 * pitch, 0.2, 'sine', 0.42 * v);
        tone(440 * pitch, 195 * pitch, 0.12, 'triangle', 0.22 * v);
        noise(0.08, 900, 2.0, 0.16 * v);
        break;
      case 'limbPop':
        // Comical pop-squeak when a clay arm or leg shears off
        tone(290 * pitch, 720 * pitch, 0.11, 'sine', 0.34 * v);
        tone(640 * pitch, 240 * pitch, 0.14, 'triangle', 0.24 * v, 0.06);
        noise(0.07, 1400, 2.2, 0.16 * v, 0.02);
        break;
      case 'ko':
        // Slapstick clay collapse
        tone(320, 110, 0.24, 'triangle', 0.28 * v);
        tone(210, 68, 0.28, 'sine', 0.25 * v, 0.09);
        break;
      case 'pickup':
        // Cheerful wooden clack
        tone(460 * pitch, 620 * pitch, 0.07, 'triangle', 0.24 * v);
        noise(0.04, 1800, 3.0, 0.15 * v);
        break;
      case 'throw':
        noise(0.12, 1150 * pitch, 1.2, 0.16 * v);
        tone(260 * pitch, 420 * pitch, 0.1, 'sine', 0.14 * v);
        break;
      case 'dodge':
        tone(180 * pitch, 310 * pitch, 0.11, 'sine', 0.18 * v);
        noise(0.09, 820, 1.1, 0.12 * v);
        break;
      case 'seesaw':
        // Creaky catapult boing
        tone(160, 560, 0.26, 'sawtooth', 0.14 * v);
        tone(220, 680, 0.22, 'triangle', 0.24 * v, 0.03);
        break;
      case 'swing':
        tone(410 * pitch, 290 * pitch, 0.16, 'sine', 0.16 * v);
        noise(0.1, 950, 2.4, 0.18 * v);
        break;
      case 'slide':
        tone(520, 210, 0.34, 'sine', 0.15 * v);
        noise(0.24, 1500, 1.5, 0.12 * v);
        break;
      case 'bell':
        // Resonant brass recess handbell clang (richer inharmonic partials)
        tone(445 * pitch, 441 * pitch, 1.15, 'sine', 0.17 * v);
        tone(880, 868, 0.98, 'sine', 0.28 * v);
        tone(1320, 1304, 0.72, 'triangle', 0.15 * v);
        tone(1349 * pitch, 1336, 0.62, 'sine', 0.09 * v);
        tone(1802 * pitch, 1782, 0.45, 'sine', 0.07 * v);
        tone(2513, 2468, 0.3, 'sine', 0.055 * v);
        tone(880, 868, 0.75, 'sine', 0.2 * v, 0.26);
        tone(1320, 1304, 0.55, 'triangle', 0.1 * v, 0.26);
        break;
      case 'roll':
        // 球形翻滚：短促的呼噜呼噜风声
        noise(0.34, 460 * pitch, 0.8, 0.2 * v);
        tone(210 * pitch, 330 * pitch, 0.22, 'sine', 0.12 * v);
        tone(260 * pitch, 180 * pitch, 0.16, 'triangle', 0.1 * v, 0.16);
        break;
      case 'glassSmash':
        // 玻璃窗被石头打碎：高频碎裂噪声 + 叮叮当当的玻璃渣
        noise(0.24, 3400 * pitch, 0.6, 0.34 * v);
        noise(0.16, 5200, 1.0, 0.18 * v, 0.05);
        tone(170, 85, 0.12, 'square', 0.14 * v);
        tone(2650 * pitch, 2050, 0.2, 'sine', 0.1 * v, 0.02);
        tone(3300 * pitch, 2750, 0.17, 'sine', 0.085 * v, 0.08);
        tone(2200 * pitch, 1850, 0.24, 'triangle', 0.075 * v, 0.15);
        tone(3900 * pitch, 3100, 0.12, 'sine', 0.05 * v, 0.2);
        break;
      case 'sticker':
        tone(523, 523, 0.1, 'triangle', 0.22 * v, 0);
        tone(659, 659, 0.1, 'triangle', 0.22 * v, 0.09);
        tone(784, 987, 0.2, 'triangle', 0.26 * v, 0.18);
        break;
      case 'win':
        tone(523, 523, 0.16, 'triangle', 0.26 * v, 0);
        tone(659, 659, 0.16, 'triangle', 0.26 * v, 0.14);
        tone(784, 784, 0.18, 'triangle', 0.28 * v, 0.28);
        tone(1046, 1046, 0.45, 'sine', 0.32 * v, 0.44);
        tone(880, 870, 0.9, 'sine', 0.22 * v, 0.48);
        break;
      case 'chairBreak':
        noise(0.18, 1200, 1.1, 0.3 * v);
        tone(240, 85, 0.15, 'square', 0.16 * v);
        break;
      case 'grab':
        // 一把抓住：短促的“啵”+ 布料摩擦
        tone(320 * pitch, 520 * pitch, 0.08, 'triangle', 0.24 * v);
        noise(0.06, 900, 2.0, 0.16 * v);
        break;
      case 'struggle':
        // 被举起来乱蹬乱扭
        tone(380 * pitch, 300 * pitch, 0.1, 'triangle', 0.16 * v);
        noise(0.05, 1300, 2.2, 0.12 * v);
        break;
      case 'spin':
        // 飞碟转椅：呼呼的旋转声
        noise(0.32, 520 * pitch, 0.9, 0.22 * v);
        tone(150 * pitch, 300 * pitch, 0.26, 'sine', 0.14 * v);
        break;
      case 'teacherHorn':
        // 胖老师冲进来：低沉凶巴巴的“呜——”+ 重重的脚步声
        tone(150, 110, 0.55, 'sawtooth', 0.2 * v);
        tone(190, 120, 0.5, 'square', 0.1 * v, 0.05);
        tone(90, 60, 0.3, 'sine', 0.3 * v, 0.2);
        noise(0.22, 240, 1.0, 0.28 * v, 0.2);
        tone(80, 55, 0.28, 'sine', 0.26 * v, 0.55);
        break;
      case 'boom':
        // 炮弹撞人：低沉的一声闷响
        tone(120, 45, 0.3, 'sine', 0.42 * v);
        tone(240, 90, 0.16, 'square', 0.16 * v);
        noise(0.2, 380, 0.9, 0.3 * v);
        break;
      default:
        break;
    }
  }

  // 每个黏土孩子有自己固定的音高（按 id 哈希），叠加上随机微差，听得出是“谁在叫”
  function fighterPitch(id) {
    if (!id) return 1;
    let h = 7;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return 0.88 + ((h % 100) / 100) * 0.30;
  }

  // 兜底合成叫声：WAV 还没加载完时也能立刻叫出来
  function synthVoice(tier, rate, v) {
    const r = Math.max(0.6, Math.min(1.7, rate));
    if (tier === 'light') {
      tone(880 * r, 1280 * r, 0.1, 'sine', 0.26 * v);
    } else if (tier === 'yelp') {
      tone(760 * r, 420 * r, 0.2, 'triangle', 0.3 * v);
      tone(720 * r, 360 * r, 0.24, 'triangle', 0.26 * v, 0.14);
    } else if (tier === 'scream') {
      // “妈—妈—妈—妈—”
      for (let i = 0; i < 4; i++) {
        tone((640 + (i % 2) * 90) * r, (700 + (i % 2) * 70) * r, 0.16, 'triangle', 0.3 * v, i * 0.17);
      }
    } else {
      // 哇哇大哭：连续下坠的颤音
      for (let i = 0; i < 5; i++) {
        tone(520 * r, 330 * r, 0.24, 'sawtooth', 0.16 * v, i * 0.22);
        tone(540 * r, 340 * r, 0.22, 'triangle', 0.2 * v, i * 0.22 + 0.02);
      }
    }
  }

  // 按伤害分级的黏土人叫声：tier = 'light' | 'yelp' | 'scream' | 'cry'
  // 同时响起的声音太多时做一下限流，免得乱成一团爆音
  let voiceGateT = -9;
  let voiceGateN = 0;
  function playVoice(tier, opts = {}) {
    if (muted) return;
    const list = VOICE_TIERS[tier] || VOICE_TIERS.light;
    const a = ensureContext();
    if (!a || !master) return;
    const v = gainFor(opts);
    if (v < 0.05) return;
    const nowT = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    if (nowT - voiceGateT > 0.35) { voiceGateT = nowT; voiceGateN = 0; }
    voiceGateN++;
    if (voiceGateN > 5) return;
    const pitch = fighterPitch(opts.fighterId);
    const rate = pitch * (opts.ko ? 0.94 : 1) * (0.96 + Math.random() * 0.08);
    const nm = list[Math.floor(Math.random() * list.length)];
    const buf = voiceBuffers[nm];
    const gain = Math.min(1, v) * (tier === 'light' ? 0.72 : tier === 'yelp' ? 0.9 : 1.0) * (opts.ko ? 1.05 : 1);
    if (!buf) {
      synthVoice(tier, rate, gain);
      return;
    }
    try {
      const src = a.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      const g = a.createGain();
      g.gain.value = gain;
      src.connect(g);
      g.connect(master);
      src.start(a.currentTime + 0.01);
    } catch (_) {
      synthVoice(tier, rate, gain);
    }
  }

  function setMuted(flag) {
    muted = !!flag;
    if (master && ac) {
      master.gain.setValueAtTime(muted ? 0 : 0.34, ac.currentTime);
    }
  }

  return {
    play,
    playVoice,
    voiceDebug: () => ({ requested: voicesRequested, loaded: Object.keys(voiceBuffers).length }),
    setMuted,
    isMuted: () => muted,
    update() {},
  };
}