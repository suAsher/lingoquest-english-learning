const api = require("../../lib/api");
const auth = require("../../lib/auth");

const TITLES = {
  login: "用账号密码登录",
  register: "创建账号",
  recover: "用找回码重设密码",
};

Page({
  data: {
    mode: "login",
    title: TITLES.login,
    account: "",
    password: "",
    name: "",
    resetCode: "",
    showPassword: false,
    busy: false,
    error: "",
    agreed: false,
  },
  toggleAgree(event) {
    this.setData({ agreed: event.detail.value.length > 0 });
  },
  openDoc(event) {
    wx.navigateTo({ url: `/pages/legal/index?doc=${event.currentTarget.dataset.doc}` });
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
  async signedIn(data) {
    await auth.finishSignIn(data);
    if (data.resetCode) {
      wx.redirectTo({ url: `/pages/code/index?code=${encodeURIComponent(data.resetCode)}` });
      return;
    }
    wx.switchTab({ url: "/pages/today/index" });
  },
  oneTap() {
    this.run(async () => {
      await auth.wechatOneTap();
      wx.switchTab({ url: "/pages/today/index" });
    });
  },
  submit() {
    const { mode, account, password, name, resetCode } = this.data;
    const value = account.trim();
    this.run(async () => {
      if (mode === "login")
        return this.signedIn(await api.request("/api/auth/login", { method: "POST", data: { account: value, password } }));
      if (mode === "register" && !this.data.agreed)
        throw new Error("请先阅读并勾选同意《用户协议》和《隐私政策》");
      if (mode === "register") wx.setStorageSync("lq.consent", require("../../lib/core").LEGAL_VERSION);
      if (mode === "register")
        return this.signedIn(
          await api.request("/api/auth/register", {
            method: "POST",
            data: { username: value, password, ...(name.trim() ? { name: name.trim() } : {}) },
          }),
        );
      return this.signedIn(
        await api.request("/api/auth/recover", {
          method: "POST",
          data: { account: value, resetCode: resetCode.trim(), password },
        }),
      );
    });
  },
});
