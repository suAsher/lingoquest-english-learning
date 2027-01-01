const core = require("../../lib/core");
const judge = require("./judge");
const content = require("../../lib/content");
const audio = require("../../lib/audio");

// Open questions after a discussion episode. Answers stay on this page and are never scored.
Page({
  data: { loading: true, error: "", step: 0, total: 3, item: null, evidence: null, text: "", shown: false, check: null, done: false },
  async onLoad({ id }) {
    try {
      const discussion = core.discussionFor(id);
      if (!discussion) throw new Error("这一集还没有追问。");
      const { storyId, n } = core.parseEpisodeId(id);
      const story = await content.loadStory(storyId);
      if (this.unloaded) return;
      const { challenge, followUps } = discussion;
      const line = story.episodes.find((item) => item.n === n).lines[challenge.line];
      this.clip = core.lineAudioUrl(storyId, n, challenge.line);
      this.items = [challenge, ...followUps];
      this.setData({
        loading: false,
        total: this.items.length,
        evidence: { en: line.en, zh: line.zh, answerZh: challenge.answerZh },
      });
      this.show(0);
    } catch (error) {
      this.setData({ loading: false, error: error.message });
    }
  },
  onHide() {
    audio.stop();
  },
  onUnload() {
    this.unloaded = true;
    audio.stop();
  },
  show(step) {
    audio.stop();
    const { en, zh } = this.items[step];
    this.setData({ step, item: { en, zh }, text: "", shown: false, check: null, error: "" });
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  input(event) {
    this.setData({ text: event.detail.value, check: null });
  },
  reveal() {
    this.setData({ shown: true });
  },
  play() {
    audio.play(this.clip, (ok) => {
      if (!ok && !this.unloaded) this.setData({ error: "播放失败，请检查网络后重试。" });
    });
  },
  submit() {
    if (!/[A-Za-z]/.test(this.data.text)) return;
    this.setData({ check: judge.checkArgument(this.data.text) });
  },
  next() {
    if (this.data.step + 1 < this.data.total) return this.show(this.data.step + 1);
    audio.stop();
    this.setData({ done: true, item: null });
  },
  back() {
    wx.navigateBack();
  },
});
