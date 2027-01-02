const { listenCard, pinsOf, readGoal, goalKey, reviewUrl, savedUrl } = require("../../lib/listen-action");
const api = require("../../lib/api");
const auth = require("../../lib/auth");
const progress = require("../../lib/progress");
const core = require("../../lib/core");
const update = require("../../lib/update");
const audio = require("../../lib/audio");
const short = require("../../lib/short");
const fox = require("../../lib/fox");
const { practiceUrl } = require("../../lib/listen-action");
const { speakers } = require("../../lib/cast");
const { stand } = require("../../lib/bar");
const haptic = require("../../lib/haptic");
const { plays, touch, opened } = require("../../lib/plays");
const { isDone, markDone, isCorrecting, isRested, rest, heldSounds, askReview } = require("../../lib/day");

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
    .filter((id) => core.begun(entries[id]) && entries[id].step !== "summary" && !finishedReading(entries[id]) &&
      !(entries[id].pendingAloud && entries[id].step === "check"))
    .sort((a, b) => entries[b].lastAt.localeCompare(entries[a].lastAt))[0];
  const passage = core.findPassage(active || "") ||
    core.findPassage(preferred) || core.readerPassages.find((p) => !core.begun(entries[p.id]));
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
    const hint = { read: "继续读原文，遇到难句可逐句听。",
      questions: "回到阅读理解，查看题目和答案。", check: "回到上次的朗读练习。" };
    return pick("reader", reading.title, hint[step], "继续阅读");
  }
  if (correcting)
    return pick("vocab", "再看一遍错词", "今天的词都答过一遍了。重练不改变第一次的成绩。", "继续重练");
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

/** The ticket on top: one thing to do now, and where it goes on. */
function frontTicket(focus, starter, listen, warmup, over) {
  if (!focus)
    return {
      over: "情景热身，2 分钟", title: starter.title, pins: [],
      why: starter.phase === "answer" ? "上次选过答案了，接着说一句。" : starter.phase === "recall" ? "换个角色，试试能否接上对话。" : "听一句，接一句。也能静音练习。",
      action: starter.phase === "listen" ? "先试一句" : starter.label,
    };
  if (focus.target !== "listen")
    return { over: over ? "加练，做多少都行" : (warmup ? "热身完成，" : "") + "下一步", title: focus.title, why: focus.hint, action: focus.action, pins: [] };
  const { story, n, name, nameEn, line, lines, heard, chosen, action } = listen;
  return {
    over: `${over ? "加练 · " : ""}${story}，第 ${n} 集`, title: name, en: nameEn, number: n,
    why: line > 0 ? `上次停在第 ${line + 1} 句，接着听就好。` : heard >= lines ? "已经听完一遍，接着做就好。" : chosen ? `选了 ${chosen} 题，还没开始听。先听一遍，听完可以改。` : `${lines} 句对话，先听一遍再答题。`,
    action: line > 0 ? `从第 ${line + 1} 句继续听` : action,
    pins: pinsOf(listen),
  };
}

const WEEKDAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
/** Four places a week, filled by the days that were studied. No day is ever shown as missed. */
function weekPasses({ dots, goal }) {
  const days = dots.flatMap(({ done }, i) => (done ? [WEEKDAYS[i]] : []));
  return [...days, ...Array(Math.max(0, goal - days.length)).fill("")];
}

/** After a long day the page names the latest two. The rest opens on the page of results. */
const brief = (names, unit) => (names.length > 2 ? `${names.length} ${unit}，最近是${names.slice(-2).join("、")}` : names.join("、"));

/** What is left today, the finished ones last. The task on the top ticket is not repeated. */
function underTickets(data, focus, did, over) {
  const { listen, reading, vocab } = data;
  const heard = did.episodes.length > 2 ? brief(did.episodes.map(({ title }) => `《${title}》`), "集") : did.episodes.map(({ story, n, title }) => `${story} · 第 ${n} 集 · ${title}`).join("、");
  const read = brief(did.texts.map(({ title }) => `《${title}》`), "篇");
  const upNext = listen ? `${listen.story} · ${listen.title}` : "所有剧集都听完了";
  const text = reading.id ? `《${reading.title}》` : "全部已读，可选篇重读";
  // A finished task says what was done. What comes next is a line of its own.
  const tasks = [
    { id: "vocab", name: "核心词汇", detail: over && !vocab.done ? `新学 ${did.words.fresh} 个，作答 ${did.words.answered} 次` : data.vocabDetail, next: over && !vocab.done ? `加练还剩：${data.vocabDetail}` : "",
      action: over && !vocab.done ? "继续加练" : data.vocabAction, done: (vocab.done || over) && "今天已完成" },
    { id: "listen", name: "剧集听力", detail: data.listened ? heard : upNext, next: data.listened ? (listen ? "下一集：" : "") + upNext : "",
      action: !listen ? "剧集列表" : listen.started ? listen.action : data.listened ? "再听一集" : "开始听", done: data.listened && "今天已完成" },
    { id: "reader", name: "分级阅读", detail: reading.done ? read : text, next: reading.done ? (reading.id ? "下一篇：" : "") + text : "",
      action: !reading.id ? "选文章" : reading.started ? "继续读" : reading.done ? "再读一篇" : "开始读", done: reading.done && (reading.aloud ? "今天已朗读" : "今天已精读") },
  ].filter(({ id, done }) => done || !focus || id !== focus.target);
  const due = data.reviews.slice(0, data.dueCount);
  const total = due.length + data.phrases.length + data.mistakes.length;
  if (total) {
    const [phrase] = data.phrases;
    const { source, label } = due[0] || (phrase && { source: "收藏词", label: phrase.term }) || { source: "阅读错题", label: `《${data.mistakes[0].title}》` };
    tasks.push({ id: "due", name: `今天到期 ${total} 条`, detail: `${source.split(" · ")[0]} · ${label}`, action: "复习" });
  }
  return [...tasks.filter(({ done }) => !done), ...tasks.filter(({ done }) => done)];
}

