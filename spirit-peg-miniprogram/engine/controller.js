/**
 * 单局游戏状态机主控制器（纯 JS，零 wx 依赖）
 * 节奏核心：布阵 -> 同步推进交战+实时落珠增援 -> 战间顿悟(支持全拿) -> 胜负结算(支持惜败复活翻盘)
 */

const { PegBoardPhysics, FIXED_DT, BOARD_W, BOARD_H } = require('./physics');
const { AutoBattleEngine, MAX_BATTLE_TIME } = require('./battle');
const { GameRenderer, computeLayout } = require('./renderer');
const { createPRNG, hashString } = require('./prng');
const { getLevelById, getBoardTemplate, ROGUE_PERKS } = require('../data/levels');
const { getDailyChallenge } = require('../data/daily');
const { SPECIAL_PINS } = require('../data/pins');
const { PLAYER_UNITS } = require('../data/units');
const { CAPTAINS } = require('../data/captains');
const audioService = require('../services/audio');

class GameController {
  constructor(config) {
    this.mode = config.mode || 'campaign';
    this.profile = config.profile;
    this.challengeInfo = config.challengeInfo || null;
    this.onStateChange = config.onStateChange || (() => {});
    this.onFinish = config.onFinish || (() => {});

    this.speedMultiplier = 1;
    this.accumulator = 0;
    this.uiSyncTimer = 0;
    this.renderer = new GameRenderer();

    this.phase = 'PREPARE'; // PREPARE | DROPPING | FIGHTING | PERK_SELECT | VICTORY | DEFEAT
    this.currentRound = 0;
    this.totalRounds = 1;
    this.perkChoices = [];
    this.extraBallsNextRound = [];
    this.adPinUsed = false;
    this.adPerkAllUsed = false;
    this.adReviveUsed = false;

    if (this.mode === 'campaign') {
      const lv = getLevelById(config.stageId || 1);
      const board = getBoardTemplate(lv.boardId);
      this.stageData = {
        id: lv.id,
        title: `第${lv.id}关 · ${lv.name}`,
        seed: hashString(`campaign-stage-${lv.id}`),
        cups: board.cups.slice(),
        boardName: board.name,
        balls: lv.balls.slice(),
        waves: lv.waves,
        hazard: lv.hazard,
        enemyScale: lv.enemyScale,
        rewardStones: lv.rewardStones,
        rewardShards: lv.rewardShards,
        availableCaptains: [this.profile.selectedCaptain || 'xuanyue'],
        initialHandPins: this.profile.equippedPins.slice()
      };
      this.totalRounds = lv.waves.length;
    } else {
      const daily = getDailyChallenge(config.dateKey);
      this.dailyData = daily;
      this.stageData = {
        id: daily.dayNumber,
        dateKey: daily.dateKey,
        title: daily.title,
        seed: daily.seed,
        cups: daily.cups.slice(),
        boardName: daily.boardName,
        balls: daily.balls.slice(),
        waves: daily.waves,
        hazard: daily.hazard,
        enemyScale: daily.enemyScale,
        twist: daily.twist,
        availableCaptains: daily.captainIds.slice(),
        initialHandPins: daily.pins.slice()
      };
      this.totalRounds = 1;
    }

    this.selectedCaptainId = this.stageData.availableCaptains[0];
    this.handPins = this.stageData.initialHandPins.map((pinId, idx) => ({
      slotId: idx,
      pinId,
      placedPegIndex: null
    }));
    this.selectedHandSlotIndex = 0;

    const isFairDaily = this.mode !== 'campaign';
    const unitLevels = isFairDaily ? {} : (this.profile.unitLevels || {});
    const pinLevels = isFairDaily ? {} : (this.profile.pinLevels || {});
    const captainStar = isFairDaily ? 1 : ((this.profile.captainStars && this.profile.captainStars[this.selectedCaptainId]) || 1);

    this.physics = new PegBoardPhysics({
      seed: this.stageData.seed,
      cups: this.stageData.cups,
      hazard: this.stageData.hazard,
      pinLevels,
      onBallEnterCup: (ball, cupIdx, mult) => {
        audioService.playSfx(mult >= 4 ? 'cup_jackpot' : 'cup_normal');
        this.battle.summonFromBall(ball, mult);
      },
      onEvent: (ev) => {
        if (ev.type === 'peg_hit') {
          audioService.playSfx('peg_hit', { row: ev.row });
        } else if (ev.type === 'special_hit') {
          audioService.playSfx('special_hit');
        } else if (ev.type === 'drop_complete' && this.phase === 'DROPPING') {
          this.phase = 'FIGHTING';
          this._emitUI();
        }
      }
    });

    this.battle = new AutoBattleEngine({
      seed: this.stageData.seed,
      unitLevels,
      captainId: this.selectedCaptainId,
      captainStar
    });

    // 布阵期同时展示我方先锋与敌方阵容（含大 Boss）
    this.battle.spawnEnemyWave(this.stageData.waves[0], this.stageData.enemyScale);
    this._emitUI();
  }

