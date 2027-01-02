const progress = require("../../lib/progress");
const content = require("../../lib/content");
const core = require("../../lib/core");
const { openItem, nextStep, dailyWords } = require("../../lib/growth-links");
const lines = require("../../lib/growth-lines");
const situations = require("./situations");
const kept = require("../../lib/kept");
const fox = require("../../lib/fox");
const haptic = require("../../lib/haptic");

/** The mark for where a question stands. What only the learner judged has none. */
const SEAL = { own: "own", aided: "help", kept: "redo", redone: "redo", near: "redo", hinted: "redo", copied: "help", open: "miss" };
/** Put right is what counts as put right in the headline and in its list, and nothing else. */
const sealOf = ({ standing, corrected, first }) => (corrected || (first.again && first.ok) ? "redo" : SEAL[standing] || "");
const TITLES = { listen: "听力", read: "阅读", write: "听写、句型和开口", corrected: "已订正的题", kept: "我保留的回答" };
const PAGE = 30;
const dayOf = ({ at }) => core.localDate(new Date(at));

/**
 * Each group as a row of marks, and in words: the names and numbers of every exercise's own
 * summary. An answer that was never tried alone is waiting to be tried, not a zero.
 */
function tickets({ groups }) {
  const list = [["listen", "听力"], ["read", "阅读"], ["write", TITLES.write]].map(([id, name]) => {
    const { items, own, lines, total: all } = groups[id];
    const count = { own: 0, help: 0, redo: 0, miss: 0 };
    for (const item of items) {
      const seal = item.standing === "self" || item.standing === "judged" ? "" : sealOf(item);
      if (seal) count[seal] += 1;
    }
    const corrected = items.filter(({ correctedIn }) => correctedIn).length;
    const helped = items.length > 0 && items.every(({ first }) => (first.aids || []).length);
    return {
      id, name, count, total: items.length,
      result: !items.length ? (all ? `再练了 ${all} 题` : "还没有练") : own ? `独立答对 ${own} 题` : helped ? "待独立验证" : "还没有独立答对的",
      // Put right is a count of its own: the same questions as in the headline.
      detail: [...lines.filter((line) => !/^独立作答|^还没有独立/.test(line)), corrected && `订正了 ${corrected} 题`].filter(Boolean).join("。"),
      tip: helped ? "都是看过原文、翻译，或还没听到就先选的。下次不看提示做一遍，就能验证。" : "",
    };
  });
  const per = Math.max(1, Math.ceil(Math.max(...list.map(({ total }) => total)) / 24));
  const drawn = (kind, { count }) => Array(count[kind] && Math.max(1, Math.round(count[kind] / per))).fill(kind);
  return { per, any: list.some(({ total }) => total), list: list.map((item) => ({ ...item, holes: ["own", "help", "redo", "miss"].flatMap((kind) => drawn(kind, item)) })) };
}

