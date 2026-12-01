/**
 * 五行起卦 · 三印连携 确定性核心引擎（纯 JS，零 wx 依赖）
 * 彻底替代占屏弹珠钉板：
 * - 3 枚仙印快速起卦定格，支持「锁印」博三连
 * - 三印各异（五行散阵 1.25×）/ 两印相同（阴阳合璧 2.8× 满怒精锐）/ 三印全同（天命三连 6.0× 金冠仙尊！）
 * - 支持 5 大仙门令符加持与战斗灵气自动充能
 */

const { createPRNG } = require('./prng');
const { PLAYER_UNITS } = require('../data/units');
const { SPECIAL_PINS, getPinStats } = require('../data/pins');

const FIXED_DT = 1 / 60;
const SLOT_COUNT = 3;
const MAX_CHARGES = 4;
const CHARGE_REGEN_TIME = 5.0;

// 兼容常量导出
const BOARD_W = 420;
const BOARD_H = 120;
const CUP_COUNT = 9;

function formatCupMult(mult) {
  if (mult >= 10 || Math.abs(mult - Math.round(mult)) < 0.05) {
    return `${Math.round(mult)}×`;
  }
  return `${Number(mult).toFixed(1)}×`;
}

class BaguaDivinationEngine {
  constructor(options = {}) {
    this.seed = options.seed || 12345;
    this.rng = createPRNG(this.seed);
    this.pool = (options.pool && options.pool.length > 0)
      ? options.pool.slice()
      : ['sword', 'archer', 'golem', 'sword', 'archer'];
    this.hazard = options.hazard || null;
    this.pinLevels = options.pinLevels || {};
    this.onDivinationSettle = options.onDivinationSettle || (() => {});
    this.onEvent = options.onEvent || (() => {});

    this.maxCharges = MAX_CHARGES;
    this.charges = 2;
    this.chargeTimer = 0;
    this.regenInterval = CHARGE_REGEN_TIME;
    this.lockTokens = 2;
    this.castCount = 0;
    this.comboBoost = 1.0;
    this.tripleCount = 0;
    this.pairCount = 0;

    this.spinning = false;
    this.spinTimer = 0;
    this.spinDuration = 0.36;
    this.pendingCast = null;
    this.lastResult = null;
    this.bannerTimer = 0;

    this.slots = [];
    this._initSlots();
  }

  _initSlots() {
    this.slots = [];
    const defaultIds = this._uniquePool();
    for (let i = 0; i < SLOT_COUNT; i++) {
      const uid = defaultIds[i % defaultIds.length] || 'sword';
      this.slots.push(this._makeSlot(i, uid));
    }
  }

  _uniquePool() {
    const out = [];
    for (let i = 0; i < this.pool.length; i++) {
      if (out.indexOf(this.pool[i]) === -1) out.push(this.pool[i]);
    }
    return out.length > 0 ? out : ['sword', 'archer', 'golem'];
  }

  _makeSlot(index, unitId) {
    const cfg = PLAYER_UNITS[unitId] || PLAYER_UNITS.sword;
    return {
      index,
      unitId: cfg.id,
      name: cfg.name,
      shortName: cfg.shortName,
      color: cfg.color,
      ballColor: cfg.ballColor,
      locked: false,
      flash: 0
    };
  }

  prepareRound(roundSeed, pool) {
    this.rng = createPRNG(roundSeed || this.seed);
    if (Array.isArray(pool) && pool.length > 0) {
      this.pool = pool.slice();
    }
    this.charges = Math.min(this.maxCharges, Math.max(3, this.charges + 2));
    this.chargeTimer = 0;
    this.lockTokens = Math.max(2, this.lockTokens);
    this.spinning = false;
    this.spinTimer = 0;
    this.pendingCast = null;
    this.slots.forEach((s) => { s.locked = false; s.flash = 0; });
  }

  applyComboBoost(multiplier) {
    this.comboBoost = Number((this.comboBoost * multiplier).toFixed(2));
  }

  addCharges(amount = 2) {
    this.charges = Math.min(this.maxCharges + 2, this.charges + amount);
  }

  addLockTokens(amount = 2) {
    this.lockTokens += amount;
  }

