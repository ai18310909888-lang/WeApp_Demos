const storage = require('../../services/storage');
const { CHAPTERS, LEVELS } = require('../../data/levels');
const { PUZZLE_STAGES } = require('../../data/modes');
const { getDailyChallenge, getTodayDateKey } = require('../../data/daily');
const { CAPTAINS } = require('../../data/captains');
const { buildShareCard } = require('../../services/share');

Page({
  data: {
    profile: null,
    realm: null,
    clearedCount: 0,
    selectedChapter: 1,
    homeTab: 'campaign',
    chapters: CHAPTERS,
    currentChapterInfo: CHAPTERS[0],
    stageList: [],
    puzzleList: [],
    puzzleClearedCount: 0,
    dailyPreview: null,
    signedToday: false,
    captainName: ''
  },

  onShow() {
    const app = getApp();
    if (app && app.globalData && app.globalData.pendingChallenge) {
      const q = app.globalData.pendingChallenge;
      app.globalData.pendingChallenge = null;
      const queryStr = Object.keys(q).map((k) => `${k}=${encodeURIComponent(q[k])}`).join('&');
      wx.navigateTo({ url: `/pages/battle/battle?${queryStr}` });
      return;
    }
    this.refreshView();
  },

  refreshView() {
    const profile = storage.getProfile();
    const realm = storage.getRealmInfo(profile);
    const clearedCount = storage.getClearedStageCount(profile);
    const today = getTodayDateKey();
    const daily = getDailyChallenge(today);
    const dailyRec = storage.getDailyRecord(profile, today);
    const cap = CAPTAINS[profile.selectedCaptain] || CAPTAINS.xuanyue;

    const chapterId = this.data.selectedChapter || 1;
    const chapterInfo = CHAPTERS.find((c) => c.id === chapterId) || CHAPTERS[0];
    const stageList = LEVELS.filter((l) => l.chapter === chapterId).map((l) => {
      const stars = profile.stageStars[String(l.id)] || 0;
      const unlocked = l.id <= profile.maxUnlockedStage;
      return {
        ...l,
        stars,
        unlocked,
        hazardLabel: l.hazard ? l.hazard.label : ''
      };
    });

    const clearedMap = profile.clearedPuzzles || {};
    const puzzleList = PUZZLE_STAGES.map((pz) => ({
      ...pz,
      cleared: Boolean(clearedMap[String(pz.id)])
    }));
    const puzzleClearedCount = puzzleList.filter((p) => p.cleared).length;

    this.setData({
      profile,
      realm,
      clearedCount,
      currentChapterInfo: chapterInfo,
      stageList,
      puzzleList,
      puzzleClearedCount,
      signedToday: profile.lastSignInDate === today,
      captainName: cap.name,
      dailyPreview: {
        dayNumber: daily.dayNumber,
        bossName: daily.bossName,
        twistName: daily.twist.name,
        twistIcon: daily.twist.icon,
        rankedUsed: Boolean(dailyRec && dailyRec.rankedUsed),
        bestScore: dailyRec ? dailyRec.bestScore : 0
      }
    });
  },

  onSelectChapter(e) {
    const chapterId = Number(e.currentTarget.dataset.id);
    this.setData({ selectedChapter: chapterId, homeTab: 'campaign' }, () => this.refreshView());
  },

  onTogglePuzzleTab() {
    this.setData({ homeTab: this.data.homeTab === 'puzzle' ? 'campaign' : 'puzzle' });
  },

  onStartTower() {
    wx.navigateTo({ url: '/pages/battle/battle?mode=tower' });
  },

  onStartPuzzle(e) {
    const pid = Number(e.currentTarget.dataset.id) || 1;
    wx.navigateTo({ url: `/pages/battle/battle?mode=puzzle&puzzleId=${pid}` });
  },

  onSignIn() {
    const res = storage.claimDailySignIn();
    wx.showToast({
      title: res.message,
      icon: res.ok ? 'success' : 'none'
    });
    if (res.ok) this.refreshView();
  },

  onStartStage(e) {
    const stageId = Number(e.currentTarget.dataset.id);
    const unlocked = e.currentTarget.dataset.unlocked;
    if (!unlocked) {
      wx.showToast({ title: '请先通关前置关卡', icon: 'none' });
      return;
    }
    wx.navigateTo({
      url: `/pages/battle/battle?mode=campaign&stageId=${stageId}`
    });
  },

  onGoDaily() {
    wx.redirectTo({ url: '/pages/daily/daily' });
  },

  onGoUpgrade() {
    wx.redirectTo({ url: '/pages/upgrade/upgrade' });
  },

  onShareAppMessage() {
    return buildShareCard({});
  }
});
