const core = require("../../lib/core");
const audio = require("../../lib/audio");
const content = require("../../lib/content");
const progress = require("../../lib/progress");
const haptic = require("../../lib/haptic");
const { noteMiss } = require("../../lib/day");
const { fit, dayText } = require("../vocab/board");

const QUIET = "lq.rush.quiet";
const BEST = "lq.rush.best.";
const PROMPTS = { sight: "选意思", recall: "选英文", sound: "听音选意思" };

/** Ninety seconds with words already met. Only words due today change the review plan. */
Page({
  data: { loading: true, error: "", state: "ready", seconds: core.RUSH_SECONDS, left: core.RUSH_SECONDS, quiet: false, need: 0, due: 0, task: null, score: null, picked: -1, missed: [], total: 0, best: null, result: null, extra: false },
  async onLoad() {
    try {
      this.store = progress.open();
      const [words, { progress: saved }] = await Promise.all([content.loadWords(), progress.load(false, this.store)]);
      if (this.unloaded) return;
      this.words = words;
      this.vocab = saved.vocab;
      this.unsubscribe = progress.watch(this.store, (patch) => this.setData(patch));
      this.setData({ loading: false, quiet: wx.getStorageSync(QUIET) === true });
      this.prepare();
    } catch (error) {
      this.setData({ loading: false, error: error.message });
    }
  },
  prepare() {
    const { due, more } = core.rushWords(this.vocab, progress.today());
    this.setData({ state: "ready", total: Math.min(core.RUSH_ROUND, due.length + more.length), best: this.best(), due: due.length, need: Math.max(0, core.RUSH_MIN - due.length - more.length) });
  },
  retry() {
    return progress.retry(this.store);
  },
  toggleQuiet() {
    const quiet = !this.data.quiet;
    wx.setStorageSync(QUIET, quiet);
    this.setData({ quiet });
  },
  best() {
    const saved = wx.getStorageSync(BEST + (this.store.id || "guest"));
    return saved && Number.isInteger(saved.right) && Number.isInteger(saved.run) ? saved : null;
  },
  start() {
    this.seed = 1 + (Date.now() % 99991);
    this.play(core.rushRound(this.vocab, progress.today(), this.seed, this.data.quiet), false);
  },
  /** The words just missed, once more. Practice only: the plan was set by the first answer. */
  again() {
    this.seed = 1 + (Date.now() % 99991);
    this.play(core.rushAgain(this.data.missed.map(({ rank }) => rank), this.seed, this.data.quiet), true);
  },
  /** What the clock cut off, without a clock. Words due today are still today's review. */
  rest() {
    const { score, answered } = this.data;
    this.timed = { right: score.right, answered, run: score.best };
    this.play(this.left, this.data.extra, true);
  },
  play(round, extra, calm = false) {
    this.round = round;
    this.reviewed = 0;
    if (!this.round.length) return this.prepare();
    this.at = -1;
    this.ends = Date.now() + core.RUSH_SECONDS * 1000;
    this.setData({ state: "play", calm, extra, at: 0, total: round.length, left: core.RUSH_SECONDS, score: core.rushStart(), missed: [], result: null });
    if (!calm) this.timer = setInterval(() => this.tick(), 500);
    this.next();
  },
  tick() {
    const left = Math.max(0, Math.ceil((this.ends - Date.now()) / 1000));
    if (left !== this.data.left) this.setData({ left });
    if (!left) this.finish();
  },
  next() {
    if (this.data.state !== "play") return;
    this.at += 1;
    const item = this.round[this.at];
    if (!item) return this.finish();
    const word = this.words[item.rank - 1];
    const options = core.rushOptions(item, this.words, this.seed + this.at);
    this.setData({
      picked: -1, at: this.at + 1,
      task: {
        rank: item.rank, kind: item.kind, prompt: PROMPTS[item.kind],
        text: item.kind === "recall" ? word.zh : item.kind === "sight" ? word.word : "",
        size: item.kind === "sight" ? fit(word.word) : 0, options: options.map((option) => ({ ...option, long: option.text.length > 11 })),
      },
    });
    if (item.kind === "sound") this.hear();
  },
  hear() {
    audio.play(core.wordAudioUrl(this.data.task.rank));
  },
  pick(event) {
    const { task, picked, state, score } = this.data;
    if (state !== "play" || picked >= 0) return;
    const rank = Number(event.currentTarget.dataset.rank);
    const ok = rank === task.rank;
    haptic.tap();
    const item = this.round[this.at];
    if (item.due) {
      // The first answer of the day counts, exactly as in the vocabulary page.
      const day = progress.today();
      progress.record(this.store, [{ t: "answer", rank: task.rank, correct: ok, day }]);
      this.vocab = core.answer(this.vocab, task.rank, ok, day);
      this.reviewed += 1;
      if (!ok) noteMiss(this.store.id, day, task.rank, false);
    }
    this.setData({
      picked: rank, score: core.rushAnswer(score, task.rank, ok),
      task: {
        ...task,
        options: task.options.map((option) => ({ ...option, state: option.rank === task.rank ? "right" : option.rank === rank ? "wrong" : "" })),
      },
    });
    this.wait = setTimeout(() => this.next(), ok ? 350 : 1100);
  },
  finish() {
    if (this.data.state !== "play") return;
    this.clear();
    haptic.done();
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    audio.stop();
    progress.retry(this.store);
    const { score, extra } = this.data;
    const today = progress.today();
    const answered = score.right + score.wrong.length;
    const before = this.best();
    // The question on the screen counts as open until it is answered.
    this.left = this.round.slice(this.at + Number(this.data.picked >= 0));
    const best = !extra && !this.data.calm && score.right > 0 && (!before || score.right > before.right || score.best > before.run);
    if (best)
      try {
        wx.setStorageSync(BEST + (this.store.id || "guest"), { right: Math.max(score.right, before ? before.right : 0), run: Math.max(score.best, before ? before.run : 0) });
      } catch (error) {
        // The round counts all the same. Only the record is missing.
      }
    this.setData({
      state: "over", task: null, answered, wrong: score.wrong.length, open: this.left.length, rate: answered ? Math.round((100 * score.right) / answered) : 0,
      missed: score.wrong.map((rank) => ({ rank, word: this.words[rank - 1].word, zh: this.words[rank - 1].zh, next: this.nextDay(rank, today) })),
      timed: this.data.calm ? this.timed : null,
      result: { reviewed: this.reviewed, record: Boolean(best && before), best: this.best(), done: answered >= this.round.length },
      due: core.rushWords(this.vocab, today).due.length,
    });
  },
  nextDay(rank, today) {
    const card = this.vocab.cards[rank];
    if (!card) return "";
    return card.d <= today ? "今天还会出现" : dayText(card.d, today) + "复习";
  },
  clear() {
    clearInterval(this.timer);
    clearTimeout(this.wait);
  },
  say(event) {
    audio.play(core.wordAudioUrl(Number(event.currentTarget.dataset.rank)));
  },
  learn() {
    wx.switchTab({ url: "/pages/vocab/index" });
  },
  /** Leaving ends the round. What was answered is already saved. */
  onHide() {
    this.finish();
  },
  onUnload() {
    this.finish();
    this.unloaded = true;
    this.clear();
    if (this.unsubscribe) this.unsubscribe();
  },
});
