const core = require("../../lib/core");
const progress = require("../../lib/progress");
const { leadPhoto } = require("../../lib/cast");
const { nextListenId, draftText } = require("../../lib/listen-action");

/** Where an unfinished challenge stands, as its page left it on this phone. */
function checkText(owner, id) {
  const saved = wx.getStorageSync("lq.check." + (owner || "guest") + "." + id);
  if (!saved || !Array.isArray(saved.picks)) return "";
  return `${saved.plays ? `听过 ${saved.plays} 遍` : `听到第 ${saved.line + 1} 句`}，做到第 ${saved.at + 1} 题，还没提交`;
}

// The map and one place are separate visits, so going back returns to the map.
Page({
  data: { photos: true, loading: true, error: "", report: null, place: null },
  onLoad({ place } = {}) {
    this.place = place;
  },
  async onShow() {
    try {
      const store = progress.open();
      const { progress: record } = await progress.load(false, store);
      const next = nextListenId(store.id, record.listen) || "";
      const here = next.split("-")[0];
      const report = core.mapReport(record);
      const found = report.places.find(({ id }) => id === this.place) || null;
      const number = (id) => core.parseEpisodeId(id).n;
      // One begun on this phone comes first, as on Today.
      const go = found && found.next && found.id === here ? next : found && found.next;
      const place = found && { ...found, next: go, nextN: go ? number(go) : 0, gap: found.gap && found.gap !== go ? found.gap : "", gapN: found.gap ? number(found.gap) : 0 };
      if (place) wx.setNavigationBarTitle({ title: place.title });
      // A challenge stands on the trail right after the episode it follows.
      const levels = place && place.episodes.flatMap((item) => [
        { ...item, text: (!item.heard && draftText(store.id, item.id)) || item.text, marks: [item.stars.heard && "听懂", item.stars.used && "会用", item.stars.said && "会说"].filter(Boolean).join(" · ") },
        ...place.checks.filter((check) => check.after === item.n).map((check) => ({ ...check, check: true, open: checkText(store.id, check.id) })),
      ]);
      this.setData({
        loading: false, error: "", place, levels, note: core.STAR_NOTE, most: place ? place.total * 3 : 0,
        report: place ? null : { ...report, places: report.places.map(({ episodes, checks, ...item }) => ({ ...item, photo: leadPhoto(item.id), here: item.id === here })) },
      });
    } catch (error) {
      this.setData({ loading: false, error: error.message });
    }
  },
  noPhotos() {
    this.setData({ photos: false });
  },
  visit(event) {
    wx.navigateTo({ url: "/pages/map/index?place=" + event.currentTarget.dataset.id });
  },
  episode(event) {
    wx.navigateTo({ url: "/pages/episode/index?main=1&id=" + event.currentTarget.dataset.id });
  },
  check(event) {
    wx.navigateTo({ url: "/pages/drills/check?id=" + event.currentTarget.dataset.id });
  },
  openRoute() {
    wx.navigateTo({ url: "/pages/route/index" });
  },
});
