/**
 * 主线关卡与章节配置（3大章节 × 5关 = 15关 + 肉鸽顿悟三选一池）
 */

const BOARD_TEMPLATES = {
  classic: {
    id: 'classic',
    name: '八卦经典盘',
    desc: '两翼 20× 极品灵泉，险中求富贵。',
    cups: [20, 5, 2, 1, 2, 5, 20],
    rows: 7
  },
  gentle: {
    id: 'gentle',
    name: '太和稳灵盘',
    desc: '中央倍率更稳，两翼最高 12×。',
    cups: [12, 4, 3, 2, 3, 4, 12],
    rows: 7
  },
  fortune: {
    id: 'fortune',
    name: '九宫极运盘',
    desc: '正中与极边皆藏大泉，变数极大。',
    cups: [15, 2, 3, 8, 3, 2, 15],
    rows: 7
  }
};

const CHAPTERS = [
  {
    id: 1,
    name: '第一章 · 青云山麓',
    subtitle: '初入山门，清剿作乱妖兽',
    themeColor: '#38b2ac',
    bossMechanicDesc: '第5关妖熊震地：落球时触发轻微震颤干扰落点'
  },
  {
    id: 2,
    name: '第二章 · 幽冥寒渊',
    subtitle: '深入冰谷，破除玄冰妖阵',
    themeColor: '#4299e1',
    bossMechanicDesc: '第10关玄冰封泉：两侧高倍灵泉被冰封，需引雷符破冰'
  },
  {
    id: 3,
    name: '第三章 · 赤炎魔域',
    subtitle: '直面魔窟，镇压噬灵魔君',
    themeColor: '#9f7aea',
    bossMechanicDesc: '第15关噬灵黑洞：盘中漩涡吞噬灵珠，需御风阵巧妙绕道'
  }
];

/**
 * 顿悟三选一（多轮关卡波次之间的局内轻肉鸽强化）
 */
const ROGUE_PERKS = [
  {
    id: 'perk_edge_boost',
    name: '两翼灵泉沸腾',
    tag: '阵盘增益',
    desc: '本局最左侧与最右侧灵泉倍率 +50%',
    effect: { edgeCupMul: 1.5 }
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
    desc: '立刻恢复场上存活修士 60% 气血并加满长老神通能量',
    effect: { healRatio: 0.6, fullEnergy: true }
  }
];

