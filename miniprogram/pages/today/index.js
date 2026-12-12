const api = require("../../lib/api");
const auth = require("../../lib/auth");
const progress = require("../../lib/progress");
const core = require("../../lib/core");

const minutes = () => {
  const value = Number(wx.getStorageSync("lq.minutes"));
  return [5, 10, 20].includes(value) ? value : 10;
};

Page({
  data: {
    user: null,
    loading: true,
    error: "",
    vocab: null,
    listen: null,
    ai: false,
    aiLeft: 0,
    busy: false,
    reviews: [],
  },
  onShow() {
    this.refresh();
  },
  onHide() {
    if (this.unsubscribe) this.unsubscribe();
  },
  onUnload() {
    this.onHide();
  },
  retry() {
    return progress.retry(this.store);
  },
  onPullDownRefresh() {
    this.refresh(true).then(() => wx.stopPullDownRefresh());
  },
  async refresh(force = false) {
    const user = await api.currentUser();
    this.setData({ user, error: "" });
    try {
      const store = progress.open();
      if (this.store !== store)
        this.setData({
          listen: null,
          vocab: null,
          ai: false,
          pending: false,
          starter: null,
          reading: null,
          reviews: [],
          pendingTitle: null,
          draft: null,
          finished: 0,
          warmup: false,
        });
      this.store = store;
      if (this.unsubscribe) this.unsubscribe();
      this.unsubscribe = progress.watch(store, (patch) => {
        const synced = this.data.pending && !patch.pending;
        this.setData(patch);
        if (synced && !this.data.loading) this.refresh();
      });
      const { progress: record } = await progress.load(force, store);
      if (store !== this.store) return;
      const dashboard = core.studyToday(record, progress.today(), minutes());
      const draft = core.loadDraftAnswers(
        wx.getStorageSync(core.placementDraftKey(store.id)),
      );
      const nextId = core.nextEpisodeId(record.listen);
      let listen = null;
      if (nextId) {
        const { storyId, n } = core.parseEpisodeId(nextId);
        const story = core.listenCatalog.find((item) => item.id === storyId);
        const episode = story && story.episodes.find((item) => item.n === n);
        if (episode)
          listen = {
            id: nextId,
            started: Boolean(record.listen && record.listen.episodes[nextId]?.blind),
            story: story.titleZh,
            title: `第 ${n} 集 · ${episode.titleZh}`,
            done: core.doneCount(record.listen),
          };
      }
      this.setData({
        loading: false,
        ...dashboard,
        reviews: dashboard.reviews.map((r) => ({
          ...r,
          key: [r.id, r.kind, r.index].join("-"),
        })),
        draft: draft ? core.draftAnswered(draft) : null,
        total: core.placementTotal,
        listen,
      });
    } catch (error) {
      this.setData({ loading: false, error: error.message });
    }
    if (!user) return this.setData({ ai: false });
    // The AI entry appears only when the server allows AI in the mini program.
    api
      .request("/api/me/roleplay/capabilities")
      .then((caps) =>
        this.setData({ ai: caps.enabled, aiLeft: caps.remainingTurns }),
      )
      .catch(() => this.setData({ ai: false }));
  },
  async oneTap() {
    if (this.data.busy) return;
    this.setData({ busy: true, error: "" });
    try {
      await auth.wechatOneTap();
      await this.refresh(true);
    } catch (error) {
      this.setData({ error: error.message });
    } finally {
      this.setData({ busy: false });
    }
  },
  login() {
    wx.navigateTo({ url: "/pages/login/index" });
  },
  placement() {
    wx.setStorageSync("lq.startPlacement", true);
    this.vocab();
  },
  starter() {
    wx.navigateTo({ url: "/pages/starter/index" });
  },
  reader() {
    const r = this.data.reading;
    wx.navigateTo({ url: "/pages/reader/index?id=" + (r.pending || r.id) });
  },
  review(event) {
    const r = this.data.reviews[event.currentTarget.dataset.index];
    if (!r) return;
    wx.navigateTo({
      url: `/pages/episode/index?id=${r.id}&review=${r.kind}&index=${r.index}`,
    });
  },
  scripts() {
    wx.navigateTo({ url: "/pages/scripts/index" });
  },
  vocab() {
    wx.switchTab({ url: "/pages/vocab/index" });
  },
  listen() {
    const { listen } = this.data;
    if (listen) wx.navigateTo({ url: `/pages/episode/index?id=${listen.id}` });
    else wx.switchTab({ url: "/pages/listen/index" });
  },
  ai() {
    wx.navigateTo({ url: "/pages/ai/index" });
  },
});
