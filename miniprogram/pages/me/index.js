const api = require("../../lib/api");
const progress = require("../../lib/progress");
const config = require("../../config");

Page({
  data: { user: null, wechat: null, version: config.version, webUrl: config.webUrl, error: "" },
  async onShow() {
    const user = await api.currentUser();
    this.setData({ user });
    if (user)
      api
        .request("/api/me/wechat")
        .then((wechat) => this.setData({ wechat }))
        .catch(() => this.setData({ wechat: null }));
  },
  login() {
    wx.navigateTo({ url: "/pages/login/index" });
  },
  copyWeb() {
    wx.setClipboardData({ data: this.data.webUrl });
  },
  unbind() {
    wx.showModal({
      title: "解除微信绑定",
      content: "解除后，需要用账号名和密码登录。学习记录不受影响。",
      success: (result) => {
        if (!result.confirm) return;
        api
          .request("/api/me/wechat", { method: "DELETE" })
          .then(() => this.setData({ wechat: { ...this.data.wechat, bound: false } }))
          .catch((error) => this.setData({ error: error.message }));
      },
    });
  },
  logout() {
    api
      .request("/api/auth/logout", { method: "POST", data: {} })
      .catch(() => {})
      .then(() => {
        api.clearSession();
        progress.reset();
        this.setData({ user: null, wechat: null });
      });
  },
});
