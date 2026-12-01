/**
 * 仙门令符配置表（五行起卦三印连携版）
 * 玩家可装备 3 枚仙门令符，在战斗起卦台点击激活，加持下一次起卦召兵！
 */

const SPECIAL_PINS = {
  bomb: {
    id: 'bomb',
    name: '引雷符',
    shortName: '雷',
    tag: '天雷轰阵',
    color: '#fc8181',
    bgColor: '#6b1d24',
    desc: '激活后起卦瞬间降下九霄天雷，轰击敌方前排并赋予本卦修士溅射雷伤。',
    baseValue: 0.45,
    perLevel: 0.1,
    unlockCost: 0,
    upgradeBaseCost: 60
  },
  spring: {
    id: 'spring',
    name: '天机锁',
    shortName: '机',
    tag: '锁印博连',
    color: '#68d391',
    bgColor: '#1d4d3e',
    desc: '激活后获赠 +2 次免费锁印，并大幅提升同类仙印连出率，直指天命三连！',
    baseValue: 0.42,
    perLevel: 0.06,
    unlockCost: 0,
    upgradeBaseCost: 60
  },
  split: {
    id: 'split',
    name: '聚灵符',
    shortName: '双',
    tag: '双倍降兵',
    color: '#f6ad55',
    bgColor: '#5c3416',
    desc: '激活后本卦触发「聚灵化双」，所有召出仙兵数量翻倍，瞬间铺满战阵！',
    baseValue: 2,
    perLevel: 0.25,
    unlockCost: 0,
    upgradeBaseCost: 90
  },
  power: {
    id: 'power',
    name: '剑意符',
    shortName: '剑',
    tag: '剑意暴涨',
    color: '#fbd38d',
    bgColor: '#6b3a12',
    desc: '激活后本卦召出的全部修士攻击力暴涨，且首击附带暴击锋芒。',
    baseValue: 0.55,
    perLevel: 0.12,
    unlockCost: 80,
    upgradeBaseCost: 75
  },
  shield: {
    id: 'shield',
    name: '金钟符',
    shortName: '盾',
    tag: '金身护体',
    color: '#63b3ed',
    bgColor: '#1d3b5c',
    desc: '激活后本卦召出的全部修士气血大幅提升，落地自带鎏金护盾扛伤。',
    baseValue: 0.9,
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
    effectText = `起卦劈落九霄天雷，并令本卦修士伤害 +${Math.round(value * 100)}%`;
  } else if (pinId === 'spring') {
    effectText = `免费锁印 +2，同类仙印连携率额外 +${Math.round(value * 100)}%`;
  } else if (pinId === 'split') {
    effectText = `本卦召兵数量翻倍，战力额外增幅 ${Math.round((value - 1) * 100)}%`;
  } else if (pinId === 'power') {
    effectText = `本卦召出修士攻击 +${Math.round(value * 100)}%`;
  } else if (pinId === 'shield') {
    effectText = `本卦召出修士气血 +${Math.round(value * 100)}% 并附带护盾`;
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
