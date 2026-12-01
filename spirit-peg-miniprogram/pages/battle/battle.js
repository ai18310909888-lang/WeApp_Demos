const storage = require('../../services/storage');
const adService = require('../../services/ad');
const audioService = require('../../services/audio');
const spriteStore = require('../../engine/sprites');
const { decodeShareQuery, buildShareCard } = require('../../services/share');
const { GameController } = require('../../engine/controller');

Page({
  data: {
    ui: null,
    summary: null,
    rewardInfo: null,
    rewardDoubled: false,
    isPractice: false,
    isMuted: false
  },

  onLoad(options) {
    this._options = options || {};
    this._canvas = null;
    this._ctx = null;
    this._canvasRect = null;
    this._canvasWidth = 360;
    this._canvasHeight = 560;
    this._rafId = null;
    this._lastTime = 0;
    this._controller = null;

    this.setData({ isMuted: audioService.isMuted() });
    this._initController();
  },

  onReady() {
    this._setupCanvas();
  },

  onUnload() {
    this._stopLoop();
    audioService.stopBgm();
  },

  onHide() {
    this._stopLoop();
    audioService.stopBgm(false);
  },

  onShow() {
    audioService.startBgm();
    if (this._canvas && this._controller && !this._rafId) {
      this._startLoop();
    }
  },

  _initController() {
    const opts = this._options || {};
    const profile = storage.getProfile();
    const challengeInfo = decodeShareQuery(opts);
    const mode = challengeInfo ? 'challenge' : (opts.mode || 'campaign');

    this.setData({
      summary: null,
      rewardInfo: null,
      rewardDoubled: false,
      isPractice: mode === 'practice'
    });

    this._controller = new GameController({
      mode,
      stageId: Number(opts.stageId) || 1,
      puzzleId: Number(opts.puzzleId) || 1,
      dateKey: challengeInfo ? challengeInfo.dateKey : opts.dateKey,
      profile,
      challengeInfo,
      onStateChange: (snapshot) => {
        this.setData({ ui: snapshot });
      },
      onFinish: (summary) => {
        this._handleGameFinish(summary);
      }
    });
  },

  _setupCanvas() {
    const query = wx.createSelectorQuery().in(this);
    query
      .select('#gameCanvas')
      .fields({ node: true, size: true, rect: true })
      .exec((res) => {
        if (!res || !res[0] || !res[0].node) return;
        const info = res[0];
        const canvas = info.node;
        const ctx = canvas.getContext('2d');
        const winInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        const dpr = Math.min(2, winInfo.pixelRatio || 1);

        canvas.width = Math.round(info.width * dpr);
        canvas.height = Math.round(info.height * dpr);
        ctx.scale(dpr, dpr);

        this._canvas = canvas;
        this._ctx = ctx;
        this._canvasRect = { left: info.left, top: info.top };
        this._canvasWidth = info.width;
        this._canvasHeight = info.height;

        spriteStore.preloadForCanvas(canvas);
        this._startLoop();
      });
  },

  _startLoop() {
    this._stopLoop();
    this._lastTime = Date.now();
    const tick = () => {
      if (!this._canvas || !this._ctx || !this._controller) return;
      const now = Date.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTime) / 1000));
      this._lastTime = now;

      this._controller.update(dt);
      this._controller.render(this._ctx, this._canvasWidth, this._canvasHeight);

      if (this._canvas.requestAnimationFrame) {
        this._rafId = this._canvas.requestAnimationFrame(tick);
      } else {
        this._rafId = setTimeout(tick, 16);
      }
    };
    tick();
  },

  _stopLoop() {
    if (!this._rafId) return;
    if (this._canvas && this._canvas.cancelAnimationFrame) {
      this._canvas.cancelAnimationFrame(this._rafId);
    } else {
      clearTimeout(this._rafId);
    }
    this._rafId = null;
  },

  onCanvasTap(e) {
    if (!this._controller || !this._canvasRect) return;
    const x = e.detail.x - this._canvasRect.left;
    const y = e.detail.y - this._canvasRect.top;
    this._controller.handleCanvasTap(x, y, this._canvasWidth, this._canvasHeight);
  },

  onSelectHandPin(e) {
    const idx = Number(e.currentTarget.dataset.index);
    if (this._controller) this._controller.toggleHandTalisman(idx);
  },

  onToggleSlotLock(e) {
    const idx = Number(e.currentTarget.dataset.index);
    if (this._controller) this._controller.toggleSlotLock(idx);
  },

  onSelectCaptain(e) {
    const id = e.currentTarget.dataset.id;
    if (this._controller) this._controller.selectCaptain(id);
  },

  onStartDrop() {
    if (!this._controller) return;
    this._controller.castDivination();
  },

  onToggleSpeed() {
    if (!this._controller) return;
    this._controller.toggleSpeed();
  },

  onToggleMute() {
    const muted = audioService.toggleMute();
    this.setData({ isMuted: muted });
  },

  onToggleBoardOverlay() {
    if (!this._controller) return;
    this._controller.toggleBoardOverlay();
  },

  onBackHome() {
    wx.navigateBack({ delta: 1 });
  },

  onTriggerSkill() {
    if (!this._controller) return;
    const ok = this._controller.triggerCaptainSkill();
    if (!ok) {
      wx.showToast({ title: '神通灵力尚未蓄满', icon: 'none' });
    }
  },

  onChoosePerk(e) {
    const id = e.currentTarget.dataset.id;
    if (this._controller) this._controller.choosePerk(id);
  },

  onWatchAdExtraPin() {
    if (!this._controller) return;
    adService.showRewardedVideo('extra_pin', '本局免费增援 1 枚【聚灵阵】符箓').then((res) => {
      if (res.rewarded) {
        const ok = this._controller.grantAdBonusPin('split');
        if (ok) {
          wx.showToast({ title: '已获赠【聚灵阵】！点击阵盘放置', icon: 'none' });
        }
      } else {
        wx.showToast({ title: res.message, icon: 'none' });
      }
    });
  },

  onWatchAdDoubleReward() {
    const info = this.data.rewardInfo;
    if (!info || info.stones <= 0 || this.data.rewardDoubled) return;
    const bonus = info.stones;
    adService.showRewardedVideo('double_reward', `本局灵石奖励双倍领取（额外 +${bonus} 灵石）`).then((res) => {
      if (res.rewarded) {
        storage.addSpiritStones(bonus);
        this.setData({
          rewardDoubled: true,
          'rewardInfo.stones': info.stones * 2
        });
        wx.showToast({ title: `灵石翻倍！额外 +${bonus} 灵石`, icon: 'success' });
      } else {
        wx.showToast({ title: res.message, icon: 'none' });
      }
    });
  },

  onWatchAdAllPerks() {
    if (!this._controller) return;
    adService.showRewardedVideo('perk_all', '战间顿悟三道机缘全部拿下').then((res) => {
      if (res.rewarded) {
        if (this._controller.chooseAllPerks()) {
          wx.showToast({ title: '三道机缘全部加持！', icon: 'success' });
        }
      } else {
        wx.showToast({ title: res.message, icon: 'none' });
      }
    });
  },

  onDismissStory() {
    if (this._controller) this._controller.dismissStory();
  },

  onWatchAdBattleBuff() {
    if (!this._controller) return;
    adService.showRewardedVideo('battle_buff', '宗门秘法：本局全军攻击与气血 +35%').then((res) => {
      if (res.rewarded) {
        if (this._controller.grantAdBattleBuff()) {
          wx.showToast({ title: '宗门秘法生效！全军攻血+35%', icon: 'success' });
        }
      } else {
        wx.showToast({ title: res.message, icon: 'none' });
      }
    });
  },

  onWatchAdPuzzleHint() {
    if (!this._controller) return;
    adService.showRewardedVideo('puzzle_hint', '解锁残局最佳阵眼提示并获赠 1 枚增援符箓').then((res) => {
      if (res.rewarded) {
        if (this._controller.grantAdPuzzleHint()) {
          wx.showToast({ title: '已高亮推荐阵眼并增援符箓！', icon: 'success' });
        }
      } else {
        wx.showToast({ title: res.message, icon: 'none' });
      }
    });
  },

  onWatchAdRevive() {
    if (!this._controller) return;
    adService.showRewardedVideo('revive', '天兵增援原地复活并震伤全场妖兽').then((res) => {
      if (res.rewarded) {
        if (this._controller.reviveFromAd()) {
          this.setData({ summary: null, rewardInfo: null });
          wx.showToast({ title: '天兵降临，逆转反攻！', icon: 'success' });
        }
      } else {
        wx.showToast({ title: res.message, icon: 'none' });
      }
    });
  },

  _handleGameFinish(summary) {
    let rewardInfo = null;
    if (summary.mode === 'campaign' && summary.victory) {
      const res = storage.recordCampaignResult(
        summary.stageId,
        summary.stars,
        summary.rewardStones,
        summary.rewardShards
      );
      rewardInfo = {
        stones: res.actualStones,
        shards: res.actualShards,
        isFirstClear: res.isFirstClear
      };
    } else if (summary.mode === 'tower') {
      const res = storage.recordTowerResult(summary.floorsCleared);
      rewardInfo = {
        stones: res.actualStones,
        shards: res.actualShards,
        isNewRecord: res.isNewRecord,
        bestFloor: res.bestFloor
      };
    } else if (summary.mode === 'puzzle' && summary.victory) {
      const res = storage.recordPuzzleResult(summary.puzzleId, summary.rewardStones, summary.rewardShards);
      rewardInfo = {
        stones: res.actualStones,
        shards: res.actualShards,
        isFirstClear: res.isFirstClear
      };
    } else if (summary.mode === 'daily' || summary.mode === 'practice' || summary.mode === 'challenge') {
      const isRanked = summary.mode === 'daily';
      const res = storage.recordDailyResult(
        summary.dateKey,
        summary.score,
        isRanked,
        summary.placements,
        summary.captainId
      );
      rewardInfo = {
        stones: res.bonusStones,
        shards: 0,
        bestScore: res.record.bestScore,
        isRanked
      };
    }
    this.setData({ summary, rewardInfo });
  },

  onReplay() {
    if (this._options && this._options.mode === 'daily') {
      // 每日排位完成后点再玩自动切练习模式
      this._options.mode = 'practice';
    }
    this._initController();
  },

  onNextStage() {
    const cur = Number(this._options.stageId) || 1;
    if (cur >= 15) {
      wx.navigateBack();
      return;
    }
    this._options.stageId = cur + 1;
    this._initController();
  },

  onBackHome() {
    wx.navigateBack({
      fail: () => wx.redirectTo({ url: '/pages/home/home' })
    });
  },

  onShareAppMessage() {
    const s = this.data.summary;
    if (s && s.dateKey) {
      return buildShareCard({
        dateKey: s.dateKey,
        score: s.score,
        captainId: s.captainId,
        placements: s.placements
      });
    }
    return buildShareCard({});
  }
});
