/**
 * 单局游戏状态机主控制器（五行起卦 · 三印连携 横版实时引擎，零 wx 依赖）
 * 支持 4 大玩法模式：
 * - campaign（主线 15 关：剧情对话、限时斩首、高星护法试炼、严格线性难度阶梯）
 * - tower（无尽镇妖塔：无限肉鸽爬塔，逐层线性加难 + 每层顿悟）
 * - puzzle（残局破阵：5 关策略解谜 + 看视频解锁天机秘籍）
 * - daily / practice / challenge（每日天劫确定性排位）
 */

const { BaguaDivinationEngine, FIXED_DT } = require('./physics');
const { AutoBattleEngine, MAX_BATTLE_TIME } = require('./battle');
const { GameRenderer, computeLayout } = require('./renderer');
const { createPRNG, hashString } = require('./prng');
const { getLevelById, getBoardTemplate, ROGUE_PERKS } = require('../data/levels');
const { getTowerFloorConfig, getPuzzleById } = require('../data/modes');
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

    this.phase = 'PREPARE';
    this.currentRound = 0;
    this.totalRounds = 1;
    this.towerFloor = 1;
    this.towerFloorsCleared = 0;
    this.perkChoices = [];
    this.extraPoolUnitsNextRound = [];

    // 单局激励视频状态
    this.adTripleUsed = false;
    this.adBuffUsed = false;
    this.adPerkAllUsed = false;
    this.adReviveUsed = false;
    this.adHintUsed = false;
    this.guaranteedTripleCharges = 0;

    this.storyBanner = null;
    this.missionTag = '';

    if (this.mode === 'campaign') {
      const lv = getLevelById(config.stageId || 1);
      const board = getBoardTemplate(lv.boardId);
      const capId = lv.trialCaptain ? lv.trialCaptain.id : (this.profile.selectedCaptain || 'xuanyue');
      this.stageData = {
        id: lv.id,
        title: `第${lv.id}关 · ${lv.name}`,
        missionTag: lv.missionTag || '守阵突围',
        story: lv.story || null,
        seed: hashString(`campaign-stage-${lv.id}`),
        boardName: board.name,
        pool: lv.balls.slice(),
        waves: lv.waves,
        hazard: lv.hazard,
        enemyScale: lv.enemyScale,
        timeLimit: lv.timeLimit || MAX_BATTLE_TIME,
        trialCaptain: lv.trialCaptain || null,
        rewardStones: lv.rewardStones,
        rewardShards: lv.rewardShards,
        availableCaptains: [capId],
        initialHandPins: this.profile.equippedPins.slice()
      };
      this.totalRounds = lv.waves.length;
    } else if (this.mode === 'tower') {
      this.towerFloor = 1;
      const tf = getTowerFloorConfig(1);
      this.stageData = {
        id: 1,
        title: tf.title,
        missionTag: '无尽爬塔',
        story: tf.story,
        seed: tf.seed,
        boardName: tf.boardName,
        pool: tf.balls.slice(),
        waves: [tf.wave],
        hazard: tf.hazard,
        enemyScale: tf.enemyScale,
        timeLimit: MAX_BATTLE_TIME,
        availableCaptains: [this.profile.selectedCaptain || 'xuanyue'],
        initialHandPins: this.profile.equippedPins.slice()
      };
      this.totalRounds = 999;
    } else if (this.mode === 'puzzle') {
      const pz = getPuzzleById(config.puzzleId || config.stageId || 1);
      const board = getBoardTemplate(pz.boardId);
      this.puzzleData = pz;
      this.stageData = {
        id: pz.id,
        title: pz.name,
        missionTag: `残局 ${pz.difficulty}`,
        story: pz.story || null,
        seed: hashString(`puzzle-stage-${pz.id}`),
        boardName: board.name,
        pool: pz.balls.slice(),
        waves: pz.waves,
        hazard: pz.hazard,
        enemyScale: pz.enemyScale,
        timeLimit: pz.timeLimit || MAX_BATTLE_TIME,
        rewardStones: pz.rewardStones,
        rewardShards: pz.rewardShards,
        availableCaptains: ['xuanjizi'],
        initialHandPins: pz.pins.slice()
      };
      this.totalRounds = pz.waves.length;
    } else {
      const daily = getDailyChallenge(config.dateKey);
      this.dailyData = daily;
      this.stageData = {
        id: daily.dayNumber,
        dateKey: daily.dateKey,
        title: daily.title,
        missionTag: '每日天劫',
        story: null,
        seed: daily.seed,
        boardName: daily.boardName,
        pool: daily.balls.slice(),
        waves: daily.waves,
        hazard: daily.hazard,
        enemyScale: daily.enemyScale,
        timeLimit: MAX_BATTLE_TIME,
        rewardStones: 0,
        rewardShards: 0,
        availableCaptains: (daily.captainIds || ['xuanyue']).slice(),
        initialHandPins: (daily.pins || ['bomb', 'spring', 'split']).slice(),
        twist: daily.twist
      };
      this.totalRounds = daily.waves.length;
    }

    this.storyBanner = this.stageData.story || null;
    this.missionTag = this.stageData.missionTag || '';
    this.selectedCaptainId = this.stageData.availableCaptains[0];

    // 仙门令符手牌（每波刷新可用状态；点击激活，下一次起卦消耗生效）
    this.handPins = this.stageData.initialHandPins.map((pinId, idx) => ({
      slotId: idx,
      pinId,
      active: false,
      used: false
    }));

    const useProgression = this.mode === 'campaign' || this.mode === 'tower';
    const unitLevels = useProgression ? this.profile.unitLevels : { sword: 2, archer: 2, golem: 2, thunder: 2, elixir: 2 };
    const pinLevels = useProgression ? this.profile.pinLevels : { bomb: 2, spring: 2, split: 2, power: 2, shield: 2 };

    let captainStar = 1;
    if (this.stageData.trialCaptain) {
      captainStar = this.stageData.trialCaptain.star || 3;
    } else if (useProgression) {
      captainStar = (this.profile.captainStars && this.profile.captainStars[this.selectedCaptainId]) || 1;
    }

    this.divination = new BaguaDivinationEngine({
      seed: this.stageData.seed,
      pool: this.stageData.pool,
      hazard: this.stageData.hazard,
      pinLevels,
      onDivinationSettle: (result) => {
        audioService.playSfx(result.comboType === 'triple' ? 'cup_jackpot' : (result.comboType === 'pair' ? 'special_hit' : 'cup_normal'));
        this.battle.summonFromDivination(result);
        this._emitUI();
      },
      onEvent: (ev) => {
        if (ev.type === 'lock_toggle') {
          audioService.playSfx('place');
        } else if (ev.type === 'cast_start') {
          audioService.playSfx('charge');
        }
      }
    });
    // 兼容属性别名
    this.physics = this.divination;

    this.battle = new AutoBattleEngine({
      seed: this.stageData.seed,
      unitLevels,
      captainId: this.selectedCaptainId,
      captainStar,
      timeLimit: this.stageData.timeLimit
    });

    this.battle.spawnEnemyWave(this.stageData.waves[0], this.stageData.enemyScale);
    this._emitUI();
  }

  dismissStory() {
    if (!this.storyBanner) return;
    this.storyBanner = null;
    this._emitUI();
  }

  selectCaptain(captainId) {
    if (this.phase !== 'PREPARE') return;
    if (this.stageData.availableCaptains.indexOf(captainId) === -1) return;
    this.selectedCaptainId = captainId;
    const star = (this.mode === 'campaign' || this.mode === 'tower')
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
   * 锁定/解锁指定位置的仙印（专博天命三连）
   */
  toggleSlotLock(slotIndex) {
    if (this.phase !== 'PREPARE' && this.phase !== 'FIGHTING') return false;
    const ok = this.divination.toggleLock(slotIndex);
    if (ok) this._emitUI();
    return ok;
  }

  /**
   * 点击底部仙门令符激活/取消（加持下一次起卦）
   */
  toggleHandTalisman(slotIndex) {
    if (this.phase !== 'PREPARE' && this.phase !== 'FIGHTING') return false;
    const slot = this.handPins[slotIndex];
    if (!slot || slot.used) return false;
    slot.active = !slot.active;
    audioService.playSfx('place');
    this._emitUI();
    return true;
  }

  // 兼容旧名称
  selectHandSlot(slotIndex) {
    return this.toggleHandTalisman(slotIndex);
  }

  /**
   * 发起五行起卦召兵（若尚未开战则立刻开战！）
   */
  castDivination(extraOpts = {}) {
    if (this.phase !== 'PREPARE' && this.phase !== 'FIGHTING') return false;
    const useTripleAd = this.guaranteedTripleCharges > 0;
    const isFree = Boolean(extraOpts.free) || useTripleAd;
    if (!isFree && this.divination.charges <= 0) return false;

    this.storyBanner = null;
    if (this.phase === 'PREPARE') {
      this.phase = 'FIGHTING';
    }

    const activePins = [];
    this.handPins.forEach((slot) => {
      if (slot.active && !slot.used) {
        activePins.push(slot.pinId);
        slot.active = false;
        slot.used = true;
      }
    });

    if (useTripleAd) {
      this.guaranteedTripleCharges -= 1;
    }

    const ok = this.divination.castDivination({
      activePins,
      forceTriple: Boolean(extraOpts.forceTriple) || useTripleAd,
      forceUnitId: extraOpts.forceUnitId,
      free: isFree
    });
    if (ok) this._emitUI();
    return ok;
  }

  // 兼容旧开战接口
  startDrop() {
    return this.castDivination();
  }

  /**
   * 激励视频 1：天命必三连（获赠 1 次免费必出三连金冠仙尊的起卦！）
   */
  grantAdGuaranteedTriple() {
    if ((this.mode !== 'campaign' && this.mode !== 'tower') || (this.phase !== 'PREPARE' && this.phase !== 'FIGHTING') || this.adTripleUsed) {
      return false;
    }
    this.adTripleUsed = true;
    this.guaranteedTripleCharges += 1;
    this.divination.addCharges(1);
    audioService.playSfx('skill');
    this._emitUI();
    return true;
  }

  // 兼容旧测试别名
  grantAdBonusPin() {
    return this.grantAdGuaranteedTriple();
  }

  /**
   * 激励视频 2：战前仙宫秘法（全军攻血 +35%）
   */
  grantAdBattleBuff() {
    if ((this.mode !== 'campaign' && this.mode !== 'tower') || (this.phase !== 'PREPARE' && this.phase !== 'FIGHTING') || this.adBuffUsed) {
      return false;
    }
    this.adBuffUsed = true;
    this.battle.applyAdBattleBuff();
    audioService.playSfx('skill');
    this._emitUI();
    return true;
  }

  /**
   * 激励视频 3：残局天机秘籍（赐予 1 次免费天命三连 + 2 卦灵气助破残局）
   */
  grantAdPuzzleHint() {
    if (this.mode !== 'puzzle' || (this.phase !== 'PREPARE' && this.phase !== 'FIGHTING') || this.adHintUsed) {
      return false;
    }
    this.adHintUsed = true;
    this.guaranteedTripleCharges += 1;
    this.divination.addCharges(2);
    this.divination.addLockTokens(2);
    audioService.playSfx('skill');
    this._emitUI();
    return true;
  }

  /**
   * 激励视频 4：顿悟三选一全拿
   */
  chooseAllPerks() {
    if (this.phase !== 'PERK_SELECT' || this.adPerkAllUsed) return false;
    this.adPerkAllUsed = true;
    this.perkChoices.forEach((perk) => this._applySinglePerkEffect(perk));
    this._advanceToNextRound();
    return true;
  }

  /**
   * 激励视频 5：惜败原地复活 + 立刻天降一次「天命三连」金冠天兵援军！
   */
  reviveFromDefeat() {
    if (this.phase !== 'DEFEAT' || this.adReviveUsed) return false;
    if (this.mode !== 'campaign' && this.mode !== 'tower') return false;
    this.adReviveUsed = true;
    this.phase = 'FIGHTING';
    this.battle.reviveFromDefeat();
    this.divination.addCharges(2);
    this.divination.castDivination({ free: true, forceTriple: true, forceUnitId: 'elixir' });
    audioService.playSfx('skill');
    this._emitUI();
    return true;
  }

  reviveFromAd() {
    return this.reviveFromDefeat();
  }

  triggerCaptainSkill() {
    if (this.phase !== 'FIGHTING') return false;
    const ok = this.battle.triggerCaptainSkill();
    if (ok) {
      audioService.playSfx('skill');
      this._emitUI();
    }
    return ok;
  }

  handleCanvasTap(px, py, canvasWidth, canvasHeight) {
    if (!canvasWidth || !canvasHeight) return;
    if (this.storyBanner) {
      this.storyBanner = null;
      this._emitUI();
    }
    const layout = computeLayout(canvasWidth, canvasHeight);
    if (this.phase === 'FIGHTING') {
      const ar = layout.arenaRect;
      if (px >= ar.x && px <= ar.x + ar.w && py >= ar.y && py <= ar.y + ar.h) {
        const ax = ((px - ar.x) / Math.max(1, ar.w)) * 640;
        const groundSpan = (0.42 * ar.h) / 232;
        const originY = 0.53 * ar.h - 72 * groundSpan;
        const ay = ((py - ar.y) - originY) / Math.max(0.01, groundSpan);
        if (this.battle.tryDodgeBossWarning(ax, ay)) {
          audioService.playSfx('special_hit');
          this._emitUI();
        }
      }
    }
  }

  _applySinglePerkEffect(perk) {
    if (!perk || !perk.effect) return;
    if (perk.effect.edgeCupMul) {
      this.divination.applyComboBoost(1.22);
    }
    if (perk.effect.extraBalls) {
      this.extraPoolUnitsNextRound = this.extraPoolUnitsNextRound.concat(perk.effect.extraBalls);
      this.divination.addCharges(1);
    }
    if (perk.effect.extraPin) {
      this.handPins.push({
        slotId: this.handPins.length,
        pinId: perk.effect.extraPin,
        active: false,
        used: false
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
    this.handPins.forEach((slot) => { slot.used = false; slot.active = false; });

    if (this.mode === 'tower') {
      this.towerFloor += 1;
      const tf = getTowerFloorConfig(this.towerFloor);
      this.stageData.id = tf.floor;
      this.stageData.title = tf.title;
      this.stageData.boardName = tf.boardName;
      this.stageData.seed = tf.seed;
      this.stageData.pool = tf.balls.concat(this.extraPoolUnitsNextRound);
      this.stageData.hazard = tf.hazard;
      this.stageData.enemyScale = tf.enemyScale;
      this.storyBanner = tf.story;
      this.adPerkAllUsed = false;

      this.divination.hazard = tf.hazard;
      this.divination.prepareRound(tf.seed, this.stageData.pool);
      this.battle.prepareNextWave();
      this.battle.spawnEnemyWave(tf.wave, tf.enemyScale);
      this.phase = 'PREPARE';
      this._emitUI();
      return;
    }

    const nextPool = this.stageData.pool.concat(this.extraPoolUnitsNextRound);
    this.divination.prepareRound(this.stageData.seed + this.currentRound * 997, nextPool);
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

    if (this.phase === 'FIGHTING') {
      this.uiSyncTimer += realDt;
      if (this.uiSyncTimer >= 0.14) {
        this.uiSyncTimer = 0;
        this._emitUI();
      }
    }
  }

  _fixedStep(dt) {
    const isFighting = this.phase === 'FIGHTING';
    this.divination.step(dt, isFighting);

    if (isFighting) {
      const res = this.battle.step(dt, true);
      if (res.status === 'wave_cleared') {
        if (this.mode === 'tower') {
          this.towerFloorsCleared = this.towerFloor;
          this.phase = 'PERK_SELECT';
          this.perkChoices = this._rollPerks(3);
          audioService.playSfx('victory');
          this._emitUI();
        } else if (this.currentRound + 1 < this.totalRounds) {
          this.phase = 'PERK_SELECT';
          this.perkChoices = this._rollPerks(3);
          this._emitUI();
        } else {
          this._finishGame(true);
        }
      } else if (
        res.status === 'defeat' ||
        res.status === 'timeout' ||
        (this.battle.allyUnits.length === 0 && !this.divination.spinning)
      ) {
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
      puzzleId: this.mode === 'puzzle' ? this.stageData.id : 0,
      floorsCleared: this.mode === 'tower' ? this.towerFloorsCleared : 0,
      currentTowerFloor: this.mode === 'tower' ? this.towerFloor : 0,
      dateKey: this.stageData.dateKey || '',
      title: this.stageData.title,
      stars,
      score: dailyScore,
      totalDamage: Math.round(this.battle.totalDamageDealt),
      enemiesKilled: this.battle.enemiesKilled,
      summonedTotal: this.battle.summonedTotal,
      maxCupHit: this.battle.maxCupHit,
      tripleCount: this.divination.tripleCount,
      captainId: this.selectedCaptainId,
      rewardStones: victory ? (this.stageData.rewardStones || 0) : 0,
      rewardShards: victory ? (this.stageData.rewardShards || 0) : 0,
      canRevive: !victory && (this.mode === 'campaign' || this.mode === 'tower') && !this.adReviveUsed,
      friendScore: this.challengeInfo ? this.challengeInfo.friendScore : 0
    };

    this._emitUI();
    this.onFinish(summary);
  }

  render(ctx, canvasWidth, canvasHeight) {
    this.renderer.render(ctx, canvasWidth, canvasHeight, {
      battle: this.battle,
      divination: this.divination,
      phase: this.phase,
      hazard: this.stageData.hazard,
      timeLeft: Math.max(0, Math.ceil((this.battle.timeLimit || MAX_BATTLE_TIME) - this.battle.battleTime))
    });
  }

  getUISnapshot() {
    const capCfg = CAPTAINS[this.selectedCaptainId] || CAPTAINS.xuanyue;
    const divSnap = this.divination.getSnapshot();
    const isGrowthMode = this.mode === 'campaign' || this.mode === 'tower';
    const isActivePhase = this.phase === 'PREPARE' || this.phase === 'FIGHTING';

    return {
      phase: this.phase,
      mode: this.mode,
      title: this.stageData.title,
      missionTag: this.missionTag,
      storyBanner: this.storyBanner,
      hazardLabel: this.stageData.hazard ? this.stageData.hazard.label : '',
      roundText: this.mode === 'tower' ? `第 ${this.towerFloor} 层` : `${this.currentRound + 1}/${this.totalRounds}`,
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
        const p = SPECIAL_PINS[slot.pinId] || SPECIAL_PINS.bomb;
        return {
          slotIndex: idx,
          pinId: slot.pinId,
          name: p.name,
          shortName: p.shortName,
          color: p.color,
          active: slot.active,
          used: slot.used
        };
      }),
      divination: divSnap,
      guaranteedTripleCharges: this.guaranteedTripleCharges,
      canCast: isActivePhase && (divSnap.charges > 0 || this.guaranteedTripleCharges > 0),
      allyAliveCount: this.battle.allyUnits.length,
      enemyAliveCount: this.battle.enemyUnits.length,
      perkChoices: this.perkChoices,
      timeLeft: Math.max(0, Math.ceil((this.battle.timeLimit || MAX_BATTLE_TIME) - this.battle.battleTime)),
      hasBossWarning: Boolean(this.battle.bossWarning),
      canClaimAdTriple: isGrowthMode && isActivePhase && !this.adTripleUsed,
      canClaimAdBuff: isGrowthMode && isActivePhase && !this.adBuffUsed,
      canClaimAdHint: this.mode === 'puzzle' && isActivePhase && !this.adHintUsed,
      canClaimAdAllPerks: isGrowthMode && this.phase === 'PERK_SELECT' && !this.adPerkAllUsed,
      canRevive: isGrowthMode && !this.adReviveUsed,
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
