/**
 * 主线关卡与章节配置（3 大章节 × 5 关 = 15 关）
 * 严格线性递增难度曲线 + 精简战前剧情对话 + 4 种差异化变体任务规则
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
    subtitle: '妖潮突袭青云外门，布聚灵弹阵守山退妖',
    themeColor: '#38b2ac',
    bossMechanicDesc: '第 3 关起妖力陡增，第 5 关裂地妖熊王震地破阵'
  },
  {
    id: 2,
    name: '第二章 · 幽冥寒渊',
    subtitle: '追击妖踪深入极寒冰谷，破除玄冰封泉',
    themeColor: '#4299e1',
    bossMechanicDesc: '寒雾浮空与冰封 12× 灵泉交织，第 10 关直面玄冰大法尊'
  },
  {
    id: 3,
    name: '第三章 · 赤炎魔域',
    subtitle: '杀入九幽魔窟腹地，镇压二阶段噬灵魔君',
    themeColor: '#9f7aea',
    bossMechanicDesc: '归墟黑洞与焚风肆虐，第 15 关噬灵魔君半血狂暴'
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
  // ============ 第一章：青云山麓（第 1 关教学稳过，第 2 关需布阵，第 3 关起线性陡峭卡点） ============
  {
    id: 1,
    chapter: 1,
    name: '山门试炼 · 狼督',
    missionTag: '守阵突围',
    story: { speaker: '玄岳长老', line: '青丘狼妖叩关！速将符箓置入八卦盘，借两翼灵泉唤门下弟子退敌！' },
    boardId: 'gentle',
    rounds: 1,
    balls: ['sword', 'archer', 'sword', 'golem', 'sword', 'archer'],
    waves: [
      { enemies: [{ id: 'boss_wolf_chief', count: 1 }, { id: 'wolf', count: 3 }, { id: 'fox', count: 1 }] }
    ],
    hazard: null,
    rewardStones: 70,
    rewardShards: 1,
    enemyScale: 0.95
  },
  {
    id: 2,
    chapter: 1,
    name: '林间巨岩 · 斧霸',
    missionTag: '守阵突围',
    story: { speaker: '巨岩斧霸', line: '山门小辈也敢挡路？今日便砸碎你们的护山大阵！' },
    boardId: 'classic',
    rounds: 2,
    balls: ['sword', 'archer', 'golem', 'sword', 'archer', 'sword'],
    waves: [
      { enemies: [{ id: 'rock', count: 2 }, { id: 'wolf', count: 3 }, { id: 'fox', count: 1 }] },
      { enemies: [{ id: 'boss_rock_lord', count: 1 }, { id: 'wolf', count: 2 }, { id: 'fox', count: 2 }] }
    ],
    hazard: null,
    rewardStones: 95,
    rewardShards: 1,
    enemyScale: 1.85
  },
  {
    id: 3,
    chapter: 1,
    name: '毒蛛幽径 · 限时斩首',
    missionTag: '32秒斩首',
    timeLimit: 32,
    story: { speaker: '青鸾剑仙', line: '万毒妖姬正在林间聚毒！必须在 32 秒内将其速斩，切莫恋战！' },
    boardId: 'classic',
    rounds: 2,
    balls: ['sword', 'archer', 'golem', 'thunder', 'sword', 'archer'],
    waves: [
      { enemies: [{ id: 'rock', count: 2 }, { id: 'spider', count: 2 }, { id: 'wolf', count: 2 }] },
      { enemies: [{ id: 'boss_venom_queen', count: 1 }, { id: 'rock', count: 2 }, { id: 'spider', count: 2 }] }
    ],
    hazard: null,
    rewardStones: 130,
    rewardShards: 2,
    enemyScale: 4.65
  },
  {
    id: 4,
    chapter: 1,
    name: '古崖妖风 · 护法试炼',
    missionTag: '紫霄试炼',
    trialCaptain: { id: 'zixiao', star: 3 },
    story: { speaker: '紫霄雷尊', line: '山谷妖风阵阵，且借老夫三成雷法一用，看紫霄天雷如何清场！' },
    boardId: 'fortune',
    rounds: 2,
    balls: ['sword', 'golem', 'archer', 'thunder', 'sword', 'archer', 'golem'],
    waves: [
      { enemies: [{ id: 'boss_rock_lord', count: 1 }, { id: 'fox', count: 2 }, { id: 'spider', count: 2 }] },
      { enemies: [{ id: 'boss_venom_queen', count: 1 }, { id: 'rock', count: 2 }, { id: 'spider', count: 2 }] }
    ],
    hazard: { type: 'wind', strength: 56, label: '山谷妖风' },
    rewardStones: 165,
    rewardShards: 3,
    enemyScale: 4.45
  },
  {
    id: 5,
    chapter: 1,
    name: '裂地妖熊王',
    missionTag: '章节妖王',
    isBossStage: true,
    story: { speaker: '裂地妖熊王', line: '吼！！敢伤我山麓部众，看本王震碎你的八卦灵盘！' },
    boardId: 'classic',
    rounds: 2,
    balls: ['sword', 'golem', 'archer', 'thunder', 'sword', 'golem', 'archer'],
    waves: [
      { enemies: [{ id: 'boss_rock_lord', count: 1 }, { id: 'wolf', count: 2 }, { id: 'fox', count: 2 }] },
      { enemies: [{ id: 'boss_bear', count: 1 }, { id: 'rock', count: 2 }, { id: 'fox', count: 2 }] }
    ],
    hazard: { type: 'quake', label: '妖熊震盘（落球微震）' },
    rewardStones: 260,
    rewardShards: 5,
    enemyScale: 5.0
  },

  // ============ 第二章：幽冥寒渊 ============
  {
    id: 6,
    chapter: 2,
    name: '霜雪栈道 · 冰卫',
    missionTag: '守阵突围',
    story: { speaker: '玄岳长老', line: '踏入幽冥寒渊，寒渊铁卫身披玄冰重甲，需先提升兵种修为方可破防！' },
    boardId: 'gentle',
    rounds: 2,
    balls: ['sword', 'golem', 'archer', 'thunder', 'elixir', 'sword', 'archer'],
    waves: [
      { enemies: [{ id: 'ice_golem', count: 2 }, { id: 'wraith', count: 3 }] },
      { enemies: [{ id: 'boss_rock_lord', count: 1 }, { id: 'ice_golem', count: 2 }, { id: 'wraith', count: 2 }] }
    ],
    hazard: null,
    rewardStones: 240,
    rewardShards: 3,
    enemyScale: 5.9
  },
  {
    id: 7,
    chapter: 2,
    name: '寒雾鬼域 · 限时破雾',
    missionTag: '38秒斩首',
    timeLimit: 38,
    story: { speaker: '凌风真人', line: '寒雾削弱阵盘重力，速速在 38 秒内击溃鬼域首领！' },
    boardId: 'classic',
    rounds: 2,
    balls: ['golem', 'archer', 'thunder', 'elixir', 'sword', 'archer', 'thunder'],
    waves: [
      { enemies: [{ id: 'ice_golem', count: 2 }, { id: 'wraith', count: 3 }, { id: 'spider', count: 1 }] },
      { enemies: [{ id: 'boss_venom_queen', count: 1 }, { id: 'ice_golem', count: 2 }, { id: 'wraith', count: 2 }] }
    ],
    hazard: { type: 'low_gravity', label: '寒雾浮空（低重力）' },
    rewardStones: 280,
    rewardShards: 3,
    enemyScale: 6.8
  },
  {
    id: 8,
    chapter: 2,
    name: '冰封古坛 · 破冰之战',
    missionTag: '天象绝境',
    story: { speaker: '玄岳长老', line: '两侧 12× 灵泉已遭玄冰封冻！务必以引雷符震碎冰层！' },
    boardId: 'classic',
    rounds: 2,
    balls: ['golem', 'sword', 'archer', 'thunder', 'elixir', 'golem', 'archer'],
    waves: [
      { enemies: [{ id: 'ice_golem', count: 3 }, { id: 'wraith', count: 2 }] },
      { enemies: [{ id: 'boss_bear', count: 1 }, { id: 'ice_golem', count: 2 }, { id: 'wraith', count: 2 }] }
    ],
    hazard: { type: 'frozen_cups', cupIndices: [0, 8], label: '寒冰封泉（两侧 12× 结冰）' },
    rewardStones: 320,
    rewardShards: 4,
    enemyScale: 7.7
  },
  {
    id: 9,
    chapter: 2,
    name: '雪渊朔风 · 护法试炼',
    missionTag: '玄机试炼',
    trialCaptain: { id: 'xuanjizi', star: 4 },
    story: { speaker: '玄机子', line: '北溟朔风刺骨，老道亲授四星奇门阵法，助你一探冰尊虚实！' },
    boardId: 'fortune',
    rounds: 2,
    balls: ['golem', 'archer', 'thunder', 'elixir', 'sword', 'thunder', 'elixir'],
    waves: [
      { enemies: [{ id: 'ice_golem', count: 3 }, { id: 'wraith', count: 3 }] },
      { enemies: [{ id: 'boss_frost', count: 1 }, { id: 'ice_golem', count: 2 }, { id: 'wraith', count: 2 }] }
    ],
    hazard: { type: 'wind', strength: -70, label: '北溟朔风' },
    rewardStones: 360,
    rewardShards: 4,
    enemyScale: 8.6
  },
  {
    id: 10,
    chapter: 2,
    name: '玄冰大法尊',
    missionTag: '章节妖王',
    isBossStage: true,
    story: { speaker: '玄冰大法尊', line: '凡尘蝼蚁，安敢窥探万载冰宫？极寒冰瀑之下，皆化齑粉！' },
    boardId: 'classic',
    rounds: 2,
    balls: ['golem', 'archer', 'thunder', 'elixir', 'golem', 'sword', 'thunder', 'elixir'],
    waves: [
      { enemies: [{ id: 'boss_bear', count: 1 }, { id: 'ice_golem', count: 2 }, { id: 'wraith', count: 2 }] },
      { enemies: [{ id: 'boss_frost', count: 1 }, { id: 'ice_golem', count: 2 }, { id: 'wraith', count: 3 }] }
    ],
    hazard: { type: 'frozen_cups', cupIndices: [0, 8], label: '妖尊封泉（引雷破冰！）' },
    rewardStones: 480,
    rewardShards: 8,
    enemyScale: 9.6
  },

  // ============ 第三章：赤炎魔域 ============
  {
    id: 11,
    chapter: 3,
    name: '熔岩前哨 · 魔将',
    missionTag: '守阵突围',
    story: { speaker: '焚天长老', line: '前方便是赤炎魔域，熔岩魔将自带烈焰溅射，切记强化玄甲前排！' },
    boardId: 'classic',
    rounds: 2,
    balls: ['golem', 'archer', 'thunder', 'elixir', 'golem', 'thunder', 'elixir'],
    waves: [
      { enemies: [{ id: 'flame_guard', count: 2 }, { id: 'demon_mage', count: 3 }] },
      { enemies: [{ id: 'boss_bear', count: 1 }, { id: 'flame_guard', count: 2 }, { id: 'demon_mage', count: 2 }] }
    ],
    hazard: null,
    rewardStones: 420,
    rewardShards: 5,
    enemyScale: 10.6
  },
  {
    id: 12,
    chapter: 3,
    name: '魔火祭坛 · 黑洞绝境',
    missionTag: '天象绝境',
    story: { speaker: '玄岳长老', line: '祭坛中心裂开噬灵黑洞！灵珠一旦落入便被吞噬，快用御风阵改道！' },
    boardId: 'fortune',
    rounds: 2,
    balls: ['golem', 'archer', 'thunder', 'elixir', 'sword', 'thunder', 'elixir'],
    waves: [
      { enemies: [{ id: 'flame_guard', count: 3 }, { id: 'demon_mage', count: 2 }] },
      { enemies: [{ id: 'boss_frost', count: 1 }, { id: 'flame_guard', count: 2 }, { id: 'demon_mage', count: 2 }] }
    ],
    hazard: { type: 'vortex', label: '魔窟漩涡（御风绕道！）' },
    rewardStones: 470,
    rewardShards: 5,
    enemyScale: 11.6
  },
  {
    id: 13,
    chapter: 3,
    name: '烈焰回廊 · 限时突袭',
    missionTag: '40秒斩首',
    timeLimit: 40,
    story: { speaker: '青鸾剑仙', line: '焚风愈演愈烈，必须在 40 秒内杀穿回廊直抵魔君大殿！' },
    boardId: 'classic',
    rounds: 2,
    balls: ['golem', 'golem', 'archer', 'thunder', 'elixir', 'thunder', 'elixir'],
    waves: [
      { enemies: [{ id: 'flame_guard', count: 3 }, { id: 'demon_mage', count: 3 }] },
      { enemies: [{ id: 'boss_frost', count: 1 }, { id: 'flame_guard', count: 3 }, { id: 'demon_mage', count: 2 }] }
    ],
    hazard: { type: 'wind', strength: 82, label: '焚风席卷' },
    rewardStones: 520,
    rewardShards: 6,
    enemyScale: 12.6
  },
  {
    id: 14,
    chapter: 3,
    name: '魔域禁卫 · 魔影降临',
    missionTag: '天象绝境',
    story: { speaker: '噬灵魔君', line: '能闯到这里倒有几分本事——先接我一道归墟魔影试试！' },
    boardId: 'gentle',
    rounds: 2,
    balls: ['golem', 'archer', 'thunder', 'elixir', 'golem', 'thunder', 'elixir', 'sword'],
    waves: [
      { enemies: [{ id: 'boss_frost', count: 1 }, { id: 'flame_guard', count: 2 }, { id: 'demon_mage', count: 2 }] },
      { enemies: [{ id: 'boss_abyss', count: 1 }, { id: 'flame_guard', count: 2 }, { id: 'demon_mage', count: 2 }] }
    ],
    hazard: { type: 'vortex', label: '归墟魔障' },
    rewardStones: 600,
    rewardShards: 7,
    enemyScale: 13.6
  },
  {
    id: 15,
    chapter: 3,
    name: '噬灵魔君 · 终局之战',
    missionTag: '终极魔君',
    isBossStage: true,
    story: { speaker: '噬灵魔君', line: '青云宗今日便由本君吞噬！半血之后，让尔等见识真正的魔神真身！' },
    boardId: 'classic',
    rounds: 2,
    balls: ['golem', 'archer', 'thunder', 'elixir', 'golem', 'thunder', 'elixir', 'elixir'],
    waves: [
      { enemies: [{ id: 'boss_frost', count: 1 }, { id: 'flame_guard', count: 2 }, { id: 'demon_mage', count: 3 }] },
      { enemies: [{ id: 'boss_abyss', count: 1 }, { id: 'flame_guard', count: 2 }, { id: 'demon_mage', count: 3 }] }
    ],
    hazard: { type: 'vortex', label: '噬灵黑洞（御风破局！）' },
    rewardStones: 900,
    rewardShards: 20,
    enemyScale: 14.8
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
