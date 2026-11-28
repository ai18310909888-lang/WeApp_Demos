/**
 * 拓展玩法模式配置：
 * 1. 无尽镇妖塔（Endless Tower）：无限肉鸽爬塔，逐层线性加难 + 每层顿悟三选一
 * 2. 残局破阵（Bounty Puzzle）：5 关策略解谜残局，固定手牌与灵珠，支持看视频解锁阵眼秘籍提示
 */

const { BOARD_TEMPLATES } = require('./levels');
const { hashString } = require('../engine/prng');

/**
 * 生成无尽镇妖塔第 floor 层配置（floor >= 1）
 */
function getTowerFloorConfig(floor = 1) {
  const f = Math.max(1, Number(floor) || 1);
  const isBossFloor = f % 3 === 0;
  const boardCycle = ['classic', 'fortune', 'gentle'];
  const boardId = boardCycle[(f - 1) % boardCycle.length];
  const board = BOARD_TEMPLATES[boardId];

  // 天象轮换
  const hazards = [
    null,
    { type: 'wind', strength: 58, label: '妖塔罡风' },
    { type: 'quake', label: '妖塔震颤' },
    { type: 'low_gravity', label: '太虚失重' },
    { type: 'frozen_cups', cupIndices: [0, 8], label: '玄冰封泉（两侧结冰）' },
    { type: 'vortex', label: '归墟黑洞（御风绕道）' }
  ];
  const hazard = f <= 1 ? null : hazards[f % hazards.length];

  // Boss 轮换
  const bossCycle = ['boss_wolf_chief', 'boss_rock_lord', 'boss_venom_queen', 'boss_bear', 'boss_frost', 'boss_abyss'];
  const bossId = bossCycle[(Math.floor((f - 1) / 3)) % bossCycle.length];

  let enemies;
  if (isBossFloor) {
    enemies = [
      { id: bossId, count: 1 },
      { id: f >= 9 ? 'flame_guard' : (f >= 6 ? 'ice_golem' : 'rock'), count: 2 },
      { id: f >= 9 ? 'demon_mage' : (f >= 6 ? 'wraith' : 'fox'), count: 2 }
    ];
  } else if (f <= 2) {
    enemies = [{ id: 'boss_wolf_chief', count: 1 }, { id: 'wolf', count: 2 }, { id: 'fox', count: 2 }];
  } else if (f <= 5) {
    enemies = [{ id: 'rock', count: 2 }, { id: 'spider', count: 2 }, { id: 'wolf', count: 2 }];
  } else if (f <= 8) {
    enemies = [{ id: 'ice_golem', count: 2 }, { id: 'wraith', count: 3 }, { id: 'spider', count: 1 }];
  } else {
    enemies = [{ id: 'flame_guard', count: 2 }, { id: 'demon_mage', count: 3 }, { id: 'ice_golem', count: 1 }];
  }

  // 严格线性增长：每爬 1 层敌方属性 +0.55，很快考验养成、顿悟 Build 与看广告翻盘
  const enemyScale = Number((1.15 + (f - 1) * 0.62).toFixed(2));
  const balls = f <= 2
    ? ['sword', 'archer', 'golem', 'sword', 'archer', 'thunder']
    : ['golem', 'sword', 'archer', 'thunder', 'elixir', 'sword', 'archer'];

  return {
    floor: f,
    isBossFloor,
    title: `镇妖塔 · 第 ${f} 层${isBossFloor ? ' [妖王]' : ''}`,
    seed: hashString(`tower-floor-${f}`),
    boardId,
    boardName: board.name,
    cups: board.cups.slice(),
    balls,
    wave: { enemies },
    hazard,
    enemyScale,
    story: isBossFloor
      ? { speaker: '镇塔妖王', line: `闯到第 ${f} 层了？本王镇守此层百年，岂容你越雷池半步！` }
      : (f === 1 ? { speaker: '玄岳长老', line: '无尽镇妖塔每过一层可得顿悟机缘，看看你能闯至第几层！' } : null)
  };
}

/**
 * 5 关策略残局破阵（固定灵珠与符箓，考验选准阵眼一击破局！）
 */