  selectHandSlot(slotIndex) {
    if (this.phase !== 'PREPARE') return;
    if (slotIndex < 0 || slotIndex >= this.handPins.length) return;
    this.selectedHandSlotIndex = this.selectedHandSlotIndex === slotIndex ? -1 : slotIndex;
    this._emitUI();
  }

  selectCaptain(captainId) {
    if (this.phase !== 'PREPARE') return;
    if (this.stageData.availableCaptains.indexOf(captainId) === -1) return;
    this.selectedCaptainId = captainId;
    const star = this.mode === 'campaign'
      ? ((this.profile.captainStars && this.profile.captainStars[captainId]) || 1)
      : 1;
    this.battle.setCaptain(captainId, star);
    this._emitUI();
  }

  toggleSpeed() {
    this.speedMultiplier = this.speedMultiplier === 1 ? 2 : 1;
    this._emitUI();
    return this.speedMultiplier;
  }

  /**
   * 激励视频 1：战前增援 +1 枚聚灵阵
   */
  grantAdBonusPin(pinId = 'split') {
    if (this.mode !== 'campaign' || this.phase !== 'PREPARE' || this.adPinUsed) {
      return false;
    }
    if (!SPECIAL_PINS[pinId]) return false;
    this.adPinUsed = true;
    const newIndex = this.handPins.length;
    this.handPins.push({
      slotId: newIndex,
      pinId,
      placedPegIndex: null
    });
    this.selectedHandSlotIndex = newIndex;
    this._emitUI();
    return true;
  }

  /**
   * 激励视频 2：战间顿悟「三道机缘全拿」
   */
  chooseAllPerks() {
    if (this.mode !== 'campaign' || this.phase !== 'PERK_SELECT' || this.adPerkAllUsed) {
      return false;
    }
    this.adPerkAllUsed = true;
    this.perkChoices.forEach((perk) => this._applySinglePerkEffect(perk));
    this._advanceToNextRound();
    return true;
  }

  /**
   * 激励视频 3：主线惜败原地复活翻盘（震伤敌军 + 空投 3 颗精英灵珠续战）
   */
  reviveFromAd() {
    if (this.mode !== 'campaign' || this.phase !== 'DEFEAT' || this.adReviveUsed) {
      return false;
    }
    this.adReviveUsed = true;
    this.phase = 'DROPPING';
    this.battle.reviveFromDefeat();
    this.physics.enqueueBalls(['elixir', 'golem', 'thunder']);
    audioService.playSfx('skill');
    this._emitUI();
    return true;
  }

  triggerCaptainSkill() {
    if (this.phase !== 'DROPPING' && this.phase !== 'FIGHTING') return false;
    const ok = this.battle.triggerCaptainSkill();
    if (ok) {
      audioService.playSfx('skill');
      this._emitUI();
    }
    return ok;
  }

  /**
   * 供脚本或逻辑直接按 pegIndex 放置/移除符箓
   */
  togglePinAtPegIndex(pegIndex) {
    if (this.phase !== 'PREPARE') return false;
    const peg = this.physics.pegs[pegIndex];
    if (!peg || peg.locked || peg.destroyed) return false;

    if (peg.specialPinId) {
      this.physics.removeSpecialPin(peg.index);
      audioService.playSfx('place');
      const ownerSlot = this.handPins.find((s) => s.placedPegIndex === peg.index);
      if (ownerSlot) {
        ownerSlot.placedPegIndex = null;
        this.selectedHandSlotIndex = this.handPins.indexOf(ownerSlot);
      }
      this._emitUI();
      return true;
    }

    let slotIdx = this.selectedHandSlotIndex;
    if (slotIdx < 0 || slotIdx >= this.handPins.length || this.handPins[slotIdx].placedPegIndex !== null) {
      slotIdx = this.handPins.findIndex((s) => s.placedPegIndex === null);
    }
    if (slotIdx === -1) return false;

    const slot = this.handPins[slotIdx];
    if (this.physics.placeSpecialPin(peg.index, slot.pinId)) {
      audioService.playSfx('place');
      slot.placedPegIndex = peg.index;
      this.selectedHandSlotIndex = this.handPins.findIndex((s) => s.placedPegIndex === null);
      this._emitUI();
      return true;
    }
    return false;
  }

