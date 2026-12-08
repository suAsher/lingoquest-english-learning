const api = require("../../lib/api");
const progress = require("../../lib/progress");
const core = require("../../lib/core");

Page({
  data: { signedIn: false, stories: [], next: "", error: "" },
  async onShow() {
    const signedIn = Boolean(api.session().token);
    let listen;
    if (signedIn) {
      try {
        listen = (await progress.load()).progress.listen;
      } catch (error) {
        this.setData({ error: error.message });
      }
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
          level: episode.level === "L1" ? "慢速" : "正常",
          done: Boolean(episodes[id] && episodes[id].done),
        };
      }),
    }));
    this.setData({ signedIn, stories, next: signedIn ? core.nextEpisodeId(listen) || "" : "" });
  },
  open(event) {
    if (!this.data.signedIn) return wx.navigateTo({ url: "/pages/login/index" });
    wx.navigateTo({ url: `/pages/episode/index?id=${event.currentTarget.dataset.id}` });
  },
});
