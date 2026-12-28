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

  // Clay toughness & combat tuning（本轮所有部位血量 ×2：手臂/腿 80、躯干 220、头 170）
  combat: {
    limbMaxHp: 80,
    torsoMaxHp: 220,
    headMaxHp: 170,
    punchDamage: 9,
    chairDamage: 14,
    rockDamage: 11,
    chairThrowDamage: 15,
    headbuttDamage: 13,
    hazardDamage: 20,
    meleeRange: 2.15,        // 拳头基准攻击距离（×1）
    rockRange: 2.795,        // 石头近战挥击：拳头 ×1.3
    chairRange: 4.3,         // 椅子抡击：拳头 ×2
    plantRange: 5.375,       // 盆栽 / 仙人掌抡砸：拳头 ×2.5
    kidSwingRange: 6.45,     // 举着小朋友当长武器抡：拳头 ×3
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
    attackDuration: 0.4,          // 空手小拳拳出拳动作时长（更明显）
    attackCooldown: 0.46,
    rockSwingDuration: 0.36,
    rockCooldown: 0.50,
    chairSwingDuration: 0.46,
    chairCooldown: 0.66,
    plantSwingDuration: 0.52,
    plantCooldown: 0.74,
    kidSwingDuration: 0.60,
    kidSwingCooldown: 0.82,
    headbuttCooldown: 0.78,
    throwCooldown: 0.52,
    ringDamagePerSec: 6.5,
    // —— 本轮新增玩法参数 ——
    seesawDamage: 2.5,       // 跷跷板把人弹飞：几乎不疼
    slideCannonDamage: 11,   // 滑梯变球炮弹撞人：和石头扔过去一样（rockDamage）
    rotaryFlingDamage: 4,    // 飞碟转椅把人甩飞：一点点伤害
    rotaryBumpDamage: 3,     // 走路撞上高速旋转的转椅：一点点伤害
    rotaryFastSpin: 2.8,     // 转速超过这个值才算“很快”，才会弹飞/甩飞伤人；慢转完全无攻击性
    rotarySpinStep: 2.0,     // 外围每按一次右键增加的角速度（按得越快转得越快）
    grabKidRange: 2.0,       // 右键抓小朋友的距离（需双手完好）
    kidCarrySpeedMult: 0.8,  // 抱着小朋友时跑得慢一点
    kidThrowSpeed: 13.5,     // 把小朋友扔出去的速度
    kidThrowLift: 2.0,       // 扔出时的上抛速度（低平抛物线，横着直直飞出去）
    kidThrowGravity: 8.0,    // 被扔出的小朋友受到的较慢重力（直飞更远）
    kidEscapeFull: 1.0,      // 被抓的小朋友双手完好：连按最快 1 秒挣脱
    kidEscapeOneArm: 3.0,    // 被抓的小朋友只剩 1 只手：需要连按 3 秒
    kidEscapePress: 0.1,     // 每按一次算 0.1 秒（连按最快约 10 次/秒）
    kidEscapeMinGap: 0.085,  // 两次有效按键最小间隔（被抓小朋友自己没手了则无法挣脱）
    teacherPunishHits: 5,    // 老师把小朋友抓进教室后连打 5 下
    teacherPunishMult: 1.25, // 每下伤害 = 普通拳头 ×1.25，5 下合计 6.25 倍拳伤（确保“至少 5 倍”）
    teacherPunishInterval: 0.16,
    bellTeacherCount: 5,     // 连续敲铃 5 下 → 胖老师冲进操场
    bellTeacherWindow: 7.0,  // 连续敲铃的时间窗口（秒）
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