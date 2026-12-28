const { listenCard, readGoal, goalKey, reviewUrl } = require("../../lib/listen-action");
const api = require("../../lib/api");
const auth = require("../../lib/auth");
const progress = require("../../lib/progress");
const core = require("../../lib/core");
const update = require("../../lib/update");
const audio = require("../../lib/audio");
const short = require("../../lib/short");
const fox = require("../../lib/fox");
const { practiceUrl } = require("../../lib/listen-action");

/** Dialogues done more than once, as the dialogue page left them on this phone. */
function talkPairs(owner) {
  const saved = wx.getStorageSync("lq.talk." + (owner || "guest"));
  return Object.values(saved && typeof saved === "object" ? saved : {})
    .filter((item) => item && item.title && item.first && item.last);
}

const daily = () => {
  const value = Number(wx.getStorageSync("lq.minutes"));
  return core.DAILY_WORDS.includes(value) ? value : 10;
};

const finishedReading = (entry) => Boolean(entry.checks?.length || entry.quietDays?.length);

// Keep optional narration in the review list. Opening it should not displace
// another text in progress or stop a quiet reader moving to a new passage.
function readingCard(reading, entries = {}, preferred = "") {
  const active = Object.keys(entries)
    // Looking at a finished text again does not make it unfinished.
    .filter((id) => entries[id].step !== "summary" && !finishedReading(entries[id]) &&
      !(entries[id].pendingAloud && entries[id].step === "check"))
    .sort((a, b) => entries[b].lastAt.localeCompare(entries[a].lastAt))[0];
  const passage = core.findPassage(active || "") ||
    core.findPassage(preferred) || core.readerPassages.find((p) => !entries[p.id]);
  return { ...reading, id: passage?.id || "", title: passage?.titleZh || "", started: Boolean(active) };
}

function suggestion(dashboard, listen, studying, record, correcting) {
  const { reading, vocab, starter, warmup, finished } = dashboard;
  const count = vocab.reviews + vocab.fresh;
  const readingAt = record.reader?.passages[reading.id]?.lastAt;
  const heardAt = listen && record.listen?.episodes[listen.id]?.lastAt;
  const pick = (target, title, hint, action) => ({ target, title, hint, action });
  if (starter.phase === "answer") return null;
  if (listen?.started && (!reading.started || heardAt >= readingAt))
    return pick("listen", listen.story, listen.title, listen.action);
  if (reading.started) {
    const step = record.reader.passages[reading.id].step;
    const hint = { preview: "从关键词开始，再读全文。", read: "继续读原文，遇到难句可逐句听。",
      questions: "回到阅读理解，查看题目和答案。", check: "回到上次的朗读练习。" };
    return pick("reader", reading.title, hint[step], "继续阅读");
  }
  if (correcting)
    return pick("vocab", "再看一遍错词", "首轮已完成，重练不改变首轮成绩。", "继续重练");
  if (studying && count)
    return pick("vocab", "接着练词汇", "回到上次的词卡，接着练。", "继续背词");
  if (starter.phase === "recall" || (starter.phase === "listen" && !warmup && !finished && !vocab.reviews))
    return null;
  if (finished === 3) return null;
  if (count)
    return pick("vocab", vocab.reviews ? `先复习 ${vocab.reviews} 个词` : `学 ${vocab.fresh} 个新词`,
      vocab.reviews ? "先回想词义，再核对答案。" : "先看例句，再用小测检验记忆。", "开始背词");
  if (!dashboard.listened && listen)
    return pick("listen", listen.story, listen.title, "开始听");
  if (!reading.done && reading.id)
    return pick("reader", reading.title, "读一篇，再做几道理解题。", "开始阅读");
  return null;
}

const untouched = (record) => !Object.keys(record.vocab?.cards || {}).length &&
  !record.vocab?.placements?.length && !record.listen && !record.starter && !record.reader;

/** One short fact for the entry, or nothing before there is one. */
function growthLine(record, day) {
  const { days, corrected } = core.growthReport(record, day, "week");
  return days ? `7 天学了 ${days} 天${corrected ? `，订正 ${corrected} 题` : ""}` : "";
}

