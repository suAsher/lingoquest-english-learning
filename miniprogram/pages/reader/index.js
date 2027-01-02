const core = require("../../lib/core");
const audio = require("../../lib/audio");
const study = require("../../lib/study-page");
const note = require("../../lib/evidence");
const lookup = require("../../lib/lookup");
const verdict = require("../../lib/verdict");
const haptic = require("../../lib/haptic");
const level = require("../../lib/level");
const progress = require("../../lib/progress");
const { report } = require("../../lib/report");
const narration = new Map(core.readerAudio.entries.map((r) => [r.text, r.url]));
const levels = { foundation: "基础短文", sentences: "句型练习", connected: "连贯阅读", school: "校园中长文" };
const titles = core.readerPassages.map((p) => ({
  id: p.id, titleZh: p.titleZh, titleEn: p.titleEn,
  level: levels[core.isSchoolText(p.id) ? "school" : p.stage], words: core.passageWords(p),
}));
/** Every sentence in its sense groups, each word with its place in the sentence. */
const wordsOf = (sentence) => {
  let from = 0;
  return sentence.chunks.map((chunk) => {
    const parts = lookup.wordsIn(chunk, from);
    from += parts.filter(({ word }) => word).length;
    return parts;
  });
};
const scrollToStart = () => wx.pageScrollTo && wx.pageScrollTo({ scrollTop: 0, duration: 0 });

/** Texts whose questions were answered today and not yet counted, while the app is open. */
const answered = new Map();

/** Answers chosen but not yet checked, kept on this phone until they are. */
const draftKey = (store, id) => `lq.reading.${store.id || "guest"}.${id}`;
/** Doing all again and correcting the wrong ones are two drafts. Neither takes the other's place. */
function readDraft(key, passage, retry) {
  const saved = wx.getStorageSync(key);
  const draft = retry === undefined || !saved || Boolean(saved.retry) === retry ? saved : saved.other;
  const valid = draft && Array.isArray(draft.choices) && draft.choices.length === passage.questions.length &&
    draft.choices.every((choice, i) => Number.isInteger(choice) && choice >= -1 && choice < passage.questions[i].options.length);
  return valid ? draft : null;
}

