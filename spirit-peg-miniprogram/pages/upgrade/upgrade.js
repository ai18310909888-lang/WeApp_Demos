const storage = require('../../services/storage');
const adService = require('../../services/ad');
const { PLAYER_UNIT_LIST, getPlayerUnitStats } = require('../../data/units');
const { SPECIAL_PIN_LIST, SPECIAL_PINS, getPinStats } = require('../../data/pins');
const { CAPTAIN_LIST, getCaptainStats } = require('../../data/captains');

Page({
  data: {
    activeTab: 'units', // units | pins | captains
    profile: null,
    activePinSlot: 0,
    adSupplyRemaining: 0,
    adSupplyReward: storage.AD_SUPPLY_REWARD,
    equippedPinCards: [],
    units: [],
    pins: [],
    captains: []
  },

  onShow() {
    this.refreshView();
  },

  refreshView() {
    const profile = storage.getProfile();

    const units = PLAYER_UNIT_LIST.map((u) => {
      const lv = profile.unitLevels[u.id] || 1;
      const stats = getPlayerUnitStats(u.id, lv);
      return {
        ...stats,
        canAfford: profile.spiritStones >= stats.nextCost
      };
    });

    const equippedPinCards = profile.equippedPins.map((pinId, idx) => {
      const cfg = SPECIAL_PINS[pinId] || SPECIAL_PINS.bomb;
      return {
        slotIndex: idx,
        pinId: cfg.id,
        name: cfg.name,
        shortName: cfg.shortName,
        color: cfg.color
      };
    });

    const pins = SPECIAL_PIN_LIST.map((p) => {
      const unlocked = Boolean(profile.pinUnlocks[p.id]);
      const lv = profile.pinLevels[p.id] || 1;
      const stats = getPinStats(p.id, lv);
      const cost = unlocked ? stats.nextCost : p.unlockCost;
      const equipCount = profile.equippedPins.filter((id) => id === p.id).length;
      return {
        ...stats,
        unlocked,
        actionCost: cost,
        canAfford: profile.spiritStones >= cost,
        equipCount
      };
    });

    const captains = CAPTAIN_LIST.map((c) => {
      const unlocked = Boolean(profile.captainUnlocks[c.id]);
      const star = profile.captainStars[c.id] || 1;
      const stats = getCaptainStats(c.id, star);
      const cost = unlocked ? stats.starUpCost : c.unlockCost;
      return {
        ...stats,
        unlocked,
        isSelected: profile.selectedCaptain === c.id,
        isMaxStar: unlocked && star >= 5,
        actionCost: cost,
        canAfford: profile.spiritStones >= cost,
        starIcons: '★'.repeat(star) + '☆'.repeat(5 - star)
      };
    });

    this.setData({
      profile,
      adSupplyRemaining: storage.getAdStoneSupplyRemaining(profile),
      units,
      equippedPinCards,
      pins,
      captains
    });
  },

  onWatchAdStoneSupply() {
    if (this.data.adSupplyRemaining <= 0) {
      wx.showToast({ title: '今日灵石补给已领完，明日再来', icon: 'none' });
      return;
    }
    adService
      .showRewardedVideo('upgrade_stones', `领取宗门灵石补给（+${storage.AD_SUPPLY_REWARD} 灵石）`)
      .then((res) => {
        if (res.rewarded) {
          const claim = storage.claimAdStoneSupply();
          wx.showToast({ title: claim.message, icon: claim.ok ? 'success' : 'none' });
          if (claim.ok) this.refreshView();
        } else {
          wx.showToast({ title: res.message, icon: 'none' });
        }
      });
  },

  onSwitchTab(e) {
    this.setData({ activeTab: e.currentTarget.dataset.tab });
  },

  onUpgradeUnit(e) {
    const id = e.currentTarget.dataset.id;
    const res = storage.upgradeUnit(id);
    wx.showToast({ title: res.message, icon: res.ok ? 'success' : 'none' });
    if (res.ok) this.refreshView();
  },

  onSelectPinSlot(e) {
    this.setData({ activePinSlot: Number(e.currentTarget.dataset.index) });
  },

  onEquipPin(e) {
    const id = e.currentTarget.dataset.id;
    const res = storage.setEquippedPinSlot(this.data.activePinSlot, id);
    wx.showToast({ title: res.message, icon: res.ok ? 'success' : 'none' });
    if (res.ok) {
      const nextSlot = (this.data.activePinSlot + 1) % 3;
      this.setData({ activePinSlot: nextSlot }, () => this.refreshView());
    }
  },

  onUpgradePin(e) {
    const id = e.currentTarget.dataset.id;
    const res = storage.unlockOrUpgradePin(id);
    wx.showToast({ title: res.message, icon: res.ok ? 'success' : 'none' });
    if (res.ok) this.refreshView();
  },

  onUpgradeCaptain(e) {
    const id = e.currentTarget.dataset.id;
    const res = storage.unlockOrUpgradeCaptain(id);
    wx.showToast({ title: res.message, icon: res.ok ? 'success' : 'none' });
    if (res.ok) this.refreshView();
  },

  onSelectCaptain(e) {
    const id = e.currentTarget.dataset.id;
    const res = storage.selectCaptain(id);
    wx.showToast({ title: res.message, icon: res.ok ? 'success' : 'none' });
    if (res.ok) this.refreshView();
  },

  onGoHome() {
    wx.redirectTo({ url: '/pages/home/home' });
  },

  onGoDaily() {
    wx.redirectTo({ url: '/pages/daily/daily' });
  }
});
