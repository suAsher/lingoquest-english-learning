const core = require("../../lib/core");
const study = require("../../lib/study-page");
const progress = require("../../lib/progress");

const monthDay = (day) => `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;

const ACTIONS = { listen: "去听", read: "去读", speak: "去写" };

/** Results as holes, read from the report's own sentences. When those read otherwise, only the text is shown. */
function partView(part, index, parts) {
  const side = (label, found) => (found ? [{ label, text: `${found[1]}/${found[2]}`, holes: Array.from({ length: found[2] }, (_, i) => i < found[1]) }] : []);
  const now = side("这个月", /第一次独立答对 (\d+)\/(\d+)/.exec(part.text));
  const then = side("最早，同难度", now[0] && /记录是 (\d+)\/(\d+)/.exec(part.change || ""));
  return { ...part, action: ACTIONS[part.part], first: parts.findIndex(({ done }) => !done) === index, sides: [...then, ...now] };
}

// Each part happens on its usual page. This page only collects the three results.
Page({
  ...study,
  data: { loading: true, error: "", report: null },
  async onLoad() {
    try {
      await this.initStudy();
      this.show();
    } catch (error) {
      this.setData({ loading: false, error: error.message });
    }
  },
  async onShow() {
    if (!this.record || this.data.loading) return;
    try {
      this.record = (await progress.load(false, this.store)).progress;
      this.show();
    } catch (error) {
      this.setData({ error: error.message });
    }
  },
  show() {
    const report = core.monthReport(this.record, progress.today());
    this.setData({ loading: false, error: "", none: !report, report: report && { ...report, opens: monthDay(report.opens), parts: report.parts.map(partView) } });
  },
  save(event) {
    if (!progress.record(this.store, [{ t: "month", event }]) && !this.store.dirty) return false;
    this.record.month = core.applyMonth(this.record.month, event);
    progress.retry(this.store);
    this.show();
    return true;
  },
  start() {
    const { month } = this.data.report;
    this.save({ type: "open", month, ...core.pickMonth(this.record, progress.today()) });
  },
  skip() {
    if (this.save({ type: "skip", month: this.data.report.month })) wx.navigateBack();
  },
  open(event) {
    const { part, id } = this.data.report.parts[event.currentTarget.dataset.index];
    wx.navigateTo({
      url: part === "listen" ? `/pages/episode/index?id=${id}`
        : part === "read" ? `/pages/reader/index?id=${id}`
        : "/pages/challenge/index",
    });
  },
  challenge() {
    wx.navigateTo({ url: "/pages/challenge/index" });
  },
});
