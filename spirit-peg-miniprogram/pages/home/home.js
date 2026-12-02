const storage = require('../../services/storage');
const { CHAPTERS, LEVELS } = require('../../data/levels');
const { PUZZLE_STAGES } = require('../../data/modes');
const { getDailyChallenge, getTodayDateKey } = require('../../data/daily');
const { CAPTAINS } = require('../../data/captains');
const { buildShareCard } = require('../../services/share');

const STAGE_SPRITE_MAP = {
  1: '/assets/sprites/wolf.png',
  2: '/assets/sprites/boss_bear.png',
  3: '/assets/sprites/fox.png',
  4: '/assets/sprites/wolf.png',
  5: '/assets/sprites/boss_bear.png',
  6: '/assets/sprites/golem.png',
  7: '/assets/sprites/fox.png',
  8: '/assets/sprites/boss_bear.png',
  9: '/assets/sprites/boss_frost.png',
  10: '/assets/sprites/boss_frost.png',
  11: '/assets/sprites/boss_bear.png',
  12: '/assets/sprites/fox.png',
  13: '/assets/sprites/boss_frost.png',
  14: '/assets/sprites/boss_abyss.png',
  15: '/assets/sprites/boss_abyss.png'
};

const NODE_POS_PCT = [
  { left: 11, top: 61 },
  { left: 30, top: 30 },
  { left: 50, top: 58 },
  { left: 69, top: 28 },
  { left: 88, top: 44 }
];

const HAZARD_ICON_MAP = {
  wind: '🌀',
  quake: '⛰',
  low_gravity: '🌫',
  frozen_cups: '❄',
  vortex: '◉'
};

Page({
  data: {
    profile: null,
    realm: null,
    clearedCount: 0,
    selectedChapter: 1,
    selectedStageId: null,
    selectedStage: null,
    homeTab: 'campaign',
    chapters: CHAPTERS,
    currentChapterInfo: CHAPTERS[0],
    stageList: [],
    puzzleList: [],
    puzzleClearedCount: 0,
    dailyPreview: null,
    signedToday: false,
    captainName: '',
    captainAvatar: '/assets/ui/cap_xuanyue.jpg'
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
    const maxUnlocked = profile.maxUnlockedStage || 1;
    const rawStages = LEVELS.filter((l) => l.chapter === chapterId);
    const frontierStage = rawStages.find((l) => l.id === maxUnlocked) ||
      rawStages.filter((l) => l.id <= maxUnlocked).slice(-1)[0];

    const stageList = rawStages.map((l, idx) => {
      const stars = profile.stageStars[String(l.id)] || 0;
      const unlocked = l.id <= maxUnlocked;
      const pos = NODE_POS_PCT[idx] || NODE_POS_PCT[0];
      let crestText = '';
      let crestAvatar = '';
      if (l.isBossStage) crestText = '王';
      else if (l.trialCaptain) crestAvatar = `/assets/ui/cap_${l.trialCaptain.id}.jpg`;
      else if (l.timeLimit) crestText = '⏳';
      else if (l.hazard) crestText = HAZARD_ICON_MAP[l.hazard.type] || '✦';
      return {
        ...l,
        stars,
        unlocked,
        hazardLabel: l.hazard ? l.hazard.label : '',
        spritePath: STAGE_SPRITE_MAP[l.id] || '/assets/sprites/wolf.png',
        posLeft: pos.left,
        posTop: pos.top,
        isFrontier: Boolean(frontierStage && frontierStage.id === l.id && unlocked),
        crestText,
        crestAvatar
      };
    });

    let selectedStage = stageList.find((s) => s.id === this.data.selectedStageId);
    if (!selectedStage) {
      const unlockedList = stageList.filter((s) => s.unlocked);
      selectedStage = unlockedList.length ? unlockedList[unlockedList.length - 1] : stageList[0];
    }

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
      selectedStageId: selectedStage ? selectedStage.id : null,
      selectedStage: selectedStage || null,
      puzzleList,
      puzzleClearedCount,
      signedToday: profile.lastSignInDate === today,
      captainName: cap.name,
      captainAvatar: `/assets/ui/cap_${cap.id}.jpg`,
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
    this.setData({ selectedChapter: chapterId, selectedStageId: null, homeTab: 'campaign' }, () => this.refreshView());
  },

  onSelectStageNode(e) {
    const stageId = Number(e.currentTarget.dataset.id);
    const unlocked = Boolean(e.currentTarget.dataset.unlocked);
    if (stageId === this.data.selectedStageId) {
      if (!unlocked) {
        wx.showToast({ title: '请先通关前置关卡', icon: 'none' });
        return;
      }
      wx.navigateTo({ url: `/pages/battle/battle?mode=campaign&stageId=${stageId}` });
      return;
    }
    const target = this.data.stageList.find((s) => s.id === stageId) || null;
    this.setData({ selectedStageId: stageId, selectedStage: target });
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
