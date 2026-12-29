const api = require("../../lib/api");
const auth = require("../../lib/auth");
const recovery = require("../../lib/recovery-code");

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
    quick: false,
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
    this.setData({ mode, title: TITLES[mode], password: "", resetCode: "", error: "" });
  },
  togglePassword() {
    this.setData({ showPassword: !this.data.showPassword });
  },
  /** `quick` keeps the reason next to the button that was tapped. */
  async run(task, quick = false) {
    if (this.data.busy) return;
    this.setData({ busy: true, error: "", quick });
    try {
      await task();
    } catch (error) {
      this.setData({ error: error.message });
    } finally {
      this.setData({ busy: false });
    }
  },
  async signedIn(data) {
    this.setData({ password: "", resetCode: "", showPassword: false });
    await auth.finishSignIn(data);
    if (data.resetCode) {
      recovery.open(data.resetCode, { id: data.user.id, token: data.sessionToken }, true);
      return;
    }
    wx.switchTab({ url: "/pages/today/index" });
  },
  oneTap() {
    this.run(async () => {
      await auth.wechatOneTap();
      wx.switchTab({ url: "/pages/today/index" });
    }, true);
  },
  submit() {
    const { mode, account, password, name, resetCode } = this.data;
    const value = account.trim();
    return this.run(async () => {
      // Same checks as the web page, so an empty or weak form explains itself at once.
      if (!value) throw new Error("请填写账号名");
      if (mode === "register" && !/^[A-Za-z][A-Za-z0-9_]{2,19}$/.test(value))
        throw new Error("账号名需要 3–20 位，以字母开头，只用字母、数字和下划线");
      if (mode === "recover" && !resetCode.trim()) throw new Error("请填写找回码");
      if (!password) throw new Error(mode === "login" ? "请填写密码" : "请设置新密码");
      if (mode !== "login") {
        if (password.length < 8) throw new Error("密码至少 8 位");
        if (/^\d+$/.test(password)) throw new Error("密码不能是纯数字");
        if (new Set(password).size < 4) throw new Error("密码至少要有 4 种不同的字符");
      }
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
