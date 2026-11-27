/**
 * 每日天劫（Daily Drop）确定性关卡生成器
 * 每天全服同盘面、同 8 颗灵珠、同 3 枚符箓、同 3 选 1 护法、同天象词条与 Boss
 */

const { createPRNG, hashString } = require('../engine/prng');
const { BOARD_TEMPLATES } = require('./levels');
const { CAPTAIN_LIST } = require('./captains');

const DAILY_TWISTS = [
  {
    id: 'gale',
    name: '天风浩荡',
    icon: '🌪️',
    desc: '强风持续吹拂八卦盘，所有灵珠向右偏移。',
    hazard: { type: 'wind', strength: 72, label: '天风浩荡' },
    cupMultiplier: 1.0,
    overridePins: null
  },
  {
    id: 'feather',
    name: '太虚轻灵',
    icon: '🪶',
    desc: '阵盘重力减半，灵珠飘逸缓落、碰撞次数大增。',
    hazard: { type: 'low_gravity', label: '太虚轻灵' },
    cupMultiplier: 1.0,
    overridePins: null
  },
  {
    id: 'gold_rush',
    name: '灵潮涌动',
    icon: '✨',
    desc: '今日全部灵泉阵眼倍率提升至 1.5×！尽情爆兵！',
    hazard: null,
    cupMultiplier: 1.5,
    overridePins: null
  },
  {
    id: 'boom_day',
    name: '九天雷劫',
    icon: '⚡',
    desc: '今日赐予 2 枚引雷符，且额外增加紫霄雷修灵珠。',
    hazard: null,
    cupMultiplier: 1.0,
    overridePins: ['bomb', 'bomb', 'shield'],
    extraThunder: true
  },
  {
    id: 'double_down',
    name: '太极化双',
    icon: '☯️',
    desc: '今日手牌自带 2 枚聚灵阵，灵珠分裂满屏狂落！',
    hazard: null,
    cupMultiplier: 1.0,
    overridePins: ['split', 'split', 'power']
  },
  {
    id: 'vortex_trial',
    name: '归墟试炼',
    icon: '🌀',
    desc: '盘心生出归墟黑洞，善用御风阵将灵珠弹向两翼 20×！',
    hazard: { type: 'vortex', label: '归墟试炼' },
    cupMultiplier: 1.2,
    overridePins: ['spring', 'spring', 'power']
  }
];

const DAILY_BOSSES = [
  {
    bossId: 'boss_bear',
    name: '裂地妖熊',
    minions: [{ id: 'wolf', count: 7 }, { id: 'rock', count: 3 }, { id: 'fox', count: 3 }]
  },
  {
    bossId: 'boss_frost',
    name: '玄冰妖尊',
    minions: [{ id: 'ice_golem', count: 4 }, { id: 'wraith', count: 5 }, { id: 'spider', count: 3 }]
  },
  {
    bossId: 'boss_abyss',
    name: '噬灵魔君',
    minions: [{ id: 'flame_guard', count: 4 }, { id: 'demon_mage', count: 4 }, { id: 'wraith', count: 3 }]
  }
];

function getTodayDateKey(dateObj) {
  const d = dateObj || new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getDayNumber(dateKey) {
  const epoch = new Date('2026-01-01T00:00:00Z').getTime();
  const current = new Date(`${dateKey}T00:00:00Z`).getTime();
  return Math.max(1, Math.floor((current - epoch) / 86400000) + 1);
}

/**
 * 生成指定日期的每日天劫配置（全服确定性一致）
 */
function getDailyChallenge(dateKey) {
  const key = dateKey || getTodayDateKey();
  const seed = hashString(`spirit-peg-daily:${key}`);
  const rng = createPRNG(seed);

  const dayNumber = getDayNumber(key);
  const twist = DAILY_TWISTS[Math.floor(rng() * DAILY_TWISTS.length)];
  const bossEntry = DAILY_BOSSES[Math.floor(rng() * DAILY_BOSSES.length)];

  const boardKeys = Object.keys(BOARD_TEMPLATES);
  const boardId = boardKeys[Math.floor(rng() * boardKeys.length)];
  const board = BOARD_TEMPLATES[boardId];

  // 随机选 3 枚符箓（若词条覆盖则使用词条指定符箓）
  const pinPool = ['bomb', 'spring', 'split', 'power', 'shield'];
  let pins = twist.overridePins ? twist.overridePins.slice() : [];
  if (pins.length === 0) {
    for (let i = 0; i < 3; i++) {
      pins.push(pinPool[Math.floor(rng() * pinPool.length)]);
    }
  }

  // 随机抽 3 名不重复长老供 3 选 1
  const capIndices = CAPTAIN_LIST.map((_, idx) => idx);
  for (let i = capIndices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = capIndices[i];
    capIndices[i] = capIndices[j];
    capIndices[j] = tmp;
  }
  const captainIds = capIndices.slice(0, 3).map((i) => CAPTAIN_LIST[i].id);

  // 生成 8 颗当日灵珠
  const ballPool = ['sword', 'archer', 'golem', 'thunder', 'elixir'];
  const balls = [];
  for (let i = 0; i < 8; i++) {
    if (twist.extraThunder && i >= 5) {
      balls.push('thunder');
    } else {
      const r = rng();
      if (r < 0.28) balls.push('sword');
      else if (r < 0.52) balls.push('archer');
      else if (r < 0.72) balls.push('golem');
      else if (r < 0.90) balls.push('thunder');
      else balls.push(ballPool[4]);
    }
  }

  // 模拟仙友排行榜（接微信云开发后可直接替换为云数据库查询）
  const mockBoard = generateDailyMockLeaderboard(key, bossEntry.name);

  return {
    dateKey: key,
    dayNumber,
    seed,
    title: `每日天劫 #${dayNumber} · 讨伐${bossEntry.name}`,
    twist,
    boardId,
    boardName: board.name,
    cups: board.cups.map((c) => Math.max(1, Math.round(c * twist.cupMultiplier))),
    pins,
    captainIds,
    balls,
    bossId: bossEntry.bossId,
    bossName: bossEntry.name,
    waves: [
      {
        enemies: [{ id: bossEntry.bossId, count: 1 }].concat(bossEntry.minions)
      }
    ],
    hazard: twist.hazard,
    enemyScale: 1.25,
    mockLeaderboard: mockBoard
  };
}

function generateDailyMockLeaderboard(dateKey) {
  const rng = createPRNG(hashString(`daily-lb:${dateKey}`));
  const names = [
    '青云剑痴', '九霄散人', '太虚道童', '墨玉真人',
    '紫竹听风', '炼丹大师兄', '御剑不堵车', '八卦天算子'
  ];
  const entries = names.map((name) => ({
    name,
    score: Math.round(18000 + rng() * 36000),
    isSelf: false
  }));
  entries.sort((a, b) => b.score - a.score);
  return entries;
}

module.exports = {
  DAILY_TWISTS,
  getTodayDateKey,
  getDayNumber,
  getDailyChallenge
};
