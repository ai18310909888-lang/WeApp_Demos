/**
 * 单局游戏状态机主控制器（纯 JS，零 wx 依赖）
 * 状态流转：PREPARE -> DROPPING -> FIGHTING -> (PERK_SELECT -> PREPARE) | VICTORY | DEFEAT
 */

const { PegBoardPhysics, FIXED_DT, LOGICAL_WIDTH, LOGICAL_HEIGHT } = require('./physics');
const { AutoBattleEngine, MAX_BATTLE_TIME } = require('./battle');
const { GameRenderer } = require('./renderer');
const { createPRNG, hashString } = require('./prng');
const { getLevelById, getBoardTemplate, ROGUE_PERKS } = require('../data/levels');
const { getDailyChallenge } = require('../data/daily');
const { SPECIAL_PINS } = require('../data/pins');
const { PLAYER_UNITS } = require('../data/units');
const { CAPTAINS } = require('../data/captains');
const audioService = require('../services/audio');

class GameController {
  /**
   * @param {object} config
   * @param {'campaign'|'daily'|'practice'|'challenge'} config.mode
   * @param {number} [config.stageId]
   * @param {string} [config.dateKey]
   * @param {object} config.profile - 来自 storage.getProfile()
   * @param {object} [config.challengeInfo] - 来自好友分享挑战
   * @param {function} [config.onStateChange] - 通知 UI 层更新 HUD
   * @param {function} [config.onFinish] - 通知 UI 层弹出结算
   */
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

    // 准备关卡数据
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
    this.selectedHandSlotIndex = 0; // 默认选中第一枚待放符箓，点盘即放

