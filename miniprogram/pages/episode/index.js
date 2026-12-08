const progress = require("../../lib/progress");
const content = require("../../lib/content");
const audio = require("../../lib/audio");
const core = require("../../lib/core");

/** Save one listening event the same way the web app does; failures are shown, not lost silently. */
function record(page, event) {
  return progress
    .update((p) => ({ ...p, listen: core.applyListenEvent(p.listen, event) }))
    .catch((error) => page.setData({ error: `保存失败：${error.message}` }));
}

Page({
  data: { loading: true, error: "", step: "blind", episode: null, lines: [], questions: [], plays: 0, playing: -1, submitted: false, correct: 0, showZh: false, storyTitle: "" },
  async onLoad(query) {
    this.id = query.id;
    const { storyId, n } = core.parseEpisodeId(this.id);
    this.storyId = storyId;
    this.n = n;
    try {
      const story = await content.loadStory(storyId);
      const episode = story.episodes.find((item) => item.n === n);
      const names = Object.fromEntries(story.characters.map((c) => [c.id, c.name]));
      const seed = Date.now() % 9973;
      const questions = episode.questions.map((question, qi) => ({
        prompt: question.promptZh,
        why: question.whyZh,
        answer: question.answer,
        picked: -1,
        options: core
          .shuffled(question.options.map((text, index) => ({ index, text, state: "" })), seed + qi * 31),
      }));
      const { progress: record0 } = await progress.load();
      const done = Boolean(record0.listen && record0.listen.episodes[this.id] && record0.listen.episodes[this.id].done);
      wx.setNavigationBarTitle({ title: `第 ${n} 集 · ${episode.titleZh}` });
      this.setData({
        loading: false,
        storyTitle: story.titleZh,
        episode: { titleZh: episode.titleZh, titleEn: episode.titleEn, scene: episode.sceneZh, level: episode.level },
        lines: episode.lines.map((line, index) => ({ index, who: names[line.who] || line.who, en: line.en, zh: line.zh })),
        questions,
        // A finished episode opens on the transcript: the blind listen only counts once.
        step: done ? "study" : "blind",
      });
      record(this, { type: "open", id: this.id });
    } catch (error) {
      this.setData({ loading: false, error: error.message });
    }
  },
  onUnload() {
    if (this.cancel) this.cancel();
    audio.stop();
  },
  playAll() {
    if (this.cancel) {
      this.cancel();
      this.cancel = null;
      return this.setData({ playing: -1 });
    }
    this.setData({ plays: this.data.plays + 1 });
    const paths = this.data.lines.map((line) => core.lineAudioUrl(this.storyId, this.n, line.index));
    this.cancel = audio.playAll(
      paths,
      (index) => this.setData({ playing: index }),
      () => {
        this.cancel = null;
        this.setData({ playing: -1 });
      },
    );
  },
  playLine(event) {
    if (this.cancel) {
      this.cancel();
      this.cancel = null;
    }
    const index = Number(event.currentTarget.dataset.index);
    this.setData({ playing: index });
    audio.play(core.lineAudioUrl(this.storyId, this.n, index), () => this.setData({ playing: -1 }));
  },
  pick(event) {
    if (this.data.submitted) return;
    const { q, o } = event.currentTarget.dataset;
    const questions = this.data.questions;
    questions[q].picked = Number(o);
    this.setData({ questions });
  },
  submit() {
    const questions = this.data.questions;
    let correct = 0;
    questions.forEach((question) => {
      if (question.picked === question.answer) correct += 1;
      question.options.forEach((option) => {
        option.state = option.index === question.answer ? "right" : option.index === question.picked ? "wrong" : "";
      });
    });
    if (this.cancel) this.cancel();
    this.setData({ questions, submitted: true, correct, playing: -1 });
    record(this, { type: "blind", id: this.id, plays: Math.max(this.data.plays, 1), answered: questions.length, correct });
  },
  toStudy() {
    this.setData({ step: "study" });
    record(this, { type: "step", id: this.id, step: "study" });
  },
  toggleZh() {
    this.setData({ showZh: !this.data.showZh });
    if (!this.data.showZh) return;
    record(this, { type: "aid", id: this.id, aid: "reveal" });
  },
  finish() {
    if (this.cancel) this.cancel();
    audio.stop();
    record(this, { type: "done", id: this.id, day: progress.today() }).then(() => {
      wx.showToast({ title: "这一集完成了", icon: "success" });
      setTimeout(() => wx.navigateBack(), 800);
    });
  },
});
