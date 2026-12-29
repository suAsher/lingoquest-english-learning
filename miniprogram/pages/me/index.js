const core = require("../../lib/core");
const update = require("../../lib/update");
const api = require("../../lib/api");
const auth = require("../../lib/auth");
const progress = require("../../lib/progress");
const config = require("../../config");
const { reviewUrl } = require("../../lib/listen-action");
const checkConnection = require("../../lib/connection-check");
const recovery = require("../../lib/recovery-code");
const { stand } = require("../../lib/bar");

Page({
  data: {
    avatarSrc: "",
    user: null,
    wechat: null,
    version: config.version,
    channel: config.env === "trial" ? "体验版" : config.env === "develop" ? "开发版" : "正式版",
    checking: false,
    connection: null,
    webUrl: config.webUrl,
    error: "",
    username: "",
    password: "",
    busy: false,
    reviews: [],
    mistakes: [],
    aloudList: [],
    bookCount: 0,
    replies: 0,
    due: [],
    allDue: false,
    webForm: false,
  },
  /** Two things to practise are enough at first sight; the rest is one tap away. */
  toggleDue() {
    this.setData({ allDue: !this.data.allDue });
  },
  openDue(event) {
    this[event.currentTarget.dataset.kind](event);
  },
  toggleWebForm() {
    this.setData({ webForm: !this.data.webForm, error: "" });
  },
  photoNote() {
    wx.showModal({
      title: "关于头像",
      content: "点头像可更换图片。持有头像链接的人可以查看图片，请勿使用含个人隐私的照片。",
      showCancel: false,
      confirmText: "知道了",
    });
  },
  async checkConnection() {
    if (this.data.checking) return;
    this.setData({ checking: true, connection: null });
    const connection = await checkConnection();
    if (!this.unloaded) this.setData({ checking: false, connection });
  },
  onUnload() {
    this.unloaded = true;
    this.request = null;
  },
  review(event) {
    const r = this.data.reviews[event.currentTarget.dataset.index];
    if (!r) return;
    wx.navigateTo({ url: reviewUrl(r) });
  },
  aloud(event) {
    wx.navigateTo({ url: "/pages/reader/index?id=" + event.currentTarget.dataset.id + "&aloud=1" });
  },
  mistake(event) {
    wx.navigateTo({ url: "/pages/reader/index?id=" + event.currentTarget.dataset.id + "&retry=1" });
  },
  growth() {
    wx.navigateTo({ url: "/pages/growth/index" });
  },
  feedback() {
    wx.navigateTo({ url: "/pages/feedback/index" });
  },
  scripts() {
    wx.navigateTo({ url: "/pages/scripts/index" });
  },
  book() {
    wx.setStorageSync("lq.openBook", true);
    wx.switchTab({ url: "/pages/vocab/index" });
  },
  onHide() {
    stand(this, 3);
  },
  async onShow() {
    stand(this, 3);
    update.offer();
    const request = (this.request = {});
    const user = await api.currentUser();
    if (this.request !== request) return;
    this.setData({
      user,
      wechat: null,
      error: "",
      reviews: [],
      mistakes: [],
      aloudList: [],
      due: [],
      bookCount: 0,
      replies: 0,
      username: user && user.passwordSet === false ? user.username : "",
      avatarSrc: user && user.avatarUrl ? config.apiBase + user.avatarUrl : "",
    });
    try {
      const store = progress.open();
      const { progress: record } = await progress.load(false, store);
      if (this.request !== request) return;
      const { reviews, readingTasks } = core.studyToday(
        record,
        progress.today(),
        10,
      );
      this.setData({
        reviews: reviews.map((r) => ({
          ...r,
          key: [r.id, r.kind, r.index, r.label].join("-"),
        })),
        mistakes: readingTasks.mistakes,
        aloudList: readingTasks.aloud,
        due: [
          ...readingTasks.mistakes.map(({ id, title, wrong }) => ({ kind: "mistake", id, name: `《${title}》${wrong} 题待练`, note: "阅读错题，现在练" })),
          ...reviews.map((r, index) => ({ kind: "review", index, name: r.label, note: `${r.source} · ${r.when}` })),
          ...readingTasks.aloud.map(({ id, title }) => ({ kind: "aloud", id, name: `补朗读《${title}》`, note: "可选" })),
        ].map((item, key) => ({ ...item, key })),
        bookCount: core.savedCount(record.vocab),
      });
    } catch (error) {
      if (this.request !== request) return;
      this.setData({ error: error.message });
    }
    if (user)
      api
        .request("/api/me/feedback")
        .then(({ unread }) => {
          if (this.request === request) this.setData({ replies: unread });
        })
        .catch(() => {});
    if (user)
      api
        .request("/api/me/wechat")
        .then((wechat) => {
          if (this.request === request) this.setData({ wechat });
        })
        .catch(() => {
          if (this.request === request) this.setData({ wechat: null });
        });
  },
  input(event) {
    this.setData({
      [event.currentTarget.dataset.field]: event.detail.value,
      error: "",
    });
  },
  setPassword() {
    if (this.data.busy) return;
    const owner = { id: this.data.user?.id, token: api.session().token };
    if (!recovery.current(owner)) return this.onShow();
    this.setData({ busy: true, error: "" });
    return api
      .request("/api/me/password/set", {
        method: "POST",
        data: {
          username: this.data.username.trim(),
          password: this.data.password,
        },
      })
      .then((result) => {
        if (this.unloaded || result.user.id !== owner.id || !recovery.current(owner)) return;
        wx.setStorageSync("lq.user", result.user);
        this.setData({
          user: { ...this.data.user, ...result.user },
          password: "",
        });
        recovery.open(result.resetCode, owner, false);
      })
      .catch((error) => this.setData({ error: error.message }))
      .then(() => this.setData({ busy: false }));
  },
  /** WeChat's own avatar picker: the picture is uploaded only after the learner chooses one. */
  chooseAvatar(event) {
    const path = event.detail && event.detail.avatarUrl;
    if (!path || this.data.busy) return;
    this.setData({ busy: true, error: "" });
    const compressed = new Promise((resolve) =>
      wx.compressImage({
        src: path,
        quality: 70,
        compressedWidth: 256,
        success: (r) => resolve(r.tempFilePath),
        fail: () => resolve(path),
      }),
    );
    compressed
      .then((file) => {
        const imageBase64 = wx
          .getFileSystemManager()
          .readFileSync(file, "base64");
        return api.request("/api/me/avatar", {
          method: "POST",
          data: { imageBase64 },
        });
      })
      .then((result) => this.showUser(result.user))
      .catch((error) => this.setData({ error: error.message }))
      .then(() => this.setData({ busy: false }));
  },
  /** The nickname field offers the WeChat nickname above the keyboard; saving is the learner's choice. */
  saveName(event) {
    const name = String(event.detail.value || "").trim();
    if (!name || !this.data.user || name === this.data.user.name) return;
    api
      .request("/api/me/profile", {
        method: "POST",
        data: { name: name.slice(0, 60) },
      })
      .then((result) => {
        this.showUser(result.user);
        wx.showToast({ title: "昵称已保存", icon: "none" });
      })
      .catch((error) => this.setData({ error: error.message }));
  },
  showUser(user) {
    const merged = { ...this.data.user, ...user };
    wx.setStorageSync("lq.user", merged);
    this.setData({
      user: merged,
      avatarSrc: merged.avatarUrl ? config.apiBase + merged.avatarUrl : "",
    });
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
  openDoc(event) {
    wx.navigateTo({
      url: `/pages/legal/index?doc=${event.currentTarget.dataset.doc}`,
    });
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
          .then(() =>
            this.setData({ wechat: { ...this.data.wechat, bound: false } }),
          )
          .catch((error) => this.setData({ error: error.message }));
      },
    });
  },
  logout() {
    return api
      .request("/api/auth/logout", { method: "POST", data: {} })
      .catch(() => {})
      .then(() => {
        api.clearSession();
        progress.reset();
        this.setData({
          user: null,
          wechat: null,
          password: "",
          username: "",
          avatarSrc: "",
          reviews: [],
          mistakes: [],
          aloudList: [],
          pendingId: null,
          bookCount: 0,
        });
        return this.onShow();
      });
  },
});
