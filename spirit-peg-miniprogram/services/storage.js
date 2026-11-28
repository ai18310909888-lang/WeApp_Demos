/**
 * 玩家存档与养成服务
 * 默认持久化到微信小程序本地存储（wx.setStorageSync），并预留云开发同步扩展点
 * 在非微信环境（如 Node 测试）自动回退到内存存储
 */

const { getUnitUpgradeCost, PLAYER_UNITS } = require('../data/units');
const { SPECIAL_PINS, getPinStats } = require('../data/pins');
const { CAPTAINS, getCaptainStats } = require('../data/captains');
const { getTodayDateKey } = require('../data/daily');

const STORAGE_KEY = 'spirit_peg_profile_v1';
let memoryFallback = null;

const REALMS = [
  { minCleared: 0, name: '炼气初期', color: '#81e6d9' },
  { minCleared: 2, name: '炼气圆满', color: '#68d391' },
  { minCleared: 5, name: '筑基修士', color: '#63b3ed' },
  { minCleared: 8, name: '金丹大道', color: '#f6ad55' },
  { minCleared: 11, name: '元婴老祖', color: '#b794f4' },
  { minCleared: 15, name: '化神真尊', color: '#fbd38d' }
];

function createDefaultProfile() {
  return {
    daoName: '青云新徒',
    spiritStones: 160, // 灵石（核心货币）
    starShards: 3,     // 星辉残片（稀有货币）
    maxUnlockedStage: 1,
    stageStars: {},    // { "1": 3, "2": 2 }
    unitLevels: {
      sword: 1,
      archer: 1,
      golem: 1,
      thunder: 1,
      elixir: 1
    },
    pinUnlocks: {
      bomb: true,
      spring: true,
      split: true,
      power: false,
      shield: false
    },
    pinLevels: {
      bomb: 1,
      spring: 1,
      split: 1,
      power: 1,
      shield: 1
    },
    equippedPins: ['bomb', 'spring', 'split'], // 主线出战 3 枚符箓
    captainUnlocks: {
      xuanyue: true,
      qingluan: true,
      fentian: true,
      zixiao: false,
      lingfeng: false,
      xuanjizi: false
    },
    captainStars: {
      xuanyue: 1,
      qingluan: 1,
      fentian: 1,
      zixiao: 1,
      lingfeng: 1,
      xuanjizi: 1
    },
    selectedCaptain: 'xuanyue',
    lastSignInDate: '',
    signInStreak: 0,
    adSupplyCounts: {}, // { "2026-11-26": 1 } 每日看广告领灵石次数
    dailyRecords: {} // { "2026-11-26": { rankedUsed: true, rankedAttempts: 1, maxRankedAttempts: 1, adExtraUsed: false, bestScore: 34200, placements: [...] } }
  };
}

function readRaw() {
  if (typeof wx !== 'undefined' && wx.getStorageSync) {
    try {
      const val = wx.getStorageSync(STORAGE_KEY);
      if (val && typeof val === 'object') return val;
    } catch (e) {
      // ignore storage error
    }
  }
  return memoryFallback;
}

function writeRaw(profile) {
  memoryFallback = profile;
  if (typeof wx !== 'undefined' && wx.setStorageSync) {
    try {
      wx.setStorageSync(STORAGE_KEY, profile);
    } catch (e) {
      // ignore storage error
    }
  }
}

function mergeDefaults(saved) {
  const def = createDefaultProfile();
  if (!saved) return def;
  return {
    ...def,
    ...saved,
    stageStars: { ...def.stageStars, ...(saved.stageStars || {}) },
    unitLevels: { ...def.unitLevels, ...(saved.unitLevels || {}) },
    pinUnlocks: { ...def.pinUnlocks, ...(saved.pinUnlocks || {}) },
    pinLevels: { ...def.pinLevels, ...(saved.pinLevels || {}) },
    captainUnlocks: { ...def.captainUnlocks, ...(saved.captainUnlocks || {}) },
    captainStars: { ...def.captainStars, ...(saved.captainStars || {}) },
    equippedPins: Array.isArray(saved.equippedPins) && saved.equippedPins.length === 3
      ? saved.equippedPins.slice()
      : def.equippedPins.slice(),
    adSupplyCounts: { ...def.adSupplyCounts, ...(saved.adSupplyCounts || {}) },
    dailyRecords: { ...def.dailyRecords, ...(saved.dailyRecords || {}) }
  };
}

