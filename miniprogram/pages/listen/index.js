const { listenAction, listenCard, pinsOf, nextListenId, reviewUrl } = require("../../lib/listen-action");
const api = require("../../lib/api");
const progress = require("../../lib/progress");
const core = require("../../lib/core");
const { leadPhoto } = require("../../lib/cast");
const haptic = require("../../lib/haptic");
const { stand } = require("../../lib/bar");

const LEVELS = { foundation: "基础短文", sentences: "句型练习", connected: "连贯阅读", school: "校园中长文" };

/** The same words as in the list of the reading page. */
function readingStatus(id, entry) {
  if (!core.begun(entry)) return ""; // its word list alone is not reading
  const wrong = core.wrongQuestions(id, entry).length;
  if (wrong) return wrong + " 题待练";
  if (entry.pendingAloud) return "待补朗读";
  return entry.step === "summary" || entry.checks.length || (entry.quietDays || []).length ? "已读" : "继续读";
}
/** Texts under the level they belong to, in reading order. */
function textGroups(entries = {}) {
  const groups = Object.entries(LEVELS).map(([key, title]) => ({ key, title, list: [] }));
  for (const p of core.readerPassages)
    groups.find((g) => g.key === (core.isSchoolText(p.id) ? "school" : p.stage)).list.push({
      id: p.id, title: p.titleZh, en: p.titleEn, words: core.passageWords(p), status: readingStatus(p.id, entries[p.id]),
    });
  return groups;
}

/** The pinholes on the ticket are the sentences of this one episode, and that is said below them. */
const progressOf = (card) => ({
  pins: pinsOf(card),
  progress: card.heard >= card.lines ? `${card.lines} 句都听过了，接着做就好` : card.heard > 0 ? `听到第 ${card.heard + 1} 句，共 ${card.lines} 句` : `${card.chosen ? `选了 ${card.chosen} 题，还没开始听。` : ""}这一集共 ${card.lines} 句`,
});

Page({
  // Ten series is a long list: each is folded except the one with your next episode.
  data: { side: "listen", texts: [], photos: true, signedIn: false, stories: [], next: "", error: "", expanded: {}, reviews: [], favorites: [] },
  onShow() {
    stand(this, 2);
    return this.refresh();
  },
  async refresh() {
    const signedIn = Boolean(api.session().token);
    this.setData({ signedIn });
    let record;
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
      record = (await progress.load(false, store)).progress;
      if (this.store !== store) return;
      this.setData({ error: "" });
    } catch (error) {
      this.setData({ error: error.message });
      return;
    } finally {
      this.loading = false;
    }
    const { listen } = record;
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
      photo: leadPhoto(story.id),
      done: core.doneCount(listen, story.id),
      total: story.episodes.length,
      episodes: story.episodes.map((episode) => {
        const id = core.episodeId(story.id, episode.n);
        const entry = episodes[id] || {};
        names[id] = `${story.titleZh} · 第 ${episode.n} 集`;
        if (entry.favorite) favorites.push({ id, title: episode.titleZh, source: names[id] });
        const level = episode.level === "L1" ? "慢速" : episode.level === "L3" ? "自然" : "正常";
        if (id === next) resume = {
          title: episode.titleZh, en: episode.titleEn, source: `${story.titleZh} · 第 ${episode.n} 集，共 ${story.episodes.length} 集`, level,
          action: listenAction(this.store.id, id, entry), ...progressOf(listenCard(this.store.id, listen, id)),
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
      ...item, key: item.id + item.kind + item.index + item.label, source: names[item.id],
    }));
    this.setData({ signedIn, stories, next, expanded, resume, reviews, favorites, texts: textGroups(record.reader?.passages) });
  },
  onHide() {
    stand(this, 2);
    if (this.unsubscribe) this.unsubscribe();
  },
  onUnload() {
    this.onHide();
  },
  retry() {
    return progress.retry(this.store);
  },
  /** Kept while the app is open, not longer. */
  choose(event) {
    haptic.tap();
    this.setData({ side: event.currentTarget.dataset.side });
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  noPhotos() {
    this.setData({ photos: false });
  },
  read(event) {
    wx.navigateTo({ url: `/pages/reader/index?id=${event.currentTarget.dataset.id}` });
  },
  toggleFavorites() {
    this.setData({ allFavorites: !this.data.allFavorites });
  },
  toggleReviews() {
    this.setData({ allReviews: !this.data.allReviews });
  },
  review(event) {
    const item = this.data.reviews[event.currentTarget.dataset.index];
    wx.navigateTo({ url: reviewUrl(item) });
  },
  toggle(event) {
    const id = event.currentTarget.dataset.story;
    this.setData({ [`expanded.${id}`]: !this.data.expanded[id] });
  },
  open(event) {
    wx.navigateTo({ url: `/pages/episode/index?id=${event.currentTarget.dataset.id}&main=1` });
  },
});
