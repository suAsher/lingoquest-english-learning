const core = require("../../lib/core");
const judge = require("./judge");
const study = require("../../lib/study-page");
const progress = require("../../lib/progress");
const kept = require("../../lib/kept");
const haptic = require("../../lib/haptic");
const { report } = require("../../lib/report");

// Unsent text stays in memory for this run of the app. It is never written to storage.
const drafts = new Map();
const monthDay = (day) => `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;

/** Shape and words for one part. What the rules could not settle stays open. */
const STATES = { ok: ["✓", "说到了"], miss: ["✕", "要改"], "": ["?", "待确认"] };

Page({
  ...study,
  data: { loading: true, error: "", goal: core.CHALLENGE_GOAL, hintText: core.CHALLENGE_HINT, task: null, answer: "", result: null, keep: "" },
  async onLoad({ view, retry } = {}) {
    try {
      await this.initStudy();
      const again = core.challengeTasks.find(({ id }) => id === retry);
      this.show(view === "results");
      if (again) this.open(again);
    } catch (error) {
      this.setData({ loading: false, error: error.message });
    }
  },
  onShow() {
    // A kept answer may have been deleted on the growth page.
    if (this.record && !this.data.loading) this.history();
  },
  /** Opens the next task if it is time for it, otherwise only what was done so far. */
  show(results = false) {
    const next = core.nextChallenge(this.record.challenge);
    const ready = next && (!next.opens || next.opens <= progress.today());
    this.setData({ loading: false, opens: next && !ready ? monthDay(next.opens) : "", over: !next });
    this.open(ready && !results ? next.task : null);
    this.setData({ waiting: Boolean(ready && results) });
    this.history();
  },
  begin() {
    this.show();
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  open(task) {
    this.entry = null;
    this.tried = "";
    const saved = task && this.record.challenge && this.record.challenge.items[task.id];
    this.setData({
      task, result: null, keep: "", error: "",
      again: Boolean(saved && saved.first),
      hint: Boolean(saved && saved.hint && !saved.first),
      answer: (task && drafts.get(this.key(task))) || "",
    });
  },
  key(task) {
    return this.store.id + ":" + task.id;
  },
  history() {
    const texts = this.texts();
    const view = ({ task, day, text, entry, corrected }) => ({
      latest: entry.last ? `最近一次 ${monthDay(core.localDate(new Date(entry.last.at)))}：${core.tryText(entry.last)}` : "",
      id: task.id, prompt: task.prompt, day: monthDay(day), text, own: texts[task.prompt] || "",
      retry: entry.first.verdict !== "pass" && !corrected,
    });
    const pair = core.challengePair(this.record.challenge);
    this.setData({
      records: core.challengeRecords(this.record.challenge).map(view),
      pair: pair && { headline: pair.headline, days: pair.days, sides: [view(pair.before), view(pair.now)] },
    });
  },
  /** Only what the learner chose to keep on this phone, by task. */
  texts() {
    try {
      return Object.fromEntries(kept.read().items.map(({ prompt, answer }) => [prompt, answer]).reverse());
    } catch (error) {
      return {};
    }
  },
  input(event) {
    const answer = event.detail.value;
    drafts.set(this.key(this.data.task), answer);
    this.setData({ answer });
  },
  /** The bar follows the keyboard, and the box being written in stays in sight. */
  keyboard({ detail, currentTarget }) {
    this.setData({ keyboard: detail.height || 0 });
    if (detail.height) wx.pageScrollTo({ selector: "#box" + currentTarget.dataset.index, offsetTop: -44, duration: 250 });
  },
  async showHint() {
    const { task, again, hint } = this.data;
    if (hint) return;
    if (!again) {
      if (!(await kept.confirm({ title: "看提示", content: core.CHALLENGE_HINT_NOTICE, confirmText: "看提示", cancelText: "先不看" }))) return;
      if (this.data.task !== task || !this.save({ type: "hint", id: task.id })) return;
    }
    this.setData({ hint: true });
  },
  /**
   * With a full phone the event waits in memory, and the page shows "重试保存" above. Only a
   * changed account refuses it, and then the text stays in the box.
   */
  save(event, now = new Date().toISOString()) {
    if (!progress.record(this.store, [{ t: "challenge", event, now }]) && !this.store.dirty) return false;
    this.record.challenge = core.applyChallenge(this.record.challenge, event, now);
    progress.retry(this.store);
    return true;
  },
  submit() {
    const { task, answer, result, again, hint } = this.data;
    const text = answer.trim();
    if (!task || result || !/[A-Za-z]/.test(text)) return;
    const { check, event } = judge.answerChallenge(task, text);
    if (!this.save(event)) return;
    haptic.done();
    drafts.delete(this.key(task));
    this.entry = core.challengeKept(task, text, this.record.challenge.items[task.id]);
    const checks = judge.INVITE_CONDITIONS.map(({ id, label }) => {
      const state = check.verdict === "pass" || (check.right || []).includes(id) ? "ok" : check.miss.includes(id) ? "miss" : "";
      return { id, label, state, sign: STATES[state][0], say: STATES[state][1] };
    });
    const seal = check.verdict === "unsure" ? "" : check.verdict !== "pass" ? "miss" : again ? "redo" : hint ? "help" : "own";
    this.setData({ result: { ...check, text, checks, seal }, keep: kept.offer(this.entry), error: "", keyboard: 0 });
    this.history();
    wx.pageScrollTo({ scrollTop: 0 });
  },
  change() {
    const { result } = this.data;
    this.entry = null;
    this.setData({ result: null, keep: "", again: true, hint: false, answer: result.text });
  },
  async keepAnswer() {
    const { entry } = this;
    try {
      const keep = await kept.keep(entry);
      if (this.entry !== entry) return;
      this.setData({ keep, error: "" });
      this.history();
    } catch (error) {
      if (this.entry === entry) this.setData({ error: error.message });
    }
  },
  retryTask(event) {
    const task = core.challengeTasks.find(({ id }) => id === event.currentTarget.dataset.id);
    if (!task) return;
    this.open(task);
    wx.pageScrollTo({ scrollTop: 0 });
  },
  report() {
    report(`换个情境试试 · ${this.data.task.prompt}`);
  },
  done() {
    this.show();
    wx.pageScrollTo({ scrollTop: 0 });
  },
});
