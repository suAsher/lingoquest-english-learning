const api = require("../../lib/api");
const core = require("../../lib/core");
const haptic = require("../../lib/haptic");
const { send } = require("../../lib/report");

const day = (value) => {
  const date = new Date(value);
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
};

Page({
  data: {
    kinds: core.FEEDBACK_KINDS,
    max: core.FEEDBACK_MAX,
    notice: core.FEEDBACK_NOTICE,
    signedIn: false,
    kind: "bug",
    hint: core.FEEDBACK_KINDS[0].hint,
    text: "",
    ready: false,
    items: null,
    busy: false,
    error: "",
    sent: false,
  },
  onShow() {
    const signedIn = Boolean(api.session().token);
    this.setData({ signedIn, error: "", ...(signedIn ? {} : { items: null }) });
    if (signedIn) return this.load();
  },
  async load() {
    const { token } = api.session();
    try {
      const { items, unread } = await api.request("/api/me/feedback");
      // Signing out while this was on its way must not show the old account's items.
      if (api.session().token !== token) return;
      this.setData({
        items: items.map((item) => ({
          ...item,
          title: core.feedbackKind(item.kind) + (item.where ? " · " + item.where : ""),
          state: core.feedbackStatus(item.status),
          day: day(item.createdAt),
        })),
      });
      // The marks stay on this screen; only the reminder on 我的 is cleared.
      if (unread) api.request("/api/me/feedback/seen", { method: "POST", data: {} }).catch(() => {});
    } catch (error) {
      this.setData({ error: error.message, signedIn: Boolean(api.session().token) });
    }
  },
  pick(event) {
    const { id } = event.currentTarget.dataset;
    haptic.tap();
    this.setData({ kind: id, hint: core.FEEDBACK_KINDS.find((item) => item.id === id).hint });
  },
  input(event) {
    const text = event.detail.value;
    this.setData({ text, ready: Boolean(text.trim()), sent: false, error: "" });
  },
  async submit() {
    const { kind, busy } = this.data;
    const text = this.data.text.trim();
    if (busy || !text) return;
    // The same words keep the same number, so trying again never files them twice.
    const key = kind + text;
    if (!this.last || this.last.key !== key) this.last = { key, requestId: api.uuid() };
    this.setData({ busy: true, error: "" });
    try {
      await send({ requestId: this.last.requestId, kind, text, where: "" });
      this.last = null;
      haptic.done();
      this.setData({ text: "", ready: false, sent: true });
      await this.load();
    } catch (error) {
      this.setData({ error: error.message, signedIn: Boolean(api.session().token) });
    }
    this.setData({ busy: false });
  },
  remove(event) {
    const { id } = event.currentTarget.dataset;
    wx.showModal({
      title: "删除这条反馈",
      content: "删除后，你和管理员都看不到它了。",
      confirmText: "删除",
      success: ({ confirm }) => {
        if (!confirm) return;
        return api
          .request("/api/me/feedback/" + id, { method: "DELETE", data: {} })
          .then(() => this.load())
          .catch((error) => this.setData({ error: error.message }));
      },
    });
  },
  login() {
    wx.navigateTo({ url: "/pages/login/index" });
  },
});
