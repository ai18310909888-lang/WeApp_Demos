const storage = require('./services/storage');

App({
  globalData: {
    version: '1.0.0',
    pendingChallenge: null
  },

  onLaunch(options) {
    storage.initProfile();
    if (options && options.query && options.query.mode === 'challenge') {
      this.globalData.pendingChallenge = options.query;
    }
  }
});
