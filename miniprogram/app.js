require("./lib/polyfill");
const api = require("./lib/api");

App({
  globalData: { config: null },
  onLaunch() {
    // Server switches (WeChat login, AI) are read once per launch; pages also cope without them.
    api
      .request("/api/config")
      .then((config) => {
        this.globalData.config = config;
      })
      .catch(() => {});
  },
});
