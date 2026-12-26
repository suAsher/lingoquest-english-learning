const progress = require("../../lib/progress");
const content = require("../../lib/content");
const core = require("../../lib/core");
const { practiceUrl } = require("../../lib/listen-action");
const kept = require("../../lib/kept");

const TITLES = { listen: "听力", read: "阅读", write: "听写、句型和开口", corrected: "已订正的题", kept: "我保留的回答" };
const PAGE = 30;

// The overview and each list are separate visits of this page, so going back keeps the
// chosen period and the place in the list.
Page({
  data: { loading: true, error: "", range: "week", ranges: core.GROWTH_RANGES, view: "", stage: "", items: [], shown: PAGE },
  onLoad({ range, view, stage } = {}) {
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
      : view === "corrected" ? report.items.filter((item) => item.corrected)
      : view ? report.items.filter((item) => item.group === view) : [];
    this.rows = rows;
    this.setData({
      loading: false, error: "",
      report: view ? null : { ...report, items: [], total: report.items.length },
      rangeLabel: core.GROWTH_RANGES.find((item) => item.id === range).label,
      next: view ? null : core.growthNext(this.record, today),
      solid: report.stages.find((item) => item.id === "solid").count,
      count: rows.length,
      keptNote: view ? "" : this.keptNote(),
      items: rows.slice(0, this.data.shown),
    });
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
        return { key: rank, title: word, label: zh, result: "下次复习 " + card.d.slice(5).replace("-", " 月 ") + " 日" };
      });
  },
  more() {
    this.setData({ shown: this.data.shown + PAGE });
    this.setData({ items: this.rows.slice(0, this.data.shown) });
  },
  choose(event) {
    this.setData({ range: event.currentTarget.dataset.range, shown: PAGE });
    this.show();
  },
  open(event) {
    const { view, stage } = event.currentTarget.dataset;
    wx.navigateTo({ url: `/pages/growth/index?range=${this.data.range}` + (stage ? `&stage=${stage}` : `&view=${view}`) });
  },
  item(event) {
    const item = this.rows[event.currentTarget.dataset.index];
    if (!item) return;
    if (item.passage) {
      const wrong = core.wrongQuestions(item.passage, this.record.reader && this.record.reader.passages[item.passage]).length;
      wx.navigateTo({ url: "/pages/reader/index?id=" + item.passage + (wrong ? "&retry=1" : "") });
    } else if (item.review) {
      wx.navigateTo({ url: practiceUrl(item.review, this.record.listen) });
    }
  },
  nextStep() {
    const { target } = this.data.next;
    if (target.type === "reader") wx.navigateTo({ url: `/pages/reader/index?id=${target.id}&retry=1` });
    else if (target.type === "review") wx.navigateTo({ url: practiceUrl(target.review, this.record.listen) });
    else if (target.type === "listen" && target.id) wx.navigateTo({ url: "/pages/episode/index?id=" + target.id });
    else wx.switchTab({ url: target.type === "vocab" ? "/pages/vocab/index" : "/pages/listen/index" });
  },
  today() {
    wx.switchTab({ url: "/pages/today/index" });
  },
});
