const core = require("../../lib/core");
const audio = require("../../lib/audio");
const content = require("../../lib/content");
const progress = require("../../lib/progress");
const { report } = require("../../lib/report");
const extraFor = require("./lesson-extras");

const MAX_PLAYS = 2;

/** A dialogue not met before: heard at most twice, without its text, then four questions. */
Page({
  data: { loading: true, error: "", max: MAX_PLAYS, plays: 0, line: 0, resumed: false, playing: -1, questions: [], submitted: false, answered: 0, at: 0, correct: 0, first: null },
  async onLoad({ id }) {
    try {
      this.id = id;
      const cut = id.lastIndexOf("-c");
      this.storyId = id.slice(0, cut);
      this.after = Number(id.slice(cut + 2));
      this.store = progress.open();
      const [story, { progress: saved }] = await Promise.all([content.loadStory(this.storyId), progress.load(false, this.store)]);
      if (this.unloaded) return;
      const check = extraFor("extras/" + this.storyId).checks.find((item) => item.after === this.after);
      this.lines = check.lines;
      // An attempt left half done goes on: the plays used, the answers settled, the sentence reached.
      const draft = this.draft(check.questions.length);
      this.seed = draft ? draft.seed : 1 + (Date.now() % 9973);
      const history = (saved.listen && saved.listen.checks && saved.listen.checks[id]) || [];
      this.unsubscribe = progress.watch(this.store, (patch) => this.setData(patch));
      this.about = { title: check.titleZh, scene: check.sceneZh };
      const spoils = core.checkSpoils(saved.listen, this.storyId, this.after);
      this.setData({
        loading: false, story: story.titleZh, total: check.lines.length,
        first: history[0] ? { correct: history[0].correct, total: history[0].total } : null,
        questions: this.fresh(check.questions).map((question, i) => ({ ...question, picked: draft ? draft.picks[i] : -1 })),
        ...(draft ? { plays: draft.plays, at: draft.at, line: draft.line, resumed: true, answered: draft.picks.filter((pick) => pick >= 0).length } : {}),
        ...(spoils ? {
          title: `第 ${this.after} 集之后的对话`,
          scene: `你还没听第 ${this.after} 集。这段对话会讲到后面的剧情，先听完再来更好。现在也可以直接挑战。`,
        } : { title: `第 ${this.after} 集之后的新对话`, scene: "一段没听过的对话。听听他们遇到了什么事、后来怎么办。" }),
      });
      this.source = check.questions;
      // The question it stopped at comes into sight, not the first one again.
      if (draft && draft.at > 0) setTimeout(() => !this.unloaded && wx.pageScrollTo && wx.pageScrollTo({ selector: "#q" + draft.at, offsetTop: -12, duration: 250 }), 300);
    } catch (error) {
      this.setData({ loading: false, error: error.message });
    }
  },
  key() {
    return "lq.check." + (this.store.id || "guest") + "." + this.id;
  },
  draft(count) {
    const saved = wx.getStorageSync(this.key());
    return saved && Array.isArray(saved.picks) && saved.picks.length === count && saved.at < count && saved.plays <= MAX_PLAYS && saved.line < this.lines.length ? saved : null;
  },
  save() {
    const { questions, plays, at, line, submitted } = this.data;
    if (submitted) return;
    try {
      wx.setStorageSync(this.key(), { seed: this.seed, plays, at, line, picks: questions.map(({ picked }) => picked) });
    } catch (error) {
      // The attempt goes on. Only leaving now would start it again.
    }
  },
  fresh(questions) {
    return questions.map((question, i) => ({
      prompt: question.promptZh, why: question.whyZh, answer: question.answer, picked: -1,
      options: core.shuffled(question.options.map((text, index) => ({ index, text, state: "" })), this.seed + i * 31),
    }));
  },
  retry() {
    return progress.retry(this.store);
  },
  play() {
    if (this.data.playing >= 0) return this.stop();
    if (this.data.plays >= MAX_PLAYS && !this.data.submitted) return;
    this.setData({ error: "" });
    // Stopped in the middle, it goes on from that sentence. Two plays are two plays.
    const from = this.data.submitted ? 0 : this.data.line;
    this.cancel = audio.playAll(
      this.lines.map((_, index) => core.audioUrl(this.storyId, `c${this.after}-${index}`)).slice(from),
      (index) => {
        this.setData({ playing: index + from, ...(this.data.submitted ? {} : { line: index + from }) });
        this.save();
      },
      (ok) => {
        this.cancel = null;
        if (this.unloaded) return;
        // Only a complete listen uses up one of the two.
        this.setData({ playing: -1, ...(ok ? { plays: this.data.plays + 1, line: 0 } : { error: "播放中断，请检查网络后重试，会从这一句接着放。" }) });
        this.save();
      },
    );
  },
  stop() {
    if (this.cancel) this.cancel();
    this.cancel = null;
    if (!this.unloaded) this.setData({ playing: -1 });
  },
  pick(event) {
    if (this.data.submitted || !this.data.plays) return;
    const { q, o } = event.currentTarget.dataset;
    if (Number(q) !== this.data.at) return;
    const questions = this.data.questions.slice();
    questions[q] = { ...questions[q], picked: Number(o) };
    this.setData({ questions, answered: questions.filter((item) => item.picked >= 0).length });
    this.save();
  },
  /** A later question can tell the answer to an earlier one, so each is settled before the next. */
  nextQuestion() {
    const { at, questions, submitted } = this.data;
    if (submitted || !questions[at] || questions[at].picked < 0 || at + 1 >= questions.length) return;
    this.setData({ at: at + 1 });
    this.save();
    if (wx.pageScrollTo) wx.pageScrollTo({ selector: "#q" + (at + 1), offsetTop: -12, duration: 250 });
  },
  submit() {
    const { questions, plays, submitted, answered } = this.data;
    if (submitted || !plays || answered !== questions.length) return;
    this.stop();
    const correct = questions.filter((item) => item.picked === item.answer).length;
    progress.record(this.store, [{ t: "check", id: this.id, result: { plays, correct, total: questions.length } }]);
    progress.retry(this.store);
    wx.removeStorageSync(this.key());
    this.setData({
      submitted: true, line: 0, correct, ...this.about,
      questions: questions.map((item) => ({
        ...item,
        options: item.options.map((option) => ({
          ...option, state: option.index === item.answer ? "right" : option.index === item.picked ? "wrong" : "",
        })),
      })),
    });
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  report(event) {
    report(`挑战关 · ${this.data.story}《${this.data.title}》第 ${Number(event.currentTarget.dataset.index) + 1} 题`);
  },
  back() {
    wx.navigateBack();
  },
  onHide() {
    this.stop();
  },
  onUnload() {
    this.unloaded = true;
    if (this.unsubscribe) this.unsubscribe();
    this.stop();
  },
});
