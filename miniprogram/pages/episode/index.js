const { draftKey, listenCard, nextReview, pausedCard, readDraft, reviewUrl } = require("../../lib/listen-action");
const progress = require("../../lib/progress");
const content = require("../../lib/content");
const audio = require("../../lib/audio");
const note = require("../../lib/evidence");
const core = require("../../lib/core");
const { report } = require("../../lib/report");
const { speakers } = require("../../lib/cast");
const haptic = require("../../lib/haptic");
const room = require("../../lib/room");

const confirmation = { skip: "已跳过本集", reviewed: "复习完成", review: "明天再练" };
const wordsIn = (line) => line.split(/([A-Za-z0-9\u00C0-\u024F]+(?:['’][A-Za-z0-9\u00C0-\u024F]+)*)/).map((text, i) => ({
  text, i, word: i % 2 === 1, at: (i - 1) / 2,
}));

/** Which mark one answer earns. The words say the same without the picture. */
function markOf({ ok, again, aids = [] }) {
  const early = aids.includes("early");
  if (!ok) return { seal: "miss", word: early ? "没答对" : "没听准" };
  if (aids.some((aid) => aid !== "early")) return { seal: "help", word: "看过原文后答对" };
  if (again && !early) return { seal: "redo", word: "这次答对" };
  return early ? { seal: "", word: "没听到就选对" } : { seal: "own", word: "自己听懂" };
}
/** "自己听懂 1 题，没听准 1 题" */
const headline = (questions) => [...new Set(questions.map(({ mark }) => mark.word))]
  .map((word) => `${word} ${questions.filter(({ mark }) => mark.word === word).length} 题`).join("，");

Page({
  data: {
    q: 0, ask: false, slow: false, photos: true, cast: [], holding: false,
    loading: true, error: "", step: "blind", episode: null, lines: [], questions: [],
    interrupted: false, plays: 0, playing: -1, resumeFrom: -1, submitted: false, answered: 0, correct: 0, early: 0, guessed: 0, discuss: false, showZh: false,
    storyTitle: "", review: null, favorite: false, completed: false, report: null, action: "",
  },
  async onLoad(query) {
    room.watch(this);
    this.id = query.id;
    // Opened to go on with this series, not on the way through something else.
    this.main = query.main === "1" && !query.review;
    try {
      this.store = progress.open();
      const { storyId, n } = core.parseEpisodeId(this.id);
      this.storyId = storyId;
      this.n = n;
      const [story, { progress: saved }] = await Promise.all([content.loadStory(storyId), progress.load(false, this.store)]);
      if (this.unloaded) return;
      const episode = story.episodes.find((item) => item.n === n);
      this.glossary = episode.glossary;
      this.vocab = saved.vocab || core.createVocabState();
      const scene = n === 1 && core.scenes.some((item) => item.id === storyId)
        ? core.starterLesson(undefined, progress.today(), storyId) : null;
      const entry = saved.listen && saved.listen.episodes[this.id];
      const label = query.label && decodeURIComponent(query.label);
      const same = core.episodeReviews(this.id, entry).filter((item) => item.kind === query.review && item.index === Number(query.index));
      let review = query.review && (same.find((item) => item.label === label && Boolean(item.plain) === (query.plain === "1")) || same[0]);
      // From the growth page any answered question can be tried again.
      const practice = !review && query.practice === "1" && query.review !== "word" && (entry || query.review === "pattern");
      if (practice) review = { kind: query.review, index: Number(query.index), label: "" };
      if (query.review && !review) throw new Error("这道题已从复习清单移除。");
      if (review && ["dictation", "pattern", "speak"].includes(review.kind)) {
        return wx.redirectTo({ url: `/pages/drills/index?id=${this.id}&kind=${review.kind}&index=${review.index}` +
          (practice ? `&practice=1&variant=${query.variant || 0}` : "") });
      }
      this.course = core.courseOf(saved.listen);
      this.evidence = saved.evidence;
      this.heardBefore = Boolean(entry && entry.blind);
      const find = await content.wordFinder().catch(() => null);
      if (this.unloaded) return;
      // Words saved one by one from a phrase become that phrase the next time the episode opens.
      const merges = find ? core.phraseMerges(this.id, episode, core.episodeReviews(this.id, entry), find, this.vocab) : [];
      const merged = review && merges.find((item) => item.from === review.index && item.label === review.label);
      if (merges.length) {
        progress.record(this.store, [{ t: "phrases", id: this.id, merges }]);
        this.vocab = core.applyPhraseMerges({ vocab: this.vocab, listen: saved.listen }, this.id, merges).vocab;
      }
      if (merged) review = { ...review, index: merged.to, label: merged.term };
      const wordLine = (review && review.kind === "word" && episode.lines[review.line]) || null;
      // "hold up" is reviewed as that phrase, also when only "hold" was saved before.
      const phrase = wordLine && find &&
        core.savedMeaning(wordLine.en, core.lineMeanings(this.id, wordLine.en, this.glossary), review, find);
      this.phrase = phrase;
      const names = Object.fromEntries(story.characters.map((c) => [c.id, c.name]));
      const completed = Boolean(entry && entry.done);
      const resume = completed || core.canFinishEpisode(entry);
      // An unfinished first listen is a local draft: same choices, order and sentence.
      this.draftKey = draftKey(this.store.id, this.id);
      const draft = !review && !resume ? readDraft(this.draftKey) : null;
      const seed = (draft && draft.seed) || 1 + (Date.now() % 9973);
      this.seed = seed;
      // Questions answered before any sound played. A lucky guess is not listening.
      this.early = new Set(draft ? draft.early : []);
      this.read = Boolean(draft && draft.read);
      const questions = episode.questions.map((question, qi) => ({
        prompt: question.promptZh,
        why: question.whyZh,
        answer: question.answer,
        picked: -1,
        line: core.questionLine(episode, question),
        options: core.shuffled(question.options.map((text, index) => ({ index, text, state: "" })), seed + qi * 31),
      }));
      if (draft) questions.forEach((question, i) => {
        if (question.options.some((item) => item.index === draft.picks[i])) question.picked = draft.picks[i];
      });
      const resumeFrom = draft && draft.line < episode.lines.length ? draft.line : -1;
      wx.setNavigationBarTitle({ title: `第 ${n} 集 · ${episode.titleZh}` });
      this.setData({
        loading: false, cast: speakers(storyId, n), storyTitle: story.titleZh, bundled: this.id === "work-1", completed, favorite: Boolean(entry && entry.favorite),
        episode: { titleZh: episode.titleZh, titleEn: episode.titleEn, scene: episode.sceneZh, level: episode.level },
        lines: episode.lines.map((line, index) => ({ index, who: names[line.who] || line.who, en: line.en, zh: line.zh, parts: wordsIn(line.en) })),
        discuss: !review && Boolean(core.discussionFor(this.id)),
        scene, wordLine,
        // Everything after the transcript is optional: name, what it is, handler, kind of drill.
        more: [
          { name: "听写", note: "3 句，听着补上空的词", tap: "drills", kind: "dictation" },
          { name: "套用句型", note: "9 题，用本集的说法造句", tap: "drills", kind: "pattern" },
          { name: "开口说", note: "问答和复述", tap: "drills", kind: "speak" },
          ...(core.discussionFor(this.id) ? [{ name: "追问", note: "说出你的理由", tap: "discuss" }] : []),
          ...(scene ? [
            { name: "接着读", note: scene.readerTitle, tap: "reader" },
            { name: "写一段自己的讲稿", note: scene.model, tap: "scripts" },
          ] : []),
        ],
        questions: review ? (review.kind === "blind" ? [questions[review.index]] : []) : questions,
        answered: questions.filter((question) => question.picked >= 0).length,
        review: review || null, reviewTitle: phrase ? phrase.term : review ? review.label : "",
        step: !review && resume ? "study" : "blind",
        action: "",
        resumeFrom, plays: draft ? draft.plays : 0,
        rate: audio.rate().label,
      });
      this.unsubscribe = progress.watch(this.store, (patch) => {
        this.setData(patch);
        // The phone was full. Freeing space and trying again completes the action.
        if (this.data.action && this.full && !this.store.dirty) this.completed();
      });
      if (!review) this.save({ type: "open" });
    } catch (error) {
      this.setData({ loading: false, error: error.message });
    }
  },
  save(...events) {
    progress.record(this.store, events.map((event) => ({ t: "listen", event: { id: this.id, ...event } })));
    return this.retry();
  },
  /** The first try at each question is kept with the help that was on screen before it. */
  note(events) {
    this.evidence = note(this.store, this.evidence, events);
  },
  noteAid(aid, questions = [0, 1]) {
    this.note(core.newAids(this.evidence, this.id, questions.map((i) => core.evidenceSlot("blind", i)), aid));
  },
  retry() {
    return progress.retry(this.store);
  },
  discuss() {
    wx.navigateTo({ url: "/pages/drills/discuss?id=" + this.id });
  },
  reader() {
    wx.navigateTo({ url: "/pages/reader/index?id=" + this.data.scene.reader });
  },
  scripts() {
    wx.navigateTo({ url: "/pages/scripts/index?scene=" + this.storyId });
  },
  /** Enough for today: back to the first page, without another suggestion. */
  rest() {
    wx.switchTab({ url: "/pages/today/index" });
  },
  noPhotos() {
    this.setData({ photos: false });
  },
  report(event) {
    const { review, storyTitle, episode } = this.data;
    const index = review ? review.index : Number(event.currentTarget.dataset.index);
    report(`听力 · ${storyTitle}第 ${this.n} 集《${episode.titleZh}》第 ${index + 1} 题`);
  },
  /** Takes effect from the next sentence. */
  changeRate() {
    this.setData({ rate: audio.nextRate().label });
    if (this.data.playing >= 0) wx.showToast({ title: "下一句开始生效", icon: "none" });
  },
  studyAgain() {
    this.setData({ step: "study" });
  },
  onShow() {
    if (this.data.step === "summary") this.refreshReport();
  },
  async refreshReport() {
    try {
      const { progress: saved } = await progress.load(false, this.store);
      if (this.unloaded || this.data.step !== "summary") return;
      this.record = saved;
      const entry = saved.listen && saved.listen.episodes[this.id];
      if (!entry || !entry.done) return;
      const { blind, dictation, pattern, speak } = entry;
      const reviews = core.episodeReviews(this.id, entry);
      const stats = [];
      if (blind) stats.push(`首次答对 ${blind.correct}/${blind.answered}` + this.howFirst(saved.evidence));
      // One source for every page: the single questions. Older rounds have only their totals.
      const drill = (kind, name, total) => {
        const result = core.drillResult(saved.evidence, this.id, kind, total);
        if (result) stats.push(`${name}：${core.drillText(result)}`);
        return Boolean(result);
      };
      if (dictation && !drill("dictation", "听写", dictation.total)) stats.push(`听写：做对 ${dictation.firstTry}/${dictation.total}`);
      if (pattern && !drill("pattern", "句型", pattern.items)) stats.push(`句型：做对 ${pattern.firstTry}/${pattern.items}` + (pattern.self ? `，自己判断会了 ${pattern.self} 题` : ""));
      if (speak) stats.push(`自评能独立说出 ${speak.selfOk} 题`);
      const next = reviews.slice().sort((a, b) => a.due.localeCompare(b.due))[0];
      const today = progress.today();
      const when = !next ? "" : next.due <= today ? "今天" : next.due === core.addDays(today, 1) ? "明天" : next.due;
      // Follow this course first. Something left half-heard elsewhere stays one tap away.
      const { id: owner } = this.store;
      const following = core.nextInStory(saved.listen, this.id);
      const own = following && listenCard(owner, saved.listen, following);
      const main = listenCard(owner, saved.listen);
      // After a detour the followed series comes first, and this one second.
      const detour = Boolean(main && core.courseOf(saved.listen) !== this.storyId);
      const more = detour ? main : own || main;
      const other = detour ? own : more ? pausedCard(owner, saved.listen, [this.id, more.id]) : null;
      const marks = this.marks(saved.evidence);
      // The sentence to take away is one understood alone, if there is one.
      const quote = marks.find(({ seal }) => seal === "own") || marks[0];
      this.setData({ report: { marks, quote, stats, count: reviews.length, next: next || null, when, more, other } });
      if (more && !more.started) await this.tease(more.id);
    } catch (error) {
      if (!this.unloaded) this.setData({ error: error.message });
    }
  },
  /** The first result of both questions, and whether one was put right later. */
  marks(evidence) {
    const slots = (evidence && evidence.items[this.id]) || {};
    return this.data.questions.flatMap(({ prompt, line }, i) => {
      const { first, last } = slots["b" + i] || {};
      if (!first) return [];
      const mark = markOf(first);
      const later = !first.ok && Boolean(last && last.ok);
      // Put right in the end: that is what the mark shows. The first result is still said.
      return [{ ...mark, ...(later ? { seal: "redo", word: `后来答对（第一次${mark.word}）` } : {}), prompt, later, en: line >= 0 ? this.data.lines[line].en : "" }];
    });
  },
  /** Only said when help was involved, so that 2/2 is not taken for two answers by ear. */
  howFirst(evidence) {
    const slots = (evidence && evidence.items[this.id]) || {};
    const entries = [slots.b0, slots.b1];
    return entries.some((entry) => entry && entry.first && entry.first.aids) ? `（${core.firstTryText(entries).replace(/^[^，]*，/, "")}）` : "";
  },
  /** The first words of the next episode, so there is something to come back for. */
  async tease(id) {
    const { storyId, n } = core.parseEpisodeId(id);
    const story = await content.loadStory(storyId);
    const line = story.episodes.find((item) => item.n === n).lines[0];
    const who = story.characters.find((item) => item.id === line.who);
    if (this.unloaded || !this.data.report || this.data.step !== "summary") return;
    this.setData({ report: { ...this.data.report, teaser: { who: who ? who.name : line.who, en: line.en, zh: line.zh } } });
  },
  nextEpisode(event) {
    const more = event?.currentTarget.dataset.other ? this.data.report?.other : this.data.report?.more;
    if (!more || more.id === this.id || this.data.step !== "summary") return;
    // A bundled detour can be stacked directly above the interrupted page.
    const stack = typeof getCurrentPages === "function" ? getCurrentPages() : [];
    const previous = stack[stack.length - 2];
    if (previous?.route === "pages/episode/index" && previous.options?.id === more.id && !previous.options.review)
      return wx.navigateBack();
    const main = more.storyId === core.courseOf(this.record.listen);
    wx.redirectTo({ url: `/pages/episode/index?id=${more.id}${main ? "&main=1" : ""}` });
  },
  nextReview() {
    wx.redirectTo({ url: this.data.nextUp.url });
  },
  back() {
    wx.navigateBack();
  },
  replayNext() {
    const next = this.data.report && this.data.report.next;
    if (next) wx.navigateTo({ url: reviewUrl({ ...next, id: this.id }) });
  },
  onHide() {
    this.stop();
  },
  onUnload() {
    this.unloaded = true;
    if (this.unsubscribe) this.unsubscribe();
    clearTimeout(this.timer);
    clearTimeout(this.turning);
    this.stop();
  },
  /** A stalled download can leave the native player without an end or error event. */
  watchLine(line) {
    clearTimeout(this.lineTimeout);
    clearTimeout(this.slowTimeout);
    if (this.data.slow && !this.unloaded) this.setData({ slow: false });
    if (!line) return;
    this.slowTimeout = setTimeout(() => this.setData({ slow: true }), 4000 + line.en.length * 110);
    this.lineTimeout = setTimeout(() => {
      this.stop();
      this.playbackFailed();
    }, 30000);
  },
  stop() {
    this.watchLine();
    if (this.cancel) this.cancel();
    else audio.stop();
    this.cancel = null;
    if (!this.unloaded) this.setData({ playing: -1 });
  },
  restart() {
    this.setData({ resumeFrom: -1 });
    this.playAll();
  },
  /** Reading first changes what a right answer can be called, so that is said before. */
  toggleAsk() {
    this.setData({ ask: !this.data.ask });
  },
  /** The sentence again: in the middle of the dialogue it goes on from there. */
  repeat() {
    const { resumeFrom, playing } = this.data;
    if (resumeFrom < 0) return;
    if (playing < 0 || !this.cancel) return this.playLine({ currentTarget: { dataset: { index: resumeFrom } } });
    this.stop();
    this.playAll();
  },
  turn(event) {
    clearTimeout(this.turning);
    haptic.tap();
    this.setData({ q: Number(event.currentTarget.dataset.q) });
  },
  readInstead() {
    if (this.data.step !== "blind" || this.data.review || this.data.submitted) return;
    this.stop();
    // An answer already chosen stays the learner's own, as long as it is not changed afterwards.
    this.read = true;
    this.noteAid("text", this.data.questions.flatMap((question, i) => (question.picked < 0 ? [i] : [])));
    this.saveDraft();
    this.setData({ step: "text", ask: false, showZh: false, error: "" });
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  questionsOnly() {
    if (this.data.step !== "text") return;
    this.setData({ step: "blind", showZh: false });
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  offlineEpisode() {
    if (this.data.interrupted && !this.data.bundled)
      wx.navigateTo({ url: "/pages/episode/index?id=work-1" });
  },
  playbackFailed() {
    if (this.unloaded) return;
    this.setData({
      playing: -1,
      interrupted: this.data.step === "blind" && !this.data.submitted && !this.data.review,
      error: "播放中断，请检查网络后重试。",
    });
  },
  /** Listening to an episode chosen in the list makes its series the one that is followed. */
  follow() {
    if (!this.main || this.course === this.storyId) return;
    if (this.course) wx.showToast({ title: `主线换成《${this.data.storyTitle}》`, icon: "none" });
    this.course = this.storyId;
    this.save({ type: "open", course: true });
  },
  playAll() {
    if (this.data.step === "text") return;
    if (this.cancel || this.data.playing >= 0) return this.stop();
    this.follow();
    const { review, questions, lines } = this.data;
    const line = review && (review.kind === "blind" ? questions[0].line : review.line);
    // Only full playback advances this cursor, and it is saved for the next visit.
    // Repeat the interrupted sentence in full. A single-line replay never advances it.
    const selected = review && lines[line] ? [lines[line]] : lines.slice(Math.max(0, this.data.resumeFrom));
    this.setData({ error: "", interrupted: false });
    let finished = false;
    const cancel = audio.playAll(
      selected.map((item) => core.lineAudioUrl(this.storyId, this.n, item.index)),
      (index) => {
        const playing = selected[index].index;
        this.setData({ playing, resumeFrom: review ? -1 : playing });
        this.saveDraft();
        this.watchLine(selected[index]);
      },
      (ok) => {
        finished = true;
        this.cancel = null;
        this.watchLine();
        if (!ok) return this.playbackFailed();
        if (this.unloaded) return;
        this.setData({ playing: -1, resumeFrom: -1, plays: this.data.plays + 1 });
        this.saveDraft();
      },
    );
    if (!finished) this.cancel = cancel;
  },
  playLine(event, done) {
    const index = Number(event.currentTarget.dataset.index);
    if (!this.data.lines[index]) return this.playAll();
    this.stop();
    this.setData({ playing: index, error: "" });
    audio.play(core.lineAudioUrl(this.storyId, this.n, index), (ok) => {
      if (this.unloaded) return;
      this.setData({ playing: -1, error: ok ? "" : "播放失败，请检查网络后重试。" });
      if (ok && done) done();
    });
  },
  pick(event) {
    if (this.data.submitted || this.data.step !== "blind") return;
    const { q, o } = event.currentTarget.dataset;
    const questions = this.data.questions;
    if (!questions[q] || !questions[q].options.some((option) => option.index === Number(o))) return;
    if (this.read && questions[q].picked !== Number(o)) this.noteAid("text", [Number(q)]);
    questions[q].picked = Number(o);
    haptic.tap();
    const { plays, playing, resumeFrom } = this.data;
    // Understood means: chosen once the sentence with the answer had been reached.
    const reached = playing >= 0 ? playing : resumeFrom;
    this.early[!plays && (reached < 0 || reached < questions[q].line) ? "add" : "delete"](Number(q));
    this.setData({ questions, answered: questions.filter((question) => question.picked >= 0).length });
    this.saveDraft();
    // The next open question follows once the choice has been seen.
    clearTimeout(this.turning);
    const rest = questions.findIndex((question) => question.picked < 0);
    if (rest >= 0) this.turning = setTimeout(() => this.setData({ q: rest }), 350);
  },
  saveDraft() {
    const { questions, resumeFrom, plays, review, submitted, step } = this.data;
    if (review || submitted || !["blind", "text"].includes(step)) return;
    try {
      wx.setStorageSync(this.draftKey, {
        picks: questions.map((question) => question.picked), line: resumeFrom, plays, seed: this.seed, early: [...this.early], read: Boolean(this.read),
      });
      if (this.data.draftError) this.setData({ draftError: false });
    } catch (error) {
      this.setData({ draftError: true });
    }
  },
  submit() {
    const { questions, plays, submitted, step, review } = this.data;
    if (!plays || submitted || step !== "blind" || !questions.length || questions.some((q) => q.picked < 0)) return;
    this.stop();
    haptic.done();
    const day = progress.today();
    let correct = 0;
    const misses = [];
    questions.forEach((question, index) => {
      if (question.picked === question.answer) correct += 1;
      else misses.push({
        type: "review", kind: "blind", index, day, label: question.prompt, due: core.addDays(day, 1),
        ...(question.line >= 0 ? { line: question.line } : {}),
      });
      question.options.forEach((option) => {
        option.state = option.index === question.answer ? "right" : option.index === question.picked ? "wrong" : "";
      });
    });
    const early = questions.filter((question, i) => this.early.has(i));
    const guessed = early.filter((question) => question.picked === question.answer).length;
    this.setData({ questions, submitted: true, correct, early: early.length, guessed, resumeFrom: -1, interrupted: false, error: "" });
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    const slotOf = (i) => core.evidenceSlot("blind", review ? review.index : i);
    this.note(questions.map((question, i) => ({
      type: "answer", id: this.id, slot: slotOf(i),
      ok: question.picked === question.answer, again: this.heardBefore, ...(this.early.has(i) ? { aids: ["early"] } : {}),
    })));
    questions.forEach((question, i) => {
      const ok = question.picked === question.answer;
      const { first, last } = this.evidence.items[this.id][slotOf(i)];
      question.mark = markOf({ ok, again: review || this.heardBefore, aids: (last || first).aids });
      question.mine = question.options.find((option) => option.index === question.picked).text;
      question.right = question.options.find((option) => option.index === question.answer).text;
      // A miss does not give the answer away yet.
      question.hold = !ok;
    });
    this.show(questions);
    if (!review) {
      const pending = this.save({ type: "blind", day, plays, answered: questions.length, correct }, ...misses);
      if (!this.store.dirty) wx.removeStorageSync(this.draftKey);
      return pending;
    }
  },
  show(questions) {
    this.setData({ questions, headline: headline(questions), holding: questions.some(({ hold }) => hold), trying: questions.some(({ hold, trying }) => hold && trying) });
  },
  /** One more try after a miss: the sentence first, then a new choice. */
  tryAgain(event) {
    const { questions, submitted, review } = this.data;
    const question = questions[event.currentTarget.dataset.q];
    if (!submitted || review || !question || !question.hold) return;
    if (!question.trying && wx.pageScrollTo) wx.pageScrollTo({ selector: "#q" + event.currentTarget.dataset.q, offsetTop: -12 });
    question.trying = question.trying || (question.line < 0 ? "pick" : "wait");
    this.show(questions);
    this.playLine({ currentTarget: { dataset: { index: question.line } } }, () => {
      if (!question.hold) return;
      question.trying = "pick";
      this.show(questions);
    });
  },
  /** Kept as a later try. The first result and tomorrow's review stay as they are. */
  pickAgain(event) {
    const { q, o } = event.currentTarget.dataset;
    const { questions } = this.data;
    const question = questions[q];
    if (!question || !question.hold || question.trying !== "pick" || Number(o) === question.picked) return;
    const ok = Number(o) === question.answer;
    haptic.done();
    this.note([{ type: "answer", id: this.id, slot: core.evidenceSlot("blind", Number(q)), ok, again: true, ...(ok ? { aids: ["hint"] } : {}) }]);
    question.later = ok ? { seal: "redo", word: "重听后答对" } : { seal: "miss", word: "再选还是没听准" };
    question.hold = false;
    this.show(questions);
    return this.retry();
  },
  /** The answer without another try. */
  tellAnswer(event) {
    const { questions } = this.data;
    const question = questions[event.currentTarget.dataset.q];
    if (!question || !question.hold) return;
    this.stop();
    question.hold = false;
    this.show(questions);
  },
  toStudy() {
    if (!this.data.submitted || this.data.review || this.data.step !== "blind") return;
    this.stop();
    this.setData({ step: "study", resumeFrom: -1, error: "" });
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    return this.save({ type: "step", step: "study" });
  },
  toggleZh() {
    this.setData({ showZh: !this.data.showZh });
    if (this.data.showZh && this.data.step !== "text") return this.save({ type: "aid", aid: "reveal" });
  },
  async lookup(event) {
    const { token, line, at } = event.currentTarget.dataset;
    // The meaning used in this line comes first, "look into" before "look".
    const { en } = this.data.lines[line];
    const meanings = core.lineMeanings(this.id, en, this.glossary);
    const phrase = meanings.get(Number(at)) || null;
    const selection = { token: phrase ? phrase.term : token, line: Number(line) };
    this.selection = selection;
    this.setData({ selection: { ...selection, definition: "正在查词…" } });
    this.save({ type: "aid", aid: "lookup" });
    try {
      const find = await content.wordFinder();
      const target = core.savable(en, meanings, Number(at), find);
      // Next to the phrase, the very word that was tapped can be kept.
      const word = target && target.word;
      // "Don't" is explained as a whole. The entry of "do" would only be another word.
      const short = Boolean(phrase && !phrase.base && /^\S*['’]\S*$/.test(phrase.term));
      const loose = Boolean(target && target.loose) || short;
      // Inside a phrase one word is heard, explained and kept: the one tapped, or for "I'd" the main one.
      const tapped = phrase && !/['’]/.test(token) ? core.savable(en, new Map(), Number(at), find) : null;
      const single = !phrase || loose ? null : tapped && !tapped.loose ? tapped : word ? { word, as: null, loose: false } : null;
      const spoken = single ? single.word : word;
      if (this.selection !== selection || this.unloaded) return;
      const definition = phrase ? phrase.zh : word && !loose ? word.zh : "词表未收录，可以对照整句中文理解。";
      this.setData({ selection: { ...selection, definition, word, spoken, loose, single, singleText: single ? (single.as ? single.as.term : single.word.word) : "", as: target && target.as, name: !target,
        wordZh: phrase && spoken && !loose && phrase.term.toLowerCase() !== spoken.word.toLowerCase() ? spoken.zh : "",
        // The sense of this line first, the usual one after it.
        usual: phrase && word && !loose && phrase.term.toLowerCase() === word.word.toLowerCase() && phrase.zh !== word.zh ? word.zh : "",
        // Without a note for this line the card shows the usual meaning, so the sentence goes with it.
        common: !phrase, zh: this.data.lines[line].zh, ...this.stars(word, target && target.as, loose, single) } });
    } catch (error) {
      if (this.selection === selection && !this.unloaded)
        this.setData({ selection: { ...selection, definition: phrase ? phrase.zh : "词表加载失败，请联网后重试。" } });
    }
  },
  /** What is saved: the phrase of this line, and separately the single word inside it. */
  stars(word, phrase, loose, single) {
    const inPhrase = Boolean(word && phrase && !loose && /\s/.test(phrase.term));
    return {
      inPhrase,
      starred: Boolean(word && core.isSavedAs(this.vocab, word.rank, phrase)),
      wordStarred: inPhrase && Boolean(single) && core.isSavedAs(this.vocab, single.word.rank, single.as),
    };
  },
  closeWord() {
    this.selection = null;
    this.setData({ selection: null });
  },
  playWord() {
    this.stop();
    audio.play(core.wordAudioUrl((this.data.selection.spoken || this.data.selection.word).rank));
  },
  starWord(event) {
    const { line, as, loose, single } = this.data.selection;
    const plain = Boolean(event && event.currentTarget.dataset.plain);
    const word = plain ? single && single.word : this.data.selection.word;
    if (!word) return;
    const meaning = (plain ? single.as : as) || null;
    const before = this.vocab;
    const saved = core.isSavedAs(before, word.rank, meaning);
    this.vocab = saved ? core.removeFromBook(before, word.rank, meaning) : core.saveToBook(before, word.rank, meaning);
    if (this.vocab === before) return wx.showToast({ title: "生词本已满，请先整理", icon: "none" });
    const ops = [{ t: "book", rank: word.rank, value: !saved, as: meaning }];
    if (!saved) ops.push({ t: "listen", event: {
      type: "review", kind: "word", id: this.id, index: word.rank, line, due: core.addDays(progress.today(), 1),
      label: meaning ? meaning.term : word.word, ...(plain && !meaning ? { plain: true } : {}),
    } });
    progress.record(this.store, ops);
    this.setData({ selection: { ...this.data.selection, ...this.stars(this.data.selection.word, as, loose, single) } });
    return this.retry();
  },
  favorite() {
    if (this.data.action) return;
    this.setData({ favorite: !this.data.favorite });
    return this.save({ type: "favorite", value: this.data.favorite });
  },
  drills(event) {
    if (this.data.action) return;
    this.stop();
    wx.navigateTo({ url: `/pages/drills/index?id=${this.id}&kind=${event.currentTarget.dataset.kind}` });
  },
  /** Done as soon as it is safe on this phone. The upload goes on in the background. */
  complete(event) {
    if (this.data.action) return this.retry();
    this.stop();
    this.setData({ action: event.type });
    const day = progress.today();
    if (progress.record(this.store, [{ t: "listen", event: { id: this.id, ...event, day } }])) this.completed();
    else if (this.store.dirty) this.full = true;
    else this.setData({ action: "" });
    return this.retry();
  },
  completed() {
    const { action } = this.data;
    this.full = false;
    if (action === "done") {
      this.setData({ completed: true, action: "", step: "summary" });
      this.refreshReport();
      if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    } else if (!this.timer) {
      const waits = action === "reviewed" && this.data.review && this.data.review.due > progress.today();
      wx.showToast({ title: waits ? "练过了，到期那天还会再练" : confirmation[action], icon: waits ? "none" : "success" });
      const leave = () => { this.timer = setTimeout(() => wx.navigateBack(), 800); };
      this.timer = 1;
      const { review } = this.data;
      if (!review) return leave();
      // Whatever else is due today follows from here, without the way back.
      progress.load(false, this.store).then(({ progress: record }) => {
        const next = nextReview(record.listen, progress.today(), { id: this.id, ...review });
        if (this.unloaded) return;
        if (next) this.setData({ step: "next", nextUp: next });
        else leave();
      }, leave);
    }
  },
  skip() {
    if (!this.data.review && !this.data.completed) return this.complete({ type: "skip" });
  },
  finish() {
    if (this.data.step !== "study" || this.data.review || this.data.completed) return;
    return this.complete({ type: "done" });
  },
  async showMeaning() {
    const { review, plays } = this.data;
    if (!plays || !review || review.kind !== "word") return;
    if (this.phrase) return this.setData({ meaning: this.phrase.zh });
    try {
      const word = (await content.loadWords())[review.index - 1];
      if (!this.unloaded) this.setData({ meaning: word.zh, common: !review.plain && Boolean(this.data.wordLine) });
    } catch (error) {
      this.setData({ error: "词表加载失败，请联网后重试。" });
    }
  },
  reviewLater() {
    const { review, meaning } = this.data;
    if (!meaning || !review || review.kind !== "word") return;
    return this.complete({ ...review, type: "review", due: core.addDays(progress.today(), 1) });
  },
  finishReview() {
    const { review, plays, correct, early } = this.data;
    if (!review || !plays) return;
    if (review.kind === "word" && !this.data.meaning) return;
    if (review.kind === "blind" && !correct) {
      this.stop();
      const questions = this.data.questions;
      questions[0].picked = -1;
      questions[0].hold = false;
      questions[0].options.forEach((o) => { o.state = ""; });
      return this.setData({ questions, submitted: false, plays: 0, answered: 0 });
    }
    const { kind, index, label, plain } = review;
    // Chosen before the sentence was heard: that says nothing about hearing it, so it comes back.
    if (kind === "blind" && early)
      return this.complete({ type: "review", kind, index, label: this.data.questions[0].prompt, due: core.addDays(progress.today(), 1), ...(this.data.questions[0].line >= 0 ? { line: this.data.questions[0].line } : {}) });
    return this.complete({ type: "reviewed", kind, index, ...(kind === "word" ? { label, ...(plain ? { plain } : {}) } : {}) });
  },
});
