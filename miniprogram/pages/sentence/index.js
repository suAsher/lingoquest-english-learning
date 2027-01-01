// 中英拆句: a Chinese sentence and its English, part by part. The sentences are prepared and come
// with the page. Nothing that is typed here leaves the phone, and nothing counts as learned.
const core = require("./lessons");
const audio = require("../../lib/audio");
const haptic = require("../../lib/haptic");
const { report } = require("../../lib/report");

const MODE = "lq.sentence.mode";
const plain = (text) => text.replace(/[\s。，？！、.,?!]/g, "");
/** How much of what was typed a prepared sentence shares. */
function near(typed, zh) {
  const own = new Set(plain(zh));
  const given = [...new Set(plain(typed))];
  return given.length ? given.filter((char) => own.has(char)).length / given.length : 0;
}

Page({
  data: {
    lesson: null, groups: [], query: "", found: null, mode: "simple", chosen: "", layer: "", detail: null,
    zh: [], en: [], layers: [], playing: "", error: "", open: 0, others: false, practice: [],
  },
  onLoad({ id, zh } = {}) {
    const mode = wx.getStorageSync(MODE) === "deep" ? "deep" : "simple";
    this.setData({ mode, groups: core.lessonGroups.map((name) => ({ name, items: core.lessons.filter(({ group }) => group === name) })) });
    // Another page can hand over a lesson or a sentence.
    const text = zh ? decodeURIComponent(zh) : "";
    const known = id || (text && core.lessonFor(text));
    if (known) this.show(known);
    else if (text) this.search({ detail: { value: text } });
  },
  onHide() {
    this.hush();
  },
  onUnload() {
    audio.stop();
  },
  hush() {
    audio.stop();
    if (this.data.playing) this.setData({ playing: "" });
  },
  /** Looks among the prepared sentences. */
  search(event) {
    const query = event.detail.value;
    const typed = plain(query);
    const english = query.trim().toLowerCase();
    const found = !typed ? null : core.lessons
      .map((item) => ({ ...item, score: item.en.toLowerCase().includes(english) ? 1 : near(query, item.zh) }))
      .filter(({ score }) => score >= 0.5)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
    this.setData({ query, found });
  },
  clear() {
    this.setData({ query: "", found: null });
  },
  pick(event) {
    haptic.tap();
    this.show(event.currentTarget.dataset.id);
  },
  show(id) {
    const lesson = core.openLesson(id);
    if (!lesson) return;
    this.hush();
    const { zh, en } = core.blocksOf(lesson);
    const at = core.lessons.findIndex((item) => item.id === id);
    const next = core.lessons[(at + 1) % core.lessons.length];
    this.id = id;
    this.setData({
      lesson, zh, en, layers: core.layersOf(lesson), chosen: "", layer: "", detail: null, error: "", open: 0, others: false,
      next: { id: next.id, zh: next.zh },
      practice: lesson.practiceItems.map((item) => ({ ...item, text: "", message: "", ok: false, shown: false })),
    });
    this.paint();
    this.top();
  },
  list() {
    this.hush();
    this.setData({ lesson: null });
    this.top();
  },
  top() {
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  /** Only the look of the blocks: what is tapped, what goes with it, and which clause is looked at. */
  paint() {
    const { chosen, layer, detail } = this.data;
    const look = (block) => {
      const on = block.id === chosen;
      const pair = Boolean(detail && detail.ids.includes(block.id));
      return { ...block, look: [on ? "on" : "", pair ? "mate" : "", (chosen && !on && !pair) || (layer && block.clause !== layer) ? "dim" : ""].join(" ") };
    };
    this.setData({ zh: this.data.zh.map(look), en: this.data.en.map(look) });
  },
  choose(event) {
    const { id } = event.currentTarget.dataset;
    const chosen = id === this.data.chosen ? "" : id;
    haptic.tap();
    this.setData({ chosen, detail: chosen ? core.detailOf(this.data.lesson, chosen) : null });
    this.paint();
  },
  chooseLayer(event) {
    const { id } = event.currentTarget.dataset;
    this.setData({ layer: id === this.data.layer ? "" : id, chosen: "", detail: null });
    this.paint();
  },
  /** Both views show the same explanation, so nothing is worked out again. */
  setMode(event) {
    const { mode } = event.currentTarget.dataset;
    if (!["simple", "deep"].includes(mode)) return;
    haptic.tap();
    wx.setStorageSync(MODE, mode);
    this.setData({ mode, open: 0 });
  },
  point(event) {
    const index = Number(event.currentTarget.dataset.index);
    this.setData({ open: this.data.open === index ? -1 : index });
  },
  toggleOthers() {
    this.setData({ others: !this.data.others });
  },
  hear(event) {
    const { text, slow } = event.currentTarget.dataset;
    const key = (slow ? "slow:" : "") + text;
    if (this.data.playing === key) return this.hush();
    const path = core.sentenceAudioUrl(text);
    if (!path) return;
    this.setData({ playing: key, error: "" });
    audio.play(path, (ok) => {
      if (this.data.playing === key) this.setData({ playing: "", error: ok ? "" : "声音没能播放，请检查网络后重试。" });
    }, slow ? 0.7 : 0);
  },
  copy() {
    wx.setClipboardData({ data: this.data.lesson.translation });
  },
  report() {
    report(`中英拆句 · ${this.data.lesson.originalText}`);
  },
  write(event) {
    const { index } = event.currentTarget.dataset;
    this.setData({ [`practice[${index}].text`]: event.detail.value, [`practice[${index}].message`]: "", [`practice[${index}].ok`]: false });
  },
  check(event) {
    const { index } = event.currentTarget.dataset;
    const item = this.data.practice[index];
    const { outcome, message } = core.checkPractice(item, item.text);
    if (outcome === "right") haptic.done();
    this.setData({ [`practice[${index}].message`]: message, [`practice[${index}].ok`]: outcome === "right", ...(outcome === "fix" ? {} : { [`practice[${index}].shown`]: true }) });
  },
  reveal(event) {
    this.setData({ [`practice[${event.currentTarget.dataset.index}].shown`]: true });
  },
  again(event) {
    const { index } = event.currentTarget.dataset;
    this.setData({ [`practice[${index}]`]: { ...this.data.practice[index], text: "", message: "", ok: false, shown: false } });
  },
});
