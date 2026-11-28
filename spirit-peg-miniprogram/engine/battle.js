/**
 * 横版演武场实时自动战斗引擎（独立逻辑坐标系 560 × 300）
 * 核心特色：先移动交火 + 同步落珠增援、精锐少人绝不堆海、
 * 完整骨骼打斗动画状态（挥砍突刺、抛物线弹道、击飞翻滚、柔和烟尘、Boss 形态与二阶段狂暴）
 */

const { createPRNG } = require('./prng');
const { getPlayerUnitStats, ENEMY_UNITS } = require('../data/units');
const { getCaptainStats } = require('../data/captains');

const ARENA_W = 560;
const ARENA_H = 300;
const GROUND_TOP = 72;
const GROUND_BOTTOM = 266;
const ARENA_LEFT = 24;
const ARENA_RIGHT = 536;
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

    this.bossWarning = null;
    this.hasBoss = false;
    this.waveEnemyInitialHp = 1;
    this.waveAllyPeakHp = 1;
    this.vanguardSpawned = false;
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
      tier: 1
    }));

    this.vanguardSpawned = true;
    this._syncAllyPeakHp();
  }

  _createAllyUnit(opts) {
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
      e.knockbackVx = e.isBoss ? 75 : 145;
      e.knockbackVz = e.isBoss ? 85 : 150;
      e.tumbleSpin = e.isBoss ? 2.5 : 8.0;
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
      return;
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

    for (let i = 0; i < spawnCount; i++) {
      const isLeadElite = i === 0 && tier >= 2;
      const unitScale = base.scale * (isLeadElite ? scaleMul : Math.min(1.06, scaleMul));
      const hp = Math.max(36, Math.round(base.hp * ball.hpMul * capBuff.hpMul * this.perkBuffs.hpMul * powerPerUnit * (isLeadElite ? 1.15 : 0.9)));
      const atk = Math.max(8, Math.round(base.atk * ball.atkMul * capBuff.atkMul * roleAtkMul * this.perkBuffs.atkMul * powerPerUnit * (isLeadElite ? 1.15 : 0.92)));
      const speed = base.speed * capBuff.speedMul * this.perkBuffs.speedMul;

      const laneY = GROUND_TOP + 22 + this.rng() * (GROUND_BOTTOM - GROUND_TOP - 44);
      const startX = ARENA_LEFT + 6 + i * 16;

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
        tier: isLeadElite ? tier : Math.min(1, tier)
      }));

      this._spawnDust(startX + 6, laneY + 8, 2, 0.9);
    }

    if (tier >= 3) {
      this._spawnDamageText(72, GROUND_TOP + 28, `★ ${base.name} 金冠降世！`, '#fbd38d', true);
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
    if (this.battleTime >= MAX_BATTLE_TIME) {
      return { status: 'timeout' };
    }
    return { status: 'ongoing' };
  }

  _updateUnitPhysicsAndAnim(units, dt) {
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt * 4.5);
      if (u.stunTimer > 0) u.stunTimer = Math.max(0, u.stunTimer - dt);

      // 攻击三段式动画进度推进
      if (u.attackAnim > 0) {
        u.attackAnim += dt / (u.attackAnimDur || 0.42);
        if (u.attackAnim < 0.38) {
          u.lungeOffset = -(u.attackAnim / 0.38) * 5; // 蓄力微后拉
        } else if (u.attackAnim < 0.65) {
          const t = (u.attackAnim - 0.38) / 0.27;
          u.lungeOffset = -5 + Math.sin(t * Math.PI) * 16; // 爆发突刺前劈！
        } else {
          u.lungeOffset *= Math.max(0, 1 - dt * 14);
        }
        if (u.attackAnim >= 1) {
          u.attackAnim = 0;
          u.lungeOffset = 0;
        }
      } else {
        u.lungeOffset *= Math.max(0, 1 - dt * 14);
      }

      // 受击击退滑行 + 抛飞翻滚物理
      if (Math.abs(u.knockbackVx) > 2) {
        u.x += u.knockbackVx * dt;
        u.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, u.x));
        u.knockbackVx *= Math.pow(0.06, dt);
        if (Math.abs(u.knockbackVx) > 55 && this.rng() < dt * 14) {
          this._spawnDust(u.x, u.y + 8, 1, 0.75);
        }
      } else {
        u.knockbackVx = 0;
      }

      if (u.knockbackZ > 0 || u.knockbackVz > 0) {
        u.knockbackZ += u.knockbackVz * dt;
        u.knockbackVz -= 520 * dt;
        u.tumbleAngle += u.tumbleSpin * dt;
        if (u.knockbackZ <= 0) {
          u.knockbackZ = 0;
          u.knockbackVz = 0;
          u.tumbleAngle = 0;
          u.tumbleSpin = 0;
          this._spawnDust(u.x, u.y + 10, 2, 1.0);
        }
      } else {
        u.tumbleAngle *= Math.max(0, 1 - dt * 10);
      }

      // Boss 二阶段狂暴检测（噬灵魔君血量 <= 50%）
      if (u.isBoss && u.hasEnragePhase && !u.enraged && u.hp <= u.maxHp * 0.52) {
        u.enraged = true;
        u.atk = Math.round(u.atk * 1.28);
        u.speed *= 1.18;
        u.attackInterval *= 0.85;
        this.screenShake = 0.4;
        this.effects.push({
          type: 'shockwave',
          x: u.x,
          y: u.y,
          radius: 14,
          maxRadius: 150,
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
      if (u.stunTimer > 0 || u.knockbackZ > 2) {
        u.animState = 'hit';
        continue;
      }

      if (u.attackTimer > 0) u.attackTimer -= dt;

      // 寻找最近敌人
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
        const holdRange = u.animState === 'attack' ? effectiveRange + 12 : effectiveRange;

        if (bestDist <= holdRange) {
          u.animState = 'attack';
          if (u.attackTimer <= 0) {
            u.attackTimer = u.attackInterval;
            u.attackAnim = 0.01;
            this._performAttack(u, target, enemies);
          }
        } else {
          u.animState = 'walk';
          u.walkPhase += dt * (u.speed * 0.17);
          const dx = target.x - u.x;
          const dy = target.y - u.y;
          const len = Math.hypot(dx, dy) || 1;
          u.x += (dx / len) * u.speed * dt;
          u.y += (dy / len) * u.speed * 0.72 * dt;
        }
      } else if (u.side === 'enemy') {
        // 无我方拦截时，敌军推进攻击山门护阵
        if (u.x <= ARENA_LEFT + 18) {
          u.animState = 'attack';
          if (u.attackTimer <= 0) {
            u.attackTimer = u.attackInterval;
            u.attackAnim = 0.01;
            const baseDmg = Math.round(u.atk * 1.55);
            this.baseHp = Math.max(0, this.baseHp - baseDmg);
            this.screenShake = Math.max(this.screenShake, 0.15);
            this._spawnDamageText(ARENA_LEFT + 28, u.y - 18, `护阵 -${baseDmg}`, '#fc8181', false);
          }
        } else {
          u.animState = 'walk';
          u.walkPhase += dt * (u.speed * 0.17);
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

  _performAttack(attacker, target, enemyList) {
    const isRanged = attacker.range >= 90;
    const isCatapult = attacker.visualType === 'catapult';
    const isCrit = this.rng() < (attacker.tier >= 3 ? 0.34 : 0.16);
    const dmg = Math.round(attacker.atk * (isCrit ? 1.55 : 1.0));
    const dir = attacker.side === 'ally' ? 1 : -1;

    if (isRanged) {
      let projKind = 'arrow';
      if (isCatapult) projKind = 'boulder';
      else if (attacker.visualType === 'boss_prophet' || attacker.visualType === 'ice_knight') projKind = 'frost';
      else if (attacker.visualType === 'venom_mage' || attacker.visualType === 'boss_venom') projKind = 'venom';
      else if (attacker.visualType === 'dark_mage' || attacker.visualType === 'flame_mage' || attacker.visualType === 'boss_abyss') projKind = 'orb';

      const sx = attacker.x + dir * (16 * attacker.scale);
      const sy = attacker.y - (isCatapult ? 24 : 18) * attacker.scale;
      const dist = Math.hypot(target.x - sx, target.y - sy);
      const speed = projKind === 'boulder' ? 235 : 330;
      const flightTime = Math.max(0.18, Math.min(0.85, dist / speed));

      this.projectiles.push({
        kind: projKind,
        side: attacker.side,
        x: sx,
        y: sy,
        startX: sx,
        startY: sy,
        targetX: target.x,
        targetY: target.y - 10,
        targetRef: target,
        t: 0,
        duration: flightTime,
        arcHeight: projKind === 'boulder' ? 68 : (projKind === 'arrow' ? 26 : 16),
        dmg,
        isCrit,
        splashRadius: attacker.splashRadius,
        color: attacker.color,
        spin: 0
      });
    } else {
      // 近战挥砍刀光弧线演出！
      this.slashArcs.push({
        x: attacker.x + dir * (18 * attacker.scale),
        y: attacker.y - 16 * attacker.scale,
        radius: (22 + (attacker.splashRadius > 0 ? 10 : 0)) * Math.min(1.4, attacker.scale),
        dir,
        color: isCrit ? '#fef08a' : (attacker.side === 'ally' ? '#e6fffa' : '#fed7d7'),
        life: 0.22,
        maxLife: 0.22
      });

      const kbVx = dir * (isCrit || attacker.isBoss || attacker.scale >= 1.2 ? 95 : 46);
      const kbVz = isCrit || attacker.isBoss ? 105 : 35;

      if (attacker.splashRadius > 0) {
        enemyList.forEach((e) => {
          if (e.hp > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= attacker.splashRadius) {
            this._dealDamage(e, dmg, isCrit ? '#fef08a' : '#ffffff', isCrit, kbVx, kbVz);
          }
        });
      } else {
        this._dealDamage(target, dmg, isCrit ? '#fef08a' : '#ffffff', isCrit, kbVx, kbVz);
      }

      if (attacker.side === 'ally') {
        this.energy = Math.min(100, this.energy + 1.8);
      }
    }
  }

  _dealDamage(target, dmg, color, isCrit, kbVx = 0, kbVz = 0) {
    if (!target || target.hp <= 0) return;
    target.hp -= dmg;
    target.hitFlash = 1.0;

    // 非 Boss 吃重击时明显后退甚至小腾空；Boss 霸体抗击退
    const kbResist = target.isBoss ? 0.22 : (target.scale >= 1.2 ? 0.55 : 1.0);
    if (kbVx) target.knockbackVx += kbVx * kbResist;
    if (kbVz && kbVz * kbResist > 30) {
      target.knockbackVz = Math.max(target.knockbackVz, kbVz * kbResist);
      if (isCrit && !target.isBoss) {
        target.tumbleSpin = (kbVx >= 0 ? 1 : -1) * 7.5;
      }
    }

    if (isCrit) {
      this._spawnDust(target.x, target.y + 8, 2, 1.0);
    }

    if (target.side === 'enemy') {
      this.totalDamageDealt += dmg;
    }

    const txtColor = target.side === 'enemy'
      ? (isCrit ? '#ff5757' : '#ffffff')
      : (isCrit ? '#feb2b2' : '#fed7d7');
    this._spawnDamageText(
      target.x + (this.rng() - 0.5) * 14,
      target.y - 28 * target.scale,
      `${dmg}`,
      txtColor,
      isCrit
    );
  }

  _stepProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.t += dt / p.duration;
      p.spin += dt * 10;

      // 稍微追踪移动中的目标
      if (p.targetRef && p.targetRef.hp > 0 && p.kind !== 'boulder') {
        p.targetX = p.targetRef.x;
        p.targetY = p.targetRef.y - 10;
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
              this._dealDamage(e, p.dmg, p.color, p.isCrit, dir * 80, p.kind === 'boulder' ? 115 : 45);
            }
          });
          this.effects.push({
            type: 'shockwave',
            x: p.targetX,
            y: p.targetY + 8,
            radius: 10,
            maxRadius: p.splashRadius,
            color: p.kind === 'boulder' ? '#b794f4' : p.color,
            life: 0.34,
            maxLife: 0.34
          });
          this._spawnDust(p.targetX, p.targetY + 10, 4, 1.25);
          if (p.kind === 'boulder') this.screenShake = Math.max(this.screenShake, 0.14);
        } else if (p.targetRef && p.targetRef.hp > 0) {
          this._dealDamage(p.targetRef, p.dmg, p.color, p.isCrit, dir * 32, 0);
        } else {
          // 目标提前死掉则打最近存活敌人
          const fallback = list.find((e) => e.hp > 0 && Math.hypot(e.x - p.targetX, e.y - p.targetY) <= 45);
          if (fallback) this._dealDamage(fallback, p.dmg, p.color, p.isCrit, dir * 32, 0);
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
    this._spawnDust(unit.x, unit.y + 8, unit.isBoss ? 6 : 3, unit.isBoss ? 1.6 : 1.15);
    this.dyingUnits.push({
      ...unit,
      vx: flyDir * (unit.isBoss ? 65 : 135),
      vz: unit.isBoss ? 90 : 155,
      z: 2,
      tumbleAngle: 0,
      tumbleSpin: flyDir * (unit.isBoss ? 4.2 : 9.5),
      life: 0.65,
      maxLife: 0.65
    });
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
      d.vx *= Math.pow(0.18, dt);
      d.z = Math.max(0, d.z + d.vz * dt);
      d.vz -= 540 * dt;
      if (d.z <= 0) {
        d.vz = Math.abs(d.vz) * 0.25;
        d.tumbleSpin *= 0.6;
      }
      d.tumbleAngle += d.tumbleSpin * dt;
      if (d.life <= 0) this.dyingUnits.splice(i, 1);
    }

    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      this.slashArcs[i].life -= dt;
      if (this.slashArcs[i].life <= 0) this.slashArcs.splice(i, 1);
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const ef = this.effects[i];
      ef.life -= dt;
      if (ef.type === 'shockwave') {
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