  /**
   * 同步画布点击事件：通过 computeLayout 精准映射到宽屏双栏或竖屏双区
   */
  handleCanvasTap(px, py, canvasWidth, canvasHeight) {
    if (!canvasWidth || !canvasHeight) return;
    const layout = computeLayout(canvasWidth, canvasHeight);

    // 战斗中点击演武场区域 -> 触发 Boss 技能闪避
    if (this.phase === 'DROPPING' || this.phase === 'FIGHTING') {
      const ar = layout.arenaRect;
      if (px >= ar.x && px <= ar.x + ar.w && py >= ar.y && py <= ar.y + ar.h) {
        const ax = (px - ar.x) / ar.scale;
        const ay = (py - ar.y) / ar.scale;
        if (this.battle.tryDodgeBossWarning(ax, ay)) {
          audioService.playSfx('special_hit');
          this._emitUI();
        }
      }
      return;
    }

    // 布阵期点击聚灵盘区域 -> 放置/收回符箓
    if (this.phase === 'PREPARE') {
      const br = layout.boardRect;
      if (px >= br.x && px <= br.x + br.w && py >= br.y && py <= br.y + br.h) {
        const bx = ((px - br.x) / br.w) * BOARD_W;
        const by = ((py - br.y) / br.h) * BOARD_H;
        const peg = this.physics.findPegAt(bx, by, 22);
        if (peg && !peg.locked) {
          this.togglePinAtPegIndex(peg.index);
        }
      }
    }
  }

  /**
   * 点击「开启聚灵」：双方先锋立刻开战推进，同时钉板开始连续落珠增援！
   */
  startDrop() {
    if (this.phase !== 'PREPARE') return false;
    this.phase = 'DROPPING';
    const roundBalls = this.stageData.balls.concat(this.extraBallsNextRound);
    this.extraBallsNextRound = [];
    const roundSeed = this.stageData.seed + this.currentRound * 997;
    this.physics.startDrop(roundBalls, roundSeed);
    audioService.playSfx('charge');
    this._emitUI();
    return true;
  }

  _applySinglePerkEffect(perk) {
    if (!perk || !perk.effect) return;
    if (perk.effect.edgeCupMul) {
      this.physics.applyEdgeCupBoost(perk.effect.edgeCupMul);
    }
    if (perk.effect.extraBalls) {
      this.extraBallsNextRound = this.extraBallsNextRound.concat(perk.effect.extraBalls);
    }
    if (perk.effect.extraPin) {
      this.handPins.push({
        slotId: this.handPins.length,
        pinId: perk.effect.extraPin,
        placedPegIndex: null
      });
    }
    this.battle.applyPerk(perk.effect);
  }

  choosePerk(perkId) {
    if (this.phase !== 'PERK_SELECT') return;
    const perk = this.perkChoices.find((p) => p.id === perkId) || this.perkChoices[0];
    this._applySinglePerkEffect(perk);
    this._advanceToNextRound();
  }

  _advanceToNextRound() {
    this.currentRound += 1;
    this.perkChoices = [];
    this.physics.prepareRound(this.stageData.seed + this.currentRound * 997);
    this.handPins.forEach((slot) => {
      if (slot.placedPegIndex !== null) {
        const peg = this.physics.pegs[slot.placedPegIndex];
        if (!peg || peg.specialPinId !== slot.pinId) {
          slot.placedPegIndex = null;
        }
      }
    });
    this.selectedHandSlotIndex = this.handPins.findIndex((s) => s.placedPegIndex === null);
    this.battle.prepareNextWave();
    this.battle.spawnEnemyWave(this.stageData.waves[this.currentRound], this.stageData.enemyScale);
    this.phase = 'PREPARE';
    this._emitUI();
  }

