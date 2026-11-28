/**
 * 横版兵团自动战斗引擎（纯 JS，零 wx 依赖）
 * 战场逻辑区域：X [14, 346]，Y [46, 188]
 * 支持：多兵种索敌/溅射/抛射物、长老光环与主动神通、Boss 预警阵圈点击闪避
 */

const { getPlayerUnitStats, ENEMY_UNITS } = require('../data/units');
const { getCaptainStats } = require('../data/captains');
const { createPRNG } = require('./prng');

const ARENA_LEFT = 16;
const ARENA_RIGHT = 344;
const ARENA_TOP = 64;
const ARENA_BOTTOM = 204;
const MAX_BATTLE_TIME = 45;

class AutoBattleEngine {
  constructor(options) {
    this.seed = (options.seed || 999) + 77;
    this.rng = createPRNG(this.seed);
    this.unitLevels = options.unitLevels || {};
    this.captainStats = getCaptainStats(options.captainId || 'xuanyue', options.captainStar || 1);
    this.perkBuffs = { atkMul: 1, hpMul: 1, speedMul: 1 };

    this.allyUnits = [];
    this.enemyUnits = [];
    this.projectiles = [];
    this.effects = [];
    this.damageTexts = [];
    this.dusts = [];

    this.baseMaxHp = 500;
    this.baseHp = 500;
    this.enemyBaseMaxHp = 300;
    this.enemyBaseHp = 300;
    this.hasBoss = false;
    this.waveEnemyInitialHp = 1;
    this.waveAllyPeakHp = 1;
    this.dustTimer = 0;

    this.energy = 35; // 护法长老本命神通充能 (0~100)
    this.shieldBuffTimer = 0; // 不动金钟减伤
    this.frenzyBuffTimer = 0; // 剑阵狂潮攻速
    this.dodgeInvulnTimer = 0; // 闪避无敌

    this.bossWarning = null;
    this.battleTime = 0;
    this.totalDamageDealt = 0;
    this.enemiesKilled = 0;
    this.summonedTotal = 0;
    this.maxCupHit = 1;
    this.uidCounter = 0;
  }

  setCaptain(captainId, star = 1) {
    this.captainStats = getCaptainStats(captainId, star);
  }

  applyPerk(perkEffect) {
    if (!perkEffect) return;
    if (perkEffect.atkMul) this.perkBuffs.atkMul *= perkEffect.atkMul;
    if (perkEffect.hpMul) this.perkBuffs.hpMul *= perkEffect.hpMul;
    if (perkEffect.speedMul) this.perkBuffs.speedMul *= perkEffect.speedMul;
    if (perkEffect.healRatio) {
      this.allyUnits.forEach((u) => {
        u.hp = Math.min(u.maxHp, u.hp + u.maxHp * perkEffect.healRatio);
      });
    }
    if (perkEffect.fullEnergy) {
      this.energy = 100;
    }
  }