const short = (day) => `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;
/**
 * Questions put right lately, each with how it was done. What was only copied or judged by the
 * learner says so; what was managed alone, and is still, comes first.
 */
const turns = (items) => items.flatMap(({ key, title, label, review, first, last, kept, standing, correctedIn }) => {
  const looked = (first.aids || []).includes("answer");
  if (!last || first.again || !(correctedIn || (looked && kept))) return [];
  const then = `${short(dayOf(first))}，${looked ? "要看参考" : first.ok === null ? core.undecided(first) : "第一次没答对"}`;
  const right = kept || (last.ok ? last : null);
  if (!right) return [];
  const still = kept && last.ok && !last.soon && !last.aids && dayOf(last) > dayOf(kept);
  return [{
    key, title, label, review, from: looked ? "help" : "miss", then, alone: Boolean(kept),
    now: `${short(dayOf(right))}，${core.STANDINGS[standing]}`,
    still: still ? `${short(dayOf(last))}，依然能独立答对` : "",
  }];
}).sort((a, b) => Number(Boolean(b.still)) - Number(Boolean(a.still)) || Number(b.alone) - Number(a.alone));

/** The last 7 or 30 days, oldest first. */
function calendar(record, today, range) {
  const sunday = core.addDays(core.weekStart(today), 6);
  const done = [0, 7, 14, 21, 28, 35].flatMap((back) => core.weekGoal(record, core.addDays(sunday, -back)).dots).filter((dot) => dot.done).map(({ day }) => day);
  const span = range === "week" ? 7 : 30;
  return Array.from({ length: span }, (_, i) => done.includes(core.addDays(today, i + 1 - span)));
}

// The overview and each list are separate visits of this page, so going back keeps the
// chosen period and the place in the list.
Page({
  data: { loading: true, error: "", range: "week", ranges: core.GROWTH_RANGES, view: "", stage: "", items: [], shown: PAGE },
  onLoad({ range, view, stage, day } = {}) {
    this.lines = {};
    this.day = /^\d{4}-\d\d-\d\d$/.test(day || "") ? day : "";
    const title = TITLES[view];
    const word = core.WORD_STAGES.find((item) => item.id === stage);
    this.setData({
      range: core.GROWTH_RANGES.some((item) => item.id === range) ? range : "week",
      view: title ? view : word ? "words" : "",
      stage: word ? word.id : "",
      title: title || (word ? word.label : ""),
      hint: word ? word.hint : "",
    });
  },
  onShow() {
    return this.refresh();
  },
  onPullDownRefresh() {
    return this.refresh(true).then(() => wx.stopPullDownRefresh());
  },
  async refresh(force = false) {
    if (this.data.view === "kept") return this.showKept();
    const request = (this.request = {});
    try {
      const store = progress.open();
      const { progress: record } = await progress.load(force, store);
      const words = this.data.view === "words" ? await content.loadWords() : null;
      if (this.request !== request) return;
      this.record = record;
      this.words = words;
      this.show();
    } catch (error) {
      if (this.request === request) this.setData({ loading: false, error: error.message });
    }
  },
  show() {
    const { range, view, stage } = this.data;
    const today = progress.today();
    const report = core.growthReport(this.record, today, range);
    const rows = view === "words" ? this.wordRows(stage)
      : view === "corrected" ? report.items.filter((item) => item.correctedIn && (!this.day || item.correctedDay === this.day))
      : view ? report.items.filter((item) => item.group === view) : [];
    this.rows = rows;
    const most = Math.max(1, ...report.stages.map(({ count }) => count));
    this.setData({
      loading: false, error: "",
      report: view ? null : {
        ...report, items: [], headline: report.headline.replace("，订正", "，\n订正"),
        stages: report.stages.map((stage) => ({ ...stage, wide: Math.max(3, Math.round((stage.count / most) * 100)) })),
      },
      groupLines: TITLES[view] && report.groups[view] ? report.groups[view].lines : [],
      tickets: view ? null : tickets(report),
      turns: view ? [] : turns(report.items).slice(0, 3),
      days: view ? [] : calendar(this.record, today, range),
      judged: view === "corrected" ? rows.filter(({ first }) => first.ok === null).length : 0,
      rangeLabel: this.day ? (this.day === today ? "今天" : this.day) : core.GROWTH_RANGES.find((item) => item.id === range).label,
      next: view ? null : core.growthNext(this.record, today, dailyWords()),
      count: rows.length,
      ...(view ? {} : this.doors(today)),
      focusOff: Boolean(this.record.focus && this.record.focus.off),
      foxOff: fox.off(),
      items: this.page(),
      ownWords: Boolean(view) && view !== "words" && rows.some(({ review }) => review && review.kind === "pattern" && review.index % 3 !== 0),
    });
    this.name();
  },
  /** The sentences come from the course files, right after the list itself. */
  async name() {
    const items = this.data.view ? this.rows.slice(0, this.data.shown) : this.data.turns.map(({ key, review }) => ({ key, review }));
    const { request } = this;
    const found = await lines(items.filter(({ key }) => !this.lines[key]), situations("all"));
    if (this.request !== request) return;
    this.lines = { ...this.lines, ...found };
    this.setData(this.data.view ? { items: this.page() } : { turns: this.data.turns.map((item) => ({ ...item, ...this.ownWords(item, new Map()), line: this.lines[item.key] || null })) });
  },
  doors(today) {
    const keptNote = this.keptNote();
    const monthNote = core.monthNote(this.record, today);
    const challengeNote = core.challengeNote(this.record.challenge, today);
    return { keptNote, monthNote, challengeNote, doors: [
      { id: "week", name: "这周学会了什么", note: "会说的、听懂的、读懂的，和每周小结" },
      { id: "month", name: "月度挑战", note: monthNote },
      { id: "challenge", name: "换个情景试试", note: challengeNote },
      { id: "openRoute", name: "职场路线", note: core.routeNote(this.record) },
      { id: "map", name: "闯关地图", note: core.mapNote(this.record) },
      { id: "kept", name: "我保留的回答", note: keptNote },
    ] };
  },
  door(event) {
    const { id } = event.currentTarget.dataset;
    if (id === "kept") this.open(event);
    else this[id]();
  },
  page() {
    const today = progress.today();
    const mine = this.keptBy();
    return this.rows.slice(0, this.data.shown).map((item) => (item.first ? { ...item, ...this.ownWords(item, mine), line: this.lines[item.key] || null, when: item.day === today ? "今天" : short(item.day), seal: sealOf(item) } : item));
  },
  /** What the learner chose to keep, by the question it answered. The latest one counts. */
  keptBy() {
    try {
      return new Map([...kept.read().items].sort((a, b) => a.at.localeCompare(b.at)).map((item) => [item.prompt + "|" + item.sample, item.answer]));
    } catch (error) {
      return new Map();
    }
  },
  /** Patterns are said in the learner's own words, so the sentence of the course is no answer of theirs. */
  ownWords({ key, review }, mine) {
    const line = this.lines[key];
    const own = Boolean(review && review.kind === "pattern" && review.index % 3 !== 0);
    return { own, mine: (own && line && mine.get(line.zh + "|" + line.en)) || "" };
  },
  keptNote() {
    try {
      const { items, mode } = kept.read();
      return items.length ? items.length + " 条，只存在这台设备" : mode === "off" ? "已关闭保存" : "还没有保留过";
    } catch (error) {
      return "无法读取，点开查看";
    }
  },
  showKept(state) {
    try {
      const { items, mode } = state || kept.read();
      this.setData({
        loading: false, error: "", broken: false, off: mode === "off",
        kept: items.map((item) => ({ ...item, title: core.keptTitle(item.title), day: core.localDate(new Date(item.at)) })),
      });
    } catch (error) {
      this.setData({ loading: false, error: error.message, broken: error.message === core.KEPT_UNREADABLE });
    }
  },
  editKept(edit) {
    try {
      this.showKept(kept.change(edit));
    } catch (error) {
      this.setData({ error: error.message });
    }
  },
  async removeKept(event) {
    const { at } = event.currentTarget.dataset;
    if (await kept.confirm({ title: "删除这条回答？", content: "删除后无法恢复。", confirmText: "删除" }))
      this.editKept((state) => core.removeKept(state, at));
  },
  async clearKept() {
    if (!(await kept.confirm({ title: "清空保留的回答？", content: "这台设备上保留的回答会全部删除，无法恢复。", confirmText: "清空" }))) return;
    kept.clear();
    this.showKept();
  },
  switchKept(event) {
    this.editKept((state) => core.allowKeeping(state, !event.detail.value));
  },
  wordRows(stage) {
    const cards = (this.record.vocab && this.record.vocab.cards) || {};
    return Object.entries(cards)
      .filter(([, card]) => core.wordStage(card) === stage)
      .sort((a, b) => a[1].d.localeCompare(b[1].d) || a[0] - b[0])
      .map(([rank, card]) => {
        const { word, zh } = this.words[rank - 1];
        return { key: rank, title: word, label: zh, result: `下次复习 ${Number(card.d.slice(5, 7))} 月 ${Number(card.d.slice(8))} 日` };
      });
  },
  more() {
    this.setData({ shown: this.data.shown + PAGE });
    this.setData({ items: this.page() });
    return this.name();
  },
  choose(event) {
    haptic.tap();
    this.setData({ range: event.currentTarget.dataset.range, shown: PAGE });
    this.show();
  },
  open(event) {
    const { view, stage } = event.currentTarget.dataset;
    wx.navigateTo({ url: `/pages/growth/index?range=${this.data.range}` + (stage ? `&stage=${stage}` : `&view=${view}`) });
  },
  item(event) {
    const item = this.rows[event.currentTarget.dataset.index];
    openItem(item, this.record, Boolean(this.lines[item.key] && this.lines[item.key].en));
  },
  nextStep() {
    nextStep(this.data.next, this.record);
  },
  openRoute() {
    wx.navigateTo({ url: "/pages/route/index" });
  },
  month() {
    wx.navigateTo({ url: "/pages/month/index" });
  },
  map() {
    wx.navigateTo({ url: "/pages/map/index" });
  },
  switchFocus(event) {
    const op = { t: "focus", event: { type: "off", value: !event.detail.value } };
    const store = progress.open();
    if (!progress.record(store, [op]) && !store.dirty) return this.setData({ error: store.saveError });
    this.record.focus = core.applyFocus(this.record.focus, op.event);
    return progress.retry(store);
  },
  switchFox(event) {
    fox.setOff(!event.detail.value);
  },
  challenge() {
    wx.navigateTo({ url: "/pages/challenge/index" });
  },
  week() {
    wx.navigateTo({ url: "/pages/week/index?choice=this" });
  },
  today() {
    wx.switchTab({ url: "/pages/today/index" });
  },
});
