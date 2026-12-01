/**
 * 单局游戏状态机主控制器（纯 JS，零 wx 依赖）
 * 支持 4 大玩法模式：
 * - campaign（主线 15 关，含剧情对话、限时斩首、高星护法试炼、线性难度爬坡）
 * - tower（无尽镇妖塔：无限肉鸽爬塔，逐层线性加难 + 每层顿悟）
 * - puzzle（残局破阵：5 关策略解谜 + 看视频解锁阵眼秘籍提示）
 * - daily / practice / challenge（每日天劫）
 */

const { PegBoardPhysics, FIXED_DT, BOARD_W, BOARD_H } = require('./physics');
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
    this.extraBallsNextRound = [];

    // 单局激励视频状态
    this.adPinUsed = false;
    this.adBuffUsed = false;
    this.adPerkAllUsed = false;
    this.adReviveUsed = false;
    this.adHintUsed = false;
    this.hintPegIndices = [];

    this.storyBanner = null;
    this.missionTag = '';

    // 上层半透明聚灵浮层状态（布阵/落珠展开，落完自动退场，全屏看底层激战）
    this.boardOverlayVisible = true;
    this.boardOverlayAnim = 1.0;
    this.boardAutoHideTimer = -1;
    this.spawnBeams = [];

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
        cups: board.cups.slice(),
        boardName: board.name,
        balls: lv.balls.slice(),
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
        cups: tf.cups.slice(),
        boardName: tf.boardName,
        balls: tf.balls.slice(),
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
        cups: board.cups.slice(),
        boardName: board.name,
        balls: pz.balls.slice(),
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
        cups: daily.cups.slice(),
        boardName: daily.boardName,
        balls: daily.balls.slice(),
        waves: daily.waves,
        hazard: daily.hazard,
        enemyScale: daily.enemyScale,
        timeLimit: MAX_BATTLE_TIME,
        twist: daily.twist,
        availableCaptains: daily.captainIds.slice(),
        initialHandPins: daily.pins.slice()
      };
      this.totalRounds = 1;
    }

    this.storyBanner = this.stageData.story || null;
    this.missionTag = this.stageData.missionTag || '';

    this.selectedCaptainId = this.stageData.availableCaptains[0];
    this.handPins = this.stageData.initialHandPins.map((pinId, idx) => ({
      slotId: idx,
      pinId,
      placedPegIndex: null
    }));
    this.selectedHandSlotIndex = 0;

    // 每日天劫与残局采用统一公平 Lv.1；主线与镇妖塔采用玩家局外养成等级
    const useProgression = this.mode === 'campaign' || this.mode === 'tower';
    const unitLevels = useProgression ? (this.profile.unitLevels || {}) : {};
    const pinLevels = useProgression ? (this.profile.pinLevels || {}) : {};
    let captainStar = 1;
    if (this.stageData.trialCaptain) {
      captainStar = this.stageData.trialCaptain.star || 3;
    } else if (useProgression) {
      captainStar = (this.profile.captainStars && this.profile.captainStars[this.selectedCaptainId]) || 1;
    }

    this.physics = new PegBoardPhysics({
      seed: this.stageData.seed,
      cups: this.stageData.cups,
      hazard: this.stageData.hazard,
      pinLevels,
      onBallEnterCup: (ball, cupIdx, mult) => {
        audioService.playSfx(mult >= 4 ? 'cup_jackpot' : 'cup_normal');
        const spawned = this.battle.summonFromBall(ball, mult) || [];
        for (let i = 0; i < spawned.length; i++) {
          const p = spawned[i];
          this.spawnBeams.push({
            cupIdx,
            targetX: p.x,
            targetY: p.y - 14,
            color: p.color || ball.color || '#fbd38d',
            isElite: Boolean(p.isElite),
            t: 0,
            duration: 0.44
          });
        }
      },
      onEvent: (ev) => {
        if (ev.type === 'peg_hit') {
          audioService.playSfx('peg_hit', { row: ev.row });
        } else if (ev.type === 'special_hit') {
          audioService.playSfx('special_hit');
        } else if (ev.type === 'drop_complete' && this.phase === 'DROPPING') {
          this.phase = 'FIGHTING';
          this.boardAutoHideTimer = 0.65;
          this._emitUI();
        }
      }
    });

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
   * 激励视频 1：战前增援 +1 枚聚灵阵（主线 & 镇妖塔可用）
   */
  grantAdBonusPin(pinId = 'split') {
    if ((this.mode !== 'campaign' && this.mode !== 'tower') || this.phase !== 'PREPARE' || this.adPinUsed) {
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
   * 激励视频 2：战前宗门秘法（本局全军攻血 +35%，主线 & 镇妖塔可用）
   */
  grantAdBattleBuff() {
    if ((this.mode !== 'campaign' && this.mode !== 'tower') || this.phase !== 'PREPARE' || this.adBuffUsed) {
      return false;
    }
    this.adBuffUsed = true;
    this.battle.applyAdBattleBuff();
    audioService.playSfx('skill');
    this._emitUI();
    return true;
  }

  /**
   * 激励视频 3：残局破阵秘籍提示（盘面高亮推荐落点 + 额外赠 1 枚强力符箓）
   */
  grantAdPuzzleHint() {
    if (this.mode !== 'puzzle' || this.phase !== 'PREPARE' || this.adHintUsed || !this.puzzleData) {
      return false;
    }
    this.adHintUsed = true;
    this.hintPegIndices = (this.puzzleData.hintPegIndices || []).slice();
    const bonusPin = this.puzzleData.bonusHintPin || 'split';
    if (SPECIAL_PINS[bonusPin]) {
      const newIndex = this.handPins.length;
      this.handPins.push({
        slotId: newIndex,
        pinId: bonusPin,
        placedPegIndex: null
      });
      this.selectedHandSlotIndex = newIndex;
    }
    audioService.playSfx('special_hit');
    this._emitUI();
    return true;
  }

  /**
   * 激励视频 4：战间顿悟「三道机缘全拿」
   */
  chooseAllPerks() {
    if ((this.mode !== 'campaign' && this.mode !== 'tower') || this.phase !== 'PERK_SELECT' || this.adPerkAllUsed) {
      return false;
    }
    this.adPerkAllUsed = true;
    this.perkChoices.forEach((perk) => this._applySinglePerkEffect(perk));
    this._advanceToNextRound();
    return true;
  }

  /**
   * 激励视频 5：主线/镇妖塔惜败原地复活翻盘
   */
  reviveFromAd() {
    if ((this.mode !== 'campaign' && this.mode !== 'tower') || this.phase !== 'DEFEAT' || this.adReviveUsed) {
      return false;
    }
    this.adReviveUsed = true;
    this.phase = 'DROPPING';
    this.battle.reviveFromDefeat();
    this.physics.enqueueBalls(['elixir', 'golem', 'thunder']);
    this.boardOverlayVisible = true;
    this.boardAutoHideTimer = -1;
    audioService.playSfx('skill');
    this._emitUI();
    return true;
  }

  toggleBoardOverlay(forceVisible) {
    if (this.phase === 'PREPARE') {
      this.boardOverlayVisible = true;
      this.boardAutoHideTimer = -1;
      return true;
    }
    this.boardOverlayVisible = typeof forceVisible === 'boolean' ? forceVisible : !this.boardOverlayVisible;
    this.boardAutoHideTimer = -1;
    this._emitUI();
    return this.boardOverlayVisible;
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

  handleCanvasTap(px, py, canvasWidth, canvasHeight) {
    if (!canvasWidth || !canvasHeight) return;
    if (this.storyBanner) {
      this.storyBanner = null;
    }
    const layout = computeLayout(canvasWidth, canvasHeight);

    // 激战/落珠期间：点击左上角八卦聚灵徽章可随时展开/收起浮层
    if (this.phase === 'DROPPING' || this.phase === 'FIGHTING') {
      const badge = layout.badgeRect;
      if (badge && px >= badge.x && px <= badge.x + badge.w && py >= badge.y && py <= badge.y + badge.h) {
        this.toggleBoardOverlay();
        return;
      }
      // 浮层展开时若点击浮层外区域且已处于纯激战期，顺手收起浮层不挡视野
      const br = layout.boardRect;
      const insideBoard = this.boardOverlayVisible && px >= br.x && px <= br.x + br.w && py >= br.y && py <= br.y + br.h;
      if (this.phase === 'FIGHTING' && this.boardOverlayVisible && !insideBoard) {
        this.toggleBoardOverlay(false);
      }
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

  startDrop() {
    if (this.phase !== 'PREPARE') return false;
    this.storyBanner = null;
    this.phase = 'DROPPING';
    this.boardOverlayVisible = true;
    this.boardAutoHideTimer = -1;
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

    if (this.mode === 'tower') {
      // 无尽镇妖塔：动态生成下一层更强配置并保留本局已叠顿悟！
      this.towerFloor += 1;
      const tf = getTowerFloorConfig(this.towerFloor);
      this.stageData.id = tf.floor;
      this.stageData.title = tf.title;
      this.stageData.boardName = tf.boardName;
      this.stageData.seed = tf.seed;
      this.stageData.balls = tf.balls.slice();
      this.stageData.hazard = tf.hazard;
      this.stageData.enemyScale = tf.enemyScale;
      this.storyBanner = tf.story;
      this.adPerkAllUsed = false; // 镇妖塔允许每层再选一次视频全拿！

      this.physics.cups = tf.cups.slice();
      this.physics.hazard = tf.hazard;
      this.physics.prepareRound(tf.seed);
      this._syncHandPinsAfterRound();
      this.battle.prepareNextWave();
      this.battle.spawnEnemyWave(tf.wave, tf.enemyScale);
      this.phase = 'PREPARE';
      this.boardOverlayVisible = true;
      this.boardAutoHideTimer = -1;
      this._emitUI();
      return;
    }

    this.physics.prepareRound(this.stageData.seed + this.currentRound * 997);
    this._syncHandPinsAfterRound();
    this.battle.prepareNextWave();
    this.battle.spawnEnemyWave(this.stageData.waves[this.currentRound], this.stageData.enemyScale);
    this.phase = 'PREPARE';
    this.boardOverlayVisible = true;
    this.boardAutoHideTimer = -1;
    this._emitUI();
  }

  _syncHandPinsAfterRound() {
    this.handPins.forEach((slot) => {
      if (slot.placedPegIndex !== null) {
        const peg = this.physics.pegs[slot.placedPegIndex];
        if (!peg || peg.specialPinId !== slot.pinId) {
          slot.placedPegIndex = null;
        }
      }
    });
    this.selectedHandSlotIndex = this.handPins.findIndex((s) => s.placedPegIndex === null);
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

    // 上层聚灵浮层平滑进退场动画 & 落完自动收起
    if (this.boardAutoHideTimer > 0) {
      this.boardAutoHideTimer -= dt;
      if (this.boardAutoHideTimer <= 0) {
        this.boardAutoHideTimer = -1;
        if (this.phase === 'FIGHTING') {
          this.boardOverlayVisible = false;
          this._emitUI();
        }
      }
    }
    const targetAnim = this.boardOverlayVisible ? 1 : 0;
    const animSpd = dt * 6.5;
    if (this.boardOverlayAnim < targetAnim) {
      this.boardOverlayAnim = Math.min(1, this.boardOverlayAnim + animSpd);
    } else if (this.boardOverlayAnim > targetAnim) {
      this.boardOverlayAnim = Math.max(0, this.boardOverlayAnim - animSpd);
    }

    // 跨层流光降兵动画推进
    for (let i = this.spawnBeams.length - 1; i >= 0; i--) {
      this.spawnBeams[i].t += dt / this.spawnBeams[i].duration;
      if (this.spawnBeams[i].t >= 1) {
        this.spawnBeams.splice(i, 1);
      }
    }

    if (this.phase === 'DROPPING' || this.phase === 'FIGHTING') {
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
      captainId: this.selectedCaptainId,
      placements: this.physics.getSpecialPlacements(),
      rewardStones: victory ? (this.stageData.rewardStones || 0) : 0,
      rewardShards: victory ? (this.stageData.rewardShards || 0) : 0,
      canRevive: !victory && (this.mode === 'campaign' || this.mode === 'tower') && !this.adReviveUsed,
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
      hintPegIndices: this.hintPegIndices,
      boardOverlayAnim: this.boardOverlayAnim,
      boardOverlayVisible: this.boardOverlayVisible,
      spawnBeams: this.spawnBeams,
      timeLeft: Math.max(0, Math.ceil((this.battle.timeLimit || MAX_BATTLE_TIME) - this.battle.battleTime)),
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

    const isGrowthMode = this.mode === 'campaign' || this.mode === 'tower';

    return {
      phase: this.phase,
      mode: this.mode,
      title: this.stageData.title,
      missionTag: this.missionTag,
      storyBanner: this.storyBanner,
      boardName: this.stageData.boardName,
      boardOverlayVisible: this.boardOverlayVisible,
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
      timeLeft: Math.max(0, Math.ceil((this.battle.timeLimit || MAX_BATTLE_TIME) - this.battle.battleTime)),
      hasBossWarning: Boolean(this.battle.bossWarning),
      canClaimAdPin: isGrowthMode && this.phase === 'PREPARE' && !this.adPinUsed,
      canClaimAdBuff: isGrowthMode && this.phase === 'PREPARE' && !this.adBuffUsed,
      canClaimAdHint: this.mode === 'puzzle' && this.phase === 'PREPARE' && !this.adHintUsed,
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