  update(realDt) {
    const clamped = Math.min(realDt, 0.05) * this.speedMultiplier;
    this.accumulator += clamped;

    while (this.accumulator >= FIXED_DT) {
      this._fixedStep(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }

    if (this.phase === 'DROPPING' || this.phase === 'FIGHTING') {
      this.uiSyncTimer += realDt;
      if (this.uiSyncTimer >= 0.12) {
        this.uiSyncTimer = 0;
        this._emitUI();
      }
    }
  }

  _fixedStep(dt) {
    this.physics.step(dt);

    // 关键机制升级：DROPPING 和 FIGHTING 都是实时交战态，边推进打斗边落珠实时增援！
    if (this.phase === 'DROPPING' || this.phase === 'FIGHTING') {
      const res = this.battle.step(dt, true);
      if (res.status === 'wave_cleared') {
        if (this.currentRound + 1 < this.totalRounds) {
          this.phase = 'PERK_SELECT';
          this.perkChoices = this._rollPerks(3);
          this._emitUI();
        } else {
          this._finishGame(true);
        }
      } else if (res.status === 'defeat' || res.status === 'timeout') {
        this._finishGame(false);
      }
      return;
    }

    this.battle.step(dt, false);
  }

  _rollPerks(count) {
    const rng = createPRNG(this.stageData.seed + (this.currentRound + 1) * 313);
    const pool = ROGUE_PERKS.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    return pool.slice(0, count);
  }

  _finishGame(victory) {
    if (this.phase === 'VICTORY' || this.phase === 'DEFEAT') return;
    this.phase = victory ? 'VICTORY' : 'DEFEAT';
    audioService.playSfx(victory ? 'victory' : 'defeat');

    const hpPct = this.battle.baseHp / this.battle.baseMaxHp;
    const stars = victory ? (hpPct >= 0.85 ? 3 : hpPct >= 0.45 ? 2 : 1) : 0;
    const dailyScore = this.battle.computeDailyScore(victory);

    const summary = {
      victory,
      mode: this.mode,
      stageId: this.stageData.id,
      dateKey: this.stageData.dateKey || '',
      title: this.stageData.title,
      stars,
      score: dailyScore,
      totalDamage: Math.round(this.battle.totalDamageDealt),
      enemiesKilled: this.battle.enemiesKilled,
      summonedTotal: this.battle.summonedTotal,
      maxCupHit: this.battle.maxCupHit,
      captainId: this.selectedCaptainId,
      placements: this.physics.getSpecialPlacements(),
      rewardStones: victory ? (this.stageData.rewardStones || 0) : 0,
      rewardShards: victory ? (this.stageData.rewardShards || 0) : 0,
      canRevive: !victory && this.mode === 'campaign' && !this.adReviveUsed,
      friendScore: this.challengeInfo ? this.challengeInfo.friendScore : 0
    };

    this._emitUI();
    this.onFinish(summary);
  }

  render(ctx, canvasWidth, canvasHeight) {
    const roundBalls = this.stageData.balls.concat(this.extraBallsNextRound);
    this.renderer.render(ctx, canvasWidth, canvasHeight, {
      physics: this.physics,
      battle: this.battle,
      phase: this.phase,
      selectedHandSlotIndex: this.selectedHandSlotIndex,
      timeLeft: Math.max(0, Math.ceil(MAX_BATTLE_TIME - this.battle.battleTime)),
      roundBallTotal: roundBalls.length
    });
  }

  getUISnapshot() {
    const capCfg = CAPTAINS[this.selectedCaptainId] || CAPTAINS.xuanyue;
    const roundBalls = this.stageData.balls.concat(this.extraBallsNextRound);
    const ballSummary = roundBalls.map((id) => {
      const u = PLAYER_UNITS[id] || PLAYER_UNITS.sword;
      return { id, shortName: u.shortName, color: u.ballColor };
    });

    return {
      phase: this.phase,
      mode: this.mode,
      title: this.stageData.title,
      boardName: this.stageData.boardName,
      roundText: `${this.currentRound + 1}/${this.totalRounds}`,
      speedMultiplier: this.speedMultiplier,
      energy: Math.floor(this.battle.energy),
      skillReady: this.battle.energy >= 100,
      captainName: capCfg.name,
      captainActiveName: capCfg.activeName,
      selectedCaptainId: this.selectedCaptainId,
      availableCaptains: this.stageData.availableCaptains.map((id) => {
        const c = CAPTAINS[id];
        return {
          id: c.id,
          name: c.name,
          avatarText: c.avatarText,
          color: c.color,
          passiveDesc: c.passiveDesc
        };
      }),
      handPins: this.handPins.map((slot, idx) => {
        const p = SPECIAL_PINS[slot.pinId];
        return {
          slotIndex: idx,
          pinId: slot.pinId,
          name: p.name,
          shortName: p.shortName,
          color: p.color,
          placed: slot.placedPegIndex !== null,
          selected: this.selectedHandSlotIndex === idx
        };
      }),
      placedCount: this.handPins.filter((s) => s.placedPegIndex !== null).length,
      totalPinCount: this.handPins.length,
      allyAliveCount: this.battle.allyUnits.length,
      enemyAliveCount: this.battle.enemyUnits.length,
      ballSummary,
      perkChoices: this.perkChoices,
      timeLeft: Math.max(0, Math.ceil(MAX_BATTLE_TIME - this.battle.battleTime)),
      hasBossWarning: Boolean(this.battle.bossWarning),
      canClaimAdPin: this.mode === 'campaign' && this.phase === 'PREPARE' && !this.adPinUsed,
      canClaimAdAllPerks: this.mode === 'campaign' && this.phase === 'PERK_SELECT' && !this.adPerkAllUsed,
      canRevive: this.mode === 'campaign' && !this.adReviveUsed,
      twist: this.stageData.twist || null,
      challengeInfo: this.challengeInfo
    };
  }

  _emitUI() {
    this.onStateChange(this.getUISnapshot());
  }
}

module.exports = {
  GameController
};