  toggleLock(slotIndex) {
    if (this.spinning) return false;
    const slot = this.slots[slotIndex];
    if (!slot) return false;
    if (slot.locked) {
      slot.locked = false;
      this.lockTokens += 1;
      return true;
    }
    if (this.lockTokens <= 0) return false;
    // 最多同时锁 2 枚（避免 3 枚全锁无意义）
    const lockedCount = this.slots.filter((s) => s.locked).length;
    if (lockedCount >= 2) return false;
    slot.locked = true;
    this.lockTokens -= 1;
    this.onEvent({ type: 'lock_toggle', slotIndex, locked: true });
    return true;
  }

  /**
   * 发起一次五行起卦！
   */
  castDivination(opts = {}) {
    if (this.spinning) {
      // 允许连点快出：立刻结算正在旋转的上一卦，手感零拖沓！
      this._finishPendingCast();
    }
    if (!opts.free && this.charges <= 0) return false;
    if (!opts.free) {
      this.charges -= 1;
    }
    this.castCount += 1;

    const activePins = Array.isArray(opts.activePins) ? opts.activePins.slice() : [];
    const hasSpring = activePins.includes('spring');
    const hasSplit = activePins.includes('split');
    const hasBomb = activePins.includes('bomb');
    const hasPower = activePins.includes('power');
    const hasShield = activePins.includes('shield');

    if (hasSpring) {
      this.lockTokens += 2;
    }

    // 计算同类仙印连携概率（风天象/天机锁/锁印均提高三连爽感）
    const springStats = hasSpring ? getPinStats('spring', this.pinLevels.spring || 1) : null;
    let matchBias = 0.24;
    if (springStats) matchBias += springStats.value;
    if (this.hazard && this.hazard.type === 'wind') matchBias += 0.14;
    if (this.hazard && this.hazard.type === 'low_gravity') matchBias += 0.10;
    matchBias = Math.min(0.82, matchBias);

    // 决定 3 枚仙印结果
    const rolled = [];
    const lockedSlots = this.slots.filter((s) => s.locked);
    let anchorUnit = opts.forceUnitId || (lockedSlots.length > 0 ? lockedSlots[0].unitId : null);

    if (opts.forceTriple) {
      const tripleUnit = anchorUnit || this._pickFromPool();
      for (let i = 0; i < SLOT_COUNT; i++) rolled.push(tripleUnit);
    } else {
      for (let i = 0; i < SLOT_COUNT; i++) {
        if (this.slots[i].locked) {
          rolled.push(this.slots[i].unitId);
        } else if (anchorUnit && this.rng() < matchBias) {
          rolled.push(anchorUnit);
        } else {
          const picked = this._pickFromPool();
          rolled.push(picked);
          if (!anchorUnit) anchorUnit = picked;
        }
      }
    }

    // 统计连携类型
    const counts = {};
    rolled.forEach((id) => { counts[id] = (counts[id] || 0) + 1; });
    const entries = Object.keys(counts).map((id) => ({ id, count: counts[id] })).sort((a, b) => b.count - a.count);

    let comboType = 'scatter';
    let comboLabel = '五行散阵';
    let peakMult = 1.25;
    if (entries[0].count === 3) {
      comboType = 'triple';
      comboLabel = '天命三连';
      peakMult = Number((6.2 * this.comboBoost).toFixed(1));
      this.tripleCount += 1;
    } else if (entries[0].count === 2) {
      comboType = 'pair';
      comboLabel = '阴阳合璧';
      peakMult = Number((2.8 * this.comboBoost).toFixed(1));
      this.pairCount += 1;
    } else {
      peakMult = Number((1.25 * this.comboBoost).toFixed(1));
    }

    // 令符增益计算
    let atkMul = 1.0;
    let hpMul = 1.0;
    let shieldRatio = 0;
    let splashBonus = false;
    let doubleSpawn = false;
    let thunderStrikePower = 0;

    if (hasPower) {
      const st = getPinStats('power', this.pinLevels.power || 1);
      atkMul += st.value;
    }
    if (hasShield) {
      const st = getPinStats('shield', this.pinLevels.shield || 1);
      hpMul += st.value;
      shieldRatio = 0.32;
    }
    if (hasBomb) {
      const st = getPinStats('bomb', this.pinLevels.bomb || 1);
      atkMul += st.value * 0.65;
      splashBonus = true;
      thunderStrikePower = 1.0 + st.value;
    }
    if (hasSplit) {
      const st = getPinStats('split', this.pinLevels.split || 1);
      doubleSpawn = true;
      peakMult = Number((peakMult * (1 + (st.value - 1) * 0.28)).toFixed(1));
    }

    // 归墟黑洞天象：散阵时略削减 15% 战力，鼓励玩家锁印凑连携破局！
    if (this.hazard && this.hazard.type === 'vortex' && comboType === 'scatter') {
      atkMul *= 0.85;
      hpMul *= 0.85;
    }

    const summons = [];
    if (comboType === 'triple') {
      summons.push({
        unitId: entries[0].id,
        mult: peakMult,
        tier: 3,
        count: doubleSpawn ? 3 : 2,
        atkMul,
        hpMul,
        shieldRatio,
        splashBonus
      });
    } else if (comboType === 'pair') {
      summons.push({
        unitId: entries[0].id,
        mult: peakMult,
        tier: 2,
        count: doubleSpawn ? 2 : 1,
        atkMul,
        hpMul,
        shieldRatio,
        splashBonus
      });
      if (entries[1]) {
        summons.push({
          unitId: entries[1].id,
          mult: Number((1.2 * this.comboBoost).toFixed(1)),
          tier: 1,
          count: 1,
          atkMul,
          hpMul,
          shieldRatio,
          splashBonus
        });
      }
    } else {
      entries.forEach((en, idx) => {
        summons.push({
          unitId: en.id,
          mult: peakMult,
          tier: 1,
          count: doubleSpawn && idx === 0 ? 2 : 1,
          atkMul,
          hpMul,
          shieldRatio,
          splashBonus
        });
      });
    }

    this.pendingCast = {
      rolled,
      comboType,
      comboLabel,
      peakMult,
      summons,
      activePins,
      thunderStrikePower
    };
    this.spinning = true;
    this.spinTimer = this.spinDuration;
    this.onEvent({ type: 'cast_start', activePins });
    return true;
  }

