const core = require("../../lib/core");
const audio = require("../../lib/audio");
const content = require("../../lib/content");
const progress = require("../../lib/progress");

const QUIET = "lq.rush.quiet";
const PROMPTS = { sight: "选意思", recall: "选英文", sound: "听音选意思" };

/** Ninety seconds with words already met. Only words due today change the review plan. */
Page({
  data: { loading: true, error: "", state: "ready", seconds: core.RUSH_SECONDS, left: core.RUSH_SECONDS, quiet: false, need: 0, due: 0, task: null, score: null, picked: -1, missed: [] },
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
    this.setData({ state: "ready", due: due.length, need: Math.max(0, core.RUSH_MIN - due.length - more.length) });
  },
  retry() {
    return progress.retry(this.store);
  },
  toggleQuiet() {
    const quiet = !this.data.quiet;
    wx.setStorageSync(QUIET, quiet);
    this.setData({ quiet });
  },
  start() {
    this.seed = 1 + (Date.now() % 99991);
    this.round = core.rushRound(this.vocab, progress.today(), this.seed, this.data.quiet);
    if (!this.round.length) return this.prepare();
    this.at = -1;
    this.ends = Date.now() + core.RUSH_SECONDS * 1000;
    this.setData({ state: "play", left: core.RUSH_SECONDS, score: core.rushStart(), missed: [] });
    this.timer = setInterval(() => this.tick(), 500);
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
    this.setData({
      picked: -1,
      task: {
        rank: item.rank, kind: item.kind, prompt: PROMPTS[item.kind],
        text: item.kind === "recall" ? word.zh : item.kind === "sight" ? word.word : "",
        options: core.rushOptions(item, this.words, this.seed + this.at),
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
    const item = this.round[this.at];
    if (item.due) {
      // The first answer of the day counts, exactly as in the vocabulary page.
      const day = progress.today();
      progress.record(this.store, [{ t: "answer", rank: task.rank, correct: ok, day }]);
      this.vocab = core.answer(this.vocab, task.rank, ok, day);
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
    audio.stop();
    progress.retry(this.store);
    this.setData({
      state: "over", task: null,
      missed: this.data.score.wrong.map((rank) => ({ rank, word: this.words[rank - 1].word, zh: this.words[rank - 1].zh })),
    });
    this.setData({ due: core.rushWords(this.vocab, progress.today()).due.length });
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
