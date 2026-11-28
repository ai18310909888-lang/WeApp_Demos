/**
 * 主线关卡与章节配置（3 大章节 × 5 关 = 15 关 + 肉鸽顿悟三选一池）
 * 策略核心：9 槽高对比倍率盘（中央低倍、两翼高倍）+ 少量精锐护卫配差异化 Boss 形态挑战
 */

const BOARD_TEMPLATES = {
  classic: {
    id: 'classic',
    name: '八卦聚灵盘',
    desc: '两翼 12× 极品灵泉，中央仅 0.5×，巧布符箓方能逆天改命！',
    cups: [12, 4.2, 2.1, 0.9, 0.5, 0.9, 2.1, 4.2, 12],
    rows: 7
  },
  gentle: {
    id: 'gentle',
    name: '太和稳灵盘',
    desc: '中央较稳但上限 8×，适合新手熟悉落珠增援节奏。',
    cups: [8, 3.2, 1.8, 1.0, 0.8, 1.0, 1.8, 3.2, 8],
    rows: 7
  },
  fortune: {
    id: 'fortune',
    name: '九宫险运盘',
    desc: '正中与极边皆藏大泉，其余皆为衰槽，高风险高回报！',
    cups: [12, 2.5, 0.7, 0.6, 5.5, 0.6, 0.7, 2.5, 12],
    rows: 7
  }
};

const CHAPTERS = [
  {
    id: 1,
    name: '第一章 · 青云山麓',
    subtitle: '初入山门，迎战青丘妖首与裂地熊王',
    themeColor: '#38b2ac',
    bossMechanicDesc: '妖兽领主逐关进化，第 5 关妖熊王震地重锤 + 震盘干扰'
  },
  {
    id: 2,
    name: '第二章 · 幽冥寒渊',
    subtitle: '深入冰谷，智破玄冰封泉大阵',
    themeColor: '#4299e1',
    bossMechanicDesc: '第 10 关玄冰大法尊极寒冰瀑 + 冰封高倍杯口，需引雷破冰'
  },
  {
    id: 3,
    name: '第三章 · 赤炎魔域',
    subtitle: '直面魔窟，死斗噬灵魔君二阶段',
    themeColor: '#9f7aea',
    bossMechanicDesc: '第 15 关噬灵魔君狂暴二阶段 + 盘心黑洞，需御风绕道'
  }
];

const ROGUE_PERKS = [
  {
    id: 'perk_edge_boost',
    name: '两翼灵泉沸腾',
    tag: '阵盘增益',
    desc: '本局最左侧与最右侧灵泉倍率 +45%',
    effect: { edgeCupMul: 1.45 }
  },
  {
    id: 'perk_extra_ball',
    name: '灵珠双映',
    tag: '额外灵珠',
    desc: '下一轮额外增加 2 颗青云剑修灵珠',
    effect: { extraBalls: ['sword', 'sword'] }
  },
  {
    id: 'perk_atk_up',
    name: '剑心通明',
    tag: '攻击增幅',
    desc: '本局我方全体修士攻击力 +28%',
    effect: { atkMul: 1.28 }
  },
  {
    id: 'perk_hp_up',
    name: '玄元护体',
    tag: '生存增幅',
    desc: '本局我方全体修士气血 +35%',
    effect: { hpMul: 1.35 }
  },
  {
    id: 'perk_speed_up',
    name: '御风迅影',
    tag: '攻速移速',
    desc: '本局我方攻速与移速 +22%',
    effect: { speedMul: 1.22 }
  },
  {
    id: 'perk_elixir_ball',
    name: '金丹援军',
    tag: '精英支援',
    desc: '下一轮额外加入 1 颗金丹真传灵珠',
    effect: { extraBalls: ['elixir'] }
  },
  {
    id: 'perk_extra_pin',
    name: '奇门补阵',
    tag: '额外符箓',
    desc: '下一轮布阵额外获赠 1 枚引雷符',
    effect: { extraPin: 'bomb' }
  },
  {
    id: 'perk_heal_army',
    name: '回春丹雨',
    tag: '全军恢复',
    desc: '立刻恢复存活修士 65% 气血并蓄满护法神通',
    effect: { healRatio: 0.65, fullEnergy: true }
  }
];

