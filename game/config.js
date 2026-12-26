// Core game configuration and once-at-boot device detection for Clayground Brawl.

export function detectDevice() {
  const coarse = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(pointer: coarse)').matches
    : false;
  const mem = typeof navigator !== 'undefined' && typeof navigator.deviceMemory === 'number'
    ? navigator.deviceMemory
    : 8;
  const ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
  const inApp = /Twitter|Instagram|FBAN|FBAV|TikTok/i.test(ua);
  const reducedMotion = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
  const touch = coarse || (typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0);
  const lite = coarse || mem <= 4 || inApp;
  return { lite, touch, reducedMotion };
}

const device = detectDevice();

export const CONFIG = {
  lite: device.lite,
  touch: device.touch,
  reducedMotion: device.reducedMotion,

  // Palette from Art Direction & Key Art
  palette: {
    capYellow: 0xe8b84b,
    terracotta: 0xd96b52,
    shortsBlue: 0x7eb8c9,
    stuccoCream: 0xd8cdb8,
    weedGreen: 0x6f8c5e,
    dirtWarm: 0xcab08a,
    rustRed: 0x9b4d37,
    chalkWhite: 0xf4efe4,
    sunWarm: 0xfff1d6,
    skyTop: 0x7ab2d6,
    skyHorizon: 0xeadcc4,
    fogColor: 0xe4d5bc,
  },

  // Rival pastel clay skin & smock palettes (stop-motion kindergarten cast)
  rivalThemes: [
    { skin: 0xd98a6c, shirt: 0xe6b44c, shorts: 0x5c8fa6, hair: 0x4c372c },
    { skin: 0xc87d63, shirt: 0x7eb8c9, shorts: 0x4c6878, hair: 0x3b2c25 },
    { skin: 0xe0a285, shirt: 0xd46a57, shorts: 0x617a54, hair: 0x6e4a35 },
    { skin: 0xb97458, shirt: 0x8ea972, shorts: 0x5a6b80, hair: 0x2f2520 },
    { skin: 0xdba07e, shirt: 0xe2d3b2, shorts: 0x6e5f7c, hair: 0x563d2d },
    { skin: 0xcf846b, shirt: 0xdf9876, shorts: 0x4e7c8c, hair: 0x7a593c },
    { skin: 0xe5b293, shirt: 0x9eb8c7, shorts: 0x8a5b4a, hair: 0x3d3028 },
    { skin: 0xc4795d, shirt: 0xc7a354, shorts: 0x587158, hair: 0x4a3428 },
  ],

  // Arena layout constants (56 x 56 yard + raised north veranda)
  arena: {
    halfSize: 27.0,
    yardSize: 56,
    verandaCenter: [0, 0.3, -22],
    verandaSize: [24, 0.6, 6],
    playerSpawn: [0, 0, 18],
    bellCenter: [0, 0, 0],
    terrainSize: 150,
  },

  // Fighter roster & mobility (matches Acceptance criteria)
  fighters: {
    totalCount: 20,          // 1 player + 19 AI rivals
    height: 1.8,             // delivered character height in world units
    radius: 0.46,            // collision radius
    sprintSpeed: 1.8 * 3.5,  // 6.3 units/s (3.5 player heights/s)
    oneLegMultiplier: 0.55,  // 55% speed on 1 leg
    hopHeight: 1.8 * 0.6,    // 1.08 units
    // 球形翻滚闪避：收身 → 朝指定方向在地上滚满 3 整圈 → 起身（全程无敌、不造成伤害）
    dodgeSpeed: 8.8,         // 滚动线速度 (units/s)
    dodgeDuration: 0.96,     // 总时长：收身 0.075s + 滚动 ~0.72s + 起身 0.17s
    dodgeCooldown: 1.18,
    rollTurns: 3,            // 滚 3 整圈（1080°）
    gravity: 24,
  },

  // Clay toughness & combat tuning (~4 average hits to sever a limb)
  combat: {
    limbMaxHp: 40,
    torsoMaxHp: 110,
    headMaxHp: 85,
    punchDamage: 9,
    chairDamage: 14,
    rockDamage: 11,
    chairThrowDamage: 15,
    headbuttDamage: 13,
    hazardDamage: 20,
    meleeRange: 2.15,
    chairRange: 2.75,
    headbuttRange: 2.55,
    headbuttLungeSpeed: 11.2,
    headbuttDuration: 0.36,
    pickupRadius: 2.3,
    rockThrowSpeed: 18.5,
    chairThrowSpeed: 13.5,
    oneArmThrowMult: 0.72,
    chairMaxUses: 6,
    hitstopShort: 0.045,
    hitstopBig: 0.085,
    attackCooldown: 0.46,
    chairCooldown: 0.62,
    headbuttCooldown: 0.78,
    throwCooldown: 0.52,
    ringDamagePerSec: 6.5,
  },

  // 240-second match clock & shrinking chalk ring
  match: {
    duration: 240,
    startRadius: 34,
    endRadius: 3.6,
    phases: [
      { time: 0, targetRadius: 34, label: 'Open Recess' },
      { time: 45, targetRadius: 24, label: 'First Bell' },
      { time: 105, targetRadius: 16, label: 'Second Bell' },
      { time: 165, targetRadius: 9.5, label: 'Third Bell' },
      { time: 215, targetRadius: 3.6, label: 'Final Bell' },
    ],
  },

  // Effect & scatter budgets (scaled down on lite mobile devices)
  budgets: {
    clayPool: device.lite ? 90 : 220,
    dustPool: device.lite ? 45 : 110,
    confettiPool: device.lite ? 48 : 110,
    motesCount: device.lite ? 28 : 70,
    weedClumps: device.lite ? 55 : 140,
    pebbleCount: device.lite ? 45 : 120,
    rockCount: 23,
    chairCount: 14,
  },
};