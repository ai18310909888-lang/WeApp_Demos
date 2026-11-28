/**
 * 阵眼符箓（特殊钉子）配置表
 * 玩家战前可装备 3 枚符箓，点击替换八卦聚灵盘上的普通阵眼
 */

const SPECIAL_PINS = {
  bomb: {
    id: 'bomb',
    name: '引雷符',
    shortName: '雷',
    tag: '破阵改道',
    color: '#fc8181',
    bgColor: '#742a2a',
    desc: '首颗灵珠触碰后引爆天雷，震碎周围阵眼（甚至破开冰封）并赋予灵珠溅射雷伤。',
    baseValue: 0.35, // 额外攻击/破冰效果
    perLevel: 0.08,
    unlockCost: 0,
    upgradeBaseCost: 60
  },
  spring: {
    id: 'spring',
    name: '御风阵',
    shortName: '风',
    tag: '顺风导流',
    color: '#68d391',
    bgColor: '#22543d',
    desc: '顺风导流阵眼，将灵珠干脆甩向两侧高倍率灵泉（单珠仅触发一次，绝不乱弹）。',
    baseValue: 1.55, // 导流速度倍率
    perLevel: 0.08,
    unlockCost: 0,
    upgradeBaseCost: 60
  },
  split: {
    id: 'split',
    name: '聚灵阵',
    shortName: '双',
    tag: '一化为二',
    color: '#b794f4',
    bgColor: '#44337a',
    desc: '灵珠撞击后分身化出额外一颗灵珠（每阵最多触发次数随等级提升），爆兵核心！',
    baseValue: 2, // 每局最多触发分裂次数
    perLevel: 1,
    unlockCost: 0,
    upgradeBaseCost: 90
  },
  power: {
    id: 'power',
    name: '剑意符',
    shortName: '剑',
    tag: '攻击增幅',
    color: '#f6ad55',
    bgColor: '#7b341e',
    desc: '经过此阵眼的灵珠，召唤出的修士攻击力大幅提升（可叠加）。',
    baseValue: 0.5, // +50% 攻击
    perLevel: 0.1,
    unlockCost: 80,
    upgradeBaseCost: 75
  },
  shield: {
    id: 'shield',
    name: '金钟符',
    shortName: '盾',
    tag: '气血翻倍',
    color: '#63b3ed',
    bgColor: '#2a4365',
    desc: '经过此阵眼的灵珠，召唤出的修士气血暴涨，化身铜墙铁壁。',
    baseValue: 1.0, // +100% 气血
    perLevel: 0.18,
    unlockCost: 80,
    upgradeBaseCost: 75
  }
};

const SPECIAL_PIN_LIST = Object.keys(SPECIAL_PINS).map((k) => SPECIAL_PINS[k]);

function getPinStats(pinId, level = 1) {
  const cfg = SPECIAL_PINS[pinId] || SPECIAL_PINS.bomb;
  const lv = Math.max(1, level);
  const value = cfg.baseValue + (lv - 1) * cfg.perLevel;
  let effectText = '';
  if (pinId === 'bomb') {
    effectText = `震碎周围阵眼，触发灵珠召唤修士伤害 +${Math.round(value * 100)}%`;
  } else if (pinId === 'spring') {
    effectText = `弹射力度 ${value.toFixed(2)}×，强推灵珠向高倍边缘`;
  } else if (pinId === 'split') {
    effectText = `一化为二，单局最多触发 ${Math.round(value)} 次分裂`;
  } else if (pinId === 'power') {
    effectText = `过阵灵珠召唤修士攻击 +${Math.round(value * 100)}%`;
  } else if (pinId === 'shield') {
    effectText = `过阵灵珠召唤修士气血 +${Math.round(value * 100)}%`;
  }
  return {
    ...cfg,
    level: lv,
    value,
    effectText,
    nextCost: Math.round(cfg.upgradeBaseCost * Math.pow(1.55, lv - 1))
  };
}

module.exports = {
  SPECIAL_PINS,
  SPECIAL_PIN_LIST,
  getPinStats
};
