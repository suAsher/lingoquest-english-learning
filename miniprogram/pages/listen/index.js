const api = require("../../lib/api");
const progress = require("../../lib/progress");
const core = require("../../lib/core");

Page({
  // Nine series is a long list: each is folded except the one with your next episode.
  data: { signedIn: false, stories: [], next: "", error: "", expanded: {} },
  async onShow() {
    const signedIn = Boolean(api.session().token);
    let listen;
    try {
      listen = (await progress.load()).progress.listen;
    } catch (error) {
      this.setData({ error: error.message });
    }
    const episodes = (listen && listen.episodes) || {};
    const stories = core.listenCatalog.map((story) => ({
      id: story.id,
      titleZh: story.titleZh,
      titleEn: story.titleEn,
      introZh: story.introZh,
      done: core.doneCount(listen, story.id),
      total: story.episodes.length,
      episodes: story.episodes.map((episode) => {
        const id = core.episodeId(story.id, episode.n);
        return {
          id,
          n: episode.n,
          titleZh: episode.titleZh,
          level: episode.level === "L1" ? "慢速" : episode.level === "L3" ? "自然" : "正常",
          done: Boolean(episodes[id] && episodes[id].done),
        };
      }),
    }));
    const next = core.nextEpisodeId(listen) || "";
    const expanded = { ...this.data.expanded };
    if (next && !this.opened) {
      expanded[core.parseEpisodeId(next).storyId] = true;
      this.opened = true;
    }
    const started = Object.keys(episodes).length > 0;
    this.setData({ signedIn, stories, next, expanded, started });
  },
  toggle(event) {
    const id = event.currentTarget.dataset.story;
    this.setData({ [`expanded.${id}`]: !this.data.expanded[id] });
  },
  open(event) {
    wx.navigateTo({ url: `/pages/episode/index?id=${event.currentTarget.dataset.id}` });
  },
});
