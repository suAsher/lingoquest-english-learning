const progress = require("../../lib/progress");
const content = require("../../lib/content");
const audio = require("../../lib/audio");
const core = require("../../lib/core");
const { sentenceBoard } = require("../vocab/board");
const { cards, feedback } = require("./tasks");
const extraFor = require("./lesson-extras");
const note = require("../../lib/evidence");
const kept = require("../../lib/kept");
const verdict = require("../../lib/verdict");
const haptic = require("../../lib/haptic");
const { report } = require("../../lib/report");
const { nextReview } = require("../../lib/listen-action");

const titles = { dictation: "听写", pattern: "套用句型", speak: "开口说" };

const toTop = () => wx.pageScrollTo && wx.pageScrollTo({ scrollTop: 0, duration: 0 });

Page({
  data: { loading: true, error: "", card: null, done: false, review: false },
  async onLoad({ id, kind, index, practice, variant, seen, fresh }) {
    try {
      this.store = progress.open();
      this.id = id;
      const { storyId, n } = core.parseEpisodeId(id);
      this.storyId = storyId;
      const [story, extras, { progress: saved }] = await Promise.all([
        content.loadStory(storyId), kind !== "dictation" && extraFor("extras/" + storyId),
        progress.load(false, this.store),
      ]);
      if (this.unloaded) return;
      const episode = story.episodes.find((item) => item.n === n);
      this.place = `${story.titleZh}第 ${n} 集`;
      const extra = extras && extras.episodes.find((item) => item.n === n);
      const entry = saved.listen && saved.listen.episodes[id];
      this.reviews = (entry && entry.reviews) || [];
      this.evidence = saved.evidence;
      const review = this.reviews.find((r) => r.index === Number(index) && r.kind === kind) ||
        (practice === "1" && (entry || kind === "pattern") ? { kind, index: Number(index), label: "", variant: Number(variant) || 0 } : undefined);
      if (index !== undefined && !review) throw new Error("这道题已从复习清单移除。");
      if (!review && !core.canFinishEpisode(entry) && !(entry && entry.done)) throw new Error("请先完成本集盲听。");
      // Another situation for a sentence just managed: this is its own first try.
      this.fresh = fresh === "1";
      this.doneBefore = Boolean(review || (entry && entry[kind]));
      this.deck = cards(kind, episode, extra, entry, review);
      this.log = [];
      this.tally = { shown: 0, firstTry: 0, self: 0, answers: 0, keywordHits: 0, keywordTotal: 0, selfOk: 0, fixed: 0 };
      this.unsubscribe = progress.watch(this.store, (patch) => this.setData(patch));
      wx.setNavigationBarTitle({ title: titles[kind] });
      this.setData({ loading: false, kind, title: titles[kind], total: this.deck.length, review: Boolean(review) });
      this.order = review ? [review.index] : this.deck.map((_, i) => i);
      const half = review ? null : this.halfway();
      if (half) this.setData({ half: { at: half.pos + 1, total: half.order ? half.order.length : this.deck.length, ...(half.order ? { again: true } : {}), text: Boolean(half.text) && !this.stale(half) } });
      else {
        this.show(0);
        // The page this was opened from had just shown the sentence.
        if (seen === "1" && kind !== "speak") this.seen = [...new Set([...this.seen, "answer"])];
        if (review) this.unpack(this.single());
      }
    } catch (error) {
      this.setData({ loading: false, error: error.message });
    }
  },
  key() {
    return "lq.drill." + (this.store.id || "guest");
  },
  /**
   * Every set has a place of its own, so that beginning another one loses nothing. Up to 0.55
   * there was one place for all of them.
   */
  places() {
    const saved = wx.getStorageSync(this.key());
    if (!saved || typeof saved !== "object") return {};
    return saved.id ? { [saved.id + "." + saved.kind]: saved } : saved;
  },
  /** One question on its own has a place of its own, next to that of a set. */
  single() {
    const saved = wx.getStorageSync(this.key() + ".one");
    const { index, card } = this.data;
    return saved && saved.id === this.id && saved.kind === this.data.kind && saved.index === index && saved.variant === (card.variant || 0) &&
      core.addDays(saved.day, 14) >= progress.today() ? saved : null;
  },
  /** Where this set was left within the last two weeks. */
  halfway() {
    const saved = this.places()[this.id + "." + this.data.kind];
    const total = saved && Array.isArray(saved.order) ? saved.order.length : saved && saved.total;
    return saved && saved.id === this.id && saved.kind === this.data.kind && saved.total === this.deck.length &&
      (saved.pos > 0 || saved.text) && saved.pos < total && core.addDays(saved.day, 14) >= progress.today() ? saved : null;
  },
  /**
   * The sentence as it is now, after every letter and every check. `checked`: it is on record
   * already, so going on with it is a correction and no first try.
   */
  draft(text, { checked = this.revising, tally = this.tally } = {}) {
    // Tiles are laid again. Only what was written can be left half done.
    if (this.data.board) text = "";
    const more = { checked: Boolean(checked), peeked: Boolean(this.peeked || (checked && this.data.result && this.data.shown)), whole: this.whole };
    if (!this.data.review) return this.bookmark(this.data.pos, text, { ...more, tally });
    const { index, card, kind } = this.data;
    try {
      if (text) wx.setStorageSync(this.key() + ".one", { id: this.id, kind, index, variant: card.variant || 0, text, day: progress.today(), ...more });
      else wx.removeStorageSync(this.key() + ".one");
    } catch (error) {
      // Only leaving now would lose the sentence.
    }
  },
  /** Checked on another day: the question is asked afresh. */
  stale: ({ checked, day }) => Boolean(checked) && day !== progress.today(),
  /** The sentence that was left, with what had been said about it. */
  unpack(saved) {
    if (!saved || !saved.text || this.data.board) return;
    const { text, checked, peeked, whole } = saved;
    if (this.stale(saved)) return;
    this.revising = Boolean(checked);
    this.peeked = Boolean(peeked);
    this.whole = Boolean(whole);
    this.setData({ text, ready: /[A-Za-z]/.test(text), whole: this.whole, said: this.data.card.retell ? this.sentences(text) : 0 });
  },
  /** The place, the counts and the sentence being written. It stays on this phone until it is handed in. */
  bookmark(pos, text = "", more = {}) {
    try {
      const { [this.id + "." + this.data.kind]: _old, ...rest } = this.places();
      // Done again, only some of the questions are left to go through.
      const own = pos || text ? { [this.id + "." + this.data.kind]: { id: this.id, kind: this.data.kind, total: this.deck.length, pos, text, day: progress.today(), tally: this.tally, log: this.log, ...(this.again ? { order: this.order } : {}), ...more } } : {};
      const kept = Object.entries(rest).filter(([, item]) => core.addDays(item.day, 14) >= progress.today()).slice(-11);
      wx.setStorageSync(this.key(), { ...Object.fromEntries(kept), ...own });
    } catch (error) {
      // The set can still be finished in one go.
    }
  },
  resume() {
    const saved = this.halfway() || { pos: 0, tally: this.tally, log: [] };
    const { pos, tally, log, order } = saved;
    if (order) {
      this.again = true;
      this.order = order;
    }
    this.tally = tally;
    this.log = log;
    this.setData({ half: null });
    this.show(pos);
    this.unpack(saved);
  },
  restart() {
    this.bookmark(0);
    this.setData({ half: null });
    this.show(0);
  },
  /** The questions not right in this round, at once. Tomorrow's review stays as it is. */
  redo() {
    this.order = this.log.filter(({ ok }) => !ok).map(({ index }) => index);
    if (!this.order.length) return;
    this.again = true;
    this.log = [];
    this.tally = { shown: 0, firstTry: 0, self: 0, answers: 0, keywordHits: 0, keywordTotal: 0, selfOk: 0, fixed: 0 };
    this.setData({ done: false });
    this.show(0);
  },
  onHide() {
    this.hush();
  },
  hush() {
    audio.stop();
    if (this.data.playing) this.setData({ playing: false });
  },
  onUnload() {
    this.unloaded = true;
    if (this.unsubscribe) this.unsubscribe();
    audio.stop();
  },
  retry() {
    return progress.retry(this.store);
  },
  show(pos) {
    const index = this.order[pos];
    const card = this.deck[index];
    const { kind } = this.data;
    // Met before, in a round that was left or on its own: this round is not the first try of all.
    const met = this.evidence?.items[this.id]?.[core.evidenceSlot(kind, index, card.variant)];
    if (met && met.first) this.retried = true;
    // The reference, or what was off, was on the screen on an earlier visit that ended without an answer.
    this.seen = core.freshAids(met).filter((aid) => aid === "answer" || aid === "hint");
    this.peeked = false;
    this.seed = Date.now() % 100000;
    const board = card.arrange ? sentenceBoard(card.reference, this.seed) : null;
    this.revising = false;
    this.whole = false;
    this.setData({ whole: false, card, index, pos, total: this.order.length, board, text: "", ready: false, result: null, mark: null, judge: kind === "speak", fix: false, unfinished: "", error: "", keep: "", said: 0, back: false });
    toTop();
    if (card.clip) this.play(card.clip);
  },
  play(clip) {
    this.setData({ error: "", playing: true });
    audio.play(`/media/listen/${this.storyId}/${clip}.m4a`, (ok) => {
      if (!this.unloaded) this.setData({ playing: false, ...(ok ? {} : { error: "播放失败，请检查网络后重试。" }) });
    });
  },
  replay() {
    if (this.data.playing) return this.hush();
    this.play(this.data.result ? this.data.card.sample : this.data.card.clip);
  },
  toggleToken(event) {
    if (this.data.result || event.currentTarget.dataset.used) return;
    const id = Number(event.currentTarget.dataset.id);
    const ids = this.data.board.built.map((t) => t.id);
    const built = ids.includes(id) ? ids.filter((token) => token !== id) : [...ids, id];
    const board = sentenceBoard(this.data.card.reference, this.seed, built);
    haptic.tap();
    this.setData({ board, text: board.built.map((t) => t.text).join(" "), ready: !board.bank.length });
  },
  input(event) {
    const text = event.detail.value;
    this.setData({ text, ready: /[A-Za-z]/.test(text), unfinished: "", said: this.data.card.retell ? this.sentences(text) : 0 });
    this.draft(text);
  },
  sentences(text) {
    return core.sentencesIn(text).filter((part) => /\s/.test(part)).length;
  },
  /** On with the same retelling. It is one answer, so it is counted when it is handed in again. */
  extend() {
    const { result, text, card, kind } = this.data;
    if (!result || !text || kind !== "speak") return;
    this.hush();
    this.tally.answers -= 1;
    this.tally.keywordTotal -= card.keywords.length;
    this.tally.keywordHits -= result.hit ? result.hit.length : 0;
    this.setData({ result: null, mark: null, fix: false, keep: "", said: this.sentences(text), ready: true });
    toTop();
  },
  submit() {
    if (!this.data.ready || this.data.result) return;
    this.check(this.data.text.trim());
    this.mark();
  },
  reveal() {
    if (!this.data.result && !(this.data.board && this.data.ready)) {
      this.check("");
      this.mark();
    }
  },
  /** The mark beside an answer the app can judge. */
  mark() {
    const { result, text, kind } = this.data;
    if (!result) return;
    haptic.done();
    if (result.self || kind === "speak") return;
    const entry = this.evidence?.items[this.id]?.[this.slot()];
    this.settle({ mark: !text ? { text: "先看了参考" } : result.ok && result.off ? { text: "空格答对，整句有差异" } : verdict(entry, result.ok, "看过参考后答对") });
  },
  /** Right and on record: leaving now goes on with the next question. */
  settle(patch) {
    this.setData(patch);
    const { pos, total, result, review } = this.data;
    if (!review && result.ok && !result.off && pos + 1 < total)
      this.bookmark(pos + 1, "", { log: [...this.log, this.row(true)] });
  },
  /** What the summary says about the question on the screen. */
  row(ok) {
    const { index, card, mark, kind, back } = this.data;
    const near = Boolean(back && this.near());
    const text = !ok ? "明天再练" : kind === "speak" ? "自评能说清楚" : this.revising ? "改过后，自己判断会了" : "自己判断会了";
    return { index, ok, label: card.label, ...(mark || { text }), ...(ok && back ? { text: near ? "答对了，离上次不到 6 小时，明天再写一次" : (mark ? mark.text : "改过后答对") + "，明天再独立写一次" } : {}) };
  },
  /** Why a right answer comes back tomorrow. The result, the summary and the record say the same. */
  why() {
    if (this.data.result?.off) return "空格写对了，整句还有差异，所以明天再独立写一次。";
    return this.near()
      ? "没看答案就写对了。离上次练习不到 6 小时，间隔太短还看不出有没有记住，所以明天再写一次。"
      : "写对了。刚看过参考或提示，所以明天再独立写一次。";
  },
  /** Right without any help, but the last time was only hours ago. */
  near() {
    const last = this.evidence?.items[this.id]?.[this.slot()]?.last;
    return Boolean(last && last.near && last.ok && !last.aids);
  },
  slot() {
    const { kind, index, card } = this.data;
    return core.evidenceSlot(kind, index, card.variant);
  },
  check(text) {
    const { card, kind } = this.data;
    const before = { ...this.tally };
    const result = feedback(card, text, this.whole);
    if (result.incomplete) return this.setData({ unfinished: result.message });
    this.hush();
    this.entry = kind === "pattern" && !card.arrange && text
      ? { title: "句型 · " + card.title, prompt: card.prompt, answer: text, sample: card.reference } : null;
    this.setData({ result, text, keep: kept.offer(this.entry), unfinished: "", judge: kind === "speak" || Boolean(result.self), fix: Boolean(result.fix), shown: !result.fix });
    // Compared but not judged yet: leaving now must not hide what was on the screen.
    if (text && result.self) this.peek(result.fix ? "hint" : "answer");
    this.compare(text, result);
    // Judged by the app it is on record. Otherwise the same sentence is still to be handed in.
    if (text) this.draft(text, result.self || kind === "speak" ? { tally: this.revising ? this.tally : before } : { checked: true });
  },
  /** What the comparison means for the record. */
  compare(text, result) {
    const { card, kind } = this.data;
    // The first try is on record already. A corrected sentence is noted next to it.
    if (this.revising) {
      if (result.self || kind === "speak") return;
      this.tally.fixed += Number(result.ok);
      this.answered(result.ok, { aids: [text && !this.peeked ? "hint" : "answer"], loose: result.off });
      return this.plan();
    }
    if (!text) this.answered(false, { aids: ["answer"] });
    if (result.self) return;
    if (kind === "speak") {
      this.tally.answers += Number(Boolean(text));
      this.tally.keywordTotal += card.keywords.length;
      this.tally.keywordHits += result.hit ? result.hit.length : 0;
    } else {
      this.tally.firstTry += Number(result.ok);
      if (!text) this.tally.shown += 1;
      if (text) this.answered(result.ok, { loose: result.off });
      if (text && result.cause) this.mistake(result.cause);
      this.plan();
    }
  },
  /** What was not managed alone comes back tomorrow, whichever way the answer was reached. */
  plan() {
    const back = core.comesBack(this.evidence?.items[this.id]?.[this.slot()]);
    this.recordResult(!back);
    this.setData({ back, again: back ? this.why() : "" });
  },
  peek(aid) {
    this.evidence = note(this.store, this.evidence, [{ type: "aid", id: this.id, slot: this.slot(), aid }]);
  },
  /** Back to the same sentence, with the learner's words still in the box. */
  revise() {
    const { result } = this.data;
    if (!result || !(this.data.fix || result.self || result.off)) return;
    // Changed after reading the reference is not the same as changed after a hint.
    if (this.data.shown) this.peeked = true;
    if (!this.revising && (result.self || this.data.kind === "speak")) {
      // Going back to a sentence is no verdict on it. The app had named something, or it had not.
      this.answered(null, { self: false, changed: this.data.fix ? "told" : "edit" });
      this.recordResult(false);
    }
    this.revising = true;
    // The gaps are right already. What is left to do is the sentence.
    if (this.data.kind === "dictation" && result.off) this.whole = true;
    this.setData({ result: null, mark: null, fix: false, judge: false, keep: "", whole: this.whole });
    this.draft(this.data.text);
  },
  showReference() {
    this.setData({ shown: true });
    if (this.data.result.self) this.peek("answer");
    this.draft(this.data.text, this.data.result.self ? {} : { checked: true });
  },
  async keepAnswer() {
    const { entry } = this;
    try {
      const keep = await kept.keep(entry);
      if (this.entry === entry && this.data.result) this.setData({ keep, error: "" });
    } catch (error) {
      if (this.entry === entry) this.setData({ error: error.message });
    }
  },
  /** `ok` is null where only the learner can judge. Their verdict is kept as such. */
  answered(ok, more = {}) {
    const aids = [...new Set([...this.seen, ...(more.aids || [])])];
    this.seen = [];
    this.evidence = note(this.store, this.evidence, [{ type: "answer", id: this.id, slot: this.slot(), ok, again: this.doneBefore && !this.fresh, own: true, ...more, aids }]);
  },
  /** Two different questions with the same clear mistake lead to a suggestion on Today. */
  mistake(cause) {
    const key = this.id + ":" + this.slot();
    progress.record(this.store, [{ t: "focus", event: { type: "mistake", key, cause } }]);
  },
  recordResult(ok) {
    const { kind, card, index } = this.data;
    if (ok && !this.reviews.some((r) => r.kind === kind && r.index === index)) return;
    const day = progress.today();
    this.save(ok ? { type: "reviewed", kind, index, day } : {
      type: "review", kind, index, day, label: card.label.slice(0, 180), due: core.addDays(day, 1),
      ...(card.line === undefined ? {} : { line: card.line }),
    });
  },
  save(event) {
    progress.record(this.store, [{ t: "listen", event: { id: this.id, ...event } }]);
    return this.retry();
  },
  next(event) {
    const { kind, index, pos, result, total, text, review } = this.data;
    if (!result || this.data.done) return;
    this.hush();
    let ok = result.ok;
    const tally = this.tally;
    if (kind === "speak") {
      ok = Boolean(text) && event.currentTarget.dataset.ok === "1";
      tally.selfOk += Number(ok);
      if (text) this.answered(null, { self: ok });
      this.recordResult(ok);
    } else if (result.self) {
      ok = event.currentTarget.dataset.ok === "1";
      this.answered(null, { self: ok, ...(this.revising ? { aids: [this.peeked ? "answer" : "hint"] } : {}) });
      if (this.revising) tally.fixed += Number(ok);
      else {
        tally.self += Number(ok);
        this.recordResult(ok);
      }
    }
    const near = this.near();
    this.log.push(this.row(Boolean(ok)));
    if (review) this.draft("");
    if (!review && pos + 1 < total) {
      this.bookmark(pos + 1);
      return this.show(pos + 1);
    }
    // The first result never changes. It is said next to this round, with the same count as everywhere.
    const overall = !review && kind !== "speak" ? core.drillResult(this.evidence, this.id, kind, this.deck.length) : null;
    const later = this.again || this.doneBefore || this.retried;
    if (!review) this.bookmark(0);
    if (!review && !this.again) {
      const { firstTry, self } = overall ? { firstTry: overall.first, self: overall.self } : tally;
      if (kind === "dictation") this.save({ type: kind, total, firstTry, shown: tally.shown });
      if (kind === "pattern") this.save({ type: kind, items: total, firstTry, self });
      if (kind === "speak") this.save({
        type: kind, answers: tally.answers, selfOk: tally.selfOk, keywordHits: tally.keywordHits, keywordTotal: tally.keywordTotal,
      });
    }
    const right = this.log.filter((item) => item.ok).length;
    const summary = review ? (ok ? (this.data.back ? this.data.again || "写对了，明天再独立写一次。" : review.due > progress.today() ? "这道题练过了。到期那天还会再来，看看有没有真的记住。" : "这道题练过了。") : "明天再练这道题。")
      : kind === "speak" ? `回答了 ${tally.answers} 题，自评能说出来 ${tally.selfOk} 题。`
      : later ? `这次做完 ${total} 题，${right} 题通过` : `第一次答对 ${overall ? overall.first : tally.firstTry} / ${total}`;
    // One account of every question, in the same words as in the growth list.
    const missed = this.log.length - right;
    this.setData({
      done: true, card: null, summary, log: this.log, missed: review ? 0 : missed,
      history: overall ? `一共 ${overall.total} 题：${core.drillText(overall)}。` : "",
    });
    if (review) this.offerNext({ id: this.id, kind, index, label: "" });
    if (review && ok && !this.data.back) this.setData({ other: this.otherScene() });
    toTop();
  },
  /**
   * The same pattern for something else, while there is a situation not tried yet: knowing one
   * sentence by heart is not yet using what it is built on.
   */
  otherScene() {
    const { kind, index, card } = this.data.review ? { kind: this.data.kind, index: this.data.index, card: this.deck[this.data.index] } : {};
    if (kind !== "pattern" || index % 3 === 0) return "";
    const at = index - (index % 3) + 2;
    const slots = this.evidence?.items[this.id] || {};
    const variant = [0, 1].find((v) => !(index === at && v === (card.variant || 0)) && !slots[core.evidenceSlot("pattern", at, v)]?.first);
    return variant === undefined ? "" : `/pages/drills/index?id=${this.id}&kind=pattern&index=${at}&practice=1&fresh=1&variant=${variant}`;
  },
  tryOther() {
    wx.redirectTo({ url: this.data.other });
  },
  /** One way in for everything that is due today. */
  async offerNext(done) {
    try {
      const { progress: record } = await progress.load(false, this.store);
      if (!this.unloaded) this.setData({ more: nextReview(record.listen, progress.today(), done) });
    } catch (error) {
      // The list on Today still has them.
    }
  },
  nextReview() {
    wx.redirectTo({ url: this.data.more.url });
  },
  report() {
    const { title, index, card } = this.data;
    report(`${title} · ${this.place}第 ${index + 1} 题 · ${card.title}`);
  },
  back() {
    wx.navigateBack();
  },
});
