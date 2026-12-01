/**
 * 横版演武场实时自动战斗引擎（独立逻辑坐标系 560 × 300）
 * 核心特色：先移动交火 + 同步落珠增援、精锐少人绝不堆海、
 * 完整骨骼打斗动画状态（挥砍突刺、抛物线弹道、击飞翻滚、柔和烟尘、Boss 形态与二阶段狂暴）
 */

const { createPRNG } = require('./prng');
const { getPlayerUnitStats, ENEMY_UNITS } = require('../data/units');
const { getCaptainStats } = require('../data/captains');
const { formatCupMult } = require('./physics');

const ARENA_W = 640;
const ARENA_H = 340;
const GROUND_TOP = 72;
const GROUND_BOTTOM = 304;
const ARENA_LEFT = 28;
const ARENA_RIGHT = 612;
const MAX_BATTLE_TIME = 65;
const MAX_ALLIES = 12;

class AutoBattleEngine {
  constructor(options) {
    this.seed = options.seed || 12345;
    this.rng = createPRNG(this.seed + 77);
    this.unitLevels = options.unitLevels || {};
    this.captainId = options.captainId || 'xuanyue';
    this.captainStar = options.captainStar || 1;
    this.captainStats = getCaptainStats(this.captainId, this.captainStar);

    this.allyUnits = [];
    this.enemyUnits = [];
    this.dyingUnits = [];
    this.projectiles = [];
    this.slashArcs = [];
    this.afterimages = [];
    this.hitSparks = [];
    this.effects = [];
    this.dustPuffs = [];
    this.damageTexts = [];

    this.uidCounter = 0;
    this.battleTime = 0;
    this.energy = 28;
    this.baseHp = 500;
    this.baseMaxHp = 500;
    this.totalDamageDealt = 0;
    this.enemiesKilled = 0;
    this.summonedTotal = 0;
    this.maxCupHit = 0;
    this.screenShake = 0;

    this.perkBuffs = {
      atkMul: 1.0,
      hpMul: 1.0,
      speedMul: 1.0
    };
    this.timeLimit = options.timeLimit || MAX_BATTLE_TIME;

    this.bossWarning = null;
    this.hasBoss = false;
    this.waveEnemyInitialHp = 1;
    this.waveAllyPeakHp = 1;
    this.vanguardSpawned = false;
    this.skyBeams = [];
    this.divinationBanner = null;
  }

  setTimeLimit(seconds) {
    this.timeLimit = Math.max(15, Number(seconds) || MAX_BATTLE_TIME);
  }

  applyAdBattleBuff() {
    this.perkBuffs.atkMul *= 1.35;
    this.perkBuffs.hpMul *= 1.35;
    this.allyUnits.forEach((u) => {
      u.atk = Math.round(u.atk * 1.35);
      u.maxHp = Math.round(u.maxHp * 1.35);
      u.hp = Math.round(u.hp * 1.35);
    });
    this._syncAllyPeakHp();
    this._spawnDamageText(160, GROUND_TOP + 26, '✦ 宗门秘法：全军攻血 +35%！', '#fbd38d', true);
  }

  setCaptain(captainId, captainStar = 1) {
    this.captainId = captainId;
    this.captainStar = captainStar;
    this.captainStats = getCaptainStats(captainId, captainStar);
    // 如果先锋已生成，更新场上护法信息
    const capUnit = this.allyUnits.find((u) => u.isCaptain);
    if (capUnit) {
      capUnit.name = this.captainStats.name;
      capUnit.color = this.captainStats.color;
    }
  }