  _pickFromPool() {
    const idx = Math.floor(this.rng() * this.pool.length);
    return this.pool[Math.max(0, Math.min(this.pool.length - 1, idx))] || 'sword';
  }

  _finishPendingCast() {
    if (!this.pendingCast) return;
    const res = this.pendingCast;
    this.pendingCast = null;
    this.spinning = false;
    this.spinTimer = 0;

    for (let i = 0; i < SLOT_COUNT; i++) {
      const wasLocked = this.slots[i].locked;
      this.slots[i] = this._makeSlot(i, res.rolled[i]);
      // 三连达成后自动解锁便于开启新一轮，否则保留锁印方便继续追三连！
      this.slots[i].locked = res.comboType === 'triple' ? false : wasLocked;
      this.slots[i].flash = 1.0;
    }

    this.lastResult = res;
    this.bannerTimer = res.comboType === 'triple' ? 1.8 : (res.comboType === 'pair' ? 1.1 : 0.7);
    this.onEvent({ type: 'cast_settle', comboType: res.comboType, peakMult: res.peakMult });
    this.onDivinationSettle(res);
  }

  step(dt, battleActive = false) {
    for (let i = 0; i < this.slots.length; i++) {
      if (this.slots[i].flash > 0) {
        this.slots[i].flash = Math.max(0, this.slots[i].flash - dt * 2.4);
      }
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    }

    // 旋转期间视觉滚动，到点确定性落印结算
    if (this.spinning) {
      this.spinTimer -= dt;
      if (this.spinTimer <= 0) {
        this._finishPendingCast();
      }
    }

    // 战斗激活期间自动回复灵气起卦次数，确保持续操作节奏
    if (battleActive && this.charges < this.maxCharges) {
      const speedMul = (this.hazard && this.hazard.type === 'quake') ? 0.9 : 1.0;
      this.chargeTimer += dt * speedMul;
      if (this.chargeTimer >= this.regenInterval) {
        this.chargeTimer -= this.regenInterval;
        this.charges = Math.min(this.maxCharges, this.charges + 1);
      }
    }
  }

  getSnapshot() {
    return {
      slots: this.slots.map((s) => ({ ...s })),
      charges: this.charges,
      maxCharges: this.maxCharges,
      chargePct: Math.min(100, Math.round((this.chargeTimer / this.regenInterval) * 100)),
      lockTokens: this.lockTokens,
      spinning: this.spinning,
      lastResult: this.lastResult ? {
        comboType: this.lastResult.comboType,
        comboLabel: this.lastResult.comboLabel,
        peakMult: this.lastResult.peakMult
      } : null,
      castCount: this.castCount
    };
  }
}

module.exports = {
  BaguaDivinationEngine,
  PegBoardPhysics: BaguaDivinationEngine,
  BOARD_W,
  BOARD_H,
  CUP_COUNT,
  FIXED_DT,
  SLOT_COUNT,
  formatCupMult
};
