Page({
  data: { code: "", kept: false },
  onLoad(query) {
    this.setData({ code: decodeURIComponent(query.code || "") });
  },
  copy() {
    wx.setClipboardData({ data: this.data.code });
  },
  toggle(event) {
    this.setData({ kept: event.detail.value.length > 0 });
  },
  done() {
    wx.switchTab({ url: "/pages/today/index" });
  },
});
