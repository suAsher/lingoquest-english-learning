const core = require("../../lib/core");
const audio = require("../../lib/audio");
const study = require("../../lib/study-page");
const narration = new Map(core.readerAudio.entries.map((r) => [r.text, r.url]));
const levels = { foundation: "基础短文", sentences: "句型练习", connected: "连贯阅读" };
const titles = core.readerPassages.map((p) => ({
  id: p.id, titleZh: p.titleZh, titleEn: p.titleEn,
  level: levels[p.stage], words: core.passageWords(p),
}));
const scrollToStart = () => wx.pageScrollTo && wx.pageScrollTo({ scrollTop: 0, duration: 0 });

Page({
  ...study,
  data: { list: [], passage: null },
  async onLoad({ id, aloud } = {}) {
    try {
      await this.initStudy();
      if (id && core.findPassage(id)) this.open(id);
      else this.back();
      if (aloud === "1" && this.data.pendingAloud)
        this.dispatch({ type: "step", step: "check" });
    } catch (error) {
      this.setData({ error: error.message });
    }
  },
  onShow() {
    if (this.data.quietDay && this.data.quietDay !== core.localDate())
      this.setData({ quietDay: "" });
  },
  pick(e) {
    this.open(e.currentTarget.dataset.id);
  },
  open(id) {
    const passage = core.findPassage(id);
    if (!passage || !this.record) return;
    audio.stop();
    const entries = this.record.reader?.passages || {};
    const entry = entries[id];
    const choices = entry && entry.choices;
    const step = (entry && entry.step) || "preview";
    // An open or a translation also changes lastAt. Only a first visit today
    // proves that restored, uncredited answers were submitted today.
    const day = core.localDate();
    this.setData({
      passage,
      words: core.passageWords(passage),
      mode: "full",
      paragraphs: passage.checkSegments.map((group) =>
        group.map((i) => passage.sentences[i].en).join(" ")),
      failedLine: -1,
      next: titles.find((p) => p.id !== id && !entries[p.id]) || null,
      quietDay: choices && !entry.checks.length && !entry.quietDays?.length &&
        core.localDate(new Date(entry.openedAt)) === day ? day : "",
      step,
      error: "",
      revealed: [],
      choices: choices || passage.questions.map(() => -1),
      submitted: Boolean(choices),
      canSubmit: Boolean(choices),
      questions: (entry && entry.questions) || null,
      pendingAloud: Boolean(entry && entry.pendingAloud),
      checks: entry ? entry.checks.length : 0,
      lines: passage.sentences.map((s) => s.chunks.join(" / ")),
      preview: passage.glossary.filter((g) => passage.preview.includes(g.term)),
    });
    this.dispatch({ type: "open" });
    scrollToStart();
  },
  today() {
    wx.switchTab({ url: "/pages/today/index" });
  },
  back() {
    audio.stop();
    const list = titles.map((p) => {
      const e = this.record.reader?.passages[p.id];
      return { ...p, status: !e ? "" : e.pendingAloud ? "待补朗读" : e.step === "summary" ? "已读" : "继续读" };
    });
    this.setData({ passage: null, list });
    scrollToStart();
  },
  nextPassage() {
    const { next, pendingAloud, step } = this.data;
    if (step !== "summary" && !(pendingAloud && step === "check")) return;
    if (step === "check")
      this.dispatch({ type: "step", step: "summary" });
    if (next) this.open(next.id);
    else this.back();
  },
  dispatch(...events) {
    const now = new Date().toISOString();
    const ops = events.map((e) => {
      const event = { ...e, id: this.data.passage.id };
      this.record.reader = core.applyReaderEvent(
        this.record.reader,
        event,
        now,
      );
      return { t: "reader", event, now };
    });
    this.saveStudy(ops);
    const entry = this.record.reader.passages[this.data.passage.id];
    this.setData({
      step: entry.step,
      questions: entry.questions,
      pendingAloud: Boolean(entry.pendingAloud),
      checks: entry.checks.length,
    });
  },
  readMode(e) {
    const { mode } = e.currentTarget.dataset;
    if (this.data.step !== "read" || !["full", "line"].includes(mode) || mode === this.data.mode) return;
    audio.stop();
    this.setData({ mode, failedLine: -1 });
    scrollToStart();
  },
  go(e) {
    audio.stop();
    this.setData({ failedLine: -1 });
    this.dispatch({ type: "step", step: e.currentTarget.dataset.step });
    scrollToStart();
  },
  play(e) {
    const index = Number(e.currentTarget.dataset.index);
    const path = narration.get(this.data.passage.sentences[index].en);
    this.setData({ failedLine: -1 });
    if (path)
      audio.play(path, (ok) => {
        if (!ok) this.setData({ failedLine: index });
      });
  },
  translate(e) {
    const i = e.currentTarget.dataset.index;
    const revealed = this.data.revealed.slice();
    revealed[i] = !revealed[i];
    this.setData({ revealed });
    if (revealed[i]) this.dispatch({ type: "aid", aid: "translation" });
  },
  choose(e) {
    if (this.data.submitted) return;
    const { q, o } = e.currentTarget.dataset;
    const choices = this.data.choices.slice();
    choices[q] = Number(o);
    this.setData({ choices, canSubmit: !choices.includes(-1) });
  },
  check() {
    const { choices, passage } = this.data;
    if (this.data.step !== "questions" || this.data.submitted || choices.includes(-1)) return;
    this.dispatch({
      type: "questions",
      choices,
      answered: choices.length,
      correct: passage.questions.filter((q, i) => q.answer === choices[i])
        .length,
    });
    this.setData({ submitted: true, quietDay: core.localDate() });
    scrollToStart();
  },
  again() {
    this.setData({
      choices: this.data.passage.questions.map(() => -1),
      submitted: false,
      quietDay: "",
      canSubmit: false,
    });
    scrollToStart();
  },
  quiet() {
    if (!this.data.submitted || this.data.quietDay !== core.localDate())
      return this.setData({ quietDay: "" });
    audio.stop();
    this.setData({ quietDay: "" });
    this.dispatch({ type: "quiet" });
    scrollToStart();
  },
  aloud() {
    if (this.data.step !== "check") return;
    audio.stop();
    this.setData({ quietDay: "" });
    const p = this.data.passage;
    this.dispatch(
      {
        type: "check",
        record: {
          source: "self",
          segments: p.checkSegments.length,
          words: core.passageWords(p),
          matched: 0,
          review: 0,
          omitted: 0,
          uncertain: 0,
        },
      },
      { type: "step", step: "summary" },
    );
    scrollToStart();
  },
});
