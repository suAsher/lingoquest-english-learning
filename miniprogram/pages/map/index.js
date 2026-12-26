const core = require("../../lib/core");
const progress = require("../../lib/progress");

// The map and one place are separate visits, so going back returns to the map.
Page({
  data: { loading: true, error: "", report: null, place: null },
  onLoad({ place } = {}) {
    this.place = place;
  },
  async onShow() {
    try {
      const { progress: record } = await progress.load();
      const report = core.mapReport(record);
      const place = report.places.find(({ id }) => id === this.place) || null;
      if (place) wx.setNavigationBarTitle({ title: place.title });
      this.setData({
        loading: false, error: "", place,
        report: place ? null : { ...report, places: report.places.map(({ episodes, ...item }) => item) },
      });
    } catch (error) {
      this.setData({ loading: false, error: error.message });
    }
  },
  visit(event) {
    wx.navigateTo({ url: "/pages/map/index?place=" + event.currentTarget.dataset.id });
  },
  episode(event) {
    wx.navigateTo({ url: "/pages/episode/index?id=" + event.currentTarget.dataset.id });
  },
  route() {
    wx.navigateTo({ url: "/pages/route/index" });
  },
});
