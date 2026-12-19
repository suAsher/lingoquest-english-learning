const { listenAction, nextListenId } = require("../../lib/listen-action");
const api = require("../../lib/api");
const progress = require("../../lib/progress");
const core = require("../../lib/core");

Page({
  // Nine series is a long list: each is folded except the one with your next episode.
  data: { signedIn: false, stories: [], next: "", error: "", expanded: {}, reviews: [], favorites: [] },
  onShow() {
    return this.refresh();
  },
  async refresh() {
    const signedIn = Boolean(api.session().token);
    this.setData({ signedIn });
    let listen;
    try {
      const store = progress.open();
      if (store !== this.store) {
        this.opened = false;
        this.setData({ expanded: {}, stories: [], favorites: [], reviews: [], pending: false, next: "" });
      }
      if (this.unsubscribe) this.unsubscribe();
      this.store = store;
      this.unsubscribe = progress.watch(store, (patch) => {
        const synced = this.data.pending && !patch.pending;
        this.setData(patch);
        if (synced && !this.loading) this.refresh();
      });
      this.loading = true;
      listen = (await progress.load(false, store)).progress.listen;
      if (this.store !== store) return;
      this.setData({ error: "" });
    } catch (error) {
      this.setData({ error: error.message });
      return;
    } finally {
      this.loading = false;
    }
    const episodes = (listen && listen.episodes) || {};
    const next = nextListenId(this.store.id, listen) || "";
    let resume = null;
    const favorites = [];
    const names = {};
    const stories = core.listenCatalog.map((story) => ({
      id: story.id,
      titleZh: story.titleZh,
      titleEn: story.titleEn,
      introZh: story.introZh,
      done: core.doneCount(listen, story.id),
      total: story.episodes.length,
      episodes: story.episodes.map((episode) => {
        const id = core.episodeId(story.id, episode.n);
        const entry = episodes[id] || {};
        names[id] = `${story.titleZh} · 第 ${episode.n} 集`;
        if (entry.favorite) favorites.push({ id, title: episode.titleZh, source: names[id] });
        const level = episode.level === "L1" ? "慢速" : episode.level === "L3" ? "自然" : "正常";
        if (id === next) resume = {
          title: episode.titleZh, source: names[id], level,
          action: listenAction(this.store.id, id, entry),
        };
        return {
          id,
          n: episode.n,
          titleZh: episode.titleZh,
          level,
          done: Boolean(entry.done),
          skipped: Boolean(entry.skipped),
          favorite: Boolean(entry.favorite),
        };
      }),
    }));
    const expanded = { ...this.data.expanded };
    if (next && !this.opened) {
      expanded[core.parseEpisodeId(next).storyId] = true;
      this.opened = true;
    }
    const reviews = core.listenReviews(listen, progress.today()).map((item) => ({
      ...item, key: item.id + item.kind + item.index, source: names[item.id],
    }));
    this.setData({ signedIn, stories, next, expanded, resume, reviews, favorites });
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
  toggleFavorites() {
    this.setData({ allFavorites: !this.data.allFavorites });
  },
  toggleReviews() {
    this.setData({ allReviews: !this.data.allReviews });
  },
  review(event) {
    const item = this.data.reviews[event.currentTarget.dataset.index];
    wx.navigateTo({ url: `/pages/episode/index?id=${item.id}&review=${item.kind}&index=${item.index}` });
  },
  toggle(event) {
    const id = event.currentTarget.dataset.story;
    this.setData({ [`expanded.${id}`]: !this.data.expanded[id] });
  },
  open(event) {
    wx.navigateTo({ url: `/pages/episode/index?id=${event.currentTarget.dataset.id}` });
  },
});
