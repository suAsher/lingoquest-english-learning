const core = require("../../lib/core");
const content = require("../../lib/content");
const progress = require("../../lib/progress");
const lines = require("../../lib/growth-lines");
const situations = require("./situations");
const haptic = require("../../lib/haptic");
const { nextStep, openItem, dailyWords } = require("../../lib/growth-links");

const WEEKDAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
const VERBS = { 听过的场景: "听过", 读过的短文: "读过" };
/** What was done, as the first paragraph of a letter. */
const letter = (effort) => effort.map(({ label, text }) => (VERBS[label] || label) + text + "。").join("");

/** Alone at the first try has a mark of its own. Alone on a later day has another. */
const sealOf = ({ standing }) => (standing === "own" ? "own" : "redo");

Page({
  onLoad({ choice } = {}) {
    if (core.WEEK_CHOICES.some(({ id }) => id === choice)) this.setData({ choice });
  },
  data: { loading: true, error: "", covered: false, open: {}, choice: "", choices: core.WEEK_CHOICES, report: null },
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
    const shown = report.learned.rows.flatMap(({ item }) => item || []);
    const found = await lines([...shown, ...report.corrected, ...report.firm], situations("all"));
    if (this.request !== request) return;
    this.report = report;
    this.found = found;
    const named = (items) => items.map(({ key, title, label, standing, day }) => ({ key, title, label, day, state: core.STANDINGS[standing], line: found[key] || null }));
    const english = (items) => items.some(({ key }) => found[key] && found[key].en);
    this.setData({
      loading: false, error: "", choice,
      // Nothing to cover where there is no English on the page.
      coverTop: report.learned.rows.some(({ kind, item }) => (kind === "say" || kind === "hear") && item && english([item])),
      coverLow: english(report.corrected),
      report: {
        ...report,
        letter: letter(report.effort),
        learned: {
          ...report.learned,
          title: `${choice === "this" ? "这周" : "上周"}，你又${report.learned.rows.some(({ kind }) => kind === "say" || kind === "scene") ? "多会了几句英语" : "多懂了一点英语"}`,
          rows: report.learned.rows.flatMap(({ kind, key, text, item }) => {
            const line = found[key];
            if (kind === "say") return line ? [{ key, seal: sealOf(item), head: "会说", text: line.zh, en: line.en }] : [];
            if (kind === "hear") return [{ key, seal: sealOf(item), head: "听懂了", text: line ? `${item.title}${line.zh}` : item.title, en: line ? line.en : "" }];
            return [{ key, seal: "own", head: kind === "scene" ? "自己说清楚" : "", text, en: "" }];
          }),
        },
        weekdays: core.weekGoal(this.record, report.to).dots.flatMap(({ done }, i) => (done ? [WEEKDAYS[i]] : [])).join("、"),
        words: report.solid.map((rank) => words[rank - 1]).filter(Boolean).map(({ word, zh }) => ({ word, zh })),
        corrected: named(report.corrected),
        firm: named(report.firm),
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
    const { list, index } = event.currentTarget.dataset;
    const item = this.report[list || "corrected"][index];
    openItem(item, this.record, this.shows(item.key));
  },
  /** Covers every English sentence at once. A tap uncovers one of them. */
  cover() {
    haptic.tap();
    this.setData({ covered: !this.data.covered, open: {} });
  },
  uncover(event) {
    this.setData({ open: { ...this.data.open, [event.currentTarget.dataset.key]: true } });
  },
  /** Whether the English of a row can be read right now. */
  shows(key) {
    return Boolean(this.found[key] && this.found[key].en) && (!this.data.covered || Boolean(this.data.open[key]));
  },
  /** One thing learned, and how it went. */
  gained(event) {
    const { key } = event.currentTarget.dataset;
    const row = this.report.learned.rows.find((item) => item.key === key);
    if (row.kind === "scene") return this.results({ currentTarget: { dataset: { id: key } } });
    if (row.item) return openItem(row.item, this.record, this.shows(key));
    wx.navigateTo({ url: "/pages/reader/index?id=" + key });
  },
  /** The results themselves, not another new task. */
  results(event) {
    const id = event.currentTarget.dataset.id;
    // One page has them all: the workplace tasks and every invitation.
    wx.navigateTo({ url: "/pages/route/index?view=results" + (id ? "&focus=" + id : "") });
  },
  nextStep() {
    nextStep(this.report.next, this.record);
  },
});