Page({
  ...study,
  data: { list: [], passage: null, levels: Object.values(levels) },
  async onLoad({ id, aloud, retry, line, part } = {}) {
    try {
      await this.initStudy(Boolean(level.above()));
      // Opened for one sentence or to read aloud, a correction left half done waits.
      if (id && core.findPassage(id)) this.open(id, line === undefined && aloud !== "1" && (!part || part === "questions"));
      else this.showList();
      // One part of a text, as a page on top of it.
      const step = { questions: "questions", answers: "questions", read: "read", check: "check" }[part];
      if (part === "again") this.again();
      if (step && this.data.step !== step) this.go({ currentTarget: { dataset: { step } } });
      if (aloud === "1" && this.data.pendingAloud) {
        this.setData({ current: -1 });
        this.dispatch({ type: "step", step: "check" });
      }
      if (retry === "1" && this.data.mistakes && !this.data.retry) this.redoWrong();
      // From the word book: the sentence a word was met in.
      if (line && this.data.passage && this.data.passage.sentences[line]) {
        this.setData({ step: "read", mode: "line", current: Number(line), retry: null });
        setTimeout(() => wx.pageScrollTo && wx.pageScrollTo({ selector: "#s" + line, offsetTop: -120, duration: 250 }), 300);
      }
    } catch (error) {
      this.setData({ error: error.message });
    }
  },
  onHide() {
    this.hush();
    this.keepSpot();
  },
  onUnload() {
    this.keepSpot();
    audio.stop();
    if (study.onUnload) study.onUnload.call(this);
  },
  onPageScroll({ scrollTop }) {
    this.scrolled = scrollTop;
  },
  /** How far down the whole text was read, by text, on this phone. */
  spots() {
    const saved = wx.getStorageSync("lq.readAt." + ((this.store && this.store.id) || "guest"));
    return saved && typeof saved === "object" ? saved : {};
  },
  keepSpot() {
    const { passage, step, mode, current } = this.data;
    if (!passage || !this.store || step !== "read") return;
    const { [passage.id]: _old, ...rest } = this.spots();
    const spot = mode === "line" ? { mode, current } : { mode, top: Math.round(this.scrolled || 0) };
    try {
      wx.setStorageSync("lq.readAt." + (this.store.id || "guest"), Object.fromEntries([...Object.entries(rest), [passage.id, spot]].slice(-12)));
    } catch (error) {
      // It opens at the beginning.
    }
  },
  /** Back to the place in the text it was left at. */
  toSpot() {
    const spot = this.spots()[this.data.passage.id];
    if (!spot || this.data.step !== "read") return;
    if (spot.mode === "line") return this.setData({ mode: "line", current: Number.isInteger(spot.current) ? spot.current : 0 });
    if (spot.top > 200) setTimeout(() => !this.unloaded && this.data.step === "read" && wx.pageScrollTo && wx.pageScrollTo({ scrollTop: spot.top, duration: 0 }), 200);
  },
  /** Stops the sentence being read out, if there is one. */
  hush() {
    audio.stop();
    if (this.data.playing > -1) this.setData({ playing: -1 });
  },
  onShow() {
    if (this.data.quietDay && this.data.quietDay !== core.localDate())
      this.setData({ quietDay: "" });
    const { wanted } = this;
    this.wanted = null;
    if (!level.returned(this) && !wanted) return;
    // What was answered on the page above is in the record of this phone.
    this.record = progress.peek(this.store) || this.record;
    if (wanted && wanted.id) return this.open(wanted.id);
    if (!this.data.passage || (wanted && wanted.list)) return this.showList(!this.data.passage);
    this.sameText();
  },
  /** Seen again after its questions: what they came to, and nothing on the screen moves. */
  sameText() {
    const { passage } = this.data;
    const entry = this.record.reader.passages[passage.id];
    const { choices } = entry;
    this.vocab = this.record.vocab || core.createVocabState();
    const draft = readDraft(this.draftKey, passage);
    const wrong = choices && passage.questions.map((q, i) => choices[i] !== q.answer);
    const redoing = Boolean(choices && draft && draft.choices.some((choice, i) => choice >= 0 && (!draft.retry || wrong[i])));
    const retry = redoing && draft.retry ? wrong : null;
    this.setData({
      ...this.answers(passage, choices),
      ...(redoing ? { submitted: false, canSubmit: false, choices: retry ? choices.map((choice, i) => (wrong[i] ? draft.choices[i] : choice)) : draft.choices } : {}),
      retry, retryCount: retry ? retry.filter(Boolean).length : 0, resumed: redoing,
      ...this.results(entry, passage.id),
      checks: entry.checks.length,
      quietDay: this.openDay(entry, passage.id),
      justSeen: core.justShown(this.record.evidence, passage.id, passage.questions.map((_, i) => core.evidenceSlot("reader", i))),
    });
    if (redoing) this.seen = Array.isArray(draft.seen) ? draft.seen : [];
    if (!this.data.finished) this.dispatch({ type: "step", step: "read" });
  },
  /** The day the answers on the screen were given, as long as they can still be counted for it. */
  openDay(entry, id) {
    const day = core.localDate();
    if (!entry || !entry.choices || entry.checks.length || entry.quietDays?.length) return "";
    return core.localDate(new Date(entry.openedAt)) === day || answered.get((this.store.id || "") + id) === day ? day : "";
  },
  pick(e) {
    this.open(e.currentTarget.dataset.id);
  },
  /** From the list: a page of its own, so the way back leads to the list. */
  visit(e) {
    const { id } = e.currentTarget.dataset;
    level.down(this, `/pages/reader/index?id=${id}`, () => this.open(id));
  },
  /** The list names it, so it opens there, not at the results. */
  readAloud(e) {
    const { id } = e.currentTarget.dataset;
    level.down(this, `/pages/reader/index?id=${id}&aloud=1`, () => this.open(id));
  },
  /** From the text to its questions. The text stays below, where it was. */
  toQuestions(e) {
    const { passage, submitted, retry, finished } = this.data;
    const again = Boolean(e.currentTarget.dataset.again) || (finished && !submitted && !retry);
    const query = again ? "part=again" : retry && !submitted ? "retry=1" : finished ? "part=answers" : "part=questions";
    this.hush();
    lookup.close(this);
    level.down(this, `/pages/reader/index?id=${passage.id}&${query}`, () => (again ? this.again() : this.go({ currentTarget: { dataset: { step: "questions" } } })));
  },
  /** From the results to one part of the text. Already on top of it, the part shows here. */
  toPart(e) {
    const { part } = e.currentTarget.dataset;
    const inPlace = () => (part === "again" ? this.again() : part === "wrong" ? this.redoWrong() : this.go({ currentTarget: { dataset: { step: part === "answers" ? "questions" : part } } }));
    const below = level.above();
    if (below && below.data.passage) return inPlace();
    this.hush();
    level.down(this, `/pages/reader/index?id=${this.data.passage.id}&${part === "wrong" ? "retry=1" : "part=" + part}`, inPlace);
  },
  /** Back to the text these questions are about. */
  toText() {
    this.hush();
    const text = level.above();
    if (text && text.data.passage && text.data.passage.id === this.data.passage.id && text.data.step === "read" && level.up()) return;
    // Questions that were opened by themselves keep their choices on this very page.
    const read = { currentTarget: { dataset: { part: "read", step: "read" } } };
    if (this.data.step === "summary") this.toPart(read);
    else this.go(read);
  },
  /** `goOn`: questions being done again when this text was left come first, not their old answers. */
  open(id, goOn = true) {
    const passage = core.findPassage(id);
    if (!passage || !this.record) return;
    this.hush();
    const entries = this.record.reader?.passages || {};
    const entry = entries[id];
    this.vocab = this.record.vocab || core.createVocabState();
    const choices = entry && entry.choices;
    // A text that is done opens on its results, with every way back into it.
    const over = Boolean(entry && choices && (entry.checks.length || (entry.quietDays || []).length));
    const step = over ? "summary" : (entry && entry.step) || "preview";
    this.setData({
      passage,
      words: core.passageWords(passage),
      mode: "full",
      sentences: passage.sentences.map((sentence) => ({ en: sentence.en, zh: sentence.zh, chunks: wordsOf(sentence), words: [...lookup.wordsIn(sentence.en), { i: -1, text: " " }] })),
      paragraphs: passage.checkSegments,
      selection: null,
      failedLine: -1,
      back: over,
      // An open or a translation also changes lastAt. Only a first visit today, or answering
      // while the app is open, proves that restored, uncredited answers were submitted today.
      quietDay: this.openDay(entry, id),
      step,
      error: "",
      revealed: [],
      ...this.answers(passage, choices),
      retry: null,
      ...this.results(entry, id),
      // Opened again, the results say how it went. The answers wait until they are asked for.
      explained: !over,
      justSeen: core.justShown(this.record.evidence, id, passage.questions.map((_, i) => core.evidenceSlot("reader", i))),
      checks: entry ? entry.checks.length : 0,
      rate: audio.rate().label,
      current: step === "check" ? -1 : 0,
      heard: [],
      heardCount: 0,
      preview: passage.glossary.filter((g) => passage.preview.includes(g.term)),
    });
    this.dispatch({ type: "open" });
    // The record keeps the step it was left at. Only the page starts from the results.
    if (over) this.setData({ step });
    this.setData({ resumed: false });
    if (goOn && choices && this.resume(entry)) return;
    if (step === "questions") this.noteAnswers();
    scrollToStart();
    this.toSpot();
  },
  /** Back to where the questions were being done again: the same set, with what was chosen. */
  resume({ choices }) {
    const { passage } = this.data;
    const draft = readDraft(this.draftKey, passage);
    if (!draft) return false;
    const open = passage.questions.map((q, i) => !draft.retry || choices[i] !== q.answer);
    if (!draft.choices.some((choice, i) => open[i] && choice >= 0)) return false;
    this.seen = Array.isArray(draft.seen) ? draft.seen : [];
    if (draft.retry) this.redoWrong();
    else {
      this.again();
      this.setData({ choices: draft.choices, canSubmit: !draft.choices.includes(-1) });
    }
    this.setData({ resumed: true });
    return true;
  },
  /** The results of the last time. What was chosen since waits for the questions to be opened again. */
  seeLast() {
    this.open(this.data.passage.id, false);
  },
  /** Only this empties what was chosen. */
  restart() {
    const retry = Boolean(this.data.retry);
    const saved = wx.getStorageSync(this.draftKey);
    const other = saved && (Boolean(saved.retry) === retry ? saved.other : saved);
    if (other) wx.setStorageSync(this.draftKey, other);
    else wx.removeStorageSync(this.draftKey);
    if (retry) this.redoWrong();
    else this.again();
  },
  /** How often a question has been answered decides the order of its options. */
  order(passage, submitted = false) {
    const slots = this.record.evidence?.items[passage.id] || {};
    return passage.questions.map((_, i) => core.optionOrder(passage, i, (slots[core.evidenceSlot("reader", i)]?.tries || 0) - Number(submitted)));
  },
  /** The right answers are on the screen. Doing the questions again now proves nothing. */
  noteAnswers() {
    if (!this.data.submitted) return;
    const { id, questions } = this.data.passage;
    this.setData({ explained: true });
    this.note(core.answersShown(this.record.evidence, id, questions.map((_, i) => core.evidenceSlot("reader", i))));
  },
  answers(passage, choices) {
    this.draftKey = draftKey(this.store, passage.id);
    const draft = choices ? null : readDraft(this.draftKey, passage);
    const list = choices || (draft && !draft.retry ? draft.choices : passage.questions.map(() => -1));
    // Sentences read in translation before the answers were handed in.
    this.seen = draft && Array.isArray(draft.seen) ? draft.seen : [];
    return { choices: list, orders: this.order(passage, Boolean(choices)), submitted: Boolean(choices), canSubmit: !list.includes(-1) };
  },
  saveDraft() {
    try {
      const retry = Boolean(this.data.retry);
      const saved = wx.getStorageSync(this.draftKey);
      const other = saved && (Boolean(saved.retry) === retry ? saved.other : { choices: saved.choices, retry: Boolean(saved.retry), seen: saved.seen });
      wx.setStorageSync(this.draftKey, { choices: this.data.choices, retry, seen: this.seen, ...(other ? { other } : {}) });
    } catch (error) {
      // The answers stay on the page. Only leaving now would lose them.
    }
  },
  note(events) {
    this.record.evidence = note(this.store, this.record.evidence, events);
  },
  /** A translation helps the questions answered from that sentence, not the whole text. */
  noteHelp(questions) {
    const { id } = this.data.passage;
    this.note(core.newAids(this.record.evidence, id, questions.map((i) => core.evidenceSlot("reader", i)), "translation", true));
  },
  /** The same suggestion as on Today. */
  suggested(id) {
    const { reader, vocab } = this.record;
    const next = core.nextText(reader, vocab?.startRank, id);
    return titles.find((p) => p.id === next) || null;
  },
  results(entry, id) {
    return {
      next: this.suggested(id),
      questions: (entry && entry.questions) || null,
      first: (entry && entry.firstQuestions) || null,
      mistakes: core.wrongQuestions(id, entry).length,
      ...this.marks(entry, id),
      pendingAloud: Boolean(entry && entry.pendingAloud),
      finished: Boolean(entry && (entry.checks.length || (entry.quietDays || []).length)),
    };
  },
  /** What each checked answer shows: its mark, and one line for all of them. */
  marks(entry, id) {
    if (!entry || !entry.choices) return { marks: [], headline: "" };
    const slots = this.record.evidence?.items[id] || {};
    const right = core.findPassage(id).questions.map((q, i) => entry.choices[i] === q.answer);
    const ok = right.filter(Boolean).length;
    const miss = right.length - ok;
    return {
      marks: right.map((value, i) => verdict(slots[core.evidenceSlot("reader", i)], value)),
      whole: `整篇 ${right.length} 题，现在答对 ${ok} 题。`,
      headline: !miss ? `${ok} 题都答对了` : ok ? `答对 ${ok} 题，还有 ${miss} 题没答对` : `这 ${miss} 题还没答对`,
    };
  },
  today() {
    level.today();
  },
  back() {
    this.hush();
    if (level.out({ list: true })) return;
    this.showList();
  },
  showList(still = false) {
    this.keepSpot();
    this.hush();
    lookup.close(this);
    const { reader } = this.record;
    const read = Object.entries(reader?.passages || {}).sort((a, b) => (a[1].lastAt < b[1].lastAt ? 1 : -1));
    const list = titles.map((p) => {
      return { ...p, ...core.readingMark(p.id, reader?.passages[p.id]), canAloud: Boolean(reader?.passages[p.id]?.pendingAloud) };
    });
    const half = read.map(([id]) => list.find((p) => p.id === id)).find((p) => p && p.todo === "继续读");
    const next = half || this.suggested();
    this.setData({ passage: null, list, lead: next && list.find((p) => p.id === next.id) });
    if (!still) scrollToStart();
  },
  nextPassage() {
    const { next, pendingAloud, step } = this.data;
    if (step !== "summary" && !(pendingAloud && step === "check")) return;
    if (step === "check")
      this.dispatch({ type: "step", step: "summary" });
    if (next && level.above()?.data.passage && level.up({ id: next.id })) return;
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
    this.hush();
    this.setData({ mode, failedLine: -1 });
    scrollToStart();
  },
  go(e) {
    this.hush();
    if (this.data.step === "read" && !level.above()) this.keepSpot();
    const { step } = e.currentTarget.dataset;
    // Looking something up in the text does not widen the set of questions being corrected.
    const correcting = this.data.retry && !this.data.submitted && ["read", "questions"].includes(step);
    this.setData({ failedLine: -1, ...(correcting ? {} : { retry: null }), ...(step === "check" ? { revealed: [], current: -1 } : {}) });
    this.dispatch({ type: "step", step });
    if (step === "questions") this.noteAnswers();
    scrollToStart();
    // Read again, the text opens where it was left.
    if (step === "read") this.toSpot();
  },
  /** The meaning used in this text, its sound, and keeping it with this sentence. */
  lookup(event) {
    const { token, line, at } = event.currentTarget.dataset;
    const { passage } = this.data;
    const { en, zh } = passage.sentences[line];
    this.dispatch({ type: "aid", aid: "lookup" });
    return lookup.look(this, { id: passage.id, line: Number(line), en, zh, glossary: passage.glossary, text: true }, { token, at });
  },
  /** The same help as the translation below a sentence. */
  wordLine() {
    lookup.sentence(this);
    this.readZh(this.met.line);
  },
  closeWord() {
    lookup.close(this);
  },
  playWord() {
    this.hush();
    lookup.say(this.data.selection);
  },
  starWord(event) {
    const saving = lookup.star(this, event);
    this.record.vocab = this.vocab;
    return saving;
  },
  /** One sentence at a time shows its buttons, so the rest stays a page to read. */
  select(e) {
    const { index } = e.currentTarget.dataset;
    haptic.tap();
    this.setData({ current: index === this.data.current ? -1 : index });
  },
  play(e) {
    const index = Number(e.currentTarget.dataset.index);
    if (this.data.playing === index) return this.hush();
    const path = narration.get(this.data.passage.sentences[index].en);
    if (!path) return;
    this.setData({ failedLine: -1, playing: index, current: index });
    audio.play(path, (ok) => {
      if (!ok) return this.setData({ failedLine: index, playing: -1 });
      const heard = this.data.heard.slice();
      heard[index] = true;
      this.setData({ heard, heardCount: heard.filter(Boolean).length, playing: -1 });
    });
  },
  translate(e) {
    const i = e.currentTarget.dataset.index;
    const revealed = this.data.revealed.slice();
    revealed[i] = !revealed[i];
    this.setData({ revealed });
    if (revealed[i]) this.readZh(i);
  },
  readZh(i) {
    this.seen = [...new Set([...this.seen, Number(i)])];
    if (!this.data.submitted) {
      this.saveDraft();
      this.noteHelp(core.helpedQuestions(this.data.passage, [Number(i)]).filter((q) => this.data.choices[q] < 0));
    }
    this.dispatch({ type: "aid", aid: "translation" });
  },
  choose(e) {
    if (this.data.submitted) return;
    const { q, o } = e.currentTarget.dataset;
    const choices = this.data.choices.slice();
    if (choices[q] !== Number(o) && core.helpedQuestions(this.data.passage, this.seen).includes(Number(q))) this.noteHelp([Number(q)]);
    choices[q] = Number(o);
    this.setData({ choices, canSubmit: !choices.includes(-1) });
    haptic.tap();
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
    answered.set((this.store.id || "") + passage.id, core.localDate());
    // The answers stay on the screen from here on.
    this.setData({ submitted: true });
    this.noteAnswers();
    this.seen = [];
    haptic.done();
    // Correcting an answer later is not another day of reading.
    const retrying = Boolean(this.data.retry && this.data.finished);
    const redone = retry ? passage.questions.flatMap((question, i) => (retry[i] ? [question.answer === choices[i]] : [])) : [];
    const fixed = redone.filter(Boolean).length;
    this.setData({
      submitted: true, step: "questions", quietDay: retrying ? "" : core.localDate(),
      round: !retry ? "" : fixed === redone.length ? `这次订正 ${fixed} 题，都答对了` : `这次重练 ${redone.length} 题，答对 ${fixed} 题`,
    });
    scrollToStart();
  },
  /** Shows the wrong questions alone. Right answers stay as they are. */
  redoWrong() {
    const { passage } = this.data;
    const { choices } = this.record.reader.passages[passage.id];
    const wrong = passage.questions.map((q, i) => choices[i] !== q.answer);
    if (!this.data.mistakes) return;
    this.hush();
    const draft = readDraft(this.draftKey, passage, true);
    const kept = draft && draft.retry ? draft.choices : null;
    const next = choices.map((choice, i) => (!wrong[i] ? choice : kept ? kept[i] : -1));
    if (draft && Array.isArray(draft.seen)) this.seen = draft.seen;
    this.setData({
      step: "questions",
      retry: wrong,
      retryCount: wrong.filter(Boolean).length,
      choices: next,
      orders: this.order(passage),
      submitted: false,
      resumed: wrong.some((value, i) => value && next[i] >= 0),
      canSubmit: !next.includes(-1),
      quietDay: "",
    });
    scrollToStart();
  },
  again() {
    this.hush();
    const draft = readDraft(this.draftKey, this.data.passage, false);
    const kept = draft && !draft.retry && draft.choices.some((choice) => choice >= 0) ? draft.choices : null;
    this.setData({
      step: "questions",
      orders: this.order(this.data.passage),
      retry: null,
      choices: kept || this.data.passage.questions.map(() => -1),
      submitted: false,
      resumed: Boolean(kept),
      quietDay: "",
      canSubmit: Boolean(kept) && !kept.includes(-1),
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
    this.hush();
    this.setData({ quietDay: "" });
    this.dispatch({ type: "quiet" });
    scrollToStart();
  },
  aloud() {
    if (this.data.step !== "check") return;
    haptic.done();
    this.hush();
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
