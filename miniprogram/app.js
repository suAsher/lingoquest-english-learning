require("./lib/polyfill");
const api = require("./lib/api");
const progress = require("./lib/progress");
const update = require("./lib/update");

App({
  globalData: { config: null },
  onShow() {
    progress.retry();
  },
  onLaunch() {
    update.watch();
    if (wx.onNetworkStatusChange) {
      wx.onNetworkStatusChange(({ isConnected }) => {
        if (isConnected) progress.reconnect();
      });
    }
    // Server switches (WeChat login) are read once per launch; pages also cope without them.
    api
      .request("/api/config")
      .then((config) => {
        this.globalData.config = config;
      })
      .catch(() => {});
  },
});