const LEVELS = [
  // ============ 第一章：青云山麓（第 1 关稳过体验，第 3 关起需布阵/养成，第 5 关首个大卡点） ============
  {
    id: 1,
    chapter: 1,
    name: '山门试炼 · 狼督',
    boardId: 'gentle',
    rounds: 1,
    balls: ['sword', 'archer', 'sword', 'golem', 'sword', 'archer'],
    waves: [
      { enemies: [{ id: 'boss_wolf_chief', count: 1 }, { id: 'wolf', count: 3 }, { id: 'fox', count: 1 }] }
    ],
    hazard: null,
    rewardStones: 65,
    rewardShards: 1,
    enemyScale: 0.85
  },
  {
    id: 2,
    chapter: 1,
    name: '林间巨岩 · 斧霸',
    boardId: 'classic',
    rounds: 2,
    balls: ['sword', 'archer', 'golem', 'sword', 'archer', 'sword'],
    waves: [
      { enemies: [{ id: 'rock', count: 2 }, { id: 'wolf', count: 3 }, { id: 'fox', count: 1 }] },
      { enemies: [{ id: 'boss_rock_lord', count: 1 }, { id: 'wolf', count: 2 }, { id: 'fox', count: 2 }] }
    ],
    hazard: null,
    rewardStones: 85,
    rewardShards: 1,
    enemyScale: 1.28
  },
  {
    id: 3,
    chapter: 1,
    name: '毒蛛幽径 · 毒姬',
    boardId: 'classic',
    rounds: 2,
    balls: ['sword', 'archer', 'golem', 'thunder', 'sword', 'archer'],
    waves: [
      { enemies: [{ id: 'rock', count: 2 }, { id: 'spider', count: 2 }, { id: 'wolf', count: 2 }] },
      { enemies: [{ id: 'boss_venom_queen', count: 1 }, { id: 'rock', count: 2 }, { id: 'spider', count: 2 }] }
    ],
    hazard: null,
    rewardStones: 115,
    rewardShards: 2,
    enemyScale: 2.25
  },
  {
    id: 4,
    chapter: 1,
    name: '古崖妖风 · 双煞',
    boardId: 'fortune',
    rounds: 2,
    balls: ['sword', 'golem', 'archer', 'thunder', 'sword', 'archer', 'golem'],
    waves: [
      { enemies: [{ id: 'boss_rock_lord', count: 1 }, { id: 'fox', count: 2 }, { id: 'spider', count: 2 }] },
      { enemies: [{ id: 'boss_venom_queen', count: 1 }, { id: 'rock', count: 2 }, { id: 'spider', count: 2 }] }
    ],
    hazard: { type: 'wind', strength: 52, label: '山谷妖风' },
    rewardStones: 145,
    rewardShards: 2,
    enemyScale: 2.9
  },
  {
    id: 5,
    chapter: 1,
    name: '裂地妖熊王',
    isBossStage: true,
    boardId: 'classic',
    rounds: 2,
    balls: ['sword', 'golem', 'archer', 'thunder', 'sword', 'golem', 'archer'],
    waves: [
      { enemies: [{ id: 'boss_rock_lord', count: 1 }, { id: 'wolf', count: 2 }, { id: 'fox', count: 2 }] },
      { enemies: [{ id: 'boss_bear', count: 1 }, { id: 'rock', count: 2 }, { id: 'fox', count: 2 }] }
    ],
    hazard: { type: 'quake', label: '妖熊震盘（落球微震）' },
    rewardStones: 230,
    rewardShards: 5,
    enemyScale: 3.75
  },

  // ============ 第二章：幽冥寒渊（需养成 + 破冰布阵 / 激励视频助力） ============
  {
    id: 6,
    chapter: 2,
    name: '霜雪栈道 · 冰卫',
    boardId: 'gentle',
    rounds: 2,
    balls: ['sword', 'golem', 'archer', 'thunder', 'elixir', 'sword', 'archer'],
    waves: [
      { enemies: [{ id: 'ice_golem', count: 2 }, { id: 'wraith', count: 3 }] },
      { enemies: [{ id: 'boss_rock_lord', count: 1 }, { id: 'ice_golem', count: 2 }, { id: 'wraith', count: 2 }] }
    ],
    hazard: null,
    rewardStones: 195,
    rewardShards: 2,
    enemyScale: 2.85
  },
  {
    id: 7,
    chapter: 2,
    name: '寒雾鬼域 · 毒法',
    boardId: 'classic',
    rounds: 2,
    balls: ['golem', 'archer', 'thunder', 'elixir', 'sword', 'archer', 'thunder'],
    waves: [
      { enemies: [{ id: 'ice_golem', count: 2 }, { id: 'wraith', count: 3 }, { id: 'spider', count: 1 }] },
      { enemies: [{ id: 'boss_venom_queen', count: 1 }, { id: 'ice_golem', count: 2 }, { id: 'wraith', count: 2 }] }
    ],
    hazard: { type: 'low_gravity', label: '寒雾浮空（低重力）' },
    rewardStones: 225,
    rewardShards: 3,
    enemyScale: 3.3
  },
  {
    id: 8,
    chapter: 2,
    name: '冰封古坛 · 熊魔',
    boardId: 'classic',
    rounds: 2,
    balls: ['golem', 'sword', 'archer', 'thunder', 'elixir', 'golem', 'archer'],
    waves: [
      { enemies: [{ id: 'ice_golem', count: 3 }, { id: 'wraith', count: 2 }] },
      { enemies: [{ id: 'boss_bear', count: 1 }, { id: 'ice_golem', count: 2 }, { id: 'wraith', count: 2 }] }
    ],
    hazard: { type: 'frozen_cups', cupIndices: [0, 8], label: '寒冰封泉（两侧 12× 结冰）' },
    rewardStones: 265,
    rewardShards: 3,
    enemyScale: 3.75
  },
  {
    id: 9,
    chapter: 2,
    name: '雪渊朔风 · 冰尊影',
    boardId: 'fortune',
    rounds: 2,
    balls: ['golem', 'archer', 'thunder', 'elixir', 'sword', 'thunder', 'elixir'],
    waves: [
      { enemies: [{ id: 'ice_golem', count: 3 }, { id: 'wraith', count: 3 }] },
      { enemies: [{ id: 'boss_frost', count: 1 }, { id: 'ice_golem', count: 2 }, { id: 'wraith', count: 2 }] }
    ],
    hazard: { type: 'wind', strength: -68, label: '北溟朔风' },
    rewardStones: 300,
    rewardShards: 4,
    enemyScale: 4.2
  },
  {
    id: 10,
    chapter: 2,
    name: '玄冰大法尊',
    isBossStage: true,
    boardId: 'classic',
    rounds: 2,
    balls: ['golem', 'archer', 'thunder', 'elixir', 'golem', 'sword', 'thunder', 'elixir'],
    waves: [
      { enemies: [{ id: 'boss_bear', count: 1 }, { id: 'ice_golem', count: 2 }, { id: 'wraith', count: 2 }] },
      { enemies: [{ id: 'boss_frost', count: 1 }, { id: 'ice_golem', count: 2 }, { id: 'wraith', count: 3 }] }
    ],
    hazard: { type: 'frozen_cups', cupIndices: [0, 8], label: '妖尊封泉（引雷破冰！）' },
    rewardStones: 400,
    rewardShards: 8,
    enemyScale: 4.7
  },

  // ============ 第三章：赤炎魔域（终极深度养成与策略卡关区） ============
  {
    id: 11,
    chapter: 3,
    name: '熔岩前哨 · 魔将',
    boardId: 'classic',
    rounds: 2,
    balls: ['golem', 'archer', 'thunder', 'elixir', 'golem', 'thunder', 'elixir'],
    waves: [
      { enemies: [{ id: 'flame_guard', count: 2 }, { id: 'demon_mage', count: 3 }] },
      { enemies: [{ id: 'boss_bear', count: 1 }, { id: 'flame_guard', count: 2 }, { id: 'demon_mage', count: 2 }] }
    ],
    hazard: null,
    rewardStones: 340,
    rewardShards: 4,
    enemyScale: 5.25
  },
  {
    id: 12,
    chapter: 3,
    name: '魔火祭坛 · 黑洞',
    boardId: 'fortune',
    rounds: 2,
    balls: ['golem', 'archer', 'thunder', 'elixir', 'sword', 'thunder', 'elixir'],
    waves: [
      { enemies: [{ id: 'flame_guard', count: 3 }, { id: 'demon_mage', count: 2 }] },
      { enemies: [{ id: 'boss_frost', count: 1 }, { id: 'flame_guard', count: 2 }, { id: 'demon_mage', count: 2 }] }
    ],
    hazard: { type: 'vortex', label: '魔窟漩涡（御风绕道！）' },
    rewardStones: 390,
    rewardShards: 5,
    enemyScale: 5.85
  },
  {
    id: 13,
    chapter: 3,
    name: '烈焰回廊 · 焚风',
    boardId: 'classic',
    rounds: 2,
    balls: ['golem', 'golem', 'archer', 'thunder', 'elixir', 'thunder', 'elixir'],
    waves: [
      { enemies: [{ id: 'flame_guard', count: 3 }, { id: 'demon_mage', count: 3 }] },
      { enemies: [{ id: 'boss_frost', count: 1 }, { id: 'flame_guard', count: 3 }, { id: 'demon_mage', count: 2 }] }
    ],
    hazard: { type: 'wind', strength: 78, label: '焚风席卷' },
    rewardStones: 440,
    rewardShards: 5,
    enemyScale: 6.5
  },
  {
    id: 14,
    chapter: 3,
    name: '魔域禁卫 · 魔影',
    boardId: 'gentle',
    rounds: 2,
    balls: ['golem', 'archer', 'thunder', 'elixir', 'golem', 'thunder', 'elixir', 'sword'],
    waves: [
      { enemies: [{ id: 'boss_frost', count: 1 }, { id: 'flame_guard', count: 2 }, { id: 'demon_mage', count: 2 }] },
      { enemies: [{ id: 'boss_abyss', count: 1 }, { id: 'flame_guard', count: 2 }, { id: 'demon_mage', count: 2 }] }
    ],
    hazard: { type: 'vortex', label: '归墟魔障' },
    rewardStones: 520,
    rewardShards: 6,
    enemyScale: 7.2
  },
  {
    id: 15,
    chapter: 3,
    name: '噬灵魔君',
    isBossStage: true,
    boardId: 'classic',
    rounds: 2,
    balls: ['golem', 'archer', 'thunder', 'elixir', 'golem', 'thunder', 'elixir', 'elixir'],
    waves: [
      { enemies: [{ id: 'boss_frost', count: 1 }, { id: 'flame_guard', count: 2 }, { id: 'demon_mage', count: 3 }] },
      { enemies: [{ id: 'boss_abyss', count: 1 }, { id: 'flame_guard', count: 2 }, { id: 'demon_mage', count: 3 }] }
    ],
    hazard: { type: 'vortex', label: '噬灵黑洞（御风破局！）' },
    rewardStones: 760,
    rewardShards: 18,
    enemyScale: 8.0
  }
];

function getLevelById(id) {
  return LEVELS.find((l) => l.id === Number(id)) || LEVELS[0];
}

function getBoardTemplate(boardId) {
  return BOARD_TEMPLATES[boardId] || BOARD_TEMPLATES.classic;
}

module.exports = {
  BOARD_TEMPLATES,
  CHAPTERS,
  ROGUE_PERKS,
  LEVELS,
  getLevelById,
  getBoardTemplate
};
