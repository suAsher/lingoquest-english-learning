const core = require("../../lib/core");
const judge = require("./judge");
const study = require("../../lib/study-page");
const progress = require("../../lib/progress");
const kept = require("../../lib/kept");
const haptic = require("../../lib/haptic");
const { report } = require("../../lib/report");

// Unsent text stays in memory for this run of the app. It is never written to storage.
const drafts = new Map();
const LAST = core.routeSteps.length;
const monthDay = (day) => `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;

/** Shape and words for one part of the last task. */
const signOf = (verdict) => (verdict === "pass" ? { sign: "✓", say: "说清了" } : verdict === "unsure" ? { sign: "?", say: "待确认" } : { sign: "✕", say: "要改" });

// The list and each task are separate visits, so going back returns to the list.
Page({
  ...study,
  data: { loading: true, error: "", total: LAST, report: null, step: null, texts: [""], result: null, keep: "" },
  async onLoad({ id, view, from, focus } = {}) {
    this.id = id;
    this.focus = focus;
    this.setData({ fromResults: from === "results" });
    this.view = view;
    try {
      await this.initStudy();
      this.setData({ loading: false });
      if (core.routeSteps.some((step) => step.id === id)) this.open();
      else if (view === "results") this.results();
      else this.list();
    } catch (error) {
      this.setData({ loading: false, error: error.message });
    }
  },
  /** Listening, reading and the invitation happen on other pages. */
  async onShow() {
    if (!this.record || this.data.loading || this.data.result) return;
    try {
      this.record = (await progress.load(false, this.store)).progress;
      if (this.data.step) this.inputs();
      else if (this.view === "results") this.results();
      else this.list();
    } catch (error) {
      this.setData({ error: error.message });
    }
  },
  /** Every task handed in: the first result, the latest, and the answer where it was kept. */
  results() {
    let own = {};
    try {
      own = Object.fromEntries(kept.read().items.map((item) => [item.prompt, item]).reverse());
    } catch (error) {
      // The results stand without the texts.
    }
    // A kept answer says which attempt it was, so that it is not taken for the latest one.
    const about = ({ mark, at }) => mark || `${monthDay(core.localDate(new Date(at)))}保留，没有记下是第几次提交`;
    this.setData({ history: core.routeResults(this.record).map((row) => ({ ...row, own: own[row.prompt] ? { text: own[row.prompt].answer, about: about(own[row.prompt]) } : null })) });
    const { focus } = this;
    this.focus = "";
    if (focus) setTimeout(() => wx.pageScrollTo && wx.pageScrollTo({ selector: "#r-" + focus, offsetTop: -12, duration: 250 }), 300);
  },
  /** Straight to the box to write in, whichever page has it. */
  redo(event) {
    const { id, invite } = event.currentTarget.dataset;
    wx.navigateTo({ url: invite ? "/pages/challenge/index?retry=" + id : `/pages/route/index?id=${id}&from=results` });
  },
  seeResults() {
    wx.navigateTo({ url: "/pages/route/index?view=results" });
  },
  seeRoute() {
    wx.navigateTo({ url: "/pages/route/index" });
  },
  list() {
    const report = core.routeReport(this.record);
    const final = report.steps[LAST - 1];
    // Going on where someone last was can pass over tasks they never opened. Say so.
    const before = report.steps.slice(0, report.steps.indexOf(report.current)).filter(({ status }) => status !== "done");
    const passed = before.some(({ status }) => status === "todo") ? before.length : 0;
    this.setData({
      report: {
        done: report.done, finished: report.finished, started: report.started, passed,
        current: report.current && { id: report.current.step.id, title: report.current.step.title },
        steps: report.steps.map(({ step, status, text }) => ({ id: step.id, title: step.title, goal: step.goal, status, text })),
        closing: report.finished
          ? `没看提示完成 ${report.done - report.hinted} 站${report.hinted ? `，看了提示 ${report.hinted} 站` : ""}。综合挑战：${final.text}。`
          : "",
      },
    });
  },
  report() {
    report(`职场路线 · ${this.data.step.title}`);
  },
  key() {
    return this.store.id + ":" + this.data.step.id;
  },
  open() {
    const index = core.routeSteps.findIndex((step) => step.id === this.id);
    const step = core.routeSteps[index];
    const entry = (this.record.route && this.record.route.items[step.id]) || {};
    const fields = step.kind === "parts" ? core.routeParts.map(({ id, cue, label }) => ({ id, cue, label })) : [{ id: "own", cue: "" }];
    this.setData({ step, index, fields, again: Boolean(entry.first), hint: Boolean(entry.hint && !entry.first), result: null, keep: "", short: 0 });
    this.setData({ texts: drafts.get(this.key()) || fields.map(() => "") });
    this.ready();
    this.inputs();
    if (!entry.first) this.save({ type: "open", id: step.id });
  },
  inputs() {
    const { step } = this.data;
    const { listen, reader } = this.record;
    const done = ({ type, id }) => type === "episode"
      ? Boolean(listen && listen.episodes[id] && listen.episodes[id].done)
      : Boolean(reader && reader.passages[id] && reader.passages[id].step === "summary");
    const view = core.routeReport(this.record).steps[this.data.index];
    this.setData({ inputs: step.inputs.map((input) => ({ ...input, done: done(input) })), status: view.status, statusText: view.text, next: this.nextTitle() });
  },
  nextTitle() {
    const next = core.nextRouteStep(this.record, this.id);
    this.next = next && next.step.id;
    return next ? next.step.title : "";
  },
  /** Only a changed account refuses an event. With a full phone it waits, and "重试保存" shows above. */
  save(event, now = new Date().toISOString()) {
    if (!progress.record(this.store, [{ t: "route", event, now }]) && !this.store.dirty) return false;
    this.record.route = core.applyRoute(this.record.route, event, now);
    progress.retry(this.store);
    return true;
  },
  ready() {
    this.setData({ filled: this.data.texts.every((text) => /[A-Za-z]/.test(text)) });
  },
  input(event) {
    const texts = [...this.data.texts];
    texts[event.currentTarget.dataset.index] = event.detail.value;
    drafts.set(this.key(), texts);
    this.setData({ texts, short: 0 });
    this.ready();
  },
  /** The bar follows the keyboard, and the box being written in stays in sight. */
  keyboard({ detail, currentTarget }) {
    this.setData({ keyboard: detail.height || 0 });
    if (detail.height) wx.pageScrollTo({ selector: "#box" + currentTarget.dataset.index, offsetTop: -44, duration: 250 });
  },
  async showHint() {
    const { step, again, hint } = this.data;
    if (hint) return;
    if (!again) {
      if (!(await kept.confirm({ title: "看提示", content: core.CHALLENGE_HINT_NOTICE, confirmText: "看提示", cancelText: "先不看" }))) return;
      if (!this.save({ type: "hint", id: step.id })) return;
    }
    this.setData({ hint: true });
  },
  submit() {
    const { step, texts, filled, result, short } = this.data;
    if (!filled || result) return;
    const written = texts.map((text) => text.trim());
    const parts = step.kind === "parts" ? judge.answerFinal(written) : null;
    if (!parts && !short) {
      // Said once. A shorter answer can still be handed in.
      const missing = core.sentencesShort(step, written[0]);
      if (missing) return this.setData({ short: missing });
    }
    if (!this.save(parts ? parts.event : { type: "answer", id: step.id })) return;
    haptic.done();
    drafts.delete(this.key());
    const answer = written.join(" ");
    this.entry = core.routeKept(step, answer, this.record.route.items[step.id]);
    const passed = parts ? parts.checks.filter((check) => check.verdict === "pass").length : 0;
    this.setData({
      keep: kept.offer(this.entry), error: "", short: 0, keyboard: 0,
      result: {
        answer, passed, slip: parts ? "" : ((slip) => (slip ? judge.slipText(slip) : ""))(judge.grammarSlip(answer)), all: Boolean(parts) && passed === parts.checks.length,
        parts: parts && parts.checks.map((check, i) => ({ ...check, ...signOf(check.verdict), label: core.routeParts[i].label, text: written[i], sample: core.routeParts[i].sample })),
      },
    });
    this.inputs();
    wx.pageScrollTo({ scrollTop: 0 });
  },
  judge(event) {
    const ok = event.currentTarget.dataset.ok === "1";
    haptic.tap();
    if (this.save({ type: "self", id: this.data.step.id, ok })) this.setData({ self: ok ? "yes" : "no" });
  },
  change() {
    const { texts } = this.data;
    this.entry = null;
    this.setData({ result: null, keep: "", again: true, hint: false, self: "", texts });
  },
  async keepAnswer() {
    const { entry } = this;
    try {
      const keep = await kept.keep(entry);
      if (this.entry === entry) this.setData({ keep, error: "" });
    } catch (error) {
      if (this.entry === entry) this.setData({ error: error.message });
    }
  },
  skip() {
    if (this.save({ type: "skip", id: this.data.step.id })) this.nextStep();
  },
  nextStep() {
    if (this.data.fromResults) return wx.navigateBack();
    this.nextTitle();
    if (this.next) wx.redirectTo({ url: "/pages/route/index?id=" + this.next });
    else wx.navigateBack();
  },
  go(event) {
    wx.navigateTo({ url: "/pages/route/index?id=" + event.currentTarget.dataset.id });
  },
  material(event) {
    const { type, id } = this.data.inputs[event.currentTarget.dataset.index];
    wx.navigateTo({ url: `/pages/${type === "episode" ? "episode" : "reader"}/index?id=${id}` });
  },
  invite() {
    wx.navigateTo({ url: "/pages/challenge/index" });
  },
});