function initProfile() {
  const profile = mergeDefaults(readRaw());
  writeRaw(profile);
  return profile;
}

function getProfile() {
  return mergeDefaults(readRaw());
}

function saveProfile(profile) {
  writeRaw(profile);
  return profile;
}

function getClearedStageCount(profile) {
  const p = profile || getProfile();
  return Object.keys(p.stageStars || {}).length;
}

function getRealmInfo(profile) {
  const cleared = getClearedStageCount(profile);
  let realm = REALMS[0];
  for (let i = 0; i < REALMS.length; i++) {
    if (cleared >= REALMS[i].minCleared) realm = REALMS[i];
  }
  return realm;
}

function claimDailySignIn() {
  const p = getProfile();
  const today = getTodayDateKey();
  if (p.lastSignInDate === today) {
    return { ok: false, message: '今日已领过宗门俸禄', profile: p };
  }
  const reward = 100 + Math.min(p.signInStreak, 6) * 20;
  p.lastSignInDate = today;
  p.signInStreak += 1;
  p.spiritStones += reward;
  saveProfile(p);
  return { ok: true, reward, message: `签到成功，获赠 ${reward} 灵石！`, profile: p };
}

function recordCampaignResult(stageId, stars, rewardStones, rewardShards) {
  const p = getProfile();
  const key = String(stageId);
  const prevStars = p.stageStars[key] || 0;
  const isFirstClear = prevStars === 0;
  const actualStones = isFirstClear ? rewardStones : Math.round(rewardStones * 0.45);
  const actualShards = isFirstClear ? rewardShards : 0;

  p.spiritStones += actualStones;
  p.starShards += actualShards;
  if (stars > prevStars) {
    p.stageStars[key] = stars;
  }
  if (stageId >= p.maxUnlockedStage && stageId < 15) {
    p.maxUnlockedStage = stageId + 1;
  }
  saveProfile(p);
  return {
    isFirstClear,
    actualStones,
    actualShards,
    profile: p
  };
}

function getDailyRecord(profile, dateKey) {
  const p = profile || getProfile();
  const raw = (p.dailyRecords && p.dailyRecords[dateKey]) || {};
  const maxRankedAttempts = raw.maxRankedAttempts || 1;
  const rankedAttempts = typeof raw.rankedAttempts === 'number'
    ? raw.rankedAttempts
    : (raw.rankedUsed ? 1 : 0);
  return {
    rankedUsed: rankedAttempts >= maxRankedAttempts,
    rankedAttempts,
    maxRankedAttempts,
    adExtraUsed: Boolean(raw.adExtraUsed),
    bestScore: raw.bestScore || 0,
    rankedScore: raw.rankedScore || 0,
    placements: raw.placements || [],
    captainId: raw.captainId || ''
  };
}

function recordDailyResult(dateKey, score, isRanked, placements, captainId) {
  const p = getProfile();
  const prev = getDailyRecord(p, dateKey);
  let bonusStones = 0;
  if (isRanked && prev.rankedAttempts < prev.maxRankedAttempts) {
    prev.rankedAttempts += 1;
    prev.rankedUsed = prev.rankedAttempts >= prev.maxRankedAttempts;
    if (score > prev.rankedScore) {
      prev.rankedScore = score;
    }
    bonusStones = 120 + Math.min(180, Math.floor(score / 300));
    p.spiritStones += bonusStones;
  }
  if (score > prev.bestScore) {
    prev.bestScore = score;
    prev.placements = placements || [];
    prev.captainId = captainId || '';
  }
  p.dailyRecords[dateKey] = prev;
  saveProfile(p);
  return { bonusStones, record: prev, profile: p };
}

