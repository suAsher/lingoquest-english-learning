const api = require("../../lib/api");
const progress = require("../../lib/progress");
const content = require("../../lib/content");
const audio = require("../../lib/audio");
const core = require("../../lib/core");

const MINUTES = [5, 10, 20];
const SAVE_EVERY = 8;

/** Builds one on-screen task; the exercise kinds of the web app map to four question shapes. */
function task(item, words, seed) {
  const word = words[item.rank - 1];
  if (item.kind === "intro") return { type: "intro", rank: item.rank, word };
  const english = item.kind === "cloze" || item.kind === "recall" || item.kind === "build";
  const key = (rank) => (english ? words[rank - 1].word : words[rank - 1].zh);
  const ranks = core.shuffled([item.rank, ...core.distractors(item.rank, seed, key)], seed + item.rank);
  const prompt =
    item.kind === "sound"
      ? "听发音，选出意思"
      : item.kind === "cloze"
        ? "选出填进句子的词"
        : english
          ? "选出对应的英文"
          : "选出这个词的意思";
  const sentence =
    item.kind === "cloze" && word.example.includes(word.form)
      ? word.example.replace(word.form, "_____")
      : "";
  return {
    type: "choice",
    kind: item.kind,
    rank: item.rank,
    word,
    prompt,
    sentence,
    showWord: item.kind === "sight",
    options: ranks.map((rank) => ({ rank, text: key(rank), state: "" })),
  };
}

Page({
  data: { signedIn: false, loading: true, error: "", minutes: 10, minuteChoices: MINUTES, queue: [], index: 0, current: null, answered: false, done: false, summary: null, saving: false },
  onShow() {
    this.start();
  },
  onHide() {
    this.flush();
  },
  onUnload() {
    this.flush();
  },
  async start() {
    if (!api.session().token) return this.setData({ signedIn: false, loading: false });
    this.setData({ signedIn: true, loading: true, error: "", minutes: wx.getStorageSync("lq.minutes") || 10 });
    try {
      const [words, { progress: record }] = await Promise.all([content.loadWords(), progress.load(true)]);
      this.words = words;
      this.ops = [];
      this.correct = 0;
      this.answeredCount = 0;
      const today = progress.today();
      const plan = core.buildSession(record.vocab || core.createVocabState(), today, this.data.minutes);
      // New words are introduced first, then reviews, then one quick check of each new word.
      const items = [
        ...plan.fresh.map((rank) => ({ rank, kind: "intro" })),
        ...plan.reviews,
        ...plan.fresh.map((rank) => ({ rank, kind: "sight", fresh: true })),
      ];
      this.seed = Date.now() % 100000;
      const queue = items.map((item) => ({ ...item }));
      this.setData({ loading: false, queue, index: 0, done: queue.length === 0, summary: null, remainingDue: plan.remainingDue });
      this.show(0);
    } catch (error) {
      this.setData({ loading: false, error: error.message });
    }
  },
  show(index) {
    const item = this.data.queue[index];
    if (!item) return this.finish();
    const current = task(item, this.words, this.seed);
    this.setData({ index, current, answered: false });
    if (item.kind === "sound" || item.kind === "intro") this.playWord();
  },
  playWord() {
    const current = this.data.current;
    if (current) audio.play(core.wordAudioUrl(current.rank));
  },
  playExample() {
    const current = this.data.current;
    if (current) audio.play(core.exampleAudioUrl(current.rank));
  },
  learn(event) {
    const known = event.currentTarget.dataset.known === "1";
    const rank = this.data.current.rank;
    this.ops.push({ t: known ? "known" : "intro", rank, day: progress.today() });
    if (known) {
      // A word marked as known skips today's quick check.
      const queue = this.data.queue.filter((item, i) => i <= this.data.index || !(item.fresh && item.rank === rank));
      this.setData({ queue });
    }
    this.next();
  },
  pick(event) {
    if (this.data.answered) return;
    const rank = Number(event.currentTarget.dataset.rank);
    const current = this.data.current;
    const right = rank === current.rank;
    current.options.forEach((option) => {
      option.state = option.rank === current.rank ? "right" : option.rank === rank ? "wrong" : "";
    });
    this.ops.push({ t: "answer", rank: current.rank, correct: right, day: progress.today() });
    this.answeredCount += 1;
    if (right) this.correct += 1;
    this.setData({ current, answered: true });
    if (current.kind !== "sound") this.playWord();
  },
  next() {
    if (this.ops.length >= SAVE_EVERY) this.flush();
    this.show(this.data.index + 1);
  },
  /** Saves the answers so far; the same steps are replayed if the web app saved meanwhile. */
  flush() {
    if (!this.ops || !this.ops.length) return Promise.resolve();
    const ops = this.ops;
    this.ops = [];
    this.setData({ saving: true });
    return progress
      .update((record) => {
        let state = record.vocab || core.createVocabState();
        for (const op of ops) {
          if (op.t === "intro") state = core.introduce(state, op.rank, op.day);
          else if (op.t === "known") state = core.markKnown(state, op.rank, op.day);
          else state = core.answer(state, op.rank, op.correct, op.day);
        }
        return { ...record, vocab: state };
      })
      .then(() => this.setData({ saving: false }))
      .catch((error) => {
        this.ops = [...ops, ...this.ops];
        this.setData({ saving: false, error: `保存失败：${error.message}` });
      });
  },
  finish() {
    audio.stop();
    this.setData({ done: true, current: null, summary: { answered: this.answeredCount, correct: this.correct } });
    this.flush();
  },
  setMinutes(event) {
    const value = Number(event.currentTarget.dataset.value);
    wx.setStorageSync("lq.minutes", value);
    this.setData({ minutes: value });
    this.flush().then(() => this.start());
  },
  login() {
    wx.navigateTo({ url: "/pages/login/index" });
  },
});
