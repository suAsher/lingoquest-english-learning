const { listenAction } = require("../../lib/listen-action");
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
    const request = (this.request = {});
    const user = await api.currentUser();
    if (this.request !== request) return;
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
      if (store !== this.store || request !== this.request) return;
      const day = progress.today();
      const dashboard = core.studyToday(record, day, minutes());
      const { starter, warmup, reading, reviews, finished, vocab } = dashboard;
      const studiedWords = record.vocab?.log?.[day];
      const { n = 0, r = 0, k = 0 } = studiedWords || {};
      const intro = starter.phase === "listen";
      // A fresh prompt immediately follows a completed warm-up. Don't present it as unfinished.
      const feature =
        starter.phase === "answer" ||
        starter.phase === "recall" ||
        (intro && !warmup && !finished && !(n + r + k) && !reading.started);
      const samePassage = Boolean(
        reading.pending && reading.pending === reading.id,
      );
      const draft = core.loadDraftAnswers(
        wx.getStorageSync(core.placementDraftKey(store.id)),
      );
      const nextId = core.nextEpisodeId(record.listen);
      let listen = null;
      if (nextId) {
        const { storyId, n } = core.parseEpisodeId(nextId);
        const story = core.listenCatalog.find((item) => item.id === storyId);
        const episode = story && story.episodes.find((item) => item.n === n);
        if (episode) {
          const action = listenAction(store.id, nextId, record.listen?.episodes[nextId]);
          listen = {
            id: nextId,
            started: action !== "开始听",
            action,
            story: story.titleZh,
            title: `第 ${n} 集 · ${episode.titleZh}`,
            done: core.doneCount(record.listen),
          };
        }
      }
      this.setData({
        loading: false,
        ...dashboard,
        highlight: feature && !(intro && listen?.started),
        samePassage,
        dueCount: reviews.filter((r) => r.due <= day).length,
        studying: Boolean(n + r + k),
        vocabCount: vocab.fresh + vocab.reviews,
        reviewLater: Boolean(reviews.length && reviews[0].due > day),
        reviews: dashboard.reviews.map((r) => ({
          ...r,
          key: [r.id, r.kind, r.index].join("-"),
        })),
        draft: draft ? core.draftAnswered(draft) : null,
        total: core.placementTotal,
        listen,
      });
    } catch (error) {
      if (this.request !== request) return;
      this.setData({ loading: false, error: error.message });
    }
    if (!user) return this.setData({ ai: false });
    // The AI entry appears only when the server allows AI in the mini program.
    api
      .request("/api/me/roleplay/capabilities")
      .then(
        (caps) =>
          this.request === request &&
          this.setData({ ai: caps.enabled, aiLeft: caps.remainingTurns }),
      )
      .catch(() => this.request === request && this.setData({ ai: false }));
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
    if (r.pending === r.id) return this.aloud();
    wx.navigateTo({ url: "/pages/reader/index?id=" + r.id });
  },
  aloud() {
    const id = this.data.reading?.pending;
    if (id) wx.navigateTo({ url: "/pages/reader/index?id=" + id + "&aloud=1" });
  },
  me() {
    wx.switchTab({ url: "/pages/me/index" });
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
