/**
 * 微信小程序激励视频广告统一封装服务
 *
 * 使用说明：
 * 1. 上线前在微信公众平台开通「流量主」并创建激励式视频广告位。
 * 2. 将下方 AD_UNIT_IDS 中的占位符替换为真实的 `adunit-xxxxxxxx` ID。
 * 3. 在微信开发者工具使用测试号（未配置真实 adUnitId）时，若 DEV_MOCK_FALLBACK 为 true，
 *    将自动弹出模拟观看弹窗，方便联调与体验全部广告奖励闭环；正式发布前可设为 false。
 */

const AD_CONFIG = {
  // 微信流量主激励视频广告位 ID（可共用同一个 ID，也可按场景分别配置便于统计转化）
  AD_UNIT_IDS: {
    double_reward: 'adunit-placeholder-rewarded',
    extra_pin: 'adunit-placeholder-rewarded',
    daily_extra_rank: 'adunit-placeholder-rewarded',
    upgrade_stones: 'adunit-placeholder-rewarded',
    revive: 'adunit-placeholder-rewarded',
    perk_all: 'adunit-placeholder-rewarded',
    battle_buff: 'adunit-placeholder-rewarded',
    puzzle_hint: 'adunit-placeholder-rewarded'
  },
  // 开发/测试号未填真实广告位时的模拟兜底开关（正式提审上线前建议改为 false）
  DEV_MOCK_FALLBACK: true
};

const adInstances = {};
let isShowingAd = false;

function isRealAdUnitId(adUnitId) {
  return (
    typeof adUnitId === 'string' &&
    adUnitId.startsWith('adunit-') &&
    adUnitId.indexOf('placeholder') === -1 &&
    adUnitId.length > 10
  );
}

/**
 * 获取或创建单例 RewardedVideoAd（避免重复绑定 onClose 导致重复发奖）
 */
function getOrCreateAd(adUnitId) {
  if (adInstances[adUnitId]) {
    return adInstances[adUnitId];
  }
  if (typeof wx === 'undefined' || typeof wx.createRewardedVideoAd !== 'function') {
    return null;
  }

  const videoAd = wx.createRewardedVideoAd({ adUnitId });
  const entry = {
    ad: videoAd,
    pendingResolve: null
  };

  videoAd.onLoad(() => {
    // 广告预加载完成
  });

  videoAd.onError((err) => {
    console.warn('[AdService] 激励视频加载/播放异常:', err);
    if (entry.pendingResolve) {
      const resolve = entry.pendingResolve;
      entry.pendingResolve = null;
      isShowingAd = false;
      resolve({
        rewarded: false,
        reason: 'error',
        message: '暂无可观看的广告，请稍后再试'
      });
    }
  });

  videoAd.onClose((res) => {
    isShowingAd = false;
    const isEnded = Boolean((res && res.isEnded) || res === undefined);
    if (entry.pendingResolve) {
      const resolve = entry.pendingResolve;
      entry.pendingResolve = null;
      resolve({
        rewarded: isEnded,
        reason: isEnded ? 'completed' : 'cancelled',
        message: isEnded ? '观看完成，奖励已发放！' : '未完整观看视频，无法领取奖励'
      });
    }
  });

  adInstances[adUnitId] = entry;
  return entry;
}

/**
 * 模拟激励视频弹窗（仅在未填真实 adUnitId 且 DEV_MOCK_FALLBACK = true 时启用）
 */
function showDevMockAd(sceneTitle) {
  return new Promise((resolve) => {
    if (typeof wx === 'undefined' || typeof wx.showModal !== 'function') {
      // Node 自动化测试环境直接返回成功
      isShowingAd = false;
      resolve({ rewarded: true, reason: 'mock_node', message: '测试环境模拟观看完成' });
      return;
    }
    wx.showModal({
      title: '模拟激励视频（开发模式）',
      content: `场景：${sceneTitle}\n\n当前尚未配置微信流量主真实 adUnitId，点击「模拟看完」即可测试奖励发放流程（正式上线请在 services/ad.js 填入真实广告位 ID）。`,
      confirmText: '模拟看完',
      cancelText: '中途退出',
      success: (res) => {
        isShowingAd = false;
        if (res.confirm) {
          resolve({ rewarded: true, reason: 'mock_completed', message: '观看完成，奖励已发放！' });
        } else {
          resolve({ rewarded: false, reason: 'cancelled', message: '未完整观看视频，无法领取奖励' });
        }
      },
      fail: () => {
        isShowingAd = false;
        resolve({ rewarded: false, reason: 'error', message: '弹窗打开失败' });
      }
    });
  });
}

/**
 * 展示激励视频广告
 * @param {'double_reward'|'extra_pin'|'daily_extra_rank'|'upgrade_stones'} scene
 * @param {string} [sceneTitle] - 开发模式弹窗展示用标题
 * @returns {Promise<{rewarded: boolean, reason: string, message: string}>}
 */
function showRewardedVideo(scene, sceneTitle) {
  if (isShowingAd) {
    return Promise.resolve({
      rewarded: false,
      reason: 'busy',
      message: '广告正在加载中，请稍候'
    });
  }

  const adUnitId = AD_CONFIG.AD_UNIT_IDS[scene] || AD_CONFIG.AD_UNIT_IDS.double_reward;
  isShowingAd = true;

  // 若未填入真实 adUnitId，按配置走开发模拟兜底或直接提示不可用
  if (!isRealAdUnitId(adUnitId)) {
    if (AD_CONFIG.DEV_MOCK_FALLBACK) {
      return showDevMockAd(sceneTitle || scene);
    }
    isShowingAd = false;
    return Promise.resolve({
      rewarded: false,
      reason: 'unconfigured',
      message: '广告位尚未配置'
    });
  }

  const entry = getOrCreateAd(adUnitId);
  if (!entry) {
    isShowingAd = false;
    return Promise.resolve({
      rewarded: false,
      reason: 'unsupported',
      message: '当前微信版本过低，不支持激励视频广告'
    });
  }

  return new Promise((resolve) => {
    entry.pendingResolve = resolve;
    entry.ad.show().catch(() => {
      // 官方推荐：show 失败时先手动 load 拉取一次再 show
      entry.ad
        .load()
        .then(() => entry.ad.show())
        .catch((err) => {
          console.warn('[AdService] 激励视频重试展示失败:', err);
          if (entry.pendingResolve) {
            const cb = entry.pendingResolve;
            entry.pendingResolve = null;
            isShowingAd = false;
            cb({
              rewarded: false,
              reason: 'load_failed',
              message: '广告拉取失败，请检查网络后重试'
            });
          }
        });
    });
  });
}

module.exports = {
  AD_CONFIG,
  isRealAdUnitId,
  showRewardedVideo
};
