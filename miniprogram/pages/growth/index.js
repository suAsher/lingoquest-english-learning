const progress = require("../../lib/progress");
const content = require("../../lib/content");
const core = require("../../lib/core");
const { openItem, nextStep, dailyWords } = require("../../lib/growth-links");
const kept = require("../../lib/kept");
const fox = require("../../lib/fox");
const haptic = require("../../lib/haptic");

const TITLES = { listen: "听力", read: "阅读", write: "听写、句型和开口", corrected: "已订正的题", kept: "我保留的回答" };
const PAGE = 30;
const dayOf = ({ at }) => core.localDate(new Date(at));

/**
 * Questions the app could judge, sorted by how they stand now: alone, with help, put right
 * later, still open. One scale for all three. An answer that was never tried alone is waiting
 * to be tried, not a zero.
 */
function tickets({ items, from }) {
  const list = [["listen", "听力"], ["read", "阅读"], ["write", "句型和听写"]].map(([id, name]) => {
    // Corrected questions are the very ones counted under "已订正的题", whoever judged the first try.
    const tries = items.filter(({ group, correctedIn, first: { at, ok, again, aids = [] } }) =>
      group === id && (correctedIn || (at && ok !== null && !again && !aids.includes("answer") && (!from || dayOf({ at }) >= from))));
    const count = { own: 0, help: 0, redo: 0, miss: 0 };
    let alone = 0;
    for (const { first, correctedIn: corrected } of tries) {
      alone += Number(!(first.aids || []).length);
      count[corrected ? "redo" : first.ok ? ((first.aids || []).length ? "help" : "own") : "miss"] += 1;
    }
    const { own, help, redo, miss } = count;
    return {
      id, name, count, total: tries.length,
      result: !tries.length ? "还没有练" : own ? `${own} 题自己答对` : alone ? "还没有自己答对的" : "待独立验证",
      detail: [help && `借助提示答对 ${help} 题`, redo && `订正 ${redo} 题`, miss && `还要练 ${miss} 题`].filter(Boolean).join("，"),
      tip: tries.length && !alone ? "都是看过原文、翻译，或还没听到就先选的。下次不看提示做一遍，就能验证。" : "",
    };
  });
  const per = Math.max(1, Math.ceil(Math.max(...list.map(({ total }) => total)) / 24));
  const drawn = (kind, { count }) => Array(count[kind] && Math.max(1, Math.round(count[kind] / per))).fill(kind);
  return { per, any: list.some(({ total }) => total), list: list.map((item) => ({ ...item, holes: ["own", "help", "redo", "miss"].flatMap((kind) => drawn(kind, item)) })) };
}

/** The mark a record has earned. What only the learner judged has none. */
function seal({ first, corrected }) {
  const { ok, aids = [], again } = first;
  if (corrected || (again && ok)) return "redo";
  if (ok === false) return "miss";
  return !ok || aids.includes("answer") || aids.includes("early") ? "" : aids.length ? "help" : "own";
}

/** Not right alone at first, right alone later. */
const short = (day) => `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;
const turns = (items) => items.flatMap(({ key, title, label, first, last, kept }) => {
  const from = seal({ first });
  const looked = (first.aids || []).includes("answer");
  if (!last || !last.ok || last.aids || first.again || (!looked && from !== "miss" && from !== "help")) return [];
  // Three real days, where there are three: missed, alone, and still alone later.
  if (kept) {
    const still = !last.soon && dayOf(last) > dayOf(kept);
    return [{ key, title, label, from: looked ? "help" : from, then: `${short(dayOf(first))}，${looked ? "要看参考才写得出" : from === "miss" ? "第一次没答对" : "看着提示答对"}`, now: `${short(dayOf(kept))}，已经能独立答对`, still: still ? `${short(dayOf(last))}，隔了 ${Math.round((Date.parse(dayOf(last)) - Date.parse(dayOf(kept))) / 86400000)} 天依然答对` : "" }];
  }
  if (looked || dayOf(last) !== dayOf(first)) return [];
  return [{ key, title, label, from, then: from === "miss" ? "第一次没答对" : first.aids.includes("text") ? "看过原文后答对" : "看过翻译后答对", now: "当天重做答对" }];
});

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
      groupText: TITLES[view] && view !== "corrected" ? report.groups[view].text : "",
      tickets: view ? null : tickets(report),
      turns: view ? [] : turns(report.items).sort((a, b) => Number(Boolean(b.still)) - Number(Boolean(a.still))).slice(0, 2),
      days: view ? [] : calendar(this.record, today, range),
      judged: view === "corrected" ? rows.filter(({ first }) => first.ok === null).length : 0,
      rangeLabel: this.day ? (this.day === today ? "今天" : this.day) : core.GROWTH_RANGES.find((item) => item.id === range).label,
      next: view ? null : core.growthNext(this.record, today, dailyWords()),
      count: rows.length,
      ...(view ? {} : this.doors(today)),
      focusOff: Boolean(this.record.focus && this.record.focus.off),
      foxOff: fox.off(),
      items: this.page(),
    });
  },
  doors(today) {
    const keptNote = this.keptNote();
    const monthNote = core.monthNote(this.record, today);
    const challengeNote = core.challengeNote(this.record.challenge, today);
    return { keptNote, monthNote, challengeNote, doors: [
      { id: "week", name: "每周小结", note: "上周和本周练了什么" },
      { id: "month", name: "月度挑战", note: monthNote },
      { id: "challenge", name: "换个情境试试", note: challengeNote },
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
    return this.rows.slice(0, this.data.shown).map((item) => (item.first ? { ...item, seal: seal(item) } : item));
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
        kept: items.map((item) => ({ ...item, day: core.localDate(new Date(item.at)) })),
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
    openItem(this.rows[event.currentTarget.dataset.index], this.record);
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
    wx.navigateTo({ url: "/pages/week/index" });
  },
  today() {
    wx.switchTab({ url: "/pages/today/index" });
  },
});
