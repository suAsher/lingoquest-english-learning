const core = require("../../lib/core");
const audio = require("../../lib/audio");
const study = require("../../lib/study-page");
const narration = new Map(core.readerAudio.entries.map((r) => [r.text, r.url]));

Page({
  ...study,
  data: {
    list: core.readerPassages.map(({ id, titleZh, titleEn }) => ({
      id,
      titleZh,
      titleEn,
    })),
    passage: null,
  },
  async onLoad({ id, aloud } = {}) {
    try {
      await this.initStudy();
      if (id) this.open(id);
      if (aloud === "1" && this.data.pendingAloud)
        this.dispatch({ type: "step", step: "check" });
    } catch (error) {
      this.setData({ error: error.message });
    }
  },
  pick(e) {
    this.open(e.currentTarget.dataset.id);
  },
  open(id) {
    const passage = core.findPassage(id);
    if (!passage || !this.record) return;
    const entry = this.record.reader && this.record.reader.passages[id];
    const choices = entry && entry.choices;
    const step = (entry && entry.step) || "preview";
    this.setData({
      passage,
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
  },
  today() {
    wx.switchTab({ url: "/pages/today/index" });
  },
  back() {
    audio.stop();
    this.setData({ passage: null });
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
  go(e) {
    audio.stop();
    this.dispatch({ type: "step", step: e.currentTarget.dataset.step });
  },
  play(e) {
    const path = narration.get(
      this.data.passage.sentences[e.currentTarget.dataset.index].en,
    );
    if (path)
      audio.play(path, (ok) => {
        if (!ok) this.setData({ error: "播放失败，请检查网络。" });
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
    if (choices.includes(-1)) return;
    this.dispatch({
      type: "questions",
      choices,
      answered: choices.length,
      correct: passage.questions.filter((q, i) => q.answer === choices[i])
        .length,
    });
    this.setData({ submitted: true });
  },
  again() {
    this.setData({
      choices: this.data.passage.questions.map(() => -1),
      submitted: false,
      canSubmit: false,
    });
  },
  quiet() {
    this.dispatch({ type: "quiet" });
  },
  aloud() {
    if (this.data.step !== "check") return;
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
  },
});
