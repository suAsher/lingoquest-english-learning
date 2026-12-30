const core = require("../../lib/core");
const content = require("../../lib/content");
const progress = require("../../lib/progress");
const haptic = require("../../lib/haptic");
const { nextStep, openItem, dailyWords } = require("../../lib/growth-links");

const WEEKDAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
const VERBS = { 听过的场景: "听过", 读过的短文: "读过" };
/** What was done, as the first paragraph of a letter. */
const letter = (effort) => effort.map(({ label, text }) => (VERBS[label] || label) + text + "。").join("");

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
    const report = core.weekReport(this.record, progress.today(), choice, dailyWords());
    const words = report.solid.length ? await content.loadWords() : [];
    if (this.request !== request) return;
    this.report = report;
    this.setData({
      loading: false, error: "", choice,
      report: {
        ...report,
        letter: letter(report.effort),
        weekdays: core.weekGoal(this.record, report.to).dots.flatMap(({ done }, i) => (done ? [WEEKDAYS[i]] : [])).join("、"),
        words: report.solid.map((rank) => words[rank - 1]).filter(Boolean).map(({ word, zh }) => ({ word, zh })),
        corrected: report.corrected.map(({ key, title, label, day }) => ({ key, title, label, day })),
        pair: report.pair && report.pair.headline,
        next: { text: report.next.text, action: report.next.action },
      },
    });
  },
  choose(event) {
    haptic.tap();
    return this.show(event.currentTarget.dataset.choice).catch((error) => this.setData({ error: error.message }));
  },
  showWords() {
    this.setData({ allWords: true });
  },
  item(event) {
    openItem(this.report.corrected[event.currentTarget.dataset.index], this.record);
  },
  /** The results themselves, not another new task. */
  results(event) {
    const id = event.currentTarget.dataset.id;
    const route = id ? core.routeSteps.some((step) => step.id === id) : this.report.sceneFrom === "route";
    wx.navigateTo({ url: route ? "/pages/route/index?view=results" : "/pages/challenge/index?view=results" });
  },
  nextStep() {
    nextStep(this.report.next, this.record);
  },
});
