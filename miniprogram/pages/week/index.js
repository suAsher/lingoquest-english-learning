const core = require("../../lib/core");
const content = require("../../lib/content");
const progress = require("../../lib/progress");
const { nextStep, openItem } = require("../../lib/growth-links");

Page({
  data: { loading: true, error: "", choice: "", choices: core.WEEK_CHOICES, report: null },
  onShow() {
    return this.refresh();
  },
  onPullDownRefresh() {
    return this.refresh(true).then(() => wx.stopPullDownRefresh());
  },
  async refresh(force = false) {
    const request = (this.request = {});
    try {
      const store = progress.open();
      const { progress: record } = await progress.load(force, store);
      if (this.request !== request) return;
      this.record = record;
      // Last week is worth a look first, unless there is nothing in it.
      const choice = this.data.choice || (core.weekReport(record, progress.today(), "last").days ? "last" : "this");
      await this.show(choice, request);
    } catch (error) {
      if (this.request === request) this.setData({ loading: false, error: error.message });
    }
  },
  async show(choice, request = (this.request = {})) {
    const report = core.weekReport(this.record, progress.today(), choice);
    const words = report.solid.length ? await content.loadWords() : [];
    if (this.request !== request) return;
    this.report = report;
    this.setData({
      loading: false, error: "", choice,
      report: {
        ...report,
        words: report.solid.map((rank) => words[rank - 1]).filter(Boolean).map(({ word, zh }) => ({ word, zh })),
        corrected: report.corrected.map(({ key, title, label, day }) => ({ key, title, label, day })),
        scenes: report.scenes.map(({ task, day }) => ({ id: task.id, prompt: task.prompt, day })),
        pair: report.pair && report.pair.headline,
        next: { text: report.next.text, action: report.next.action },
      },
    });
  },
  choose(event) {
    return this.show(event.currentTarget.dataset.choice).catch((error) => this.setData({ error: error.message }));
  },
  item(event) {
    openItem(this.report.corrected[event.currentTarget.dataset.index], this.record);
  },
  challenge() {
    wx.navigateTo({ url: "/pages/challenge/index" });
  },
  nextStep() {
    nextStep(this.report.next, this.record);
  },
});
