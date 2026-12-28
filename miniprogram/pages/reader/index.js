const core = require("../../lib/core");
const audio = require("../../lib/audio");
const study = require("../../lib/study-page");
const note = require("../../lib/evidence");
const { report } = require("../../lib/report");
const narration = new Map(core.readerAudio.entries.map((r) => [r.text, r.url]));
const levels = { foundation: "基础短文", sentences: "句型练习", connected: "连贯阅读", school: "校园中长文" };
const titles = core.readerPassages.map((p) => ({
  id: p.id, titleZh: p.titleZh, titleEn: p.titleEn,
  level: levels[core.isSchoolText(p.id) ? "school" : p.stage], words: core.passageWords(p),
}));
const scrollToStart = () => wx.pageScrollTo && wx.pageScrollTo({ scrollTop: 0, duration: 0 });

/** Answers chosen but not yet checked, kept on this phone until they are. */
const draftKey = (store, id) => `lq.reading.${store.id || "guest"}.${id}`;
function readDraft(key, passage) {
  const draft = wx.getStorageSync(key);
  const valid = draft && Array.isArray(draft.choices) && draft.choices.length === passage.questions.length &&
    draft.choices.every((choice, i) => Number.isInteger(choice) && choice >= -1 && choice < passage.questions[i].options.length);
  return valid ? draft : null;
}

Page({
  ...study,
  data: { list: [], passage: null },
  async onLoad({ id, aloud, retry } = {}) {
    try {
      await this.initStudy();
      if (id && core.findPassage(id)) this.open(id);
      else this.back();
      if (aloud === "1" && this.data.pendingAloud)
        this.dispatch({ type: "step", step: "check" });
      if (retry === "1" && this.data.mistakes) this.redoWrong();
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
      next: titles.find((p) => p.id === core.nextPassage(this.record.reader, id)?.id) || null,
      quietDay: choices && !entry.checks.length && !entry.quietDays?.length &&
        core.localDate(new Date(entry.openedAt)) === day ? day : "",
      step,
      error: "",
      revealed: [],
      ...this.answers(passage, choices),
      retry: null,
      ...this.results(entry, id),
      checks: entry ? entry.checks.length : 0,
      rate: audio.rate().label,
      lines: passage.sentences.map((s) => s.chunks.join(" / ")),
      preview: passage.glossary.filter((g) => passage.preview.includes(g.term)),
    });
    this.dispatch({ type: "open" });
    scrollToStart();
  },
  answers(passage, choices) {
    this.draftKey = draftKey(this.store, passage.id);
    const draft = choices ? null : readDraft(this.draftKey, passage);
    const list = choices || (draft && !draft.retry ? draft.choices : passage.questions.map(() => -1));
    return { choices: list, submitted: Boolean(choices), canSubmit: !list.includes(-1) };
  },
  saveDraft() {
    try {
      wx.setStorageSync(this.draftKey, { choices: this.data.choices, retry: Boolean(this.data.retry) });
    } catch (error) {
      // The answers stay on the page. Only leaving now would lose them.
    }
  },
  note(events) {
    this.record.evidence = note(this.store, this.record.evidence, events);
  },
  slots() {
    return this.data.passage.questions.map((_, i) => core.evidenceSlot("reader", i));
  },
  results(entry, id) {
    return {
      questions: (entry && entry.questions) || null,
      first: (entry && entry.firstQuestions) || null,
      mistakes: core.wrongQuestions(id, entry).length,
      pendingAloud: Boolean(entry && entry.pendingAloud),
      finished: Boolean(entry && (entry.checks.length || (entry.quietDays || []).length)),
    };
  },
  today() {
    wx.switchTab({ url: "/pages/today/index" });
  },
  back() {
    audio.stop();
    const list = titles.map((p) => {
      const e = this.record.reader?.passages[p.id];
      const wrong = core.wrongQuestions(p.id, e).length;
      return { ...p, status: !e ? "" : wrong ? wrong + " 题待巩固" : e.pendingAloud ? "待补朗读" : e.step === "summary" || this.results(e, p.id).finished ? "已读" : "继续读" };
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
      ...this.results(entry, this.data.passage.id),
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
    const { step } = e.currentTarget.dataset;
    // Looking something up in the text does not widen the set of questions being corrected.
    const correcting = this.data.retry && !this.data.submitted && ["read", "questions"].includes(step);
    this.setData({ failedLine: -1, ...(correcting ? {} : { retry: null }), ...(step === "check" ? { revealed: [] } : {}) });
    this.dispatch({ type: "step", step });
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
    if (!revealed[i]) return;
    this.note(core.newAids(this.record.evidence, this.data.passage.id, this.slots(), "translation"));
    this.dispatch({ type: "aid", aid: "translation" });
  },
  choose(e) {
    if (this.data.submitted) return;
    const { q, o } = e.currentTarget.dataset;
    const choices = this.data.choices.slice();
    choices[q] = Number(o);
    this.setData({ choices, canSubmit: !choices.includes(-1) });
    this.saveDraft();
  },
  check() {
    const { choices, passage } = this.data;
    if (this.data.step !== "questions" || this.data.submitted || choices.includes(-1)) return;
    // Right answers left alone during a correction are not another try.
    const { retry } = this.data;
    const again = Boolean(this.data.questions);
    this.note(passage.questions.flatMap((question, i) => retry && !retry[i] ? [] : [{
      type: "answer", id: passage.id, slot: core.evidenceSlot("reader", i), ok: question.answer === choices[i], again,
    }]));
    wx.removeStorageSync(this.draftKey);
    this.dispatch({
      type: "questions",
      choices,
      answered: choices.length,
      correct: passage.questions.filter((q, i) => q.answer === choices[i])
        .length,
    });
    // Correcting an answer later is not another day of reading.
    const retrying = Boolean(this.data.retry && this.data.finished);
    this.setData({ submitted: true, step: "questions", quietDay: retrying ? "" : core.localDate() });
    scrollToStart();
  },
  /** Shows the wrong questions alone. Right answers stay as they are. */
  redoWrong() {
    const { passage, choices } = this.data;
    const wrong = passage.questions.map((q, i) => choices[i] !== q.answer);
    if (!this.data.mistakes) return;
    audio.stop();
    const draft = readDraft(this.draftKey, passage);
    const kept = draft && draft.retry ? draft.choices : null;
    const next = choices.map((choice, i) => (!wrong[i] ? choice : kept ? kept[i] : -1));
    this.setData({
      step: "questions",
      retry: wrong,
      retryCount: wrong.filter(Boolean).length,
      choices: next,
      submitted: false,
      canSubmit: !next.includes(-1),
      quietDay: "",
    });
    scrollToStart();
  },
  again() {
    this.setData({
      retry: null,
      choices: this.data.passage.questions.map(() => -1),
      submitted: false,
      quietDay: "",
      canSubmit: false,
    });
    scrollToStart();
  },
  report(event) {
    report(`阅读 · 《${this.data.passage.titleZh}》第 ${Number(event.currentTarget.dataset.index) + 1} 题`);
  },
  /** Takes effect from the next sentence. */
  changeRate() {
    this.setData({ rate: audio.nextRate().label });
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
