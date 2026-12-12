const core = require("../../lib/core");
const audio = require("../../lib/audio");
const study = require("../../lib/study-page");

Page({
  ...study,
  data: {
    scenes: core.scenes.map(({ id, title }) => ({ id, title })),
    item: null,
    answer: "",
    reveal: false,
    visible: false,
    saved: false,
  },
  async onLoad({ id } = {}) {
    try {
      await this.initStudy();
      this.select(id);
    } catch (error) {
      this.setData({ error: error.message });
    }
  },
  select(id) {
    audio.stop();
    const item = core.starterLesson(this.record.starter, core.localDate(), id);
    this.setData({
      item,
      answer: "",
      reveal: false,
      visible: false,
      saved: Boolean(
        this.record.vocab && this.record.vocab.book.includes(item.rank),
      ),
      error: "",
    });
  },
  change(event) {
    this.select(event.currentTarget.dataset.id);
  },
  play() {
    audio.play(this.data.item.audio, (ok) => {
      if (!ok)
        this.setData({ visible: true, error: "暂时无法播放，可以先读原句。" });
    });
  },
  toggle() {
    this.setData({ visible: !this.data.visible });
  },
  submit(event) {
    this.record.starter = core.applyStarterEvent(this.record.starter, event);
    this.saveStudy([{ t: "starter", event }]);
    this.select(event.id);
  },
  choose(e) {
    const item = this.data.item;
    if (item.phase !== "listen") return;
    this.submit({
      id: item.id,
      type: "choose",
      choice: Number(e.currentTarget.dataset.index),
      day: core.localDate(),
    });
  },
  bookmark() {
    const { id, word, rank, line, episode } = this.data.item;
    if (this.data.saved) return;
    const before = this.record.vocab || core.createVocabState();
    this.record.vocab = core.toggleBook(before, rank);
    if (before === this.record.vocab)
      return this.setData({ error: "生词本已满，请先整理收藏。" });
    this.saveStudy([
      { t: "book", rank, value: true },
      {
        t: "listen",
        event: {
          type: "review",
          id: episode,
          kind: "word",
          index: rank,
          label: word,
          line,
          due: core.addDays(core.localDate(), 1),
        },
      },
    ]);
    this.setData({ saved: true });
  },
  input(e) {
    this.setData({ answer: e.detail.value });
  },
  reveal() {
    this.setData({ reveal: true });
  },
  finish() {
    const { id, phase } = this.data.item;
    if (!this.data.reveal || !["answer", "recall"].includes(phase)) return;
    this.submit({
      id,
      day: core.localDate(),
      type: phase === "recall" ? "recall" : "finish",
    });
  },
  scripts() {
    wx.navigateTo({ url: "/pages/scripts/index?scene=" + this.data.item.id });
  },
  reader() {
    wx.navigateTo({ url: "/pages/reader/index?id=" + this.data.item.reader });
  },
  listen() {
    wx.navigateTo({ url: "/pages/episode/index?id=" + this.data.item.episode });
  },
  today() {
    wx.switchTab({ url: "/pages/today/index" });
  },
});