const PUZZLE_STAGES = [
  {
    id: 1,
    name: '残局一 · 破冰借势',
    subtitle: '两侧 12× 灵泉被冰封，巧用引雷破冰 + 御风冲边！',
    difficulty: '★★☆',
    boardId: 'classic',
    pins: ['bomb', 'spring', 'split'],
    balls: ['sword', 'golem', 'archer', 'thunder', 'sword', 'archer'],
    waves: [
      { enemies: [{ id: 'boss_bear', count: 1 }, { id: 'ice_golem', count: 2 }, { id: 'fox', count: 2 }] }
    ],
    hazard: { type: 'frozen_cups', cupIndices: [0, 8], label: '冰封双翼（引雷破冰！）' },
    enemyScale: 2.35,
    hintPegIndices: [4, 7, 13],
    bonusHintPin: 'split',
    rewardStones: 160,
    rewardShards: 3,
    story: { speaker: '玄机子', line: '残局破阵：先以引雷符震碎两侧玄冰，再借御风阵将灵珠送入 12× 破局！' }
  },
  {
    id: 2,
    name: '残局二 · 绕越归墟',
    subtitle: '盘心黑洞疯狂吞珠，双御风阵左右分流直冲两翼！',
    difficulty: '★★★',
    boardId: 'classic',
    pins: ['spring', 'spring', 'power'],
    balls: ['golem', 'archer', 'thunder', 'elixir', 'sword', 'archer'],
    waves: [
      { enemies: [{ id: 'boss_venom_queen', count: 1 }, { id: 'rock', count: 2 }, { id: 'spider', count: 2 }] }
    ],
    hazard: { type: 'vortex', label: '归墟黑洞（触之即吞！）' },
    enemyScale: 2.8,
    hintPegIndices: [3, 5, 11],
    bonusHintPin: 'split',
    rewardStones: 210,
    rewardShards: 4,
    story: { speaker: '玄机子', line: '正中黑洞吞噬一切灵珠，须在上方左右布下双御风阵，令灵珠贴边飞跃！' }
  },
  {
    id: 3,
    name: '残局三 · 借风斩尊',
    subtitle: '狂风持续向右猛吹，顺势借力将全部灵珠灌入右翼 12×！',
    difficulty: '★★★☆',
    boardId: 'fortune',
    pins: ['split', 'power', 'shield'],
    balls: ['golem', 'thunder', 'elixir', 'archer', 'sword', 'thunder'],
    waves: [
      { enemies: [{ id: 'boss_frost', count: 1 }, { id: 'ice_golem', count: 2 }, { id: 'wraith', count: 2 }] }
    ],
    hazard: { type: 'wind', strength: 88, label: '东向狂风（顺势冲右 12×）' },
    enemyScale: 2.45,
    hintPegIndices: [5, 10, 16],
    bonusHintPin: 'spring',
    rewardStones: 260,
    rewardShards: 5,
    story: { speaker: '凌风真人', line: '狂风劲吹不可硬逆！顺风在右侧布下聚灵与剑意符，一举堆出金冠大军！' }
  },
  {
    id: 4,
    name: '残局四 · 紫霄雷海',
    subtitle: '全员紫霄雷修 + 双聚灵阵，30 秒内用天雷轰碎重甲铁壁！',
    difficulty: '★★★★',
    boardId: 'classic',
    pins: ['split', 'split', 'power'],
    balls: ['thunder', 'thunder', 'thunder', 'golem', 'thunder', 'elixir'],
    timeLimit: 32,
    waves: [
      { enemies: [{ id: 'boss_rock_lord', count: 1 }, { id: 'flame_guard', count: 3 }, { id: 'ice_golem', count: 2 }] }
    ],
    hazard: { type: 'low_gravity', label: '雷云浮空（慢落多次分裂）' },
    enemyScale: 3.2,
    hintPegIndices: [4, 8, 12],
    bonusHintPin: 'power',
    rewardStones: 320,
    rewardShards: 6,
    story: { speaker: '紫霄雷尊', line: '借浮空天象令雷珠反复撞击双聚灵阵，32 秒内万雷齐发碾碎铁甲！' }
  },
  {
    id: 5,
    name: '残局五 · 双尊死局',
    subtitle: '妖熊王与噬灵魔君联手压境，终极布阵试炼！',
    difficulty: '★★★★★',
    boardId: 'classic',
    pins: ['bomb', 'spring', 'split'],
    balls: ['elixir', 'golem', 'thunder', 'elixir', 'archer', 'thunder', 'golem'],
    waves: [
      { enemies: [{ id: 'boss_bear', count: 1 }, { id: 'boss_abyss', count: 1 }, { id: 'demon_mage', count: 2 }] }
    ],
    hazard: { type: 'vortex', label: '魔君黑洞（终极破局）' },
    enemyScale: 2.55,
    hintPegIndices: [3, 5, 14],
    bonusHintPin: 'power',
    rewardStones: 500,
    rewardShards: 12,
    story: { speaker: '玄岳长老', line: '双尊齐出乃是绝境死局！唯有巧避黑洞、引爆聚灵，方有一线生机！' }
  }
];

function getPuzzleById(id) {
  return PUZZLE_STAGES.find((p) => p.id === Number(id)) || PUZZLE_STAGES[0];
}

module.exports = {
  getTowerFloorConfig,
  PUZZLE_STAGES,
  getPuzzleById
};
