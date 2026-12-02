const storage = require('../../services/storage');
const adService = require('../../services/ad');
const { getDailyChallenge, getTodayDateKey } = require('../../data/daily');
const { SPECIAL_PINS } = require('../../data/pins');
const { PLAYER_UNITS } = require('../../data/units');
const { CAPTAINS } = require('../../data/captains');
const { buildShareCard } = require('../../services/share');

Page({
  data: {
    profile: null,
    daily: null,
    record: null,
    pinCards: [],
    ballCards: [],
    captainCards: [],
    leaderboard: [],
    selfRank: 0
  },

  onShow() {
    this.refreshView();
  },

  refreshView() {
    const today = getTodayDateKey();
    const daily = getDailyChallenge(today);
    const profile = storage.getProfile();
    const record = storage.getDailyRecord(profile, today);

    const pinCards = daily.pins.map((id, idx) => {
      const p = SPECIAL_PINS[id];
      return { key: idx, name: p.name, shortName: p.shortName, color: p.color };
    });

    const ballCards = daily.balls.map((id, idx) => {
      const u = PLAYER_UNITS[id];
      return { key: idx, shortName: u.shortName, color: u.ballColor };
    });

    const captainCards = daily.captainIds.map((id) => {
      const c = CAPTAINS[id];
      return { id: c.id, name: c.name, passiveDesc: c.passiveDesc, color: c.color };
    });

    // 合并模拟仙友榜与玩家自身成绩（接入微信云开发后可替换为云数据库当日 Top20 查询）
    const board = daily.mockLeaderboard.slice();
    if (record.bestScore > 0) {
      board.push({
        name: `${profile.daoName}（我）`,
        score: record.bestScore,
        isSelf: true
      });
    }
    board.sort((a, b) => b.score - a.score);
    const selfIdx = board.findIndex((item) => item.isSelf);

    this.setData({
      profile,
      daily,
      record,
      pinCards,
      ballCards,
      captainCards,
      leaderboard: board.slice(0, 10),
      selfRank: selfIdx >= 0 ? selfIdx + 1 : 0
    });
  },

  onStartPractice() {
    const today = getTodayDateKey();
    wx.navigateTo({
      url: `/pages/battle/battle?mode=practice&dateKey=${today}`
    });
  },

  onStartRanked() {
    const rec = this.data.record;
    if (rec && rec.rankedUsed) {
      wx.showToast({ title: '今日正式排位次数已用完', icon: 'none' });
      return;
    }
    const today = getTodayDateKey();
    wx.navigateTo({
      url: `/pages/battle/battle?mode=daily&dateKey=${today}`
    });
  },

  onWatchAdExtraRank() {
    const today = getTodayDateKey();
    const rec = this.data.record;
    if (!rec || !rec.rankedUsed || rec.adExtraUsed) return;
    adService.showRewardedVideo('daily_extra_rank', '解锁 +1 次今日正式渡劫排位机会').then((res) => {
      if (res.rewarded) {
        const grant = storage.grantDailyExtraRankedChance(today);
        wx.showToast({ title: grant.message, icon: grant.ok ? 'success' : 'none' });
        if (grant.ok) {
          this.refreshView();
        }
      } else {
        wx.showToast({ title: res.message, icon: 'none' });
      }
    });
  },

  onGoHome() {
    wx.redirectTo({ url: '/pages/home/home' });
  },

  onGoUpgrade() {
    wx.redirectTo({ url: '/pages/upgrade/upgrade' });
  },

  onShareAppMessage() {
    const { daily, record } = this.data;
    if (daily && record && record.bestScore > 0) {
      return buildShareCard({
        dateKey: daily.dateKey,
        score: record.bestScore,
        captainId: record.captainId || daily.captainIds[0],
        placements: record.placements
      });
    }
    return buildShareCard({});
  }
});