  /**
   * 生成本波敌军
   */
  spawnEnemyWave(waveConfig, enemyScale = 1.0) {
    this.enemyUnits = [];
    this.bossWarning = null;
    this.hasBoss = false;
    this.battleTime = 0;

    const list = (waveConfig && waveConfig.enemies) || [];
    let spawnOffset = 0;
    list.forEach((entry) => {
      const cfg = ENEMY_UNITS[entry.id] || ENEMY_UNITS.wolf;
      if (cfg.isBoss) this.hasBoss = true;
      for (let i = 0; i < entry.count; i++) {
        const laneY = ARENA_TOP + 22 + this.rng() * (ARENA_BOTTOM - ARENA_TOP - 44);
        const startX = ARENA_RIGHT - 10 - (spawnOffset % 5) * 14 - Math.floor(spawnOffset / 5) * 6;
        spawnOffset += 1;

        const maxHp = Math.round(cfg.hp * enemyScale);
        const atk = Math.round(cfg.atk * Math.pow(enemyScale, 0.85));
        this.enemyUnits.push({
          uid: ++this.uidCounter,
          side: 'enemy',
          id: cfg.id,
          name: cfg.name,
          shortName: cfg.shortName,
          color: cfg.color,
          accent: cfg.accent,
          x: Math.max(ARENA_RIGHT - 90, startX),
          y: cfg.isBoss ? (ARENA_TOP + ARENA_BOTTOM) / 2 : laneY,
          hp: maxHp,
          maxHp,
          atk,
          range: cfg.range,
          speed: cfg.speed,
          attackInterval: cfg.attackInterval,
          attackTimer: this.rng() * 0.4,
          splashRadius: cfg.splashRadius || 0,
          radius: cfg.radius,
          isBoss: Boolean(cfg.isBoss),
          skillCooldown: cfg.skillCooldown || 6.5,
          skillTimer: cfg.skillCooldown ? cfg.skillCooldown * 0.65 : 99,
          skillName: cfg.skillName || '妖王重击',
          animState: 'idle',
          hitFlash: 0,
          stunTimer: 0
        });
      }
    });
    this.waveEnemyInitialHp = Math.max(
      1,
      this.enemyUnits.reduce((sum, u) => sum + u.maxHp, 0)
    );
    this.waveAllyPeakHp = Math.max(
      1,
      this.allyUnits.reduce((sum, u) => sum + u.hp, 0)
    );
  }

  /**
   * 灵珠落入灵泉杯口时召唤修士大军，从左侧山门滑步出列至阵型位
   */
  summonFromBall(ball, cupMultiplier) {
    this.summonedTotal += cupMultiplier;
    if (cupMultiplier > this.maxCupHit) this.maxCupHit = cupMultiplier;

    const unitLevel = this.unitLevels[ball.unitId] || 1;
    const base = getPlayerUnitStats(ball.unitId, unitLevel);
    const capBuff = this.captainStats.effectiveBuffs;

    const entityCount = Math.min(cupMultiplier, 8);
    const mergePower = cupMultiplier / entityCount;

    let roleAtkMul = 1.0;
    if (base.role === 'melee') roleAtkMul = capBuff.meleeMul;
    else if (base.role === 'ranged') roleAtkMul = capBuff.rangedMul;
    else if (base.role === 'splash') roleAtkMul = capBuff.splashMul;
    else if (base.role === 'elite') roleAtkMul = Math.max(capBuff.meleeMul, capBuff.splashMul);

    const hp = Math.round(base.hp * ball.hpMul * capBuff.hpMul * this.perkBuffs.hpMul * Math.pow(mergePower, 0.92));
    const atk = Math.round(base.atk * ball.atkMul * capBuff.atkMul * roleAtkMul * this.perkBuffs.atkMul * Math.pow(mergePower, 0.92));
    const speed = base.speed * capBuff.speedMul * this.perkBuffs.speedMul;

    const isFrontline = base.role === 'melee' || base.role === 'elite';

    for (let i = 0; i < entityCount; i++) {
      const laneY = ARENA_TOP + 26 + this.rng() * (ARENA_BOTTOM - ARENA_TOP - 44);
      const startX = ARENA_LEFT + 6 + this.rng() * 12;
      const rallyX = isFrontline
        ? 92 + this.rng() * 44
        : 44 + this.rng() * 44;
      this.allyUnits.push({
        uid: ++this.uidCounter,
        side: 'ally',
        id: base.id,
        name: base.name,
        shortName: base.shortName,
        role: base.role,
        color: base.color,
        accent: base.accent,
        x: startX,
        y: laneY,
        rallyX,
        rallyY: laneY,
        hp,
        maxHp: hp,
        atk,
        range: base.range,
        speed,
        attackInterval: base.attackInterval / capBuff.speedMul,
        attackTimer: this.rng() * 0.25,
        splashRadius: base.splashRadius + (ball.splashBonus ? 30 : 0),
        radius: base.radius + (mergePower > 1.5 ? 2 : 0),
        isEliteMerged: mergePower > 1.5,
        rallied: false,
        animState: 'move',
        hitFlash: 0,
        stunTimer: 0
      });
    }

    const totalAllyHp = this.allyUnits.reduce((sum, u) => sum + u.hp, 0);
    if (totalAllyHp > this.waveAllyPeakHp) this.waveAllyPeakHp = totalAllyHp;
    this.energy = Math.min(100, this.energy + Math.min(12, cupMultiplier * 1.4));
  }