Page({
  data: {
    levels: core.startLevels,
    welcome: false,
    firstStep: false,
    showAll: false,
    user: null,
    loading: true,
    error: "",
    vocab: null,
    listen: null,
    busy: false,
    reviews: [],
    mistakes: [],
  },
  onShow() {
    update.offer();
    this.refresh();
  },
  onHide() {
    if (this.unsubscribe) this.unsubscribe();
  },
  onUnload() {
    this.onHide();
  },
  retry() {
    return progress.retry(this.store);
  },
  onPullDownRefresh() {
    this.refresh(true).then(() => wx.stopPullDownRefresh());
  },
  async refresh(force = false) {
    const request = (this.request = {});
    const user = await api.currentUser();
    if (this.request !== request) return;
    this.setData({ user, error: "" });
    try {
      const store = progress.open();
      if (this.store !== store)
        this.setData({
          listen: null,
          focus: null,
          vocab: null,
          pending: false,
          starter: null,
          reading: null,
          reviews: [],
          pendingTitle: null,
          mistakes: [],
          draft: null,
          finished: 0,
          warmup: false,
        });
      this.store = store;
      if (this.unsubscribe) this.unsubscribe();
      this.unsubscribe = progress.watch(store, (patch) => {
        const synced = this.data.pending && !patch.pending;
        this.setData(patch);
        if (synced && !this.data.loading) this.refresh();
      });
      const { progress: record } = await progress.load(force, store);
      if (store !== this.store || request !== this.request) return;
      const day = progress.today();
      const goal = readGoal(store.id);
      const dashboard = core.studyToday(record, day, daily(), goal);
      dashboard.reading = readingCard(dashboard.reading, record.reader?.passages,
        core.nextText(record.reader, record.vocab?.startRank));
      const { starter, reviews, vocab } = dashboard;
      const studiedWords = record.vocab?.log?.[day];
      const { n = 0, r = 0, k = 0 } = studiedWords || {};
      const listen = listenCard(store.id, record.listen);
      const studying = Boolean(n + r + k);
      const count = vocab.fresh + vocab.reviews;
      const correcting = vocab.done && store.correctingDay === day;
      const focus = suggestion(dashboard, listen, studying, record, correcting);
      const details = count
        ? [vocab.fresh && `${vocab.fresh} 个新词`, vocab.reviews && `${vocab.reviews} 个待复习`]
        : [n && `新学 ${n} 个`, k && `自评已会 ${k} 个`];
      const draft = core.loadDraftAnswers(
        wx.getStorageSync(core.placementDraftKey(store.id)),
      );
      this.setData({
        loading: false,
        ...dashboard,
        focus,
        mistakes: dashboard.readingTasks.mistakes,
        highlight: !focus && starter.phase !== "summary" && (starter.phase !== "listen" || !dashboard.finished && !dashboard.warmup),
        dueCount: reviews.filter((r) => r.due <= day).length,
        vocabAction: correcting ? "继续重练" : !count ? "看小结" : studying ? "继续背词" : "开始背词",
        vocabDetail: details.filter(Boolean).join(" · ") || (r ? `今天作答 ${r} 题` : "暂无待复习的词"),
        reviewLater: Boolean(reviews.length && reviews[0].due > day),
        reviews: dashboard.reviews.map((r) => ({
          ...r,
          key: [r.id, r.kind, r.index, r.label].join("-"),
        })),
        draft: draft ? core.draftAnswered(draft) : null,
        placementLabel: core.placementLabel(draft),
        // Someone new answers one question and starts. Everything else waits until then.
        welcome: !goal && !draft && untouched(record),
        firstStep: Boolean(goal) && goal !== "skip" && untouched(record) && !this.data.showAll,
        growthLine: growthLine(record, day),
        week: core.weekGoal(record, day),
        mapNote: core.mapNote(record),
        routeNote: core.routeNote(record),
        shortNote: core.shortNote(record, day, short.read(store.id)),
        foxLine: fox.line(store.id, record, listen, day),
        moment: core.progressMoment(record, day, talkPairs(store.id)),
        listen,
      });
      this.record = record;
      this.suggest();
    } catch (error) {
      if (this.request !== request) return;
      this.setData({ loading: false, error: error.message });
    }
  },
  async oneTap() {
    if (this.data.busy) return;
    this.setData({ busy: true, error: "" });
    try {
      await auth.wechatOneTap();
      await this.refresh(true);
    } catch (error) {
      this.setData({ error: error.message });
    } finally {
      this.setData({ busy: false });
    }
  },
  login() {
    wx.navigateTo({ url: "/pages/login/index" });
  },
  /** One question, one tap, and the first practice opens. */
  async chooseLevel(event) {
    const level = core.findLevel(event.currentTarget.dataset.id);
    if (!level) return;
    if (level.from > 1 && !progress.record(this.store, [{ t: "start", rank: level.from }]) && !this.store.dirty) return;
    wx.setStorageSync(goalKey(this.store.id), level.story);
    if (level.slow) wx.setStorageSync(audio.RATE, 0.8);
    progress.retry(this.store);
    await this.refresh();
    this.starter();
  },
  /** For people who would rather look around first. */
  skipWelcome() {
    wx.setStorageSync(goalKey(this.store.id), "skip");
    return this.refresh();
  },
  showEverything() {
    this.setData({ showAll: true });
    return this.refresh();
  },
  placement() {
    wx.setStorageSync("lq.startPlacement", true);
    this.vocab();
  },
  starter() {
    wx.navigateTo({ url: "/pages/starter/index?id=" + this.data.starter.id });
  },
  resume() {
    const { focus } = this.data;
    if (!focus) return this.starter();
    if (focus.target === "reader") return this.reader();
    if (focus.target === "listen") return this.listen();
    return this.vocab();
  },
  reader() {
    const { id } = this.data.reading;
    wx.navigateTo({ url: "/pages/reader/index" + (id ? "?id=" + id : "") });
  },
  aloud() {
    const id = this.data.reading?.pending;
    if (id) wx.navigateTo({ url: "/pages/reader/index?id=" + id + "&aloud=1" });
  },
  mistake(event) {
    wx.navigateTo({ url: "/pages/reader/index?id=" + event.currentTarget.dataset.id + "&retry=1" });
  },
  me() {
    wx.switchTab({ url: "/pages/me/index" });
  },
  review(event) {
    const r = this.data.reviews[event.currentTarget.dataset.index];
    if (!r) return;
    wx.navigateTo({ url: reviewUrl(r) });
  },
  short() {
    wx.navigateTo({ url: "/pages/drills/short" });
  },
  map() {
    wx.navigateTo({ url: "/pages/map/index" });
  },
  talk() {
    wx.navigateTo({ url: "/pages/drills/talk" });
  },
  rush() {
    wx.navigateTo({ url: "/pages/drills/rush" });
  },
  route() {
    wx.navigateTo({ url: "/pages/route/index" });
  },
  /** One suggestion at most. "换一个" only turns to the next question of the same kind. */
  suggest() {
    this.suggestion = core.suggestion(this.record, progress.today(), this.turn || 0);
    const { kind, small, title, action, focus } = this.suggestion || {};
    this.setData({ suggestion: kind ? { kind, small, title, action, others: focus ? focus.others : 0 } : null });
  },
  takeSuggestion() {
    const { kind, focus } = this.suggestion;
    if (kind === "month") return wx.navigateTo({ url: "/pages/month/index" });
    if (kind === "challenge" || focus.target.type === "challenge") return wx.navigateTo({ url: "/pages/challenge/index" });
    wx.navigateTo({ url: practiceUrl(focus.target.review, this.record.listen) });
  },
  otherSuggestion() {
    this.turn = (this.turn || 0) + 1;
    this.suggest();
  },
  laterSuggestion() {
    const { kind, focus } = this.suggestion;
    const day = progress.today();
    const op = kind === "focus" ? { t: "focus", event: { type: "later", cause: focus.cause, day } }
      : kind === "month" ? { t: "month", event: { type: "skip", month: core.monthReport(this.record, day).month } }
      : { t: "challenge", event: { type: "skip", week: core.weekStart(day) } };
    if (!progress.record(this.store, [op]) && !this.store.dirty) return;
    this.setData({ suggestion: null });
    return progress.retry(this.store);
  },
  hideFox() {
    fox.setOff(true);
    this.setData({ foxLine: "" });
    wx.showToast({ title: "已关闭，可在「我的成长」里打开", icon: "none" });
  },
  growth() {
    wx.navigateTo({ url: "/pages/growth/index" });
  },
  scripts() {
    wx.navigateTo({ url: "/pages/scripts/index" });
  },
  vocab() {
    wx.switchTab({ url: "/pages/vocab/index" });
  },
  listen() {
    const { listen } = this.data;
    if (listen) wx.navigateTo({ url: `/pages/episode/index?id=${listen.id}` });
    else wx.switchTab({ url: "/pages/listen/index" });
  },
});