const LEVELS = [
  // ============ 第一章：青云山麓 ============
  {
    id: 1,
    chapter: 1,
    name: '山门试炼',
    boardId: 'gentle',
    rounds: 1,
    balls: ['sword', 'sword', 'sword', 'archer', 'archer', 'golem'],
    waves: [
      { enemies: [{ id: 'wolf', count: 6 }, { id: 'fox', count: 2 }] }
    ],
    hazard: null,
    rewardStones: 65,
    rewardShards: 1,
    enemyScale: 0.82
  },
  {
    id: 2,
    chapter: 1,
    name: '林间狼群',
    boardId: 'classic',
    rounds: 2,
    balls: ['sword', 'sword', 'archer', 'archer', 'golem', 'sword'],
    waves: [
      { enemies: [{ id: 'wolf', count: 7 }, { id: 'rock', count: 2 }] },
      { enemies: [{ id: 'wolf', count: 6 }, { id: 'fox', count: 4 }, { id: 'rock', count: 2 }] }
    ],
    hazard: null,
    rewardStones: 85,
    rewardShards: 1,
    enemyScale: 0.92
  },
  {
    id: 3,
    chapter: 1,
    name: '毒蛛幽径',
    boardId: 'classic',
    rounds: 2,
    balls: ['sword', 'sword', 'archer', 'golem', 'thunder', 'sword', 'archer'],
    waves: [
      { enemies: [{ id: 'spider', count: 4 }, { id: 'wolf', count: 6 }] },
      { enemies: [{ id: 'spider', count: 5 }, { id: 'rock', count: 3 }, { id: 'fox', count: 3 }] }
    ],
    hazard: null,
    rewardStones: 105,
    rewardShards: 2,
    enemyScale: 1.0
  },
  {
    id: 4,
    chapter: 1,
    name: '古崖妖巢',
    boardId: 'fortune',
    rounds: 2,
    balls: ['sword', 'sword', 'archer', 'archer', 'golem', 'thunder', 'thunder'],
    waves: [
      { enemies: [{ id: 'rock', count: 4 }, { id: 'fox', count: 5 }, { id: 'spider', count: 3 }] },
      { enemies: [{ id: 'rock', count: 5 }, { id: 'wolf', count: 8 }, { id: 'spider', count: 4 }] }
    ],
    hazard: { type: 'wind', strength: 48, label: '山谷妖风' },
    rewardStones: 125,
    rewardShards: 2,
    enemyScale: 1.12
  },
  {
    id: 5,
    chapter: 1,
    name: '裂地妖熊',
    isBossStage: true,
    boardId: 'classic',
    rounds: 2,
    balls: ['sword', 'sword', 'archer', 'archer', 'golem', 'golem', 'thunder', 'sword'],
    waves: [
      { enemies: [{ id: 'wolf', count: 8 }, { id: 'rock', count: 3 }, { id: 'spider', count: 3 }] },
      { enemies: [{ id: 'boss_bear', count: 1 }, { id: 'wolf', count: 6 }, { id: 'fox', count: 4 }] }
    ],
    hazard: { type: 'quake', label: '妖熊震盘（落球微震）' },
    rewardStones: 200,
    rewardShards: 5,
    enemyScale: 1.15
  },

  // ============ 第二章：幽冥寒渊 ============
  {
    id: 6,
    chapter: 2,
    name: '霜雪栈道',
    boardId: 'gentle',
    rounds: 2,
    balls: ['sword', 'sword', 'archer', 'golem', 'thunder', 'elixir', 'archer'],
    waves: [
      { enemies: [{ id: 'ice_golem', count: 3 }, { id: 'wraith', count: 4 }] },
      { enemies: [{ id: 'ice_golem', count: 4 }, { id: 'wraith', count: 5 }, { id: 'wolf', count: 6 }] }
    ],
    hazard: null,
    rewardStones: 160,
    rewardShards: 2,
    enemyScale: 1.22
  },
  {
    id: 7,
    chapter: 2,
    name: '寒雾鬼域',
    boardId: 'classic',
    rounds: 2,
    balls: ['sword', 'archer', 'archer', 'golem', 'thunder', 'thunder', 'elixir'],
    waves: [
      { enemies: [{ id: 'wraith', count: 6 }, { id: 'spider', count: 4 }] },
      { enemies: [{ id: 'ice_golem', count: 4 }, { id: 'wraith', count: 6 }, { id: 'fox', count: 5 }] }
    ],
    hazard: { type: 'low_gravity', label: '寒雾浮空（低重力）' },
    rewardStones: 185,
    rewardShards: 2,
    enemyScale: 1.32
  },
  {
    id: 8,
    chapter: 2,
    name: '冰封古坛',
    boardId: 'classic',
    rounds: 2,
    balls: ['sword', 'sword', 'archer', 'golem', 'golem', 'thunder', 'elixir', 'archer'],
    waves: [
      { enemies: [{ id: 'ice_golem', count: 5 }, { id: 'wraith', count: 5 }] },
      { enemies: [{ id: 'ice_golem', count: 5 }, { id: 'wraith', count: 7 }, { id: 'spider', count: 4 }] }
    ],
    hazard: { type: 'frozen_cups', cupIndices: [0, 6], label: '寒冰封泉（两侧杯口结冰）' },
    rewardStones: 210,
    rewardShards: 3,
    enemyScale: 1.4
  },
  {
    id: 9,
    chapter: 2,
    name: '雪渊双煞',
    boardId: 'fortune',
    rounds: 2,
    balls: ['sword', 'archer', 'archer', 'golem', 'thunder', 'thunder', 'elixir', 'elixir'],
    waves: [
      { enemies: [{ id: 'ice_golem', count: 6 }, { id: 'wraith', count: 6 }] },
      { enemies: [{ id: 'ice_golem', count: 6 }, { id: 'wraith', count: 8 }, { id: 'flame_guard', count: 2 }] }
    ],
    hazard: { type: 'wind', strength: -65, label: '北溟朔风' },
    rewardStones: 240,
    rewardShards: 3,
    enemyScale: 1.5
  },
  {
    id: 10,
    chapter: 2,
    name: '玄冰妖尊',
    isBossStage: true,
    boardId: 'classic',
    rounds: 2,
    balls: ['sword', 'archer', 'archer', 'golem', 'golem', 'thunder', 'thunder', 'elixir'],
    waves: [
      { enemies: [{ id: 'ice_golem', count: 5 }, { id: 'wraith', count: 6 }, { id: 'spider', count: 3 }] },
      { enemies: [{ id: 'boss_frost', count: 1 }, { id: 'ice_golem', count: 4 }, { id: 'wraith', count: 5 }] }
    ],
    hazard: { type: 'frozen_cups', cupIndices: [0, 6], label: '妖尊封泉（引雷可破冰）' },
    rewardStones: 340,
    rewardShards: 8,
    enemyScale: 1.55
  },

  // ============ 第三章：赤炎魔域 ============
  {
    id: 11,
    chapter: 3,
    name: '熔岩前哨',
    boardId: 'classic',
    rounds: 2,
    balls: ['sword', 'archer', 'golem', 'golem', 'thunder', 'thunder', 'elixir', 'elixir'],
    waves: [
      { enemies: [{ id: 'flame_guard', count: 5 }, { id: 'demon_mage', count: 4 }] },
      { enemies: [{ id: 'flame_guard', count: 6 }, { id: 'demon_mage', count: 6 }] }
    ],
    hazard: null,
    rewardStones: 280,
    rewardShards: 3,
    enemyScale: 1.68
  },
  {
    id: 12,
    chapter: 3,
    name: '魔火祭坛',
    boardId: 'fortune',
    rounds: 2,
    balls: ['sword', 'archer', 'archer', 'golem', 'thunder', 'thunder', 'elixir', 'elixir'],
    waves: [
      { enemies: [{ id: 'flame_guard', count: 6 }, { id: 'demon_mage', count: 5 }, { id: 'wraith', count: 4 }] },
      { enemies: [{ id: 'flame_guard', count: 7 }, { id: 'demon_mage', count: 7 }] }
    ],
    hazard: { type: 'vortex', label: '魔窟漩涡（吞噬触碰灵珠）' },
    rewardStones: 310,
    rewardShards: 4,
    enemyScale: 1.8
  },
  {
    id: 13,
    chapter: 3,
    name: '烈焰回廊',
    boardId: 'classic',
    rounds: 2,
    balls: ['sword', 'golem', 'golem', 'archer', 'thunder', 'thunder', 'elixir', 'elixir'],
    waves: [
      { enemies: [{ id: 'flame_guard', count: 7 }, { id: 'demon_mage', count: 6 }] },
      { enemies: [{ id: 'flame_guard', count: 8 }, { id: 'demon_mage', count: 7 }, { id: 'ice_golem', count: 3 }] }
    ],
    hazard: { type: 'wind', strength: 78, label: '焚风席卷' },
    rewardStones: 350,
    rewardShards: 4,
    enemyScale: 1.95
  },
  {
    id: 14,
    chapter: 3,
    name: '魔域禁卫',
    boardId: 'gentle',
    rounds: 2,
    balls: ['sword', 'archer', 'golem', 'golem', 'thunder', 'thunder', 'elixir', 'elixir'],
    waves: [
      { enemies: [{ id: 'flame_guard', count: 8 }, { id: 'demon_mage', count: 7 }] },
      { enemies: [{ id: 'flame_guard', count: 8 }, { id: 'demon_mage', count: 8 }, { id: 'wraith', count: 5 }] }
    ],
    hazard: { type: 'vortex', label: '双旋魔障' },
    rewardStones: 400,
    rewardShards: 5,
    enemyScale: 2.1
  },
  {
    id: 15,
    chapter: 3,
    name: '噬灵魔君',
    isBossStage: true,
    boardId: 'classic',
    rounds: 2,
    balls: ['sword', 'archer', 'golem', 'golem', 'thunder', 'thunder', 'elixir', 'elixir'],
    waves: [
      { enemies: [{ id: 'flame_guard', count: 6 }, { id: 'demon_mage', count: 6 }, { id: 'wraith', count: 4 }] },
      { enemies: [{ id: 'boss_abyss', count: 1 }, { id: 'flame_guard', count: 5 }, { id: 'demon_mage', count: 5 }] }
    ],
    hazard: { type: 'vortex', label: '噬灵黑洞（御风阵绕道！）' },
    rewardStones: 600,
    rewardShards: 15,
    enemyScale: 2.2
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
