/**
 * 修士兵种与妖兽数值表（完全原创国风修仙体系）
 */

const PLAYER_UNITS = {
  sword: {
    id: 'sword',
    name: '青云剑修',
    shortName: '剑',
    role: 'melee',
    tag: '近战输出',
    desc: '灵动迅捷，御剑近身斩妖，数量成群时威力倍增。',
    color: '#5eead4',
    accent: '#ccfbf1',
    ballColor: '#38b2ac',
    baseHp: 85,
    baseAtk: 16,
    range: 28,
    speed: 62,
    attackInterval: 0.78,
    splashRadius: 0,
    radius: 8,
    upgradeBaseCost: 40,
    upgradeGrowth: 1.45,
    unlockStage: 1
  },
  archer: {
    id: 'archer',
    name: '灵羽箭修',
    shortName: '箭',
    role: 'ranged',
    tag: '远程点杀',
    desc: '后排凝聚灵箭连射，克制高伤近战妖兽，惧怕突脸。',
    color: '#63b3ed',
    accent: '#ebf8ff',
    ballColor: '#3182ce',
    baseHp: 56,
    baseAtk: 19,
    range: 135,
    speed: 52,
    attackInterval: 0.92,
    splashRadius: 0,
    radius: 7,
    upgradeBaseCost: 50,
    upgradeGrowth: 1.48,
    unlockStage: 1
  },
  golem: {
    id: 'golem',
    name: '玄甲傀儡',
    shortName: '盾',
    role: 'melee',
    tag: '前排承伤',
    desc: '墨玉机关傀儡，皮糙肉厚，稳稳挡住妖王冲锋。',
    color: '#f6ad55',
    accent: '#feebc8',
    ballColor: '#dd6b20',
    baseHp: 190,
    baseAtk: 13,
    range: 26,
    speed: 40,
    attackInterval: 1.15,
    splashRadius: 0,
    radius: 10,
    upgradeBaseCost: 60,
    upgradeGrowth: 1.5,
    unlockStage: 1
  },
  thunder: {
    id: 'thunder',
    name: '紫霄雷修',
    shortName: '雷',
    role: 'splash',
    tag: '范围法伤',
    desc: '引落九霄灵雷，对聚堆妖兽造成成片溅射伤害。',
    color: '#b794f4',
    accent: '#f3e8ff',
    ballColor: '#805ad5',
    baseHp: 64,
    baseAtk: 24,
    range: 118,
    speed: 46,
    attackInterval: 1.35,
    splashRadius: 46,
    radius: 8,
    upgradeBaseCost: 85,
    upgradeGrowth: 1.52,
    unlockStage: 3
  },
  elixir: {
    id: 'elixir',
    name: '金丹真传',
    shortName: '丹',
    role: 'elite',
    tag: '全能精英',
    desc: '宗门真传弟子，攻守兼备且附带剑气穿刺，以一当五。',
    color: '#fbd38d',
    accent: '#fffff0',
    ballColor: '#ecc94b',
    baseHp: 215,
    baseAtk: 34,
    range: 46,
    speed: 58,
    attackInterval: 0.82,
    splashRadius: 28,
    radius: 11,
    upgradeBaseCost: 120,
    upgradeGrowth: 1.55,
    unlockStage: 6
  }
};

const PLAYER_UNIT_LIST = Object.keys(PLAYER_UNITS).map((k) => PLAYER_UNITS[k]);