/** The three parts are done: what the day brought, in the learner's own numbers. */
function dayResult({ words, episodes, texts, corrected }) {
  const list = (names, verb, unit) => names.length && {
    text: `${verb} ${names.length} ${unit}${names.length > 2 ? "，最近是" : "："}${names.slice(-2).join("、")}`,
    all: names.length > 2 ? names.join("、") : "",
  };
  return [
    (words.fresh || words.answered) && [words.fresh && `新学 ${words.fresh} 个单词`, words.answered && `${words.fresh ? "" : "单词"}作答 ${words.answered} 次，答对 ${words.correct} 次`].filter(Boolean).join("，"),
    list(episodes.map(({ title }) => `《${title}》`), "听完", "集"),
    list(texts.map(({ title }) => `《${title}》`), "读完", "篇"),
    corrected && { text: `订正 ${corrected} 道题`, open: true },
  ].filter(Boolean).map((item) => (item.text ? item : { text: item }));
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
    stand(this, 0);
    update.offer();
    // Another account, or none any more: its day is read from the top.
    const { user } = api.session();
    const owner = (user && user.id) || "";
    if (this.shownFor !== undefined && this.shownFor !== owner && wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    this.shownFor = owner;
    this.refresh();
    // Left open over midnight, the page would still show yesterday as done.
    const now = new Date();
    clearTimeout(this.midnight);
    this.midnight = setTimeout(() => this.onShow(), new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime() + 1500);
    if (this.midnight.unref) this.midnight.unref();
  },
  onHide() {
    clearTimeout(this.midnight);
    stand(this, 0);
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
      const correcting = vocab.done && (store.correctingDay === day || isCorrecting(store.id, day));
      const focus = suggestion(dashboard, listen, studying, record, correcting);
      const details = count
        ? [vocab.fresh && `${vocab.fresh} 个新词`, vocab.reviews && (dashboard.words.today > vocab.reviews ? `先复习 ${vocab.reviews} 个，到期共 ${dashboard.words.today} 个` : `${vocab.reviews} 个待复习`)]
        : [n && `新学 ${n} 个`, k && `自评已会 ${k} 个`];
      const held = vocab.reviews ? heldSounds(store.id, day) : 0;
      if (held) details.push(held >= vocab.reviews ? "都是要听的题" : `其中 ${held} 个要听`);
      const draft = core.loadDraftAnswers(
        wx.getStorageSync(core.placementDraftKey(store.id)),
      );
      const view = {
        ...dashboard,
        focus,
        mistakes: dashboard.readingTasks.mistakes,
        phrases: dashboard.phrases.filter(({ due }) => due <= day),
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
        games: plays(record, store.id, day, listen && listen.storyId),
        moment: core.progressMoment(record, day, talkPairs(store.id)),
        listen,
      };
      const did = core.doneToday(record, day);
      // All three done: the day is complete, and nothing is pushed until more is asked for.
      const rested = isRested(day);
      if (this.moreDay !== day || rested) this.moreDay = "";
      if (dashboard.finished === 3) markDone(store.id, day);
      const over = isDone(store.id, day);
      const complete = over && !this.moreDay;
      this.setData({
        ...view,
        loading: false,
        // Said with something still open, "enough" counts all the same.
        over, complete, rested, result: complete || rested ? dayResult(did) : [],
        tomorrow: complete || rested ? core.tomorrowNote(record, day) : "",
        date: `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日 ${WEEKDAYS[(new Date(day + "T12:00:00").getDay() + 6) % 7]}`,
        front: !complete && !rested && (focus || view.highlight) ? frontTicket(focus, starter, listen, dashboard.warmup, over) : null,
        cast: !complete && !rested && focus && focus.target === "listen" && !this.photosFailed ? speakers(listen.storyId, listen.n).slice(0, 3) : [],
        under: underTickets(view, complete ? null : focus, did, over),
        passes: weekPasses(view.week),
      });
      this.record = record;
      this.suggest();
    } catch (error) {
      if (this.request !== request) return;
      this.setData({ loading: false, error: error.message });
    }
  },
  /** Enough for today. Everything stays reachable, only the pushing stops. */
  enough() {
    const day = progress.today();
    rest(day);
    haptic.done();
    this.calm();
    this.setData({ rested: true, tomorrow: core.tomorrowNote(this.record, day) });
    wx.pageScrollTo({ scrollTop: 0, duration: 200 });
  },
  /** All the titles behind "最近是". */
  showGain(event) {
    const { text } = event.currentTarget.dataset;
    haptic.tap();
    this.setData({ gainOpen: this.data.gainOpen === text ? "" : text });
  },
  corrected() {
    wx.navigateTo({ url: "/pages/growth/index?view=corrected&day=" + progress.today() });
  },
  /** Back from extra practice to what the day brought. */
  seeResult() {
    this.moreDay = "";
    wx.pageScrollTo({ scrollTop: 0, duration: 200 });
    return this.refresh();
  },
  goOn() {
    rest();
    haptic.tap();
    this.calm();
    if (this.data.over) {
      this.moreDay = progress.today();
      // The choices are known already. Waiting for the account first would look like nothing happened.
      this.setData({ rested: false, complete: false });
      wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    } else this.setData({ waking: true });
    return this.refresh().then(() => this.setData({ waking: false }));
  },
  /** Everything moves under the finger now. The second half of a double tap must not open what came there. */
  calm() {
    clearTimeout(this.calming);
    this.setData({ still: true });
    this.calming = setTimeout(() => this.setData({ still: false }), 450);
    if (this.calming.unref) this.calming.unref();
  },
  hold() {},
  async oneTap() {
    if (this.data.busy) return;
    this.setData({ busy: true, error: "" });
    try {
      await auth.wechatOneTap();
      await this.refresh(true);
      this.shownFor = (api.session().user || {}).id || "";
      if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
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
    // The answer is explained above the first practice.
    wx.navigateTo({ url: `/pages/starter/index?id=${this.data.starter.id}&level=${level.id}` });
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
  /** Without the portraits the names of the places stand in the rings. */
  noFaces() {
    if (!this.data.noFaces) this.setData({ noFaces: true });
  },
  /** Names and titles say everything, so a portrait that cannot load simply goes away. */
  noPhotos() {
    this.photosFailed = true;
    this.setData({ cast: [] });
  },
  openTask(event) {
    const { id } = event.currentTarget.dataset;
    if (id !== "due") return this[id]();
    const { reviews, dueCount, mistakes, phrases } = this.data;
    if (dueCount) return wx.navigateTo({ url: reviewUrl(reviews[0]) });
    if (phrases.length) return wx.navigateTo({ url: savedUrl(phrases[0]) });
    wx.navigateTo({ url: "/pages/reader/index?id=" + mistakes[0].id + "&retry=1" });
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
    if (focus.title.startsWith("先复习")) askReview();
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
  /** Straight into the dialogue that is on the ticket. */
  playTalk() {
    const { id, on } = this.data.games.talk;
    wx.navigateTo({ url: `/pages/drills/talk?id=${id}${on ? "" : "&fresh=1"}` });
  },
  touchWord(event) {
    haptic.tap();
    this.setData({ "games.line": touch(this.data.games.line, event.currentTarget.dataset.id) });
  },
  playSentence() {
    opened("sentence");
    wx.navigateTo({ url: "/pages/sentence/index?id=" + this.data.games.line.id });
  },
  playPlace(event) {
    wx.navigateTo({ url: "/pages/map/index?place=" + event.currentTarget.dataset.id });
  },
  rush() {
    wx.navigateTo({ url: "/pages/drills/rush" });
  },
  openRoute() {
    wx.navigateTo({ url: "/pages/route/index" });
  },
  /** One suggestion at most. "换一个" only turns to the next question of the same kind. */
  suggest() {
    this.suggestion = core.suggestion(this.record, progress.today(), this.turn || 0);
    const { kind, small, title, action, focus } = this.suggestion || {};
    this.setData({ suggestion: kind ? { kind, small, title, action, place: focus ? focus.place : "", others: focus ? focus.others : 0 } : null });
  },
  takeSuggestion() {
    const { kind, focus } = this.suggestion;
    if (kind === "month") return wx.navigateTo({ url: "/pages/month/index" });
    if (kind === "challenge" || focus.target.type === "challenge") return wx.navigateTo({ url: "/pages/challenge/index" });
    wx.navigateTo({ url: practiceUrl(focus.target.review, this.record.listen) });
  },
  otherSuggestion() {
    this.turn = (this.turn || 0) + 1;
    haptic.tap();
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
  sentence() {
    opened("sentence");
    wx.navigateTo({ url: "/pages/sentence/index" });
  },
  vocab() {
    wx.switchTab({ url: "/pages/vocab/index" });
  },
  listen() {
    const { listen } = this.data;
    if (listen) wx.navigateTo({ url: `/pages/episode/index?id=${listen.id}&main=1` });
    else wx.switchTab({ url: "/pages/listen/index" });
  },
});
