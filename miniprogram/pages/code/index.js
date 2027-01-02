const recovery = require("../../lib/recovery-code");
const copy = require("../../lib/copy");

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
    copy(this.data.code, { byHand: "也可以照着屏幕抄下来。" });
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