const ENEMY_UNITS = {
  wolf: {
    id: 'wolf',
    name: '青丘妖狼',
    shortName: '狼',
    color: '#fc8181',
    accent: '#fed7d7',
    hp: 68,
    atk: 11,
    range: 24,
    speed: 56,
    attackInterval: 0.85,
    splashRadius: 0,
    radius: 8,
    isBoss: false
  },
  rock: {
    id: 'rock',
    name: '山岩妖傀',
    shortName: '岩',
    color: '#a0aec0',
    accent: '#edf2f7',
    hp: 155,
    atk: 13,
    range: 26,
    speed: 35,
    attackInterval: 1.2,
    splashRadius: 0,
    radius: 10,
    isBoss: false
  },
  fox: {
    id: 'fox',
    name: '赤尾灵狐',
    shortName: '狐',
    color: '#f687b3',
    accent: '#fed7e2',
    hp: 62,
    atk: 16,
    range: 115,
    speed: 48,
    attackInterval: 1.0,
    splashRadius: 0,
    radius: 8,
    isBoss: false
  },
  spider: {
    id: 'spider',
    name: '幽毒蛛妖',
    shortName: '蛛',
    color: '#9ae6b4',
    accent: '#f0fff4',
    hp: 86,
    atk: 17,
    range: 88,
    speed: 44,
    attackInterval: 1.25,
    splashRadius: 34,
    radius: 9,
    isBoss: false
  },
  ice_golem: {
    id: 'ice_golem',
    name: '寒渊冰傀',
    shortName: '冰',
    color: '#90cdf4',
    accent: '#ebf8ff',
    hp: 210,
    atk: 18,
    range: 28,
    speed: 34,
    attackInterval: 1.2,
    splashRadius: 0,
    radius: 11,
    isBoss: false
  },
  wraith: {
    id: 'wraith',
    name: '幽冥鬼魅',
    shortName: '幽',
    color: '#c4b5fd',
    accent: '#ede9fe',
    hp: 96,
    atk: 23,
    range: 118,
    speed: 52,
    attackInterval: 1.05,
    splashRadius: 24,
    radius: 9,
    isBoss: false
  },
  flame_guard: {
    id: 'flame_guard',
    name: '熔岩魔卫',
    shortName: '熔',
    color: '#ed8936',
    accent: '#feebc8',
    hp: 250,
    atk: 22,
    range: 30,
    speed: 38,
    attackInterval: 1.15,
    splashRadius: 26,
    radius: 11,
    isBoss: false
  },
  demon_mage: {
    id: 'demon_mage',
    name: '赤炎魔祭',
    shortName: '祭',
    color: '#f56565',
    accent: '#fff5f5',
    hp: 118,
    atk: 28,
    range: 126,
    speed: 45,
    attackInterval: 1.3,
    splashRadius: 42,
    radius: 9,
    isBoss: false
  },
  // 章节与每日天劫 Boss
  boss_bear: {
    id: 'boss_bear',
    name: '裂地妖熊',
    shortName: '熊王',
    color: '#c53030',
    accent: '#feb2b2',
    hp: 1350,
    atk: 32,
    range: 38,
    speed: 26,
    attackInterval: 1.45,
    splashRadius: 48,
    radius: 18,
    isBoss: true,
    skillCooldown: 6.5,
    skillName: '裂地狂震'
  },
  boss_frost: {
    id: 'boss_frost',
    name: '玄冰妖尊',
    shortName: '冰尊',
    color: '#3182ce',
    accent: '#bee3f8',
    hp: 2200,
    atk: 42,
    range: 92,
    speed: 24,
    attackInterval: 1.4,
    splashRadius: 56,
    radius: 19,
    isBoss: true,
    skillCooldown: 6.0,
    skillName: '极寒冰瀑'
  },
  boss_abyss: {
    id: 'boss_abyss',
    name: '噬灵魔君',
    shortName: '魔君',
    color: '#805ad5',
    accent: '#e9d8fd',
    hp: 3400,
    atk: 54,
    range: 84,
    speed: 26,
    attackInterval: 1.35,
    splashRadius: 62,
    radius: 20,
    isBoss: true,
    skillCooldown: 5.5,
    skillName: '吞天魔焰'
  }
};

/**
 * 计算修士在指定等级下的实际属性
 */
function getPlayerUnitStats(unitId, level = 1) {
  const cfg = PLAYER_UNITS[unitId] || PLAYER_UNITS.sword;
  const lv = Math.max(1, level);
  const scale = 1 + (lv - 1) * 0.14;
  return {
    ...cfg,
    level: lv,
    hp: Math.round(cfg.baseHp * scale),
    atk: Math.round(cfg.baseAtk * scale),
    nextCost: getUnitUpgradeCost(unitId, lv)
  };
}

function getUnitUpgradeCost(unitId, level = 1) {
  const cfg = PLAYER_UNITS[unitId] || PLAYER_UNITS.sword;
  return Math.round(cfg.upgradeBaseCost * Math.pow(cfg.upgradeGrowth, Math.max(0, level - 1)));
}

module.exports = {
  PLAYER_UNITS,
  PLAYER_UNIT_LIST,
  ENEMY_UNITS,
  getPlayerUnitStats,
  getUnitUpgradeCost
};