    // 每日天劫采用公平统一等级（Lv.1），主线采用玩家局外养成等级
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
        audioService.playSfx(mult >= 10 ? 'cup_jackpot' : 'cup_normal');
        this.battle.summonFromBall(ball, mult);
      },
      onEvent: (ev) => {
        if (ev.type === 'peg_hit') {
          audioService.playSfx('peg_hit', { row: ev.row });
        } else if (ev.type === 'special_hit') {
          audioService.playSfx('special_hit');
        } else if (ev.type === 'drop_complete' && this.phase === 'DROPPING') {
          this.phase = 'FIGHTING';
          this.battle.beginCharge();
          audioService.playSfx('charge');
          this._emitUI(true);
        }
      }
    });

    this.battle = new AutoBattleEngine({
      seed: this.stageData.seed,
      unitLevels,
      captainId: this.selectedCaptainId,
      captainStar
    });

    // 生成第一波妖军供布阵阶段预览
    this.battle.spawnEnemyWave(this.stageData.waves[0], this.stageData.enemyScale);
    this._emitUI(true);
  }

  /**
   * 选中底部手牌中的某枚符箓
   */
  selectHandSlot(slotIndex) {
    if (this.phase !== 'PREPARE') return;
    if (slotIndex < 0 || slotIndex >= this.handPins.length) return;
    this.selectedHandSlotIndex = this.selectedHandSlotIndex === slotIndex ? -1 : slotIndex;
    this._emitUI(true);
  }

  /**
   * 选择护法长老（每日天劫 3 选 1）
   */
  selectCaptain(captainId) {
    if (this.phase !== 'PREPARE') return;
    if (this.stageData.availableCaptains.indexOf(captainId) === -1) return;
    this.selectedCaptainId = captainId;
    const star = this.mode === 'campaign'
      ? ((this.profile.captainStars && this.profile.captainStars[captainId]) || 1)
      : 1;
    this.battle.setCaptain(captainId, star);
    this._emitUI(true);
  }

  /**
   * 切换 1× / 2× 倍速
   */
  toggleSpeed() {
    this.speedMultiplier = this.speedMultiplier === 1 ? 2 : 1;
    this._emitUI(true);
    return this.speedMultiplier;
  }

  /**
   * 激励视频奖励：主线布阵阶段额外获赠 1 枚强力符箓（每局限 1 次，每日天劫公平模式禁用）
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
    this._emitUI(true);
    return true;
  }

  /**
   * 释放护法本命神通
   */
  triggerCaptainSkill() {
    if (this.phase !== 'DROPPING' && this.phase !== 'FIGHTING') return false;
    const ok = this.battle.triggerCaptainSkill();
    if (ok) {
      audioService.playSfx('skill');
      this._emitUI(true);
    }
    return ok;
  }

  /**
   * 同步画布点击事件（传入像素坐标与画布尺寸）
   */
  handleCanvasTap(px, py, canvasWidth, canvasHeight) {
    if (!canvasWidth || !canvasHeight) return;
    const lx = (px / canvasWidth) * LOGICAL_WIDTH;
    const ly = (py / canvasHeight) * LOGICAL_HEIGHT;

    // 战斗中点击上方战场预警圈 -> 御风闪避
    if (this.phase === 'DROPPING' || this.phase === 'FIGHTING') {
      if (this.battle.tryDodgeBossWarning(lx, ly)) {
        audioService.playSfx('special_hit');
        this._emitUI(true);
      }
      return;
    }

    // 布阵阶段点击下方钉板 -> 放置/收回/替换特殊符箓
    if (this.phase === 'PREPARE') {
      const peg = this.physics.findPegAt(lx, ly, 24);
      if (!peg || peg.locked) return;

      if (peg.specialPinId) {
        this.physics.removeSpecialPin(peg.index);
        audioService.playSfx('place');
        const ownerSlot = this.handPins.find((s) => s.placedPegIndex === peg.index);
        if (ownerSlot) {
          ownerSlot.placedPegIndex = null;
          this.selectedHandSlotIndex = this.handPins.indexOf(ownerSlot);
        }
        this._emitUI(true);
        return;
      }

      let slotIdx = this.selectedHandSlotIndex;
      if (slotIdx < 0 || slotIdx >= this.handPins.length || this.handPins[slotIdx].placedPegIndex !== null) {
        slotIdx = this.handPins.findIndex((s) => s.placedPegIndex === null);
      }
      if (slotIdx === -1) return;

      const slot = this.handPins[slotIdx];
      if (this.physics.placeSpecialPin(peg.index, slot.pinId)) {
        audioService.playSfx('place');
        slot.placedPegIndex = peg.index;
        const nextUnplaced = this.handPins.findIndex((s) => s.placedPegIndex === null);
        this.selectedHandSlotIndex = nextUnplaced;
        this._emitUI(true);
      }
    }
  }

  /**
   * 玩家点击「开启聚灵（DROP）」开始本轮落球与战斗
   */
  startDrop() {
    if (this.phase !== 'PREPARE') return false;
    this.phase = 'DROPPING';
    const roundBalls = this.stageData.balls.concat(this.extraBallsNextRound);
    this.extraBallsNextRound = [];
    const roundSeed = this.stageData.seed + this.currentRound * 997;
    this.physics.startDrop(roundBalls, roundSeed);
    this._emitUI(true);
    return true;
  }

  /**
   * 多轮主线中，玩家选择顿悟三选一强化
   */
  choosePerk(perkId) {
    if (this.phase !== 'PERK_SELECT') return;
    const perk = this.perkChoices.find((p) => p.id === perkId) || this.perkChoices[0];
    if (perk && perk.effect) {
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

    // 进入下一波布阵
    this.currentRound += 1;
    this.perkChoices = [];
    this.physics.prepareRound(this.stageData.seed + this.currentRound * 997);
    // 重新把上一轮放置的符箓同步回盘面（已被引雷炸掉的引雷符允许玩家重新布阵）
    this.handPins.forEach((slot) => {
      if (slot.placedPegIndex !== null) {
        const peg = this.physics.pegs[slot.placedPegIndex];
        if (!peg || peg.specialPinId !== slot.pinId) {
          slot.placedPegIndex = null;
        }
      }
    });
    this.selectedHandSlotIndex = this.handPins.findIndex((s) => s.placedPegIndex === null);
    this.battle.spawnEnemyWave(this.stageData.waves[this.currentRound], this.stageData.enemyScale);
    this.phase = 'PREPARE';
    this._emitUI(true);
  }

  /**
   * 固定步长帧更新（供 requestAnimationFrame 或 Node 仿真调用）
   */
  update(realDt) {
    const clamped = Math.min(realDt, 0.05) * this.speedMultiplier;
    this.accumulator += clamped;

    while (this.accumulator >= FIXED_DT) {
      this._fixedStep(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }

    this.uiSyncTimer += realDt;
    if (this.uiSyncTimer >= 0.12) {
      this.uiSyncTimer = 0;
      this._emitUI(false);
    }
  }

  _fixedStep(dt) {
    this.physics.step(dt);

    if (this.phase === 'DROPPING') {
      // 落球聚兵期：我方修士丝滑入场列阵，敌方在右侧蓄势待命，不提前偷家
      this.battle.stepRally(dt);
      return;
    }

    if (this.phase === 'FIGHTING') {
      const res = this.battle.step(dt, true);
      if (res.status === 'wave_cleared') {
        if (this.currentRound + 1 < this.totalRounds) {
          this.phase = 'PERK_SELECT';
          this.perkChoices = this._rollPerks(3);
          this._emitUI(true);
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
    const stars = victory ? (hpPct >= 0.9 ? 3 : hpPct >= 0.5 ? 2 : 1) : 0;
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
      friendScore: this.challengeInfo ? this.challengeInfo.friendScore : 0
    };

    this._emitUI(true);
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
      ballSummary,
      perkChoices: this.perkChoices,
      timeLeft: Math.max(0, Math.ceil(MAX_BATTLE_TIME - this.battle.battleTime)),
      hasBossWarning: Boolean(this.battle.bossWarning),
      canClaimAdPin: this.mode === 'campaign' && this.phase === 'PREPARE' && !this.adPinUsed,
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
