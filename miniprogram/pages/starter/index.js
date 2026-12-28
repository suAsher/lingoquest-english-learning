const core = require("../../lib/core");
const audio = require("../../lib/audio");
const study = require("../../lib/study-page");
const kept = require("../../lib/kept");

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
  onShow() {
    const item = this.data.item;
    if (item?.phase === "summary" && this.day !== core.localDate()) this.select(item.id);
  },
  select(id) {
    audio.stop();
    this.day = core.localDate();
    const item = core.starterLesson(this.record.starter, this.day, id);
    const entry = this.record.starter?.entries[item.id];
    const last = entry?.recalled || entry?.finished;
    const draft = this.drafts && this.drafts.get(item.id);
    const restore = draft && draft.phase === item.phase;
    const mine = (this.mine && this.mine[item.id]) || "";
    this.entry = item.phase !== "summary" ? null : {
      title: "情景练习 · " + item.title, prompt: item.due ? item.cue : item.swap,
      answer: mine, sample: item.due ? item.model : item.reply,
    };
    this.setData({
      item,
      keep: kept.offer(this.entry),
      summaryNote: item.phase !== "summary" ? "" : last === this.day
        ? "今天已打卡。热身与“今日三项”分开记录。"
        : last + " 已完成，回看不重复打卡。",
      mine,
      again: false,
      compare: null,
      check: "",
      answer: restore ? draft.answer : "",
      reveal: restore ? draft.reveal : false,
      visible: false,
      saved: Boolean(
        core.isSavedAs(this.record.vocab, item.rank),
      ),
      error: "",
    });
  },
  change(event) {
    const id = event.currentTarget.dataset.id;
    const { item, answer, reveal } = this.data;
    if (!item || id === item.id) return;
    if (!this.data.again && (item.phase === "answer" || item.phase === "recall")) {
      if (!this.drafts) this.drafts = new Map();
      this.drafts.set(item.id, { phase: item.phase, answer, reveal });
    }
    this.select(id);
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
    if (this.data.again)
      return this.setData({ item: { ...item, phase: "answer", choice: Number(e.currentTarget.dataset.index) }, visible: false });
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
    this.record.vocab = core.saveToBook(before, rank);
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
    const { item, answer } = this.data;
    this.setData({ reveal: true, check: core.checkScene(item, item.phase === "recall", answer) || "" });
  },
  retryAnswer() {
    this.setData({ reveal: false, check: "" });
  },
  /** The same scene from the start with nothing shown. It changes no record and no first result. */
  again() {
    const { item, mine } = this.data;
    if (item.phase !== "summary") return;
    audio.stop();
    let before = mine;
    try {
      if (!before) before = (kept.read().items.find(({ prompt }) => prompt === (item.due ? item.cue : item.swap)) || {}).answer || "";
    } catch (error) {
      // Without the kept answers there is only nothing to compare with.
    }
    this.before = before;
    this.setData({ again: true, compare: null, item: { ...item, phase: item.due ? "listen" : "recall" }, answer: "", reveal: false, check: "", visible: false, keep: "" });
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  finish() {
    const { id, phase } = this.data.item;
    if (!this.data.reveal || !["answer", "recall"].includes(phase)) return;
    if (this.data.again) {
      const now = this.data.answer.trim();
      if (now) this.mine = { ...this.mine, [id]: now };
      const compare = { before: this.before, now };
      this.select(id);
      return this.setData({ compare });
    }
    if (this.drafts) this.drafts.delete(id);
    // Kept until this page closes, so the summary can offer it as a draft script.
    this.mine = { ...this.mine, [id]: this.data.answer.trim() };
    this.submit({
      id,
      day: core.localDate(),
      type: phase === "recall" ? "recall" : "finish",
    });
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
  scripts(event) {
    const { item, mine } = this.data;
    const own = mine && event && event.currentTarget.dataset.own;
    wx.navigateTo({
      url: "/pages/scripts/index?scene=" + item.id + (own ? "&mine=" + encodeURIComponent(mine) : ""),
    });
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
