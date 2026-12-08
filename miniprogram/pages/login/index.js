const api = require("../../lib/api");
const progress = require("../../lib/progress");

const TITLES = {
  login: "欢迎回来",
  register: "创建账号",
  recover: "用找回码重设密码",
  wechatNew: "绑定网页账号",
};

Page({
  data: {
    mode: "login",
    title: TITLES.login,
    wechat: false,
    ticket: "",
    wechatChoice: "bind",
    firstVisit: false,
    account: "",
    password: "",
    name: "",
    resetCode: "",
    showPassword: false,
    busy: false,
    error: "",
  },
  onLoad() {
    const config = getApp().globalData.config;
    if (config) this.setData({ wechat: Boolean(config.wechatLogin) });
    else
      api.request("/api/config").then((value) => this.setData({ wechat: Boolean(value.wechatLogin) })).catch(() => {});
  },
  input(event) {
    this.setData({ [event.currentTarget.dataset.field]: event.detail.value, error: "" });
  },
  go(event) {
    const mode = event.currentTarget.dataset.mode;
    this.setData({ mode, title: TITLES[mode], password: "", error: "" });
  },
  togglePassword() {
    this.setData({ showPassword: !this.data.showPassword });
  },
  choose(event) {
    this.setData({ wechatChoice: event.currentTarget.dataset.choice, password: "", error: "" });
  },
  async run(task) {
    if (this.data.busy) return;
    this.setData({ busy: true, error: "" });
    try {
      await task();
    } catch (error) {
      this.setData({ error: error.message });
    } finally {
      this.setData({ busy: false });
    }
  },
  signedIn(data) {
    api.saveSession(data);
    progress.reset();
    if (data.resetCode) {
      wx.redirectTo({ url: `/pages/code/index?code=${encodeURIComponent(data.resetCode)}` });
      return;
    }
    wx.switchTab({ url: "/pages/today/index" });
  },
  submit() {
    const { mode, account, password, name, resetCode, ticket, wechatChoice } = this.data;
    const value = account.trim();
    this.run(async () => {
      if (mode === "login")
        return this.signedIn(await api.request("/api/auth/login", { method: "POST", data: { account: value, password } }));
      if (mode === "register")
        return this.signedIn(
          await api.request("/api/auth/register", {
            method: "POST",
            data: { username: value, password, ...(name.trim() ? { name: name.trim() } : {}) },
          }),
        );
      if (mode === "recover")
        return this.signedIn(
          await api.request("/api/auth/recover", {
            method: "POST",
            data: { account: value, resetCode: resetCode.trim(), password },
          }),
        );
      // A first WeChat visit: create a new account, or prove an existing one.
      return this.signedIn(
        await api.request(wechatChoice === "register" ? "/api/auth/wechat/register" : "/api/auth/wechat/bind", {
          method: "POST",
          data:
            wechatChoice === "register"
              ? { ticket, username: value, password, ...(name.trim() ? { name: name.trim() } : {}) }
              : { ticket, account: value, password },
        }),
      );
    });
  },
  quickStart() {
    this.run(async () =>
      this.signedIn(
        await api.request("/api/auth/wechat/register", { method: "POST", data: { ticket: this.data.ticket } }),
      ),
    );
  },
  bindExisting() {
    this.setData({ firstVisit: false, mode: "wechatNew", wechatChoice: "bind", title: TITLES.wechatNew, account: "", password: "" });
  },
  wechatLogin() {
    this.run(async () => {
      const { code } = await new Promise((resolve, reject) =>
        wx.login({ success: resolve, fail: () => reject(new Error("微信登录被取消或失败")) }),
      );
      const result = await api.request("/api/auth/wechat/login", { method: "POST", data: { code } });
      if (result.linked) return this.signedIn(result);
      // First visit: one more tap starts learning; binding a web account stays one choice away.
      this.setData({ firstVisit: true, ticket: result.ticket });
    });
  },
});
