/**
 * 宗门护法长老（队长）配置表
 * 提供全军被动光环 + 战斗中可手动点击触发的「本命神通」
 */

const CAPTAINS = {
  xuanyue: {
    id: 'xuanyue',
    name: '玄岳长老',
    title: '磐石护法',
    avatarText: '岳',
    color: '#63b3ed',
    unlockCost: 0,
    passiveDesc: '全体修士气血 +25%',
    activeName: '不动金钟',
    activeDesc: '全体我方修士回复 30% 气血并获得 4 秒护体减伤。',
    energyCost: 100,
    buffs: { hpMul: 1.25, atkMul: 1.0, meleeMul: 1.0, rangedMul: 1.0, splashMul: 1.0, speedMul: 1.0 }
  },
  qingluan: {
    id: 'qingluan',
    name: '青鸾仙子',
    title: '灵羽神射',
    avatarText: '鸾',
    color: '#5eead4',
    unlockCost: 0,
    passiveDesc: '远程修士攻击 +35%',
    activeName: '万羽齐发',
    activeDesc: '唤出青鸾灵羽暴雨，对全场妖兽造成范围穿刺伤害。',
    energyCost: 100,
    buffs: { hpMul: 1.0, atkMul: 1.0, meleeMul: 1.0, rangedMul: 1.35, splashMul: 1.0, speedMul: 1.05 }
  },
  fentian: {
    id: 'fentian',
    name: '焚天真人',
    title: '离火丹尊',
    avatarText: '焚',
    color: '#fc8181',
    unlockCost: 0,
    passiveDesc: '全体修士攻击 +18%',
    activeName: '天火燎原',
    activeDesc: '降下离火火海，重创敌方前中排全部妖兽。',
    energyCost: 100,
    buffs: { hpMul: 1.0, atkMul: 1.18, meleeMul: 1.0, rangedMul: 1.0, splashMul: 1.0, speedMul: 1.0 }
  },
  zixiao: {
    id: 'zixiao',
    name: '紫霄道君',
    title: '九霄雷主',
    avatarText: '雷',
    color: '#b794f4',
    unlockCost: 180,
    passiveDesc: '范围雷法/溅射伤害 +50%',
    activeName: '九霄神雷',
    activeDesc: '引落 5 道天雷精准劈斩气血最高的妖王并附带晕眩。',
    energyCost: 100,
    buffs: { hpMul: 1.0, atkMul: 1.0, meleeMul: 1.0, rangedMul: 1.0, splashMul: 1.5, speedMul: 1.0 }
  },
  lingfeng: {
    id: 'lingfeng',
    name: '凌风剑尊',
    title: '御剑青莲',
    avatarText: '剑',
    color: '#68d391',
    unlockCost: 240,
    passiveDesc: '近战伤害 +28%，全军移速 +15%',
    activeName: '剑阵狂潮',
    activeDesc: '全军进入 5 秒剑意狂暴，攻速大幅提升。',
    energyCost: 100,
    buffs: { hpMul: 1.0, atkMul: 1.0, meleeMul: 1.28, rangedMul: 1.0, splashMul: 1.0, speedMul: 1.15 }
  },
  xuanjizi: {
    id: 'xuanjizi',
    name: '玄机子',
    title: '奇门天算',
    avatarText: '玄',
    color: '#fbd38d',
    unlockCost: 320,
    passiveDesc: '全军攻速 +22%，阵眼符箓增益提升',
    activeName: '乾坤星落',
    activeDesc: '召唤星辰阵冲击妖群，同时为我方全体回复大量气血。',
    energyCost: 100,
    buffs: { hpMul: 1.1, atkMul: 1.1, meleeMul: 1.0, rangedMul: 1.0, splashMul: 1.1, speedMul: 1.22 }
  }
};

const CAPTAIN_LIST = Object.keys(CAPTAINS).map((k) => CAPTAINS[k]);

function getCaptainStats(captainId, star = 1) {
  const cfg = CAPTAINS[captainId] || CAPTAINS.xuanyue;
  const s = Math.max(1, star);
  const starBonus = 1 + (s - 1) * 0.12;
  return {
    ...cfg,
    star: s,
    starBonus,
    starUpCost: Math.round(140 * Math.pow(1.7, s - 1)),
    effectiveBuffs: {
      hpMul: 1 + (cfg.buffs.hpMul - 1) * starBonus,
      atkMul: 1 + (cfg.buffs.atkMul - 1) * starBonus,
      meleeMul: 1 + (cfg.buffs.meleeMul - 1) * starBonus,
      rangedMul: 1 + (cfg.buffs.rangedMul - 1) * starBonus,
      splashMul: 1 + (cfg.buffs.splashMul - 1) * starBonus,
      speedMul: 1 + (cfg.buffs.speedMul - 1) * starBonus
    }
  };
}

module.exports = {
  CAPTAINS,
  CAPTAIN_LIST,
  getCaptainStats
};
