const core = require("../../lib/core");
const content = require("../../lib/content");
const progress = require("../../lib/progress");
const study = require("../../lib/study-page");
const kept = require("../../lib/kept");
const short = require("../../lib/short");
const note = require("../../lib/evidence");
const haptic = require("../../lib/haptic");
const { nextListenId } = require("../../lib/listen-action");
const { feedback } = require("./tasks");
const { noteMiss, noteSource } = require("../../lib/day");
const extraFor = require("./lesson-extras");
const judge = require("./judge");

Page({
  ...study,
  data: { loading: true, error: "", step: 0, picked: null, text: "", result: null, keep: "", unfinished: "" },
  async onLoad() {
    try {
      await this.initStudy();
      await this.start(short.read(this.store.id));
    } catch (error) {
      this.setData({ loading: false, error: error.message });
    }
  },
  async start(saved) {
    const day = progress.today();
    const set = core.openShort(this.record, day, nextListenId(this.store.id, this.record.listen), saved);
    const { storyId, n } = core.parseEpisodeId(set.id);
    const [story, extras] = await Promise.all([content.loadStory(storyId), extraFor("extras/" + storyId)]);
    if (this.unloaded) return;
    const pattern = story.episodes.find((item) => item.n === n).patterns[set.pattern];
    const { frame } = extras.episodes.find((item) => item.n === n).patterns[set.pattern];
    const [example, target] = pattern.examples;
    this.set = set;
    this.hinted = false;
    this.planned = false;
    const met = this.record.evidence?.items[set.id]?.[this.slot()];
    // The reference, or what was off, was on the screen on an earlier visit that ended without an answer.
    this.seen = core.freshAids(met).filter((aid) => aid === "answer" || aid === "hint");
    const title = judge.patternTitle(pattern.en, frame, target.en);
    this.card = { title, taught: pattern.en, prompt: target.zh, reference: target.en, check: "translate", frame };
    const seed = Date.now() % 100000;
    const { cards = {} } = this.record.vocab || {};
    const choice = set.step !== 1 ? null : set.word
      ? core.wordChoice(set.word, cards[set.word] ? cards[set.word].s : 0, await content.loadWords(), seed)
      : core.sentenceChoice(story, n, set.pattern, seed);
    short.write(this.store.id, set);
    const text = short.readDraft(this.store.id, set);
    this.setData({
      loading: false, error: "", step: set.step, first: set.word ? "复习一个词" : "看懂一句话",
      choice, picked: null, right: false,
      pattern: { en: title, zh: pattern.zh, example }, prompt: target.zh,
      text, ready: /[A-Za-z]/.test(text), unfinished: "", result: null, fix: false, keep: "", later: "", redone: false,
    });
  },
  slot() {
    return core.evidenceSlot("pattern", core.patternIndex(this.set.pattern));
  },
  /** Saves the place, so that leaving at any step goes on from there today. */
  move(step) {
    this.set = { ...this.set, step };
    short.write(this.store.id, this.set);
  },
  pick(event) {
    if (this.data.picked !== null) return;
    const picked = event.currentTarget.dataset.id;
    const { answer } = this.data.choice;
    const right = picked === answer;
    haptic.tap();
    if (this.set.word) {
      const op = { t: "answer", rank: this.set.word, correct: right, day: progress.today() };
      if (!progress.record(this.store, [op]) && !this.store.dirty) return;
      const before = this.record.vocab;
      this.record.vocab = core.answer(before, op.rank, right, op.day);
      if (this.record.vocab !== before) noteSource(this.store.id, op.day, "short", op.rank, op.correct);
      noteMiss(this.store.id, op.day, op.rank, right);
      progress.retry(this.store);
    }
    this.move(2);
    this.setData({ picked, right, rightText: this.data.choice.options.find(({ id }) => id === answer).text });
  },
  write() {
    this.setData({ step: 2 });
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  input(event) {
    const text = event.detail.value;
    this.setData({ text, ready: /[A-Za-z]/.test(text), unfinished: "" });
    short.writeDraft(this.store.id, this.set, text);
  },
  submit() {
    if (this.data.ready && !this.data.result) this.check(this.data.text.trim());
  },
  reveal() {
    if (!this.data.result) this.check("");
  },
  check(text) {
    const result = text ? feedback(this.card, text) : { ok: false, message: "没关系，看看参考说法。" };
    if (result.incomplete) return this.setData({ unfinished: result.message });
    // Another wording can be just as good, so the learner decides before it is saved.
    if (!result.self && !this.answered(text ? result.ok : false, !text ? { aids: ["answer"] } : this.hinted ? { aids: ["hint"] } : {})) return;
    if (text && result.cause) {
      const key = this.set.id + ":" + this.slot();
      progress.record(this.store, [{ t: "focus", event: { type: "mistake", key, cause: result.cause } }]);
      progress.retry(this.store);
    }
    this.entry = text ? { title: "句型 · " + this.card.title, prompt: this.card.prompt, answer: text, sample: this.card.reference } : null;
    this.setData({ result, text, fix: Boolean(result.fix), shown: !result.fix, unfinished: "", reference: this.card.reference, keep: kept.offer(this.entry) });
    if (result.self) this.peek(result.fix ? "hint" : "answer");
  },
  /** Read before it was judged: leaving now must not hide that. */
  peek(aid) {
    this.record.evidence = note(this.store, this.record.evidence, [{ type: "aid", id: this.set.id, slot: this.slot(), aid }]);
  },
  /** Back to the same sentence, with the learner's words still in the box. */
  revise() {
    const { result, fix } = this.data;
    if (!result || !fix) return;
    if (result.self && !this.answered(null, { self: false, changed: "told" })) return;
    // Changed after reading the reference is not the same as changed after a hint.
    if (this.data.shown) this.seen = ["answer"];
    this.hinted = true;
    this.setData({ result: null, fix: false, keep: "" });
  },
  showReference() {
    this.setData({ shown: true });
    if (this.data.result && this.data.result.self) this.peek("answer");
  },
  /** The same question as in the pattern drills, so it is recorded in the same place. */
  answered(ok, more = {}) {
    const now = new Date().toISOString();
    const aids = [...new Set([...this.seen, ...(more.aids || [])])];
    const event = { type: "answer", id: this.set.id, slot: this.slot(), ok, own: true, ...more, aids };
    this.seen = [];
    // Only a changed account refuses the answer. Waiting for the upload is not a reason to stop.
    if (!progress.record(this.store, [{ t: "evidence", event, now }]) && !this.store.dirty) {
      this.setData({ error: this.store.saveError });
      return false;
    }
    this.record.evidence = core.applyEvidence(this.record.evidence, event, now);
    // The same rule as in the pattern drills, however the sentence was reached.
    if (core.comesBack(this.record.evidence.items[this.set.id]?.[this.slot()])) this.comeBack();
    progress.retry(this.store);
    return true;
  },
  finish(event) {
    const { result } = this.data;
    if (!result || this.data.step === 3) return;
    const ok = result.self ? event.currentTarget.dataset.ok === "1" : Boolean(result.ok);
    if (result.self && !this.answered(null, { self: ok })) return;
    this.move(3);
    short.writeDraft(this.store.id, this.set, "");
    haptic.done();
    const { finished } = core.studyToday(this.record, progress.today(), 10);
    const entry = this.record.evidence.items[this.set.id]?.[this.slot()];
    const near = Boolean(entry && entry.last && entry.last.near && entry.last.ok && !entry.last.aids);
    this.setData({ step: 3, finished, wrote: ok, near, later: this.planned ? "明天" : "" });
    wx.pageScrollTo({ scrollTop: 0 });
  },
  /** The sentence waits with everything else that is due, and is offered on Today from tomorrow. */
  comeBack() {
    if (this.planned) return;
    this.planned = true;
    const day = progress.today();
    progress.record(this.store, [{ t: "listen", event: {
      type: "review", id: this.set.id, kind: "pattern", index: core.patternIndex(this.set.pattern),
      day, label: this.card.prompt.slice(0, 180), due: core.addDays(day, 1),
    } }]);
  },
  /** The same sentence at once, from an empty box. */
  redo() {
    this.hinted = false;
    this.seen = [];
    this.move(2);
    this.setData({ step: 2, text: "", ready: false, unfinished: "", result: null, fix: false, keep: "", later: "", redone: true });
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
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
  more() {
    return this.start(null).catch((error) => this.setData({ error: error.message }));
  },
  back() {
    wx.navigateBack();
  },
  onUnload() {
    this.unloaded = true;
    study.onUnload.call(this);
  },
});