  applyPerk(effect) {
    if (!effect) return;
    if (effect.atkMul) this.perkBuffs.atkMul *= effect.atkMul;
    if (effect.hpMul) this.perkBuffs.hpMul *= effect.hpMul;
    if (effect.speedMul) this.perkBuffs.speedMul *= effect.speedMul;
    if (effect.healRatio) {
      this.allyUnits.forEach((u) => {
        u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * effect.healRatio));
      });
    }
    if (effect.fullEnergy) {
      this.energy = 100;
    }
  }

  /**
   * 生成开局首发先锋（护法长老 + 2 名精锐先锋）供布阵期预览并实现“点击即刻推进”
   */
  spawnVanguard() {
    if (this.allyUnits.length > 0) return;
    const capBuff = this.captainStats.effectiveBuffs;
    const swordBase = getPlayerUnitStats('sword', this.unitLevels.sword || 1);
    const golemBase = getPlayerUnitStats('golem', this.unitLevels.golem || 1);

    // 1. 护法长老亲自坐镇中军（带青色脚底光环，负责开局稳住阵线）
    const capHp = Math.round(210 * capBuff.hpMul * this.perkBuffs.hpMul * (1 + (this.captainStar - 1) * 0.16));
    const capAtk = Math.round(24 * capBuff.atkMul * this.perkBuffs.atkMul * (1 + (this.captainStar - 1) * 0.14));
    this.allyUnits.push(this._createAllyUnit({
      id: 'captain',
      name: this.captainStats.name,
      shortName: this.captainStats.avatarText || '长',
      role: 'melee',
      visualType: 'captain',
      color: this.captainStats.color || '#38b2ac',
      accent: '#fffbeb',
      x: 112,
      y: (GROUND_TOP + GROUND_BOTTOM) / 2,
      hp: capHp,
      atk: capAtk,
      range: 52,
      speed: 74 * capBuff.speedMul * this.perkBuffs.speedMul,
      attackInterval: 0.88,
      splashRadius: 28,
      radius: 17,
      scale: 1.15,
      tier: 2,
      isCaptain: true
    }));

    // 2. 1 名青云剑修先锋随行
    this.allyUnits.push(this._createAllyUnit({
      id: 'sword',
      name: swordBase.name,
      shortName: swordBase.shortName,
      role: swordBase.role,
      visualType: swordBase.visualType,
      color: swordBase.color,
      accent: swordBase.accent,
      x: 142,
      y: GROUND_TOP + 68,
      hp: Math.round(swordBase.hp * capBuff.hpMul * this.perkBuffs.hpMul),
      atk: Math.round(swordBase.atk * capBuff.atkMul * this.perkBuffs.atkMul),
      range: swordBase.range,
      speed: swordBase.speed * capBuff.speedMul * this.perkBuffs.speedMul,
      attackInterval: swordBase.attackInterval,
      splashRadius: swordBase.splashRadius,
      radius: swordBase.radius,
      scale: swordBase.scale,
      tier: 1,
      unitLevel: this.unitLevels.sword || 1,
      skillName: swordBase.skillName,
      skillType: swordBase.skillType,
      maxRage: swordBase.skillRageMax || 3
    }));

    this.vanguardSpawned = true;
    this._syncAllyPeakHp();
  }

  _createAllyUnit(opts) {
    const maxRage = opts.maxRage || 3;
    return {
      uid: ++this.uidCounter,
      side: 'ally',
      id: opts.id,
      name: opts.name,
      shortName: opts.shortName,
      role: opts.role,
      visualType: opts.visualType,
      color: opts.color,
      accent: opts.accent,
      x: opts.x,
      y: opts.y,
      hp: opts.hp,
      maxHp: opts.hp,
      shield: 0,
      maxShield: 0,
      atk: opts.atk,
      range: opts.range,
      speed: opts.speed,
      attackInterval: opts.attackInterval,
      attackTimer: this.rng() * 0.25,
      attackAnim: 0, // 0 = 无, 0..1 = 完整挥砍/射击三段动画
      attackAnimDur: Math.min(0.46, opts.attackInterval * 0.62),
      lungeOffset: 0,
      splashRadius: opts.splashRadius || 0,
      radius: opts.radius || 15,
      scale: opts.scale || 1.0,
      tier: opts.tier || 1,
      unitLevel: opts.unitLevel || 1,
      skillName: opts.skillName || '',
      skillType: opts.skillType || '',
      rage: opts.skillType && (opts.tier || 1) >= 2 ? maxRage : 0,
      maxRage,
      hasteTimer: 0,
      skillCastFlash: 0,
      isCaptain: Boolean(opts.isCaptain),
      isBoss: false,
      animState: 'idle',
      walkPhase: this.rng() * Math.PI * 2,
      hitFlash: 0,
      knockbackVx: 0,
      knockbackZ: 0,
      knockbackVz: 0,
      tumbleAngle: 0,
      tumbleSpin: 0,
      stunTimer: 0,
      enraged: false
    };
  }

  /**
   * 波次过渡：防止第一波残军滚雪球秒杀第二波，存活修士休整归位并保留 55% 气血
   */
  prepareNextWave() {
    this.projectiles = [];
    this.slashArcs = [];
    this.bossWarning = null;
    this.allyUnits = this.allyUnits.slice(0, 6);
    this.allyUnits.forEach((u, idx) => {
      u.hp = Math.max(Math.round(u.maxHp * 0.35), Math.round(u.hp * 0.65));
      u.x = 76 + (idx % 3) * 28;
      u.y = GROUND_TOP + 34 + ((idx * 47) % (GROUND_BOTTOM - GROUND_TOP - 68));
      u.knockbackVx = 0;
      u.knockbackZ = 0;
      u.tumbleAngle = 0;
      u.animState = 'idle';
      u.attackAnim = 0;
    });
    if (this.allyUnits.length === 0) {
      this.spawnVanguard();
    }
    this._syncAllyPeakHp();
  }

  /**
   * 惜败看激励视频原地复活翻盘：恢复护阵 + 震伤击飞敌军 + 空降金冠真传救场
   */
  reviveFromDefeat() {
    this.baseHp = Math.round(this.baseMaxHp * 0.78);
    this.battleTime = Math.min(this.battleTime, MAX_BATTLE_TIME - 28);
    this.bossWarning = null;
    this.energy = 100;
    this.screenShake = 0.45;

    // 震伤全场妖兽 38% 当前气血并猛烈击飞
    this.enemyUnits.forEach((e) => {
      const dmg = Math.max(40, Math.round(e.hp * 0.38));
      e.hp = Math.max(1, e.hp - dmg);
      e.hitFlash = 1.0;
      e.knockbackVx = e.isBoss ? 75 : 135;
      e.knockbackVz = e.isBoss ? 48 : 72;
      e.tumbleAngle = e.isBoss ? 0.16 : 0.28;
      e.tumbleSpin = 0;
      e.stunTimer = Math.max(e.stunTimer, 1.0);
      this._spawnDust(e.x, e.y, 3, 1.2);
      this._spawnDamageText(e.x, e.y - 26 * e.scale, `-${dmg}`, '#fbd38d', true);
    });

    this.effects.push({
      type: 'shockwave',
      x: ARENA_W * 0.48,
      y: (GROUND_TOP + GROUND_BOTTOM) / 2,
      radius: 18,
      maxRadius: 230,
      color: '#fbd38d',
      life: 0.55,
      maxLife: 0.55
    });

    // 立刻空降 1 名金冠金丹先锋顶住战线
    this.summonFromBall({ unitId: 'elixir', atkMul: 1.35, hpMul: 1.45, splashBonus: true }, 4.2);
    this._syncAllyPeakHp();
  }

  /**
   * 生成本波敌军（少量精锐护卫 + 高辨识度 Boss 站后排压阵）
   */
  spawnEnemyWave(waveConfig, enemyScale = 1.0) {
    this.enemyUnits = [];
    this.dyingUnits = [];
    this.projectiles = [];
    this.slashArcs = [];
    this.bossWarning = null;
    this.hasBoss = false;
    this.battleTime = 0;

    const list = (waveConfig && waveConfig.enemies) || [];
    let guardIdx = 0;

    // 把敌方均匀排在右侧三层景深位置，绝不扎堆
    const laneYs = [
      GROUND_TOP + 34,
      (GROUND_TOP + GROUND_BOTTOM) / 2 - 22,
      (GROUND_TOP + GROUND_BOTTOM) / 2 + 34,
      GROUND_BOTTOM - 28
    ];

    list.forEach((entry) => {
      const cfg = ENEMY_UNITS[entry.id] || ENEMY_UNITS.wolf;
      if (cfg.isBoss) this.hasBoss = true;
      for (let i = 0; i < entry.count; i++) {
        const isRanged = cfg.range >= 100;
        let startX;
        let laneY;
        if (cfg.isBoss) {
          startX = ARENA_RIGHT - 42;
          laneY = (GROUND_TOP + GROUND_BOTTOM) / 2 + 4;
        } else {
          laneY = laneYs[guardIdx % laneYs.length] + (this.rng() - 0.5) * 18;
          startX = isRanged
            ? ARENA_RIGHT - 86 - (guardIdx % 2) * 32
            : ARENA_RIGHT - 125 - (guardIdx % 3) * 30;
          guardIdx += 1;
        }

        const maxHp = Math.round(cfg.hp * enemyScale);
        const atk = Math.round(cfg.atk * Math.pow(enemyScale, 0.96));
        this.enemyUnits.push({
          uid: ++this.uidCounter,
          side: 'enemy',
          id: cfg.id,
          name: cfg.name,
          shortName: cfg.shortName,
          visualType: cfg.visualType || 'axe_goblin',
          color: cfg.color,
          accent: cfg.accent,
          x: Math.max(ARENA_W * 0.56, startX),
          y: Math.max(GROUND_TOP + 16, Math.min(GROUND_BOTTOM - 14, laneY)),
          hp: maxHp,
          maxHp,
          atk,
          range: cfg.range,
          speed: cfg.speed,
          attackInterval: cfg.attackInterval,
          attackTimer: 0.25 + this.rng() * 0.45,
          attackAnim: 0,
          attackAnimDur: Math.min(0.5, cfg.attackInterval * 0.55),
          lungeOffset: 0,
          splashRadius: cfg.splashRadius || 0,
          radius: cfg.radius || 15,
          scale: cfg.scale || 1.0,
          isBoss: Boolean(cfg.isBoss),
          skillCooldown: cfg.skillCooldown || 6.5,
          skillTimer: cfg.skillCooldown ? cfg.skillCooldown * 0.65 : 99,
          skillName: cfg.skillName || '妖王重击',
          skillType: cfg.skillType || 'slam',
          hasEnragePhase: Boolean(cfg.hasEnragePhase),
          enraged: false,
          animState: 'idle',
          walkPhase: this.rng() * Math.PI * 2,
          hitFlash: 0,
          knockbackVx: 0,
          knockbackZ: 0,
          knockbackVz: 0,
          tumbleAngle: 0,
          tumbleSpin: 0,
          stunTimer: 0
        });
      }
    });

    this.waveEnemyInitialHp = Math.max(
      1,
      this.enemyUnits.reduce((sum, u) => sum + u.maxHp, 0)
    );
    if (!this.vanguardSpawned || this.allyUnits.length === 0) {
      this.spawnVanguard();
    }
    this._syncAllyPeakHp();
  }

  _syncAllyPeakHp() {
    const allyTotal = this.allyUnits.reduce((sum, u) => sum + Math.max(0, u.hp), 0);
    if (allyTotal > this.waveAllyPeakHp) {
      this.waveAllyPeakHp = allyTotal;
    }
  }

  /**
   * 灵珠落入 9 槽灵泉：精锐少人制！
   * 不再堆 20 个小兵，而是招出 1~2 个高辨识度大号单位，高倍槽召唤「金冠巨擘」精锐！
   */
  summonFromBall(ball, cupMultiplier) {
    const mult = Math.max(0.5, Number(cupMultiplier) || 1);
    this.summonedTotal += Math.max(1, Math.round(mult));
    if (mult > this.maxCupHit) this.maxCupHit = mult;

    // 场上若已满员（12 人），直接转为全军灵气灌顶强化，保持画面绝对清爽！
    if (this.allyUnits.length >= MAX_ALLIES) {
      const boostRatio = Math.min(0.18, 0.04 * mult);
      this.allyUnits.forEach((u) => {
        u.atk = Math.round(u.atk * (1 + boostRatio * 0.5));
        u.maxHp = Math.round(u.maxHp * (1 + boostRatio * 0.4));
        u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.25));
      });
      this._spawnDamageText(130, GROUND_TOP + 24, `全军灵气灌顶 +${Math.round(boostRatio * 100)}%`, '#fbd38d', true);
      this._syncAllyPeakHp();
      return [{ x: 160, y: (GROUND_TOP + GROUND_BOTTOM) / 2, color: '#fbd38d', isElite: true }];
    }

    const unitLevel = this.unitLevels[ball.unitId] || 1;
    const base = getPlayerUnitStats(ball.unitId, unitLevel);
    const capBuff = this.captainStats.effectiveBuffs;

    let roleAtkMul = 1.0;
    if (base.role === 'melee') roleAtkMul = capBuff.meleeMul;
    else if (base.role === 'ranged') roleAtkMul = capBuff.rangedMul;
    else if (base.role === 'splash') roleAtkMul = capBuff.splashMul;
    else if (base.role === 'elite') roleAtkMul = Math.max(capBuff.meleeMul, capBuff.splashMul);

    // 根据杯口倍率决定精锐人数（1~2 人）与升阶品级（tier 0=衰弱, 1=标准, 2=金边精锐, 3=金冠巨擘）
    let spawnCount = 1;
    let tier = 1;
    let scaleMul = 1.0;
    if (mult < 1.0) {
      spawnCount = 1;
      tier = 0;
      scaleMul = 0.85;
    } else if (mult < 3.5) {
      spawnCount = mult >= 2.0 ? 2 : 1;
      tier = 1;
      scaleMul = 1.0;
    } else if (mult < 8.0) {
      spawnCount = 2;
      tier = 2;
      scaleMul = 1.15;
    } else {
      spawnCount = 2;
      tier = 3;
      scaleMul = 1.28;
    }

    spawnCount = Math.min(spawnCount, MAX_ALLIES - this.allyUnits.length);
    // 低倍衰槽（0.5x / 0.9x）严格折损战力，高倍灵泉（4.2x / 12x）大幅强化精锐，放大布阵策略价值
    const powerPerUnit = mult < 1.0
      ? mult * 0.72
      : Math.pow(mult / spawnCount, 0.58);

    const spawnedPositions = [];
    for (let i = 0; i < spawnCount; i++) {
      const isLeadElite = i === 0 && tier >= 2;
      const unitScale = base.scale * (isLeadElite ? scaleMul : Math.min(1.06, scaleMul));
      const hp = Math.max(36, Math.round(base.hp * ball.hpMul * capBuff.hpMul * this.perkBuffs.hpMul * powerPerUnit * (isLeadElite ? 1.15 : 0.9)));
      const atk = Math.max(8, Math.round(base.atk * ball.atkMul * capBuff.atkMul * roleAtkMul * this.perkBuffs.atkMul * powerPerUnit * (isLeadElite ? 1.15 : 0.92)));
      const speed = base.speed * capBuff.speedMul * this.perkBuffs.speedMul;

      const laneY = GROUND_TOP + 22 + this.rng() * (GROUND_BOTTOM - GROUND_TOP - 44);
      const startX = ARENA_LEFT + 10 + i * 18;

      this.allyUnits.push(this._createAllyUnit({
        id: base.id,
        name: base.name,
        shortName: base.shortName,
        role: base.role,
        visualType: base.visualType,
        color: base.color,
        accent: base.accent,
        x: startX,
        y: laneY,
        hp,
        atk,
        range: base.range,
        speed,
        attackInterval: base.attackInterval,
        splashRadius: base.splashRadius + (ball.splashBonus ? 28 : 0),
        radius: Math.round(base.radius * (isLeadElite ? 1.1 : 1.0)),
        scale: unitScale,
        tier: isLeadElite ? tier : Math.min(1, tier),
        unitLevel,
        skillName: base.skillName,
        skillType: base.skillType,
        maxRage: base.skillRageMax || 3
      }));

      spawnedPositions.push({ x: startX, y: laneY, color: isLeadElite ? '#fbd38d' : base.color, isElite: isLeadElite });
      this._spawnDust(startX + 6, laneY + 8, 2, 0.9);
      this.effects.push({
        type: 'shockwave',
        x: startX,
        y: laneY + 6,
        radius: 6,
        maxRadius: isLeadElite ? 42 : 26,
        color: isLeadElite ? '#fbd38d' : base.color,
        life: 0.32,
        maxLife: 0.32
      });
    }

    if (tier >= 3) {
      this._spawnDamageText(150, GROUND_TOP + 28, `★ ${base.name} 金冠降世！`, '#fbd38d', true);
    }

    this._syncAllyPeakHp();
    return spawnedPositions;
  }

  /**
   * 五行起卦 · 三印连携召兵（散阵 / 阴阳合璧 / 天命三连金冠仙尊 + 令符天雷轰阵）
   */
  summonFromDivination(result) {
    if (!result || !Array.isArray(result.summons)) return;
    if (result.peakMult > this.maxCupHit) this.maxCupHit = result.peakMult;

    // 1. 若激活「引雷符」，直接劈落九霄天雷轰炸最前排敌军！
    if (result.thunderStrikePower > 0 && this.enemyUnits.length > 0) {
      const targets = this.enemyUnits
        .filter((e) => e.hp > 0)
        .sort((a, b) => a.x - b.x)
        .slice(0, 3);
      const thunderDmg = Math.round(95 * result.thunderStrikePower * this.perkBuffs.atkMul);
      targets.forEach((e) => {
        this.effects.push({
          type: 'lightning',
          x: e.x,
          y: e.y,
          color: '#fef08a',
          life: 0.42,
          maxLife: 0.42
        });
        this._dealDamage(e, thunderDmg, '#fbd38d', true, 72, 65);
      });
      this.screenShake = Math.max(this.screenShake, 0.22);
      this._spawnDamageText(ARENA_W * 0.52, GROUND_TOP + 24, '⚡ 引雷符 · 九霄天雷破阵！', '#fef08a', true);
    }

    // 2. 按三印连携结果天降仙兵
    let leadName = '';
    for (let s = 0; s < result.summons.length; s++) {
      const item = result.summons[s];
      const unitLevel = this.unitLevels[item.unitId] || 1;
      const base = getPlayerUnitStats(item.unitId, unitLevel);
      if (!leadName) leadName = base.name;
      const capBuff = this.captainStats.effectiveBuffs;

      let roleAtkMul = 1.0;
      if (base.role === 'melee') roleAtkMul = capBuff.meleeMul;
      else if (base.role === 'ranged') roleAtkMul = capBuff.rangedMul;
      else if (base.role === 'splash') roleAtkMul = capBuff.splashMul;
      else if (base.role === 'elite') roleAtkMul = Math.max(capBuff.meleeMul, capBuff.splashMul);

      const spawnCount = item.count || 1;
      this.summonedTotal += spawnCount;

      for (let i = 0; i < spawnCount; i++) {
        // 满员 12 人转为全军赤金灵气灌顶
        if (this.allyUnits.length >= MAX_ALLIES) {
          const boost = item.tier >= 3 ? 0.16 : (item.tier >= 2 ? 0.1 : 0.06);
          this.allyUnits.forEach((u) => {
            u.atk = Math.round(u.atk * (1 + boost * 0.6));
            u.maxHp = Math.round(u.maxHp * (1 + boost * 0.45));
            u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.28));
            if (item.shieldRatio > 0) {
              u.shield = Math.min(Math.round(u.maxHp * 0.6), (u.shield || 0) + Math.round(u.maxHp * item.shieldRatio));
            }
          });
          this._spawnDamageText(175, GROUND_TOP + 26, `✦ 全军仙气灌顶 +${Math.round(boost * 100)}%`, '#fbd38d', true);
          continue;
        }

        const isLeadElite = i === 0 && item.tier >= 2;
        const power = 0.78 * Math.pow(Math.max(0.8, item.mult), 0.44) * (isLeadElite ? 1.15 : 0.92);
        const unitScale = base.scale * (item.tier >= 3 ? 1.26 : (item.tier >= 2 ? 1.13 : 1.0));
        const hp = Math.max(45, Math.round(base.hp * item.hpMul * capBuff.hpMul * this.perkBuffs.hpMul * power));
        const atk = Math.max(10, Math.round(base.atk * item.atkMul * capBuff.atkMul * roleAtkMul * this.perkBuffs.atkMul * power));
        const speed = base.speed * capBuff.speedMul * this.perkBuffs.speedMul;

        const laneY = GROUND_TOP + 24 + this.rng() * (GROUND_BOTTOM - GROUND_TOP - 48);
        const startX = ARENA_LEFT + 18 + ((s * 2 + i) % 4) * 20;

        const unit = this._createAllyUnit({
          id: base.id,
          name: base.name,
          shortName: base.shortName,
          role: base.role,
          visualType: base.visualType,
          color: base.color,
          accent: base.accent,
          x: startX,
          y: laneY,
          hp,
          atk,
          range: base.range,
          speed,
          attackInterval: base.attackInterval,
          splashRadius: base.splashRadius + (item.splashBonus ? 28 : 0),
          radius: Math.round(base.radius * (item.tier >= 3 ? 1.12 : 1.0)),
          scale: unitScale,
          tier: isLeadElite ? item.tier : Math.min(2, item.tier),
          unitLevel,
          skillName: base.skillName,
          skillType: base.skillType,
          maxRage: base.skillRageMax || 3
        });

        if (item.shieldRatio > 0) {
          unit.shield = Math.round(unit.maxHp * item.shieldRatio);
          unit.maxShield = unit.shield;
        }

        this.allyUnits.push(unit);
        const beamColor = item.tier >= 3 ? '#f6e05e' : (item.tier >= 2 ? '#fbd38d' : base.color);
        this.skyBeams.push({
          x: startX,
          y: laneY,
          color: beamColor,
          isTriple: item.tier >= 3,
          life: 0.48,
          maxLife: 0.48
        });
        this.effects.push({
          type: 'shockwave',
          x: startX,
          y: laneY + 6,
          radius: 8,
          maxRadius: item.tier >= 3 ? 58 : 34,
          color: beamColor,
          life: 0.36,
          maxLife: 0.36
        });
      }
    }

    // 3. 天命三连 / 阴阳合璧全屏仙宫播报
    if (result.comboType === 'triple') {
      this.screenShake = Math.max(this.screenShake, 0.32);
      this.divinationBanner = {
        title: `★ 天命三连 · ${leadName}仙尊降世 ★`,
        sub: `三印同源 ${formatCupMult(result.peakMult)} 满怒必杀！`,
        color: '#fef08a',
        isTriple: true,
        life: 1.65,
        maxLife: 1.65
      };
    } else if (result.comboType === 'pair') {
      this.divinationBanner = {
        title: `✦ 阴阳合璧 · ${leadName}精锐 ✦`,
        sub: `双印共鸣 ${formatCupMult(result.peakMult)} 落地满怒`,
        color: '#fbd38d',
        isTriple: false,
        life: 1.05,
        maxLife: 1.05
      };
    }

    this._syncAllyPeakHp();
  }

  /**
   * 释放护法本命神通
   */
  triggerCaptainSkill() {
    if (this.energy < 100) return false;
    this.energy = 0;
    const cap = this.captainStats;
    this.screenShake = 0.32;

    if (cap.activeType === 'sword_rain') {
      const dmg = Math.round(135 * (1 + (this.captainStar - 1) * 0.22) * this.perkBuffs.atkMul);
      this.enemyUnits.forEach((e) => {
        this._dealDamage(e, dmg, '#63b3ed', true, 75, 95);
        this.effects.push({ type: 'lightning', x: e.x, y: e.y, color: '#63b3ed', life: 0.42, maxLife: 0.42 });
      });
    } else if (cap.activeType === 'arrow_barrage') {
      const dmg = Math.round(115 * (1 + (this.captainStar - 1) * 0.22) * this.perkBuffs.atkMul);
      this.enemyUnits.forEach((e) => {
        this._dealDamage(e, dmg, '#90cdf4', true, 55, 65);
      });
      this.allyUnits.forEach((u) => {
        u.attackTimer = 0;
        u.speed *= 1.12;
      });
    } else if (cap.activeType === 'earth_shield') {
      this.allyUnits.forEach((u) => {
        u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.48));
      });
      this.enemyUnits.forEach((e) => {
        e.stunTimer = Math.max(e.stunTimer, 1.8);
        e.knockbackVx = 110;
        e.knockbackVz = 100;
        this._spawnDust(e.x, e.y, 3, 1.1);
      });
    } else if (cap.activeType === 'thunder_storm') {
      const dmg = Math.round(165 * (1 + (this.captainStar - 1) * 0.24) * this.perkBuffs.atkMul);
      this.enemyUnits.forEach((e) => {
        this._dealDamage(e, dmg, '#d6bcfa', true, 90, 120);
        e.stunTimer = Math.max(e.stunTimer, 0.9);
        this.effects.push({ type: 'lightning', x: e.x, y: e.y, color: '#b794f4', life: 0.48, maxLife: 0.48 });
      });
    } else if (cap.activeType === 'elixir_heal') {
      this.allyUnits.forEach((u) => {
        u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.58));
        u.atk = Math.round(u.atk * 1.18);
      });
    } else {
      const dmg = Math.round(145 * (1 + (this.captainStar - 1) * 0.22) * this.perkBuffs.atkMul);
      this.enemyUnits.forEach((e) => {
        this._dealDamage(e, dmg, '#f6ad55', true, 85, 110);
      });
      this.allyUnits.forEach((u) => {
        u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.3));
      });
    }

    this.effects.push({
      type: 'shockwave',
      x: ARENA_W / 2,
      y: (GROUND_TOP + GROUND_BOTTOM) / 2,
      radius: 16,
      maxRadius: 210,
      color: cap.color,
      life: 0.52,
      maxLife: 0.52
    });
    this._spawnDamageText(ARENA_W / 2, GROUND_TOP + 22, `✦ ${cap.activeName}！`, '#fbd38d', true);
    return true;
  }

  /**
   * 玩家点击 Boss 地面红圈预警 -> 御风闪避，躲开伤害并打断 Boss 晕眩
   */
  tryDodgeBossWarning(arenaX, arenaY) {
    if (!this.bossWarning) return false;
    const dx = arenaX - this.bossWarning.x;
    const dy = arenaY - this.bossWarning.y;
    if (Math.hypot(dx, dy) <= this.bossWarning.radius + 32) {
      const warn = this.bossWarning;
      this.bossWarning = null;
      this.allyUnits.forEach((u) => {
        const d = Math.hypot(u.x - warn.x, u.y - warn.y);
        if (d <= warn.radius + 36) {
          u.x = Math.max(ARENA_LEFT + 14, u.x - 42);
          u.knockbackVz = 70;
          this._spawnDust(u.x, u.y, 2, 1.0);
        }
      });
      if (warn.caster && warn.caster.hp > 0) {
        warn.caster.stunTimer = Math.max(warn.caster.stunTimer, 1.1);
      }
      this.energy = Math.min(100, this.energy + 18);
      this._spawnDamageText(warn.x, warn.y - 18, '御风闪避！反制', '#81e6d9', true);
      return true;
    }
    return false;
  }

  /**
   * 每帧推进演武场（实时同步交战 + 丝滑打斗动画更新）
   */
  step(dt, combatActive) {
    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - dt);
    }
    for (let i = this.skyBeams.length - 1; i >= 0; i--) {
      this.skyBeams[i].life -= dt;
      if (this.skyBeams[i].life <= 0) this.skyBeams.splice(i, 1);
    }
    if (this.divinationBanner) {
      this.divinationBanner.life -= dt;
      if (this.divinationBanner.life <= 0) this.divinationBanner = null;
    }
    this._updateVisuals(dt);

    if (!combatActive) {
      // 布阵期：待机呼吸动画
      this.allyUnits.forEach((u) => { u.walkPhase += dt * 3.2; u.animState = 'idle'; });
      this.enemyUnits.forEach((u) => { u.walkPhase += dt * 2.8; u.animState = 'idle'; });
      return { status: 'idle' };
    }

    this.battleTime += dt;
    this.energy = Math.min(100, this.energy + dt * 5.2);

    this._updateUnitPhysicsAndAnim(this.allyUnits, dt);
    this._updateUnitPhysicsAndAnim(this.enemyUnits, dt);

    // 双方同时推进与交战
    this._stepUnits(this.allyUnits, this.enemyUnits, dt, 1);
    this._stepUnits(this.enemyUnits, this.allyUnits, dt, -1);

    // 柔和间距排斥（保持宽敞清晰，绝不重叠成糊）
    this._applySeparation(this.allyUnits, dt);
    this._applySeparation(this.enemyUnits, dt);

    // Boss 蓄力技能与预警结算
    this._stepBossSkills(dt);

    // 更新抛物线弹道
    this._stepProjectiles(dt);

    // 清理阵亡单位（转入翻滚倒地淡出队列！）
    this._cleanupDead();

    if (this.enemyUnits.length === 0) {
      return { status: 'wave_cleared' };
    }
    if (this.baseHp <= 0) {
      return { status: 'defeat' };
    }
    if (this.battleTime >= (this.timeLimit || MAX_BATTLE_TIME)) {
      return { status: 'timeout' };
    }
    return { status: 'ongoing' };
  }

  _updateUnitPhysicsAndAnim(units, dt) {
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt * 4.2);
      if (u.hitSquash > 0) u.hitSquash = Math.max(0, u.hitSquash - dt * 5.5);
      if (u.stunTimer > 0) u.stunTimer = Math.max(0, u.stunTimer - dt);

      // 重击微顿帧（Hit-Stop）：极短 40ms 停顿极大增强拳拳到肉的打击感
      if (u.hitFreeze > 0) {
        u.hitFreeze = Math.max(0, u.hitFreeze - dt);
        continue;
      }

      // 攻击三段式动画（蓄力压低 → 0.36 命中爆发突刺+残影 → 弹性回位）
      if (u.attackAnim > 0) {
        const prevAnim = u.attackAnim;
        const dur = u.attackAnimDur || 0.44;
        u.attackAnim += dt / dur;
        const isRanged = u.range >= 90;

        // 越过 0.36 爆发帧：动作与伤害/特效 100% 同步触发！
        if (prevAnim < 0.36 && u.attackAnim >= 0.36 && u.pendingAttack) {
          const pa = u.pendingAttack;
          u.pendingAttack = null;
          if (pa.type === 'base') {
            this.baseHp = Math.max(0, this.baseHp - pa.dmg);
            this.screenShake = Math.max(this.screenShake, 0.16);
            this._spawnSparks(ARENA_LEFT + 18, u.y - 16, '#fc8181', 7, -1);
            this._spawnDamageText(ARENA_LEFT + 28, u.y - 18, `护阵 -${pa.dmg}`, '#fc8181', false);
          } else {
            this._executeAttackHit(u, pa.target, pa.enemies);
          }
        }

        if (isRanged) {
          if (u.attackAnim < 0.36) {
            const t = u.attackAnim / 0.36;
            u.lungeOffset = -t * 5;
            u.lungeY = t * 5; // 施法/拉弓微微浮起聚气
          } else if (u.attackAnim < 0.65) {
            const t = (u.attackAnim - 0.36) / 0.29;
            u.lungeOffset = -5 - Math.sin(t * Math.PI) * 6; // 发射后坐力微退
            u.lungeY = (1 - t) * 5;
          } else {
            u.lungeOffset *= Math.max(0, 1 - dt * 14);
            u.lungeY = 0;
          }
        } else {
          // 近战：大跨度蓄力后撤 → 疾风前冲突刺 + 运动残影 → 丝滑弹回
          const dashDist = u.isBoss ? 34 : 28;
          if (u.attackAnim < 0.34) {
            const t = u.attackAnim / 0.34;
            u.lungeOffset = -t * 9;
            u.lungeY = 0;
          } else if (u.attackAnim < 0.62) {
            const t = (u.attackAnim - 0.34) / 0.28;
            const burst = Math.sin(t * Math.PI);
            u.lungeOffset = -9 + burst * (dashDist + 9);
            u.lungeY = burst * (u.isBoss ? 12 : 9); // 扑击小腾空！
            // 疾风突刺留下 2-3 道运动残影
            if ((prevAnim < 0.39 && u.attackAnim >= 0.39) || (prevAnim < 0.48 && u.attackAnim >= 0.48)) {
              const dir = u.side === 'ally' ? 1 : -1;
              this._spawnAfterimage(u, u.x + dir * u.lungeOffset, u.y - u.lungeY, dir * 0.22);
            }
          } else {
            const t = (u.attackAnim - 0.62) / 0.38;
            u.lungeOffset *= Math.max(0, 1 - t * 0.45);
            u.lungeY = 0;
          }
        }

        if (u.attackAnim >= 1) {
          u.attackAnim = 0;
          u.lungeOffset = 0;
          u.lungeY = 0;
          u.pendingAttack = null;
        }
      } else {
        u.lungeOffset *= Math.max(0, 1 - dt * 14);
        u.lungeY = 0;
      }

      // 受击击退滑行 + 抛飞翻滚物理
      if (Math.abs(u.knockbackVx) > 2) {
        u.x += u.knockbackVx * dt;
        u.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, u.x));
        u.knockbackVx *= Math.pow(0.05, dt);
        if (Math.abs(u.knockbackVx) > 50 && this.rng() < dt * 15) {
          this._spawnDust(u.x, u.y + 8, 1, 0.78);
        }
      } else {
        u.knockbackVx = 0;
      }

      if (u.knockbackZ > 0 || u.knockbackVz > 0) {
        u.knockbackZ += u.knockbackVz * dt;
        u.knockbackVz -= 560 * dt;
        u.tumbleAngle += u.tumbleSpin * dt;
        if (u.knockbackZ <= 0) {
          u.knockbackZ = 0;
          u.knockbackVz = 0;
          u.tumbleAngle = 0;
          u.tumbleSpin = 0;
          u.hitSquash = 0.65; // 落地弹性压扁一下
          this._spawnDust(u.x, u.y + 10, 2, 1.05);
        }
      } else {
        u.tumbleAngle *= Math.max(0, 1 - dt * 10);
      }

      // Boss 二阶段狂暴检测
      if (u.isBoss && u.hasEnragePhase && !u.enraged && u.hp <= u.maxHp * 0.52) {
        u.enraged = true;
        u.atk = Math.round(u.atk * 1.28);
        u.speed *= 1.18;
        u.attackInterval *= 0.85;
        this.screenShake = 0.42;
        this._spawnSparks(u.x, u.y - 26, '#d6bcfa', 14, 0);
        this.effects.push({
          type: 'shockwave',
          x: u.x,
          y: u.y,
          radius: 14,
          maxRadius: 160,
          color: '#b794f4',
          life: 0.55,
          maxLife: 0.55
        });
        this._spawnDamageText(u.x, u.y - 52, '魔君狂暴·二阶段！', '#d6bcfa', true);
      }
    }
  }

  _stepUnits(units, enemies, dt, forwardDir) {
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (u.hp <= 0) continue;
      if (u.hasteTimer > 0) u.hasteTimer = Math.max(0, u.hasteTimer - dt);
      if (u.skillCastFlash > 0) u.skillCastFlash = Math.max(0, u.skillCastFlash - dt * 2.8);
      const hasteMul = u.hasteTimer > 0 ? 1.28 : 1.0;

      if (u.stunTimer > 0 || u.knockbackZ > 2 || u.hitFreeze > 0) {
        u.animState = 'hit';
        continue;
      }

      if (u.attackTimer > 0) u.attackTimer -= dt * hasteMul;

      let target = null;
      let bestDist = Infinity;
      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        if (e.hp <= 0) continue;
        const d = Math.hypot(e.x - u.x, (e.y - u.y) * 1.12);
        if (d < bestDist) {
          bestDist = d;
          target = e;
        }
      }

      if (target) {
        const effectiveRange = u.range + target.radius * 0.85;
        const holdRange = u.animState === 'attack' ? effectiveRange + 14 : effectiveRange;

        if (bestDist <= holdRange) {
          u.animState = 'attack';
          if (u.attackTimer <= 0 && u.attackAnim <= 0) {
            u.attackTimer = u.attackInterval;
            u.attackAnim = 0.01;
            u.pendingAttack = { type: 'unit', target, enemies };
          }
        } else {
          u.animState = 'walk';
          const prevSin = Math.sin(u.walkPhase);
          u.walkPhase += dt * (u.speed * hasteMul * 0.19);
          // 奔跑落地瞬间冒出极淡的轻尘，消除机械滑冰感
          if (prevSin < 0 && Math.sin(u.walkPhase) >= 0 && this.rng() < 0.45) {
            this._spawnDust(u.x - forwardDir * 6, u.y + 10, 1, 0.52);
          }
          const dx = target.x - u.x;
          const dy = target.y - u.y;
          const len = Math.hypot(dx, dy) || 1;
          u.x += (dx / len) * u.speed * hasteMul * dt;
          u.y += (dy / len) * u.speed * hasteMul * 0.72 * dt;
        }
      } else if (u.side === 'enemy') {
        if (u.x <= ARENA_LEFT + 18) {
          u.animState = 'attack';
          if (u.attackTimer <= 0 && u.attackAnim <= 0) {
            u.attackTimer = u.attackInterval;
            u.attackAnim = 0.01;
            u.pendingAttack = { type: 'base', dmg: Math.round(u.atk * 1.55) };
          }
        } else {
          u.animState = 'walk';
          u.walkPhase += dt * (u.speed * 0.19);
          u.x += forwardDir * u.speed * dt;
        }
      } else {
        u.animState = 'idle';
        u.walkPhase += dt * 3;
      }

      u.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, u.x));
      u.y = Math.max(GROUND_TOP + 12, Math.min(GROUND_BOTTOM - 12, u.y));
    }
  }

  _executeAttackHit(attacker, target, enemyList) {
    // 若蓄力期间原目标阵亡，自动切换给最近存活目标，避免空挥
    if (!target || target.hp <= 0) {
      target = enemyList.find((e) => e.hp > 0);
      if (!target) return;
    }

    // 我方兵种满怒自动释放专属主动技能（Lv3 起效果强化 +25%）
    if (attacker.side === 'ally' && attacker.skillType) {
      if ((attacker.rage || 0) >= (attacker.maxRage || 3)) {
        attacker.rage = 0;
        attacker.skillCastFlash = 1.0;
        this._executeUnitSkill(attacker, target, enemyList);
        return;
      }
      attacker.rage = Math.min(attacker.maxRage || 3, (attacker.rage || 0) + 1);
    }

    const isRanged = attacker.range >= 90;
    const isThunder = attacker.id === 'thunder';
    const isCrit = this.rng() < (attacker.tier >= 3 ? 0.34 : 0.18);
    const dmg = Math.round(attacker.atk * (isCrit ? 1.55 : 1.0));
    const dir = attacker.side === 'ally' ? 1 : -1;

    if (isRanged) {
      let projKind = 'arrow';
      if (isThunder) projKind = 'thunder_orb';
      else if (attacker.visualType === 'boss_prophet' || attacker.visualType === 'ice_knight') projKind = 'frost';
      else if (attacker.visualType === 'venom_mage' || attacker.visualType === 'boss_venom') projKind = 'venom';
      else if (attacker.visualType === 'enemy_archer') projKind = 'fox_fire';
      else if (attacker.visualType === 'dark_mage' || attacker.visualType === 'flame_mage' || attacker.visualType === 'boss_abyss') projKind = 'orb';

      const sx = attacker.x + dir * (20 * attacker.scale);
      const sy = attacker.y - 24 * attacker.scale;
      const dist = Math.hypot(target.x - sx, target.y - sy);
      const speed = projKind === 'thunder_orb' ? 255 : 350;
      const flightTime = Math.max(0.16, Math.min(0.82, dist / speed));

      // 发射口灵力闪光环
      this.effects.push({
        type: 'muzzle',
        x: sx,
        y: sy,
        radius: 6,
        maxRadius: 20,
        color: projKind === 'thunder_orb' ? '#d6bcfa' : (projKind === 'frost' ? '#90cdf4' : (projKind === 'fox_fire' ? '#f6ad55' : '#81e6d9')),
        life: 0.18,
        maxLife: 0.18
      });

      this.projectiles.push({
        kind: projKind,
        side: attacker.side,
        x: sx,
        y: sy,
        startX: sx,
        startY: sy,
        targetX: target.x,
        targetY: target.y - 16,
        targetRef: target,
        t: 0,
        duration: flightTime,
        arcHeight: projKind === 'thunder_orb' ? 62 : (projKind === 'arrow' ? 24 : 18),
        dmg,
        isCrit,
        splashRadius: attacker.splashRadius,
        color: attacker.color,
        spin: 0,
        trail: []
      });
    } else {
      // 按职业区分华丽近战特效：剑气月牙 / 妖狼三道血爪 / 傀儡与熊王裂地重锤
      let slashType = 'sword';
      let slashColor = isCrit ? '#fef08a' : '#81e6d9';
      if (attacker.id === 'wolf' || attacker.id === 'boss_wolf_chief') {
        slashType = 'claw';
        slashColor = '#fc8181';
      } else if (attacker.id === 'golem' || attacker.id === 'boss_bear' || attacker.id === 'boss_rock_lord' || attacker.id === 'rock') {
        slashType = 'heavy';
        slashColor = attacker.side === 'ally' ? '#f6ad55' : '#fc8181';
      } else if (attacker.id === 'captain' || attacker.id === 'elixir') {
        slashType = 'sword';
        slashColor = '#fef08a';
      }

      const hitX = target.x - dir * 8;
      const hitY = target.y - 20 * Math.min(1.3, target.scale);
      this.slashArcs.push({
        slashType,
        x: hitX,
        y: hitY,
        radius: (26 + (attacker.splashRadius > 0 ? 10 : 0)) * Math.min(1.45, attacker.scale),
        dir,
        color: slashColor,
        life: 0.26,
        maxLife: 0.26
      });

      if (slashType === 'heavy') {
        this.effects.push({
          type: 'shockwave',
          x: target.x,
          y: target.y + 8,
          radius: 8,
          maxRadius: Math.max(38, attacker.splashRadius || 44),
          color: slashColor,
          life: 0.28,
          maxLife: 0.28
        });
        this._spawnDust(target.x, target.y + 10, 3, 1.15);
        if (isCrit || attacker.isBoss) this.screenShake = Math.max(this.screenShake, 0.14);
      }

      const kbVx = dir * (isCrit || attacker.isBoss || slashType === 'heavy' ? 105 : 54);
      const kbVz = isCrit || attacker.isBoss ? 115 : (slashType === 'heavy' ? 60 : 28);

      if (attacker.splashRadius > 0) {
        enemyList.forEach((e) => {
          if (e.hp > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= attacker.splashRadius) {
            this._dealDamage(e, dmg, slashColor, isCrit, kbVx, kbVz);
          }
        });
      } else {
        this._dealDamage(target, dmg, slashColor, isCrit, kbVx, kbVz);
      }

      if (attacker.side === 'ally') {
        this.energy = Math.min(100, this.energy + 1.8);
      }
    }
  }

  /**
   * 5 大我方兵种专属满怒主动技能
   */
  _executeUnitSkill(attacker, target, enemyList) {
    const lvMul = (attacker.unitLevel || 1) >= 3 ? 1.25 : 1.0;
    const type = attacker.skillType;
    this.energy = Math.min(100, this.energy + 4.5);

    if (type === 'sword_wave') {
      // 青云剑修：御剑穿心（穿透直线剑气波，洞穿最多 4 敌）
      const dmg = Math.round(attacker.atk * 1.48 * lvMul);
      const endX = Math.min(ARENA_RIGHT, attacker.x + 210);
      this.effects.push({
        type: 'sword_wave',
        x: attacker.x + 14,
        y: attacker.y - 18,
        endX,
        color: '#5eead4',
        life: 0.34,
        maxLife: 0.34
      });
      this._spawnDamageText(attacker.x + 12, attacker.y - 44, '御剑穿心!', '#5eead4', false);
      const victims = enemyList
        .filter((e) => e.hp > 0 && e.x >= attacker.x - 10 && e.x <= endX + 16 && Math.abs(e.y - attacker.y) <= 52)
        .sort((a, b) => a.x - b.x)
        .slice(0, 4);
      if (victims.length === 0 && target && target.hp > 0) victims.push(target);
      victims.forEach((e) => this._dealDamage(e, dmg, '#5eead4', true, 76, 42));
      this.screenShake = Math.max(this.screenShake, 0.12);
    } else if (type === 'triple_arrow') {
      // 灵羽箭修：三星连珠（扇形齐射 3 支光羽穿透箭）
      const dmg = Math.round(attacker.atk * 0.92 * lvMul);
      const sx = attacker.x + 20 * attacker.scale;
      const sy = attacker.y - 24 * attacker.scale;
      const alive = enemyList.filter((e) => e.hp > 0).sort((a, b) => Math.hypot(a.x - attacker.x, a.y - attacker.y) - Math.hypot(b.x - attacker.x, b.y - attacker.y));
      this._spawnDamageText(attacker.x, attacker.y - 44, '三星连珠!', '#90cdf4', false);
      this.effects.push({ type: 'muzzle', x: sx, y: sy, radius: 8, maxRadius: 28, color: '#63b3ed', life: 0.22, maxLife: 0.22 });
      for (let i = 0; i < 3; i++) {
        const tRef = alive[i % Math.max(1, alive.length)] || target;
        if (!tRef) continue;
        const spreadY = (i - 1) * 14;
        const dist = Math.hypot(tRef.x - sx, tRef.y - sy);
        this.projectiles.push({
          kind: 'arrow',
          side: 'ally',
          x: sx,
          y: sy,
          startX: sx,
          startY: sy,
          targetX: tRef.x,
          targetY: tRef.y - 16 + spreadY,
          targetRef: tRef,
          t: 0,
          duration: Math.max(0.16, Math.min(0.65, dist / 390)),
          arcHeight: 20 + i * 8,
          dmg,
          isCrit: i === 1,
          splashRadius: 0,
          color: '#63b3ed',
          spin: 0,
          trail: []
        });
      }
    } else if (type === 'quake_shield') {
      // 玄甲重傀：震岳金身（重锤震地击退+眩晕，并套 28% 金色护盾）
      const dmg = Math.round(attacker.atk * 1.32 * lvMul);
      const shieldAdd = Math.round(attacker.maxHp * 0.28 * lvMul);
      attacker.shield = Math.min(Math.round(attacker.maxHp * 0.6), (attacker.shield || 0) + shieldAdd);
      attacker.maxShield = Math.max(attacker.maxShield || 0, attacker.shield);
      this.effects.push({
        type: 'shockwave',
        x: attacker.x + 20,
        y: attacker.y + 8,
        radius: 12,
        maxRadius: 96,
        color: '#fbd38d',
        life: 0.38,
        maxLife: 0.38
      });
      this._spawnDamageText(attacker.x, attacker.y - 48, '震岳金身!', '#fbd38d', false);
      this._spawnDust(attacker.x + 16, attacker.y + 10, 5, 1.3);
      enemyList.forEach((e) => {
        if (e.hp > 0 && Math.hypot(e.x - (attacker.x + 22), e.y - attacker.y) <= 95) {
          this._dealDamage(e, dmg, '#f6ad55', true, 105, 68);
          e.stunTimer = Math.max(e.stunTimer || 0, e.isBoss ? 0.45 : 0.9);
        }
      });
      this.screenShake = Math.max(this.screenShake, 0.2);
    } else if (type === 'chain_lightning') {
      // 紫霄雷修：九霄链雷（紫色闪电链在 3 名敌人间弹射）
      const dmg = Math.round(attacker.atk * 1.24 * lvMul);
      const chain = [];
      const used = new Set();
      let cur = target;
      for (let hop = 0; hop < 3 && cur && cur.hp > 0; hop++) {
        chain.push(cur);
        used.add(cur.uid);
        let next = null;
        let best = 155;
        for (let i = 0; i < enemyList.length; i++) {
          const e = enemyList[i];
          if (e.hp <= 0 || used.has(e.uid)) continue;
          const d = Math.hypot(e.x - cur.x, e.y - cur.y);
          if (d < best) { best = d; next = e; }
        }
        cur = next;
      }
      if (chain.length > 0) {
        const pts = [{ x: attacker.x + 12, y: attacker.y - 26 }].concat(chain.map((e) => ({ x: e.x, y: e.y - 20 })));
        this.effects.push({
          type: 'chain_lightning',
          points: pts,
          color: '#d6bcfa',
          life: 0.34,
          maxLife: 0.34
        });
        this._spawnDamageText(attacker.x, attacker.y - 46, '九霄链雷!', '#d6bcfa', false);
        chain.forEach((e, idx) => {
          this._dealDamage(e, Math.round(dmg * (1 - idx * 0.1)), '#d6bcfa', idx === 0, 52, 46);
        });
        this.screenShake = Math.max(this.screenShake, 0.16);
      }
    } else if (type === 'lotus_heal') {
      // 金丹真传：青莲护脉（治疗附近友军 + 3s 攻速提升 + 震伤近敌）
      const healRatio = 0.20 * lvMul;
      const dmg = Math.round(attacker.atk * 1.18 * lvMul);
      this.effects.push({
        type: 'lotus_heal',
        x: attacker.x,
        y: attacker.y + 4,
        radius: 16,
        maxRadius: 128,
        color: '#68d391',
        life: 0.48,
        maxLife: 0.48
      });
      this._spawnDamageText(attacker.x, attacker.y - 48, '青莲护脉!', '#68d391', false);
      this.allyUnits.forEach((a) => {
        if (a.hp > 0 && Math.hypot(a.x - attacker.x, a.y - attacker.y) <= 145) {
          const heal = Math.round(a.maxHp * healRatio);
          a.hp = Math.min(a.maxHp, a.hp + heal);
          a.hasteTimer = Math.max(a.hasteTimer || 0, 3.0);
        }
      });
      enemyList.forEach((e) => {
        if (e.hp > 0 && Math.hypot(e.x - attacker.x, e.y - attacker.y) <= 95) {
          this._dealDamage(e, dmg, '#fef08a', true, 78, 48);
        }
      });
    }
  }

  _dealDamage(target, dmg, color, isCrit, kbVx = 0, kbVz = 0) {
    if (!target || target.hp <= 0) return;
    let remainingDmg = dmg;
    if (target.shield > 0) {
      const absorbed = Math.min(target.shield, remainingDmg);
      target.shield -= absorbed;
      remainingDmg -= absorbed;
      this._spawnSparks(target.x, target.y - 22, '#fbd38d', 4, kbVx >= 0 ? 1 : -1);
      if (remainingDmg <= 0) {
        this._spawnDamageText(target.x, target.y - 32, '金盾抵挡', '#fbd38d', false);
        return;
      }
    }
    target.hp -= remainingDmg;
    target.hitFlash = 1.0;
    target.hitSquash = isCrit ? 1.0 : 0.72;
    if (isCrit || Math.abs(kbVx) >= 85) {
      target.hitFreeze = 0.04; // 40ms 打击顿帧！
    }

    // 扇形爆出高速命中火花
    const sparkDir = kbVx >= 0 ? 1 : -1;
    this._spawnSparks(
      target.x,
      target.y - 22 * Math.min(1.4, target.scale),
      isCrit ? '#fef08a' : (color || '#ffffff'),
      isCrit ? 9 : 5,
      sparkDir
    );

    const kbResist = target.isBoss ? 0.22 : (target.scale >= 1.2 ? 0.55 : 1.0);
    if (kbVx) target.knockbackVx += kbVx * kbResist;
    if (kbVz && kbVz * kbResist > 35) {
      // 仅轻微震离地面，不翻跟头转圈
      target.knockbackVz = Math.max(target.knockbackVz, Math.min(72, kbVz * kbResist * 0.65));
      if (!target.isBoss) {
        const leanDir = kbVx >= 0 ? 1 : -1;
        target.tumbleAngle = leanDir * 0.28; // 最大后仰约 16°，立刻回正
        target.tumbleSpin = 0;
      }
    }

    if (isCrit) {
      this._spawnDust(target.x, target.y + 8, 2, 1.05);
    }

    if (target.side === 'enemy') {
      this.totalDamageDealt += dmg;
    }

    const txtColor = target.side === 'enemy'
      ? (isCrit ? '#ff5757' : '#ffffff')
      : (isCrit ? '#feb2b2' : '#fed7d7');
    this._spawnDamageText(
      target.x + (this.rng() - 0.5) * 14,
      target.y - 34 * Math.min(1.5, target.scale),
      `${dmg}`,
      txtColor,
      isCrit
    );
  }

  _stepProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.t += dt / p.duration;
      p.spin += dt * 12;

      if (p.trail) {
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 6) p.trail.shift();
      }

      if (p.targetRef && p.targetRef.hp > 0 && p.kind !== 'thunder_orb') {
        p.targetX = p.targetRef.x;
        p.targetY = p.targetRef.y - 16;
      }

      const progress = Math.min(1, p.t);
      const prevX = p.x;
      const prevY = p.y;
      p.x = p.startX + (p.targetX - p.startX) * progress;
      const linearY = p.startY + (p.targetY - p.startY) * progress;
      p.y = linearY - Math.sin(progress * Math.PI) * p.arcHeight;
      p.angle = Math.atan2(p.y - prevY, p.x - prevX);

      if (p.t >= 1) {
        const list = p.side === 'ally' ? this.enemyUnits : this.allyUnits;
        const dir = p.side === 'ally' ? 1 : -1;
        if (p.splashRadius > 0) {
          list.forEach((e) => {
            if (e.hp > 0 && Math.hypot(e.x - p.targetX, e.y - p.targetY) <= p.splashRadius) {
              this._dealDamage(e, p.dmg, p.color, p.isCrit, dir * 82, p.kind === 'thunder_orb' ? 115 : 48);
            }
          });
          // 紫霄雷球砸地：天降九霄落雷柱！
          if (p.kind === 'thunder_orb') {
            this.effects.push({
              type: 'lightning',
              x: p.targetX,
              y: p.targetY + 14,
              color: '#d6bcfa',
              life: 0.34,
              maxLife: 0.34
            });
            this.screenShake = Math.max(this.screenShake, 0.14);
          }
          this.effects.push({
            type: 'shockwave',
            x: p.targetX,
            y: p.targetY + 12,
            radius: 10,
            maxRadius: p.splashRadius,
            color: p.kind === 'thunder_orb' ? '#b794f4' : (p.kind === 'frost' ? '#90cdf4' : p.color),
            life: 0.34,
            maxLife: 0.34
          });
          this._spawnSparks(p.targetX, p.targetY + 4, p.kind === 'thunder_orb' ? '#e9d8fd' : p.color, 10, 0);
          this._spawnDust(p.targetX, p.targetY + 12, 4, 1.2);
        } else if (p.targetRef && p.targetRef.hp > 0) {
          this._dealDamage(p.targetRef, p.dmg, p.color, p.isCrit, dir * 36, 0);
        } else {
          const fallback = list.find((e) => e.hp > 0 && Math.hypot(e.x - p.targetX, e.y - p.targetY) <= 48);
          if (fallback) this._dealDamage(fallback, p.dmg, p.color, p.isCrit, dir * 36, 0);
        }
        this.projectiles.splice(i, 1);
      }
    }
  }

  _stepBossSkills(dt) {
    const boss = this.enemyUnits.find((e) => e.isBoss && e.hp > 0);
    if (!boss) {
      this.bossWarning = null;
      return;
    }

    if (this.bossWarning) {
      this.bossWarning.timer -= dt;
      if (this.bossWarning.timer <= 0) {
        const w = this.bossWarning;
        this.bossWarning = null;
        this.screenShake = 0.36;
        let hitAny = false;
        this.allyUnits.forEach((u) => {
          if (Math.hypot(u.x - w.x, u.y - w.y) <= w.radius) {
            this._dealDamage(u, w.dmg, '#fc8181', true, -115, 135);
            if (w.skillType === 'frost_nova') {
              u.stunTimer = Math.max(u.stunTimer, 1.35);
            }
            hitAny = true;
          }
        });
        this.effects.push({
          type: 'shockwave',
          x: w.x,
          y: w.y,
          radius: 14,
          maxRadius: w.radius + 14,
          color: w.skillType === 'frost_nova' ? '#63b3ed' : (w.skillType === 'abyss_meteor' ? '#b794f4' : '#fc8181'),
          life: 0.45,
          maxLife: 0.45
        });
        this._spawnDust(w.x, w.y + 8, 5, 1.35);
        if (hitAny) {
          this._spawnDamageText(w.x, w.y - 24, `${w.name}！`, '#fc8181', true);
        }
      }
      return;
    }

    boss.skillTimer -= dt;
    if (boss.skillTimer <= 0 && this.allyUnits.length > 0) {
      boss.skillTimer = boss.enraged ? boss.skillCooldown * 0.78 : boss.skillCooldown;
      const target = this.allyUnits[Math.floor(this.rng() * this.allyUnits.length)];
      this.bossWarning = {
        caster: boss,
        x: target.x,
        y: target.y,
        radius: boss.splashRadius || 68,
        dmg: Math.round(boss.atk * (boss.enraged ? 2.4 : 2.0)),
        name: boss.skillName,
        skillType: boss.skillType || 'slam',
        timer: 1.55,
        maxTimer: 1.55
      };
    }
  }

  _applySeparation(units, dt) {
    for (let i = 0; i < units.length; i++) {
      for (let j = i + 1; j < units.length; j++) {
        const a = units[i];
        const b = units[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        // 宽裕间距，确保每只角色都轮廓独立、绝不糊成一团
        const minD = (a.radius + b.radius) * 1.18;
        const d = Math.hypot(dx, dy) || 0.01;
        if (d < minD) {
          const damp = (a.animState === 'attack' && b.animState === 'attack') ? 0.25 : 0.75;
          const push = Math.min(8, (minD - d) * 0.45) * damp * Math.min(1, dt * 16);
          const nx = dx / d;
          const ny = dy / d;
          a.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, a.x - nx * push));
          b.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, b.x + nx * push));
          a.y = Math.max(GROUND_TOP + 12, Math.min(GROUND_BOTTOM - 12, a.y - ny * push));
          b.y = Math.max(GROUND_TOP + 12, Math.min(GROUND_BOTTOM - 12, b.y + ny * push));
        }
      }
    }
  }

  _cleanupDead() {
    for (let i = this.enemyUnits.length - 1; i >= 0; i--) {
      if (this.enemyUnits[i].hp <= 0) {
        const dead = this.enemyUnits[i];
        this.enemiesKilled += 1;
        this.energy = Math.min(100, this.energy + (dead.isBoss ? 30 : 8));
        this._pushDyingUnit(dead, 1);
        this.enemyUnits.splice(i, 1);
      }
    }
    for (let i = this.allyUnits.length - 1; i >= 0; i--) {
      if (this.allyUnits[i].hp <= 0) {
        const dead = this.allyUnits[i];
        this._pushDyingUnit(dead, -1);
        this.allyUnits.splice(i, 1);
      }
    }
  }

  _pushDyingUnit(unit, flyDir) {
    this._spawnDust(unit.x, unit.y + 8, unit.isBoss ? 6 : 3, unit.isBoss ? 1.5 : 1.05);
    this._spawnSparks(unit.x, unit.y - 18, unit.side === 'ally' ? '#81e6d9' : '#feb2b2', unit.isBoss ? 14 : 7, flyDir);
    this.dyingUnits.push({
      ...unit,
      vx: flyDir * (unit.isBoss ? 48 : 88),
      vz: unit.isBoss ? 36 : 58,
      z: 0,
      tumbleAngle: 0,
      targetFallAngle: flyDir * (Math.PI * 0.48), // 自然向后仰倒约 86° 平躺在地，绝不转 360°
      life: 0.72,
      maxLife: 0.72
    });
  }

  _spawnAfterimage(unit, x, y, tilt) {
    if (this.afterimages.length > 26) this.afterimages.shift();
    this.afterimages.push({
      id: unit.id,
      side: unit.side,
      isBoss: unit.isBoss,
      scale: unit.scale || 1.0,
      x,
      y,
      tilt,
      life: 0.19,
      maxLife: 0.19
    });
  }

  _spawnSparks(x, y, color, count = 6, dirBias = 0) {
    for (let i = 0; i < count; i++) {
      if (this.hitSparks.length > 72) this.hitSparks.shift();
      const baseAngle = dirBias === 0
        ? this.rng() * Math.PI * 2
        : (dirBias > 0 ? 0 : Math.PI) + (this.rng() - 0.5) * 1.9;
      const spd = 85 + this.rng() * 145;
      this.hitSparks.push({
        x,
        y,
        vx: Math.cos(baseAngle) * spd,
        vy: Math.sin(baseAngle) * spd - 35,
        color,
        len: 4 + this.rng() * 5,
        life: 0.22 + this.rng() * 0.2,
        maxLife: 0.42
      });
    }
  }

  _spawnDust(x, y, count = 2, sizeMul = 1.0) {
    for (let i = 0; i < count; i++) {
      if (this.dustPuffs.length > 48) this.dustPuffs.shift();
      this.dustPuffs.push({
        x: x + (this.rng() - 0.5) * 16,
        y: y + (this.rng() - 0.5) * 8,
        vx: (this.rng() - 0.5) * 28,
        vy: -14 - this.rng() * 18,
        r: (7 + this.rng() * 8) * sizeMul,
        life: 0.42 + this.rng() * 0.25,
        maxLife: 0.67
      });
    }
  }

  _spawnDamageText(x, y, text, color, isBig) {
    if (this.damageTexts.length > 36) this.damageTexts.shift();
    this.damageTexts.push({
      x,
      y,
      text,
      color,
      isBig,
      life: isBig ? 0.98 : 0.72,
      maxLife: isBig ? 0.98 : 0.72
    });
  }

  _updateVisuals(dt) {
    for (let i = this.dyingUnits.length - 1; i >= 0; i--) {
      const d = this.dyingUnits[i];
      d.life -= dt;
      d.x += d.vx * dt;
      d.vx *= Math.pow(0.08, dt);
      d.z = Math.max(0, d.z + d.vz * dt);
      d.vz -= 420 * dt;
      if (d.z <= 0) {
        d.z = 0;
        d.vz = 0;
      }
      // 平滑向后倾倒并稳稳停在倒地姿态（±86°），绝不 360° 打转
      const fallProgress = Math.min(1, (d.maxLife - d.life) / 0.28);
      const eased = 1 - Math.pow(1 - fallProgress, 3);
      d.tumbleAngle = (d.targetFallAngle || 0) * eased;
      if (d.life <= 0) this.dyingUnits.splice(i, 1);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }

    for (let i = this.hitSparks.length - 1; i >= 0; i--) {
      const sp = this.hitSparks[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vx *= Math.pow(0.25, dt);
      sp.vy += 280 * dt;
      sp.life -= dt;
      if (sp.life <= 0) this.hitSparks.splice(i, 1);
    }

    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      this.slashArcs[i].life -= dt;
      if (this.slashArcs[i].life <= 0) this.slashArcs.splice(i, 1);
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const ef = this.effects[i];
      ef.life -= dt;
      if (ef.type === 'shockwave' || ef.type === 'muzzle') {
        const progress = 1 - ef.life / ef.maxLife;
        ef.radius = ef.maxRadius * progress;
      }
      if (ef.life <= 0) this.effects.splice(i, 1);
    }

    for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
      const dp = this.dustPuffs[i];
      dp.x += dp.vx * dt;
      dp.y += dp.vy * dt;
      dp.r += dt * 16;
      dp.life -= dt;
      if (dp.life <= 0) this.dustPuffs.splice(i, 1);
    }

    for (let i = this.damageTexts.length - 1; i >= 0; i--) {
      const t = this.damageTexts[i];
      t.y -= (t.isBig ? 30 : 22) * dt;
      t.life -= dt;
      if (t.life <= 0) this.damageTexts.splice(i, 1);
    }
  }

  getArmyHpStats() {
    const allyCur = this.allyUnits.reduce((s, u) => s + Math.max(0, u.hp), 0);
    const enemyCur = this.enemyUnits.reduce((s, u) => s + Math.max(0, u.hp), 0);
    const allyMax = Math.max(1, this.waveAllyPeakHp, allyCur);
    const enemyMax = Math.max(1, this.waveEnemyInitialHp, enemyCur);
    const boss = this.enemyUnits.find((e) => e.isBoss && e.hp > 0) || null;
    return {
      allyCur,
      allyMax,
      allyPct: Math.min(100, Math.round((allyCur / allyMax) * 100)),
      enemyCur,
      enemyMax,
      enemyPct: Math.min(100, Math.round((enemyCur / enemyMax) * 100)),
      boss: boss
        ? {
            name: boss.name,
            hp: Math.max(0, Math.round(boss.hp)),
            maxHp: boss.maxHp,
            pct: Math.max(0, Math.round((boss.hp / boss.maxHp) * 100)),
            enraged: boss.enraged
          }
        : null
    };
  }

  computeDailyScore(victory) {
    const base = Math.round(this.totalDamageDealt * 1.4) + this.enemiesKilled * 380;
    const speedBonus = victory ? Math.max(0, Math.round((MAX_BATTLE_TIME - this.battleTime) * 140)) : 0;
    const hpBonus = victory ? Math.round((this.baseHp / this.baseMaxHp) * 2800) : 0;
    return base + speedBonus + hpBonus;
  }
}

module.exports = {
  AutoBattleEngine,
  ARENA_W,
  ARENA_H,
  GROUND_TOP,
  GROUND_BOTTOM,
  ARENA_LEFT,
  ARENA_RIGHT,
  MAX_BATTLE_TIME,
  MAX_ALLIES
};
