// 中英拆句: a Chinese sentence and its English, part by part. The sentences are prepared and come
// with the page. Nothing that is typed here leaves the phone, and nothing counts as learned.
const core = require("./lessons");
const audio = require("../../lib/audio");
const haptic = require("../../lib/haptic");
const { report } = require("../../lib/report");
const copy = require("../../lib/copy");
const level = require("../../lib/level");

const MODE = "lq.sentence.mode";
/** The list by situation or by grammar. */
const listed = (by) => core.lessonGroups[by].map((name) => ({ name, items: core.lessons.filter(({ group }) => group === name) }));

Page({
  data: {
    lesson: null, by: "scene", groups: [], query: "", found: null, sections: [], sought: -1, orders: [], zhRows: [], enRows: [], mode: "simple", chosen: "", layer: "", detail: null,
    zh: [], en: [], layers: [], playing: "", error: "", open: 0, others: false, practice: [],
  },
  onLoad({ id, zh, via } = {}) {
    const mode = wx.getStorageSync(MODE) === "deep" ? "deep" : "simple";
    this.setData({ mode, groups: listed("scene"), total: core.lessons.length });
    // Another page can hand over a lesson or a sentence.
    const text = zh ? decodeURIComponent(zh) : "";
    const known = id || (text && core.lessonFor(text));
    if (known) this.show(known, via ? decodeURIComponent(via) : "");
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
  setBy(event) {
    const { by } = event.currentTarget.dataset;
    if (!core.lessonGroups[by]) return;
    haptic.tap();
    this.setData({ by, groups: listed(by) });
  },
  /** Looks among the prepared sentences and those of their practice. */
  search(event) {
    const query = event.detail.value;
    const sections = query.trim() ? core.foundSections(query) : [];
    this.setData({ query, sections, found: query.trim() ? sections.flatMap(({ items }) => items) : null });
  },
  clear() {
    this.setData({ query: "", found: null, sections: [] });
  },
  pick(event) {
    haptic.tap();
    const { id, via } = event.currentTarget.dataset;
    this.show(id, via);
  },
  /** From the list: a page of its own, so the way back leads to the same place in the list. */
  visit(event) {
    const { id, via } = event.currentTarget.dataset;
    haptic.tap();
    this.hush();
    level.down(this, `/pages/sentence/index?id=${id}${via ? "&via=" + encodeURIComponent(via) : ""}`, () => this.show(id, via));
  },
  /** `via` is the sentence of the practice that was looked for: the page opens there. */
  show(id, via = "") {
    const lesson = core.openLesson(id);
    if (!lesson) return;
    this.hush();
    const { zh, en } = core.blocksOf(lesson);
    const at = core.lessons.findIndex((item) => item.id === id);
    const next = core.lessons[(at + 1) % core.lessons.length];
    this.id = id;
    this.setData({
      lesson, zh, en, sought: via ? lesson.practiceItems.findIndex((item) => item.zh === via) : -1, orders: core.ordersOf(lesson), layers: core.layersOf(lesson), chosen: "", layer: "", detail: null, error: "", open: 0, others: false,
      next: { id: next.id, zh: next.zh },
      practice: lesson.practiceItems.map((item) => ({ ...item, text: "", message: "", ok: false, shown: false })),
    });
    this.paint();
    if (this.data.sought < 0) return this.top();
    // Only once the lesson is on the screen does its practice have a place to go to.
    this.setData({ error: "" }, () => wx.pageScrollTo({ selector: `#try${this.data.sought}`, offsetTop: -60, duration: 0 }));
  },
  list() {
    this.hush();
    if (level.out(null)) return;
    this.setData({ lesson: null });
    this.top();
  },
  top() {
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  /** Only the look of the blocks: what is tapped, what goes with it, and which clause is looked at. */
  paint() {
    const { chosen, layer, detail, mode, lesson } = this.data;
    const look = (block) => {
      const on = block.id === chosen;
      const pair = Boolean(detail && detail.ids.includes(block.id));
      const kin = Boolean(detail && detail.kin.includes(block.id));
      return { ...block, look: [on ? "on" : "", pair ? "mate" : "", kin ? "kin" : "", (chosen && !on && !pair && !kin) || (layer && block.clause !== layer) ? "dim" : ""].join(" ") };
    };
    const [zh, en] = [this.data.zh.map(look), this.data.en.map(look)];
    // Phrases are a matter of grammar, so the simple view shows the parts alone.
    const rows = (list) => core.rowsOf(mode === "deep" ? list : list.map((block) => ({ ...block, phrase: "" })), lesson.phrases);
    this.setData({ zh, en, zhRows: rows(zh), enRows: rows(en) });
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
    if (this.data.lesson) this.paint();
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
    copy(this.data.lesson.translation);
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