function addSpiritStones(amount) {
  const p = getProfile();
  const gain = Math.max(0, Math.round(amount || 0));
  p.spiritStones += gain;
  saveProfile(p);
  return { ok: true, gain, profile: p };
}

const MAX_DAILY_AD_SUPPLIES = 3;
const AD_SUPPLY_REWARD = 120;

function getAdStoneSupplyRemaining(profile) {
  const p = profile || getProfile();
  const today = getTodayDateKey();
  const used = (p.adSupplyCounts && p.adSupplyCounts[today]) || 0;
  return Math.max(0, MAX_DAILY_AD_SUPPLIES - used);
}

function claimAdStoneSupply() {
  const p = getProfile();
  const today = getTodayDateKey();
  const used = (p.adSupplyCounts && p.adSupplyCounts[today]) || 0;
  if (used >= MAX_DAILY_AD_SUPPLIES) {
    return { ok: false, message: '今日看广告领灵石次数已达上限', remaining: 0, profile: p };
  }
  p.adSupplyCounts[today] = used + 1;
  p.spiritStones += AD_SUPPLY_REWARD;
  saveProfile(p);
  return {
    ok: true,
    reward: AD_SUPPLY_REWARD,
    remaining: MAX_DAILY_AD_SUPPLIES - (used + 1),
    message: `获得宗门补给 +${AD_SUPPLY_REWARD} 灵石！`,
    profile: p
  };
}

function grantDailyExtraRankedChance(dateKey) {
  const p = getProfile();
  const key = dateKey || getTodayDateKey();
  const rec = getDailyRecord(p, key);
  if (rec.adExtraUsed) {
    return { ok: false, message: '今日额外排位次数已领取过', record: rec, profile: p };
  }
  rec.adExtraUsed = true;
  rec.maxRankedAttempts += 1;
  rec.rankedUsed = rec.rankedAttempts >= rec.maxRankedAttempts;
  p.dailyRecords[key] = rec;
  saveProfile(p);
  return { ok: true, message: '已解锁 +1 次今日正式渡劫排位！', record: rec, profile: p };
}

function upgradeUnit(unitId) {
  const p = getProfile();
  if (!PLAYER_UNITS[unitId]) return { ok: false, message: '无效兵种' };
  const lv = p.unitLevels[unitId] || 1;
  const cost = getUnitUpgradeCost(unitId, lv);
  if (p.spiritStones < cost) {
    return { ok: false, message: `灵石不足，需要 ${cost} 灵石`, profile: p };
  }
  p.spiritStones -= cost;
  p.unitLevels[unitId] = lv + 1;
  saveProfile(p);
  return { ok: true, message: `${PLAYER_UNITS[unitId].name} 升至 Lv.${lv + 1}`, profile: p };
}

function unlockOrUpgradePin(pinId) {
  const p = getProfile();
  const cfg = SPECIAL_PINS[pinId];
  if (!cfg) return { ok: false, message: '无效符箓' };

  if (!p.pinUnlocks[pinId]) {
    if (p.spiritStones < cfg.unlockCost) {
      return { ok: false, message: `灵石不足，解锁需要 ${cfg.unlockCost} 灵石`, profile: p };
    }
    p.spiritStones -= cfg.unlockCost;
    p.pinUnlocks[pinId] = true;
    p.pinLevels[pinId] = 1;
    saveProfile(p);
    return { ok: true, message: `成功参悟【${cfg.name}】！`, profile: p };
  }

  const lv = p.pinLevels[pinId] || 1;
  const stats = getPinStats(pinId, lv);
  if (p.spiritStones < stats.nextCost) {
    return { ok: false, message: `灵石不足，升级需要 ${stats.nextCost} 灵石`, profile: p };
  }
  p.spiritStones -= stats.nextCost;
  p.pinLevels[pinId] = lv + 1;
  saveProfile(p);
  return { ok: true, message: `【${cfg.name}】精炼至 Lv.${lv + 1}`, profile: p };
}

