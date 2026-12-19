const recovery = require("../../lib/recovery-code");

Page({
  data: { code: "", kept: false },
  onLoad() {
    const transfer = recovery.take();
    if (!transfer) return;
    this.owner = transfer.owner;
    this.setData({ code: transfer.code });
  },
  onShow() {
    if (this.data.code && !recovery.current(this.owner)) this.clear();
  },
  onUnload() {
    this.clear();
  },
  clear() {
    this.owner = null;
    this.setData({ code: "", kept: false });
  },
  copy() {
    if (!this.data.code || !recovery.current(this.owner)) return this.clear();
    wx.setClipboardData({ data: this.data.code });
  },
  toggle(event) {
    this.setData({ kept: event.detail.value.length > 0 });
  },
  done() {
    if (this.data.code && !this.data.kept) return;
    this.clear();
    wx.switchTab({ url: "/pages/today/index" });
  },
});
