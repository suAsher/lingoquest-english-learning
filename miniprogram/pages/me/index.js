const api = require("../../lib/api");
const auth = require("../../lib/auth");
const progress = require("../../lib/progress");
const config = require("../../config");

Page({
  data: { user: null, wechat: null, version: config.version, webUrl: config.webUrl, error: "", username: "", password: "", busy: false },
  async onShow() {
    const user = await api.currentUser();
    this.setData({ user, username: user && user.passwordSet === false ? user.username : "" });
    if (user)
      api
        .request("/api/me/wechat")
        .then((wechat) => this.setData({ wechat }))
        .catch(() => this.setData({ wechat: null }));
  },
  input(event) {
    this.setData({ [event.currentTarget.dataset.field]: event.detail.value, error: "" });
  },
  setPassword() {
    if (this.data.busy) return;
    this.setData({ busy: true, error: "" });
    api
      .request("/api/me/password/set", {
        method: "POST",
        data: { username: this.data.username.trim(), password: this.data.password },
      })
      .then((result) => {
        wx.setStorageSync("lq.user", result.user);
        this.setData({ user: { ...this.data.user, ...result.user }, password: "" });
        wx.navigateTo({ url: `/pages/code/index?code=${encodeURIComponent(result.resetCode)}` });
      })
      .catch((error) => this.setData({ error: error.message }))
      .then(() => this.setData({ busy: false }));
  },
  oneTap() {
    if (this.data.busy) return;
    this.setData({ busy: true, error: "" });
    auth
      .wechatOneTap()
      .then(() => this.onShow())
      .catch((error) => this.setData({ error: error.message }))
      .then(() => this.setData({ busy: false }));
  },
  bind() {
    if (this.data.busy) return;
    this.setData({ busy: true, error: "" });
    auth
      .bindWechat()
      .then((wechat) => this.setData({ wechat }))
      .catch((error) => this.setData({ error: error.message }))
      .then(() => this.setData({ busy: false }));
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