  /**
   * 落球聚兵期（DROPPING）：我方修士丝滑出列集结，到位后自然站定绝不来回拉扯发抖
   */
  stepRally(dt) {
    this._updateEffects(dt);
    this._updateProjectiles(dt);
    this._spawnRunningDust(dt);

    for (let i = 0; i < this.allyUnits.length; i++) {
      const u = this.allyUnits[i];
      if (u.rallied) {
        u.animState = 'idle';
        continue;
      }
      const tx = u.rallyX != null ? u.rallyX : 96;
      const ty = u.rallyY != null ? u.rallyY : u.y;
      const dx = tx - u.x;
      const dy = ty - u.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 4) {
        const stepSpd = Math.max(108, u.speed * 1.9);
        const move = Math.min(dist, stepSpd * dt);
        u.x += (dx / dist) * move;
        u.y += (dy / dist) * move;
        u.animState = 'move';
      } else {
        u.rallied = true;
        u.animState = 'idle';
      }
    }

    for (let i = 0; i < this.enemyUnits.length; i++) {
      this.enemyUnits[i].animState = 'idle';
    }

    this._applySeparation(this.allyUnits, dt, 18, true);
    this._applySeparation(this.enemyUnits, dt, 18, true);
  }

  beginCharge() {
    this.battleTime = 0;
    const totalAllyHp = this.allyUnits.reduce((sum, u) => sum + u.hp, 0);
    this.waveAllyPeakHp = Math.max(1, totalAllyHp);
    this.effects.push({
      type: 'banner',
      x: 180,
      y: 122,
      text: '阵成 · 全军出击！',
      color: '#fbd38d',
      life: 1.15,
      maxLife: 1.15
    });
  }

  getArmyHpMetrics() {
    const allyCur = this.allyUnits.reduce((s, u) => s + Math.max(0, u.hp), 0);
    const enemyCur = this.enemyUnits.reduce((s, u) => s + Math.max(0, u.hp), 0);
    const allyPct = this.allyUnits.length === 0 ? 0 : Math.min(100, Math.round((allyCur / Math.max(1, this.waveAllyPeakHp)) * 100));
    const enemyPct = this.enemyUnits.length === 0 ? 0 : Math.min(100, Math.round((enemyCur / Math.max(1, this.waveEnemyInitialHp)) * 100));
    const boss = this.enemyUnits.find((e) => e.isBoss) || null;
    return { allyPct, enemyPct, boss };
  }

  _spawnRunningDust(dt) {
    this.dustTimer += dt;
    if (this.dustTimer < 0.14) return;
    this.dustTimer = 0;
    const pool = this.allyUnits.concat(this.enemyUnits);
    for (let i = 0; i < pool.length; i++) {
      const u = pool[i];
      if (u.animState === 'move' && this.dusts.length < 40 && this.rng() < 0.35) {
        this.dusts.push({
          x: u.x + (u.side === 'ally' ? -6 : 6),
          y: u.y + (u.isBoss ? 18 : 11),
          r: u.isBoss ? 6.5 : 4.2,
          life: 0.42,
          maxLife: 0.42
        });
      }
    }
  }

  /**
   * 玩家点击释放护法长老本命神通
   */
  triggerCaptainSkill() {
    if (this.energy < 100) return false;
    this.energy = 0;
    const cap = this.captainStats;
    const scale = cap.starBonus;

    this.effects.push({
      type: 'banner',
      x: 180,
      y: 88,
      text: `${cap.name} · ${cap.activeName}！`,
      color: cap.color,
      life: 1.4,
      maxLife: 1.4
    });

    if (cap.id === 'xuanyue') {
      // 不动金钟：回血 + 减伤
      this.shieldBuffTimer = 4.2;
      this.allyUnits.forEach((u) => {
        u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.32 * scale);
      });
    } else if (cap.id === 'qingluan') {
      // 万羽齐发：全场妖兽穿刺伤害
      const dmg = Math.round(95 * scale * this.perkBuffs.atkMul);
      this.enemyUnits.forEach((e) => this._damageUnit(e, dmg, '#5eead4'));
      for (let i = 0; i < 8; i++) {
        this.effects.push({
          type: 'slash',
          x: 110 + i * 28,
          y: 72 + (i % 3) * 36,
          radius: 26,
          color: '#5eead4',
          life: 0.45,
          maxLife: 0.45
        });
      }
    } else if (cap.id === 'fentian') {
      // 天火燎原：重创所有敌军
      const dmg = Math.round(115 * scale * this.perkBuffs.atkMul);
      this.enemyUnits.forEach((e) => this._damageUnit(e, dmg, '#fc8181'));
      this.effects.push({
        type: 'ring',
        x: 225,
        y: 116,
        radius: 95,
        color: '#fc8181',
        life: 0.6,
        maxLife: 0.6
      });
    } else if (cap.id === 'zixiao') {
      // 九霄神雷：精准劈斩血量最高目标 5 次 + 晕眩
      const sorted = this.enemyUnits.slice().sort((a, b) => b.hp - a.hp);
      const dmg = Math.round(180 * scale * this.perkBuffs.atkMul);
      for (let i = 0; i < Math.min(5, sorted.length); i++) {
        const target = sorted[i];
        this._damageUnit(target, dmg, '#b794f4');
        target.stunTimer = Math.max(target.stunTimer, 1.8);
        this.effects.push({
          type: 'lightning',
          x: target.x,
          y: target.y,
          color: '#d6bcfa',
          life: 0.45,
          maxLife: 0.45
        });
      }
    } else if (cap.id === 'lingfeng') {
      // 剑阵狂潮：5 秒极速狂暴
      this.frenzyBuffTimer = 5.0;
    } else if (cap.id === 'xuanjizi') {
      // 乾坤星落：伤害 + 全军回血
      const dmg = Math.round(90 * scale * this.perkBuffs.atkMul);
      this.enemyUnits.forEach((e) => this._damageUnit(e, dmg, '#fbd38d'));
      this.allyUnits.forEach((u) => {
        u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.35);
      });
    }
    this._cleanupDead();
    return true;
  }

  /**
   * 玩家点击 Boss 红色预警圈，触发全军御风闪避
   */
  tryDodgeBossWarning(tapX, tapY) {
    if (!this.bossWarning) return false;
    const w = this.bossWarning;
    const dist = Math.hypot(tapX - w.x, tapY - w.y);
    if (dist <= w.radius + 26) {
      this.bossWarning = null;
      this.dodgeInvulnTimer = 1.5;
      this.energy = Math.min(100, this.energy + 20);
      this.allyUnits.forEach((u) => {
        u.x = Math.max(ARENA_LEFT + 10, u.x - 18);
      });
      this.effects.push({
        type: 'banner',
        x: w.x,
        y: w.y - 16,
        text: '御风闪避！神通+20',
        color: '#68d391',
        life: 1.0,
        maxLife: 1.0
      });
      return true;
    }
    return false;
  }

  step(dt, isActiveCombat) {
    if (this.shieldBuffTimer > 0) this.shieldBuffTimer = Math.max(0, this.shieldBuffTimer - dt);
    if (this.frenzyBuffTimer > 0) this.frenzyBuffTimer = Math.max(0, this.frenzyBuffTimer - dt);
    if (this.dodgeInvulnTimer > 0) this.dodgeInvulnTimer = Math.max(0, this.dodgeInvulnTimer - dt);

    this._updateEffects(dt);
    this._updateProjectiles(dt);

    if (!isActiveCombat) return { status: 'idle' };

    this.battleTime += dt;
    this.energy = Math.min(100, this.energy + dt * 7.5);
    this._spawnRunningDust(dt);

    // Boss 技能预警倒计时
    if (this.bossWarning) {
      this.bossWarning.timer -= dt;
      if (this.bossWarning.timer <= 0) {
        const w = this.bossWarning;
        this.bossWarning = null;
        this.effects.push({
          type: 'ring',
          x: w.x,
          y: w.y,
          radius: w.radius,
          color: '#fc8181',
          life: 0.55,
          maxLife: 0.55
        });
        if (this.dodgeInvulnTimer <= 0) {
          this.allyUnits.forEach((u) => {
            if (Math.hypot(u.x - w.x, u.y - w.y) <= w.radius + 14) {
              const dmg = this.shieldBuffTimer > 0 ? Math.round(w.dmg * 0.55) : w.dmg;
              this._damageUnit(u, dmg, '#feb2b2');
            }
          });
        }
      }
    }

    // 更新我方修士
    const frenzyFactor = this.frenzyBuffTimer > 0 ? 1.65 : 1.0;
    for (let i = 0; i < this.allyUnits.length; i++) {
      const u = this.allyUnits[i];
      if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt * 5);
      if (u.stunTimer > 0) {
        u.stunTimer -= dt;
        u.animState = 'idle';
        continue;
      }
      u.attackTimer -= dt * frenzyFactor;

      const target = this._findNearest(u, this.enemyUnits);
      if (!target) {
        u.x = Math.min(ARENA_RIGHT - 20, u.x + u.speed * dt);
        u.animState = u.x < ARENA_RIGHT - 22 ? 'move' : 'idle';
        continue;
      }

      const dist = Math.hypot(target.x - u.x, target.y - u.y);
      const engageRange = u.range + target.radius + (u.animState === 'attack' ? 8 : 0);
      if (dist <= engageRange) {
        u.animState = 'attack';
        if (u.attackTimer <= 0) {
          u.attackTimer = u.attackInterval;
          this._performAttack(u, target, this.enemyUnits);
        }
      } else {
        u.animState = 'move';
        const dx = (target.x - u.x) / dist;
        const dy = (target.y - u.y) / dist;
        u.x += dx * u.speed * dt;
        u.y += dy * u.speed * 0.55 * dt;
      }
    }

    // 更新敌方妖兽
    for (let i = 0; i < this.enemyUnits.length; i++) {
      const e = this.enemyUnits[i];
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
      if (e.stunTimer > 0) {
        e.stunTimer -= dt;
        e.animState = 'idle';
        continue;
      }
      e.attackTimer -= dt;

      // Boss 释放可闪避预警技能
      if (e.isBoss && !this.bossWarning && this.allyUnits.length > 0) {
        e.skillTimer -= dt;
        if (e.skillTimer <= 0) {
          e.skillTimer = e.skillCooldown;
          const frontAlly = this.allyUnits.reduce((best, cur) => (cur.x > best.x ? cur : best), this.allyUnits[0]);
          this.bossWarning = {
            x: frontAlly.x,
            y: frontAlly.y,
            radius: 46,
            timer: 1.85,
            maxTimer: 1.85,
            dmg: Math.round(e.atk * 1.9),
            skillName: e.skillName
          };
        }
      }

      const target = this._findNearest(e, this.allyUnits);
      if (target) {
        const dist = Math.hypot(target.x - e.x, target.y - e.y);
        const engageRange = e.range + target.radius + (e.animState === 'attack' ? 8 : 0);
        if (dist <= engageRange) {
          e.animState = 'attack';
          if (e.attackTimer <= 0) {
            e.attackTimer = e.attackInterval;
            this._performAttack(e, target, this.allyUnits);
          }
        } else {
          e.animState = 'move';
          const dx = (target.x - e.x) / dist;
          const dy = (target.y - e.y) / dist;
          e.x += dx * e.speed * dt;
          e.y += dy * e.speed * 0.55 * dt;
        }
      } else {
        // 敌军直扑宗门山门
        if (e.x > ARENA_LEFT + 14) {
          e.animState = 'move';
          e.x -= e.speed * dt;
        } else {
          e.animState = 'attack';
          if (e.attackTimer <= 0) {
            e.attackTimer = e.attackInterval;
            this.baseHp = Math.max(0, this.baseHp - e.atk);
            this.damageTexts.push({
              x: ARENA_LEFT + 12,
              y: ARENA_TOP + 24,
              text: `-${e.atk}`,
              color: '#fc8181',
              life: 0.7
            });
          }
        }
      }
    }

    this._applySeparation(this.allyUnits, dt, 15, false);
    this._applySeparation(this.enemyUnits, dt, 15, false);
    this._cleanupDead();

    // 判定胜负
    if (this.enemyUnits.length === 0) {
      return { status: 'wave_cleared' };
    }
    if (this.baseHp <= 0 || (this.allyUnits.length === 0 && this.battleTime > 1.0)) {
      return { status: 'defeat' };
    }
    if (this.battleTime >= MAX_BATTLE_TIME) {
      return { status: 'timeout' };
    }
    return { status: 'fighting' };
  }

  /**
   * 同阵营单位柔和排斥力：避免爆兵重叠成一团，同时不对已站定/正在攻击的单位造成回弹抖动
   */
  _applySeparation(units, dt, minSpacing, isRallyPhase) {
    const n = units.length;
    for (let i = 0; i < n; i++) {
      const a = units[i];
      for (let j = i + 1; j < n; j++) {
        const b = units[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        const space = minSpacing + (a.isBoss || b.isBoss ? 10 : 0);
        if (d2 > 0.01 && d2 < space * space) {
          const d = Math.sqrt(d2);
          const damping = (!isRallyPhase && (a.animState === 'attack' || b.animState === 'attack')) ? 0.25 : 0.7;
          const push = ((space - d) / space) * 28 * damping * dt;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          if (isRallyPhase) {
            if (a.rallied) { a.rallyX = a.x; a.rallyY = a.y; }
            if (b.rallied) { b.rallyX = b.x; b.rallyY = b.y; }
          }
        }
      }
      a.x = Math.max(ARENA_LEFT + 6, Math.min(ARENA_RIGHT - 6, a.x));
      a.y = Math.max(ARENA_TOP + 18, Math.min(ARENA_BOTTOM - 12, a.y));
    }
  }

  _findNearest(unit, pool) {
    let best = null;
    let bestD2 = Infinity;
    for (let i = 0; i < pool.length; i++) {
      const cand = pool[i];
      if (cand.hp <= 0) continue;
      const dx = cand.x - unit.x;
      const dy = cand.y - unit.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = cand;
      }
    }
    return best;
  }

  _performAttack(attacker, target, enemyPool) {
    if (attacker.range >= 75) {
      // 远程抛射物
      this.projectiles.push({
        x: attacker.x,
        y: attacker.y,
        tx: target.x,
        ty: target.y,
        targetRef: target,
        side: attacker.side,
        atk: attacker.atk,
        splashRadius: attacker.splashRadius,
        color: attacker.color,
        speed: 250
      });
    } else {
      // 近战攻击
      this._applyHit(attacker.side, target, attacker.atk, attacker.splashRadius, attacker.color, enemyPool);
      this.effects.push({
        type: 'slash',
        x: target.x,
        y: target.y,
        radius: 12,
        color: attacker.accent,
        life: 0.18,
        maxLife: 0.18
      });
    }
  }

  _applyHit(attackerSide, target, rawDmg, splashRadius, color, targetPool) {
    const isAllyHit = target.side === 'ally';
    let dmg = rawDmg;
    if (isAllyHit && this.dodgeInvulnTimer > 0) return;
    if (isAllyHit && this.shieldBuffTimer > 0) dmg = Math.max(1, Math.round(dmg * 0.58));

    if (splashRadius > 0) {
      this.effects.push({
        type: 'ring',
        x: target.x,
        y: target.y,
        radius: splashRadius,
        color,
        life: 0.25,
        maxLife: 0.25
      });
      for (let i = 0; i < targetPool.length; i++) {
        const u = targetPool[i];
        if (u.hp <= 0) continue;
        if (Math.hypot(u.x - target.x, u.y - target.y) <= splashRadius + u.radius) {
          this._damageUnit(u, dmg, color);
        }
      }
    } else {
      this._damageUnit(target, dmg, color);
    }
  }

  _damageUnit(unit, dmg, color) {
    if (!unit || unit.hp <= 0) return;
    unit.hp -= dmg;
    unit.hitFlash = 1.0;
    if (unit.side === 'enemy') {
      this.totalDamageDealt += dmg;
    }
    if (this.damageTexts.length < 36) {
      this.damageTexts.push({
        x: unit.x + (this.rng() - 0.5) * 10,
        y: unit.y - unit.radius - 4,
        text: `-${dmg}`,
        color: unit.side === 'enemy' ? (color || '#fbd38d') : '#fc8181',
        life: 0.55
      });
    }
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (p.targetRef && p.targetRef.hp > 0) {
        p.tx = p.targetRef.x;
        p.ty = p.targetRef.y;
      }
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= p.speed * dt + 6) {
        const pool = p.side === 'ally' ? this.enemyUnits : this.allyUnits;
        const hitTarget = (p.targetRef && p.targetRef.hp > 0) ? p.targetRef : this._findNearest(p, pool);
        if (hitTarget) {
          this._applyHit(p.side, hitTarget, p.atk, p.splashRadius, p.color, pool);
        }
        this.projectiles.splice(i, 1);
      } else {
        p.x += (dx / dist) * p.speed * dt;
        p.y += (dy / dist) * p.speed * dt;
      }
    }
  }

  _cleanupDead() {
    for (let i = this.allyUnits.length - 1; i >= 0; i--) {
      if (this.allyUnits[i].hp <= 0) this.allyUnits.splice(i, 1);
    }
    for (let i = this.enemyUnits.length - 1; i >= 0; i--) {
      if (this.enemyUnits[i].hp <= 0) {
        this.enemiesKilled += 1;
        this.energy = Math.min(100, this.energy + 4);
        this.enemyUnits.splice(i, 1);
      }
    }
  }

  _updateEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      this.effects[i].life -= dt;
      if (this.effects[i].life <= 0) this.effects.splice(i, 1);
    }
    for (let i = this.damageTexts.length - 1; i >= 0; i--) {
      const d = this.damageTexts[i];
      d.y -= 26 * dt;
      d.life -= dt;
      if (d.life <= 0) this.damageTexts.splice(i, 1);
    }
    for (let i = this.dusts.length - 1; i >= 0; i--) {
      const du = this.dusts[i];
      du.r += 7 * dt;
      du.y -= 6 * dt;
      du.life -= dt;
      if (du.life <= 0) this.dusts.splice(i, 1);
    }
  }

  /**
   * 计算每日天劫综合得分
   */
  computeDailyScore(isVictory) {
    const winBonus = isVictory ? 15000 : 0;
    const speedBonus = isVictory ? Math.max(0, Math.round((MAX_BATTLE_TIME - this.battleTime) * 420)) : 0;
    const damageScore = Math.round(this.totalDamageDealt * 4.5);
    const survivorBonus = this.allyUnits.length * 320;
    const cupBonus = this.maxCupHit * 280;
    return winBonus + speedBonus + damageScore + survivorBonus + cupBonus;
  }
}

module.exports = {
  AutoBattleEngine,
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_TOP,
  ARENA_BOTTOM,
  MAX_BATTLE_TIME
};