function setEquippedPinSlot(slotIndex, pinId) {
  const p = getProfile();
  if (slotIndex < 0 || slotIndex > 2) return { ok: false, message: '槽位无效' };
  if (!p.pinUnlocks[pinId]) return { ok: false, message: '尚未解锁该符箓' };
  p.equippedPins[slotIndex] = pinId;
  saveProfile(p);
  return { ok: true, message: '阵眼符箓装配已更新', profile: p };
}

function unlockOrUpgradeCaptain(captainId) {
  const p = getProfile();
  const cfg = CAPTAINS[captainId];
  if (!cfg) return { ok: false, message: '无效长老' };

  if (!p.captainUnlocks[captainId]) {
    if (p.spiritStones < cfg.unlockCost) {
      return { ok: false, message: `灵石不足，招募需要 ${cfg.unlockCost} 灵石`, profile: p };
    }
    p.spiritStones -= cfg.unlockCost;
    p.captainUnlocks[captainId] = true;
    p.captainStars[captainId] = 1;
    saveProfile(p);
    return { ok: true, message: `恭迎【${cfg.name}】入驻宗门！`, profile: p };
  }

  const star = p.captainStars[captainId] || 1;
  if (star >= 5) return { ok: false, message: '已达五星圆满境界', profile: p };
  const stats = getCaptainStats(captainId, star);
  if (p.spiritStones < stats.starUpCost) {
    return { ok: false, message: `灵石不足，升星需要 ${stats.starUpCost} 灵石`, profile: p };
  }
  p.spiritStones -= stats.starUpCost;
  p.captainStars[captainId] = star + 1;
  saveProfile(p);
  return { ok: true, message: `【${cfg.name}】突破至 ${star + 1} 星！`, profile: p };
}

function selectCaptain(captainId) {
  const p = getProfile();
  if (!p.captainUnlocks[captainId]) return { ok: false, message: '尚未解锁该护法' };
  p.selectedCaptain = captainId;
  saveProfile(p);
  return { ok: true, message: `已任命【${CAPTAINS[captainId].name}】出战`, profile: p };
}

function recordTowerResult(floorsCleared) {
  const p = getProfile();
  const cleared = Math.max(0, Number(floorsCleared) || 0);
  const isNewRecord = cleared > (p.towerBestFloor || 0);
  if (isNewRecord) p.towerBestFloor = cleared;
  const actualStones = cleared * 45 + (isNewRecord && cleared > 0 ? 40 : 0);
  const actualShards = Math.floor(cleared / 2);
  p.spiritStones += actualStones;
  p.starShards += actualShards;
  saveProfile(p);
  return { profile: p, actualStones, actualShards, isNewRecord, bestFloor: p.towerBestFloor };
}

function recordPuzzleResult(puzzleId, baseStones = 160, baseShards = 3) {
  const p = getProfile();
  if (!p.clearedPuzzles || typeof p.clearedPuzzles !== 'object') {
    p.clearedPuzzles = {};
  }
  const key = String(puzzleId);
  const isFirstClear = !p.clearedPuzzles[key];
  p.clearedPuzzles[key] = true;
  const actualStones = isFirstClear ? baseStones : Math.round(baseStones * 0.35);
  const actualShards = isFirstClear ? baseShards : 0;
  p.spiritStones += actualStones;
  p.starShards += actualShards;
  saveProfile(p);
  return { profile: p, actualStones, actualShards, isFirstClear };
}

function resetProfileForTest() {
  const def = createDefaultProfile();
  writeRaw(def);
  return def;
}

module.exports = {
  initProfile,
  getProfile,
  saveProfile,
  getRealmInfo,
  getClearedStageCount,
  claimDailySignIn,
  recordCampaignResult,
  recordTowerResult,
  recordPuzzleResult,
  getDailyRecord,
  recordDailyResult,
  addSpiritStones,
  MAX_DAILY_AD_SUPPLIES,
  AD_SUPPLY_REWARD,
  getAdStoneSupplyRemaining,
  claimAdStoneSupply,
  grantDailyExtraRankedChance,
  upgradeUnit,
  unlockOrUpgradePin,
  setEquippedPinSlot,
  unlockOrUpgradeCaptain,
  selectCaptain,
  resetProfileForTest
};
