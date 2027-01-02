const core = require("../../lib/core");
const judge = require("./judge");
const audio = require("../../lib/audio");
const study = require("../../lib/study-page");
const kept = require("../../lib/kept");
const haptic = require("../../lib/haptic");
const { today: toToday } = require("../../lib/level");

// How each line was met while the app is open: heard, or read first. Never part of the record.
const tries = new Map();
const MARKS = {
  own: ["own", "自己听懂", "第一次、没看原句就听懂，才打穿这样一个孔。以后每一集都这样记。"],
  help: ["help", "看过原文后答对", "先看了原句再选对，就记成这样。不看也听懂，才会打穿。"],
  missed: ["miss", "没听准", "第一次没听准，照实记下就好，不扣什么。"],
  wrong: ["miss", "没答对", "第一次没选对，照实记下就好，不扣什么。"],
  redo: ["redo", "后来答对", "这次选对了。第一次的结果不变。"],
};
const markOf = (kind) => {
  const [icon, label, note] = MARKS[kind] || [];
  return icon ? { icon, label, note } : null;
};

/** Every step begins at its heading. */
const toTop = () => wx.pageScrollTo && wx.pageScrollTo({ scrollTop: 0, duration: 0 });

/** The sentence opens above the choices. On a small screen it may still be below the edge. */
const showLine = () => {
  if (!wx.createSelectorQuery) return;
  wx.createSelectorQuery().select("#line").boundingClientRect().selectViewport().boundingClientRect().exec(([line, view]) => {
    if (line && view && line.bottom > view.height - 12) wx.pageScrollTo({ selector: "#ask", offsetTop: -12, duration: 250 });
  });
};

/** What the sentence chosen a moment ago decided, and where to change it. */
function startNote(id) {
  const level = core.findLevel(id);
  if (!level) return null;
  const story = core.listenCatalog.find((item) => item.id === level.story);
  return {
    title: level.en ? "起点定好了" : "从最基础的开始",
    text: `${level.en ? `能看懂「${level.en}」，` : ""}新词从第 ${level.from} 个常用词学起，听力从《${story.titleZh}》开始${level.slow ? "，先放慢速" : ""}。`,
  };
}

Page({
  ...study,
  data: {
    scenes: core.scenes.map(({ id, title }) => ({ id, title })),
    item: null,
    answer: "",
    reveal: false,
    visible: false,
    saved: false,
    playing: false,
    heard: false,
    mark: null,
  },
  async onLoad({ id, level } = {}) {
    try {
      await this.initStudy();
      this.select(id);
      this.setData({ level: startNote(level) });
    } catch (error) {
      this.setData({ error: error.message });
    }
  },
  /** What happened with this line since the app was opened. */
  tried(id = this.data.item.id) {
    const key = this.store.id + "/" + id;
    if (!tries.has(key)) tries.set(key, {});
    return tries.get(key);
  },
  onShow() {
    // Leaving the page stopped the sound.
    if (this.data.playing) this.setData({ playing: false });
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
      back: item.due === core.addDays(this.day, 1) ? "明天" : item.due + " ",
      keep: kept.offer(this.entry),
      summaryNote: item.phase !== "summary" ? "" : last === this.day
        ? "今天已打卡。热身与“今日三项”分开记录。"
        : last + " 已完成，回看不重复打卡。",
      mine,
      again: false,
      compare: null,
      playing: false,
      heard: Boolean(this.tried(item.id).heard),
      mark: markOf(this.tried(item.id).first),
      check: "",
      recheck: false,
      answer: restore ? draft.answer : "",
      reveal: restore ? draft.reveal : false,
      visible: false,
      read: Boolean(this.tried(item.id).seen),
      nudge: false,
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
    const { item } = this.data;
    const tried = this.tried();
    this.setData({ playing: true, nudge: false, error: "" });
    // A choice made halfway says nothing about having understood the sentence.
    audio.play(item.audio, (ok) => {
      if (ok) {
        tried.heard = true;
        return this.setData({ playing: false, heard: true, nudge: false });
      }
      tried.seen = true;
      this.setData({ playing: false, visible: true, read: true, error: "暂时无法播放，可以先读原句。" }, showLine);
    });
  },
  toggle() {
    this.tried().seen = true;
    const visible = !this.data.visible;
    this.setData({ visible, read: true, nudge: false }, visible ? showLine : undefined);
  },
  submit(event) {
    this.record.starter = core.applyStarterEvent(this.record.starter, event);
    this.saveStudy([{ t: "starter", event }]);
    this.select(event.id);
    toTop();
  },
  choose(e) {
    const item = this.data.item;
    if (item.phase !== "listen") return;
    const choice = Number(e.currentTarget.dataset.index);
    // The meaning alone gives the answer away. Heard, or read where it cannot be played.
    if (!this.data.heard && !this.data.read) return this.setData({ nudge: true });
    const right = choice === item.answer;
    if (this.data.again)
      // `item.choice` is still the first answer here.
      return toTop(), this.setData({ item: { ...item, phase: "answer", choice }, visible: false, mark: markOf(right && item.choice !== item.answer && "redo") });
    haptic[right ? "done" : "tap"]();
    const tried = this.tried();
    // Only a line that was heard, and not read, counts as understood alone.
    tried.first = right ? (tried.seen ? "help" : "own") : tried.seen ? "wrong" : "missed";
    this.submit({
      id: item.id,
      type: "choose",
      choice,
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
    const answer = e.detail.value;
    // What was said about the old sentence no longer holds for the new one.
    const { reveal, answer: before, recheck } = this.data;
    this.setData({ answer, check: "", recheck: Boolean(answer.trim()) && (recheck || (reveal && answer !== before)) });
  },
  reveal() {
    const { item, answer } = this.data;
    this.setData({ reveal: true, recheck: false, check: judge.checkScene(item, item.phase === "recall", answer) || "" });
  },
  retryAnswer() {
    this.setData({ reveal: false, check: "", recheck: false });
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
    this.setData({ again: true, compare: null, item: { ...item, phase: item.due ? "listen" : "recall" }, answer: "", reveal: false, check: "", visible: false, read: false, keep: "", heard: false, mark: null });
    toTop();
  },
  finish() {
    const { id, phase } = this.data.item;
    if (!this.data.reveal || !["answer", "recall"].includes(phase)) return;
    haptic.done();
    if (this.data.again) {
      const now = this.data.answer.trim();
      if (now) this.mine = { ...this.mine, [id]: now };
      const compare = { before: this.before, now };
      this.select(id);
      toTop();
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
    wx.navigateTo({ url: "/pages/episode/index?main=1&id=" + this.data.item.episode });
  },
  today() {
    toToday();
  },
});
