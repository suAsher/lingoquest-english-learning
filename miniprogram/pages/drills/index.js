const progress = require("../../lib/progress");
const content = require("../../lib/content");
const audio = require("../../lib/audio");
const core = require("../../lib/core");
const { sentenceBoard } = require("../vocab/board");
const { cards, feedback } = require("./tasks");
const extraFor = require("./lesson-extras");
const note = require("../../lib/evidence");
const kept = require("../../lib/kept");
const verdict = require("../reader/verdict");
const haptic = require("../../lib/haptic");
const { report } = require("../../lib/report");

const titles = { dictation: "听写", pattern: "套用句型", speak: "开口说" };

const toTop = () => wx.pageScrollTo && wx.pageScrollTo({ scrollTop: 0, duration: 0 });

Page({
  data: { loading: true, error: "", card: null, done: false, review: false },
  async onLoad({ id, kind, index, practice, variant }) {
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
      this.doneBefore = Boolean(review || (entry && entry[kind]));
      this.deck = cards(kind, episode, extra, entry, review);
      this.log = [];
      this.tally = { shown: 0, firstTry: 0, self: 0, answers: 0, keywordHits: 0, keywordTotal: 0, selfOk: 0, fixed: 0 };
      this.unsubscribe = progress.watch(this.store, (patch) => this.setData(patch));
      wx.setNavigationBarTitle({ title: titles[kind] });
      this.setData({ loading: false, kind, title: titles[kind], total: this.deck.length, review: Boolean(review) });
      this.show(review ? review.index : 0);
    } catch (error) {
      this.setData({ loading: false, error: error.message });
    }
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
  show(index) {
    const card = this.deck[index];
    const { kind } = this.data;
    this.seed = Date.now() % 100000;
    const board = card.arrange ? sentenceBoard(card.reference, this.seed) : null;
    this.revising = false;
    this.setData({ card, index, board, text: "", ready: false, result: null, mark: null, judge: kind === "speak", fix: false, unfinished: "", error: "", keep: "" });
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
    this.setData({ text, ready: /[A-Za-z]/.test(text), unfinished: "" });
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
    this.setData({ mark: text ? verdict(entry, result.ok, "看过参考后答对") : { text: "先看了参考" } });
  },
  slot() {
    const { kind, index, card } = this.data;
    return core.evidenceSlot(kind, index, card.variant);
  },
  check(text) {
    const { card, kind } = this.data;
    const result = feedback(card, text);
    if (result.incomplete) return this.setData({ unfinished: result.message });
    this.hush();
    this.entry = kind === "pattern" && !card.arrange && text
      ? { title: "句型 · " + card.title, prompt: card.prompt, answer: text, sample: card.reference } : null;
    this.setData({ result, text, keep: kept.offer(this.entry), unfinished: "", judge: kind === "speak" || Boolean(result.self), fix: Boolean(result.fix), shown: !result.fix });
    // The first try is on record already. A corrected sentence is noted next to it.
    if (this.revising) {
      if (result.self) return;
      this.tally.fixed += Number(result.ok);
      return this.answered(result.ok, text ? {} : { aids: ["answer"] });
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
      if (text) this.answered(result.ok);
      if (text && result.cause) this.mistake(result.cause);
      this.recordResult(result.ok);
    }
  },
  /** Back to the same sentence, with the learner's words still in the box. */
  revise() {
    const { result } = this.data;
    if (!result || !this.data.fix) return;
    if (!this.revising && result.self) {
      this.answered(null, { self: false });
      this.recordResult(false);
    }
    this.revising = true;
    this.setData({ result: null, mark: null, fix: false, judge: false, keep: "" });
  },
  showReference() {
    this.setData({ shown: true });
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
    this.evidence = note(this.store, this.evidence, [{ type: "answer", id: this.id, slot: this.slot(), ok, again: this.doneBefore, ...more }]);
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
    const { kind, index, result, total, text, review, card, mark } = this.data;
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
      this.answered(null, { self: ok });
      if (this.revising) tally.fixed += Number(ok);
      else {
        tally.self += Number(ok);
        this.recordResult(ok);
      }
    }
    this.log.push({ label: card.label, ...(mark || { text: !ok ? "明天再练" : kind === "speak" ? "自评能说清楚" : "你判断意思对" }) });
    if (!review && index + 1 < total) return this.show(index + 1);
    if (!review) {
      if (kind === "dictation") this.save({ type: kind, total, firstTry: tally.firstTry, shown: tally.shown });
      if (kind === "pattern") this.save({ type: kind, items: total, firstTry: tally.firstTry, self: tally.self });
      if (kind === "speak") this.save({
        type: kind, answers: tally.answers, selfOk: tally.selfOk, keywordHits: tally.keywordHits, keywordTotal: tally.keywordTotal,
      });
    }
    const summary = review ? (ok ? (this.revising ? "改对了，明天再独立写一次。" : "这道题练过了。") : "明天再练这道题。")
      : kind === "speak" ? `回答了 ${tally.answers} 题，自评能说出来 ${tally.selfOk} 题。`
      : `第一次就做对 ${tally.firstTry} / ${total}` +
        (tally.self ? `，另有 ${tally.self} 题你判断意思对` : "") +
        (tally.fixed ? `，修改后做对 ${tally.fixed} 题` : "") +
        (tally.firstTry + tally.self < total ? "。没有一次做对的题明天再练。" : "。");
    this.setData({ done: true, card: null, summary, log: this.log });
    toTop();
  },
  report() {
    const { title, index, card } = this.data;
    report(`${title} · ${this.place}第 ${index + 1} 题 · ${card.title}`);
  },
  back() {
    wx.navigateBack();
  },
});
