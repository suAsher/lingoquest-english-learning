const core = require("../../lib/core");
const update = require("../../lib/update");
const api = require("../../lib/api");
const auth = require("../../lib/auth");
const progress = require("../../lib/progress");
const config = require("../../config");
const { reviewUrl, savedUrl } = require("../../lib/listen-action");
const checkConnection = require("../../lib/connection-check");
const recovery = require("../../lib/recovery-code");
const { askReview } = require("../../lib/day");
const { stand } = require("../../lib/bar");
const copy = require("../../lib/copy");

/** When the account was made, so that a learner can tell it is the same one as before. */
function sinceOf(user) {
  const made = user && user.createdAt ? new Date(user.createdAt) : null;
  return made && !isNaN(made) ? `${made.getFullYear()} 年 ${made.getMonth() + 1} 月 ${made.getDate()} 日` : "";
}

const two = (value) => String(value).padStart(2, "0");
/** "今天 14:32", "昨天 09:10", "12 月 30 日 08:00". */
function timeText(at) {
  const time = new Date(at);
  const clock = `${two(time.getHours())}:${two(time.getMinutes())}`;
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86400000);
  return days === 0 ? `今天 ${clock}` : days === 1 ? `昨天 ${clock}` : `${time.getMonth() + 1} 月 ${time.getDate()} 日 ${clock}`;
}

Page({
  data: {
    sync: null,
    avatarSrc: "",
    since: "",
    user: null,
    wechat: null,
    version: config.version,
    channel: config.env === "trial" ? "体验版" : config.env === "develop" ? "开发版" : "正式版",
    checking: false,
    connection: null,
    webUrl: config.webUrl,
    webHost: config.webUrl.replace(/^https?:\/\//, "").replace(/\/$/, ""),
    syncing: false,
    error: "",
    username: "",
    password: "",
    busy: false,
    bookCount: 0,
    replies: 0,
    today: null,
    groups: [],
    openGroup: "",
    openPart: "",
    webForm: false,
  },
  /** Whether this phone and the account hold the same. */
  showSync(store) {
    if (!store.id) return this.setData({ sync: null });
    const { at, waiting, error, saving } = progress.syncState(store);
    // Within the same minute the clock would look as if nothing had happened.
    this.setData({ sync: {
      text: saving ? "正在同步…" : waiting ? `有 ${waiting} 条记录还只在本机` : at ? (Date.now() - at < 60000 ? "刚刚同步过" : `上次同步 ${timeText(at)}`) : "还没有同步过",
      late: Boolean(waiting || error), error,
    } });
  },
  /** Always asks the account, also when nothing waits here: the time shown is that of this very check. */
  async syncNow() {
    if (this.data.syncing) return;
    const store = progress.open();
    this.setData({ syncing: true });
    const { ok, message } = await progress.sync(store);
    if (this.unloaded) return;
    this.setData({ syncing: false });
    this.showSync(store);
    // Something may have come from the website or another device.
    if (ok) this.fill((await progress.load(false, store)).progress);
    wx.showToast({ title: ok ? "已同步" : message, icon: "none" });
  },
  /** What waits to be practised, from the record. */
  fill(record) {
    const day = progress.today();
    const [today, ...rest] = core.dueGroups(core.studyToday(record, day, 10), day);
    const groups = rest.map((group) => ({
      ...group, words: (group.parts.find(({ id }) => id === "words") || {}).count || 0,
      summary: group.parts.map(({ name, count, unit }) => `${name} ${count} ${unit}`).join("，"),
    }));
    this.setData({ today, groups, bookCount: core.savedCount(record.vocab) });
  },
  /** One of a kind opens at once, several are listed below. Words have their own page. */
  openPart(event) {
    const { part, count } = event.currentTarget.dataset;
    if (part === "words") {
      askReview();
      return wx.switchTab({ url: "/pages/vocab/index" });
    }
    if (Number(count) > 1) return this.setData({ openPart: this.data.openPart === part ? "" : part });
    const index = this.data.today.items.findIndex((item) => item.part === part);
    this.openDue({ currentTarget: { dataset: { group: "today", index } } });
  },
  /** One group at a time, so that the list stays short. */
  toggleGroup(event) {
    const { id } = event.currentTarget.dataset;
    this.setData({ openGroup: this.data.openGroup === id ? "" : id });
  },
  openDue(event) {
    const { group, index } = event.currentTarget.dataset;
    const { kind, id, review, phrase } = [this.data.today, ...this.data.groups].find((item) => item.id === group).items[index];
    wx.navigateTo({ url: phrase ? savedUrl(phrase) : review ? reviewUrl(review) : `/pages/reader/index?id=${id}&${kind === "aloud" ? "aloud" : "retry"}=1` });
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
      since: sinceOf(user),
      wechat: null,
      error: "",
      today: null,
      groups: [],
      bookCount: 0,
      replies: 0,
      username: user && user.passwordSet === false ? user.username : "",
      avatarSrc: user && user.avatarUrl ? config.apiBase + user.avatarUrl : "",
    });
    try {
      const store = progress.open();
      const { progress: record } = await progress.load(false, store);
      if (this.request !== request) return;
      this.showSync(store);
      this.fill(record);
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
    copy(this.data.webUrl, { byHand: `也可以在浏览器里输入 ${this.data.webHost}。` });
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
  /** What is not in the account yet is sent first. If that fails, the learner knows before leaving. */
  async logout() {
    const store = progress.open();
    if (store.id && store.ops.length) {
      this.setData({ busy: true });
      await progress.retry(store);
      this.setData({ busy: false });
      if (store.ops.length) {
        const { length } = store.ops;
        const leave = await new Promise((resolve) => wx.showModal({
          title: "还有记录没同步",
          content: `有 ${length} 条学习记录还没传到账号。现在退出，它们会留在这台设备，下次在这里登录这个账号时接着同步。`,
          confirmText: "仍然退出", cancelText: "先不退出",
          success: ({ confirm }) => resolve(confirm), fail: () => resolve(true),
        }));
        if (!leave) return this.showSync(store);
      }
    }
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
          today: null,
          groups: [],
          pendingId: null,
          bookCount: 0,
        });
        return this.onShow();
      });
  },
});
