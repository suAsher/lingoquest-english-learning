const api = require("../../lib/api");
const auth = require("../../lib/auth");
const progress = require("../../lib/progress");
const core = require("../../lib/core");

const minutes = () => wx.getStorageSync("lq.minutes") || 10;

Page({
  data: { user: null, loading: true, error: "", vocab: null, listen: null, ai: false, aiLeft: 0, busy: false },
  onShow() {
    this.refresh();
  },
  onPullDownRefresh() {
    this.refresh(true).then(() => wx.stopPullDownRefresh());
  },
  async refresh(force = false) {
    const user = await api.currentUser();
    this.setData({ user, error: "" });
    try {
      const { progress: record } = await progress.load(force);
      const state = record.vocab || core.createVocabState();
      const plan = core.buildSession(state, progress.today(), minutes());
      const nextId = core.nextEpisodeId(record.listen);
      let listen = null;
      if (nextId) {
        const { storyId, n } = core.parseEpisodeId(nextId);
        const story = core.listenCatalog.find((item) => item.id === storyId);
        const episode = story && story.episodes.find((item) => item.n === n);
        if (episode)
          listen = {
            id: nextId,
            story: story.titleZh,
            title: `第 ${n} 集 · ${episode.titleZh}`,
            done: core.doneCount(record.listen),
          };
      }
      this.setData({
        loading: false,
        vocab: { reviews: plan.reviews.length, fresh: plan.fresh.length, known: Object.keys(state.cards).length },
        listen,
      });
    } catch (error) {
      this.setData({ loading: false, error: error.message });
    }
    if (!user) return this.setData({ ai: false });
    // The AI entry appears only when the server allows AI in the mini program.
    api
      .request("/api/me/roleplay/capabilities")
      .then((caps) => this.setData({ ai: caps.enabled, aiLeft: caps.remainingTurns }))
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
