const { draftKey, listenCard, readDraft, reviewUrl } = require("../../lib/listen-action");
const progress = require("../../lib/progress");
const content = require("../../lib/content");
const audio = require("../../lib/audio");
const note = require("../../lib/evidence");
const core = require("../../lib/core");
const { report } = require("../../lib/report");

const confirmation = { skip: "已跳过本集", reviewed: "复习完成", review: "明天再练" };
const wordsIn = (line) => line.split(/([A-Za-z0-9\u00C0-\u024F]+(?:['’][A-Za-z0-9\u00C0-\u024F]+)*)/).map((text, i) => ({
  text, i, word: i % 2 === 1, at: (i - 1) / 2,
}));

Page({
  data: {
    loading: true, error: "", step: "blind", episode: null, lines: [], questions: [],
    interrupted: false, plays: 0, playing: -1, resumeFrom: -1, submitted: false, answered: 0, correct: 0, early: 0, guessed: 0, discuss: false, showZh: false,
    storyTitle: "", review: null, favorite: false, completed: false, report: null, action: "",
  },
  async onLoad(query) {
    this.id = query.id;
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
        loading: false, storyTitle: story.titleZh, bundled: this.id === "work-1", completed, favorite: Boolean(entry && entry.favorite),
        episode: { titleZh: episode.titleZh, titleEn: episode.titleEn, scene: episode.sceneZh, level: episode.level },
        lines: episode.lines.map((line, index) => ({ index, who: names[line.who] || line.who, en: line.en, zh: line.zh, parts: wordsIn(line.en) })),
        discuss: !review && Boolean(core.discussionFor(this.id)),
        scene, wordLine,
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
  noteAid(aid) {
    this.note(core.newAids(this.evidence, this.id, ["b0", "b1"], aid));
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
  back() {
    wx.navigateBack();
  },
  report(event) {
    const { review, storyTitle, episode } = this.data;
    const index = review ? review.index : Number(event.currentTarget.dataset.index);
    report(`听力 · ${storyTitle}第 ${this.n} 集《${episode.titleZh}》第 ${index + 1} 题`);
  },
  /** Takes effect from the next sentence. */
  changeRate() {
    this.setData({ rate: audio.nextRate().label });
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
      const entry = saved.listen && saved.listen.episodes[this.id];
      if (!entry || !entry.done) return;
      const { blind, dictation, pattern, speak } = entry;
      const reviews = core.episodeReviews(this.id, entry);
      const stats = [];
      if (blind) stats.push(`首次答对 ${blind.correct}/${blind.answered}` + this.howFirst(saved.evidence));
      if (dictation) stats.push(`听写一次写对 ${dictation.firstTry}/${dictation.total}`);
      if (pattern) stats.push(`句型第一次就做对 ${pattern.firstTry}/${pattern.items}` + (pattern.self ? `，自己判断会了 ${pattern.self} 题` : ""));
      if (speak) stats.push(`自评能独立说出 ${speak.selfOk} 题`);
      const next = reviews.slice().sort((a, b) => a.due.localeCompare(b.due))[0];
      const today = progress.today();
      const when = !next ? "" : next.due <= today ? "今天" : next.due === core.addDays(today, 1) ? "明天" : next.due;
      // Follow this course first. Something left half-heard elsewhere stays one tap away.
      const paused = listenCard(this.store.id, saved.listen);
      const following = core.nextInStory(saved.listen, this.id);
      const more = following ? listenCard(this.store.id, saved.listen, following) : paused;
      const other = more && paused && paused.started && paused.id !== more.id ? paused : null;
      this.setData({ report: { stats, count: reviews.length, next: next || null, when, more, other } });
      if (following && !(more && more.started)) await this.tease(following);
    } catch (error) {
      if (!this.unloaded) this.setData({ error: error.message });
    }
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
    wx.redirectTo({ url: "/pages/episode/index?id=" + more.id });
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
    this.stop();
  },
  stop() {
    clearTimeout(this.lineTimeout);
    if (this.cancel) this.cancel();
    else audio.stop();
    this.cancel = null;
    if (!this.unloaded) this.setData({ playing: -1 });
  },
  restart() {
    this.setData({ resumeFrom: -1 });
    this.playAll();
  },
  readInstead() {
    if (this.data.step !== "blind" || this.data.review || this.data.submitted) return;
    this.stop();
    this.noteAid("text");
    this.setData({ step: "text", showZh: false, error: "" });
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
  playAll() {
    if (this.data.step === "text") return;
    if (this.cancel || this.data.playing >= 0) return this.stop();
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
        // A stalled download can leave the native player without an end or error event.
        clearTimeout(this.lineTimeout);
        this.lineTimeout = setTimeout(() => {
          this.stop();
          this.playbackFailed();
        }, 30000);
      },
      (ok) => {
        finished = true;
        this.cancel = null;
        clearTimeout(this.lineTimeout);
        if (!ok) return this.playbackFailed();
        if (this.unloaded) return;
        this.setData({ playing: -1, resumeFrom: -1, plays: this.data.plays + 1 });
        this.saveDraft();
      },
    );
    if (!finished) this.cancel = cancel;
  },
  playLine(event) {
    const index = Number(event.currentTarget.dataset.index);
    if (!this.data.lines[index]) return this.playAll();
    this.stop();
    this.setData({ playing: index, error: "" });
    audio.play(core.lineAudioUrl(this.storyId, this.n, index), (ok) => {
      if (!this.unloaded) this.setData({ playing: -1, error: ok ? "" : "播放失败，请检查网络后重试。" });
    });
  },
  pick(event) {
    if (this.data.submitted || this.data.step !== "blind") return;
    const { q, o } = event.currentTarget.dataset;
    const questions = this.data.questions;
    if (!questions[q] || !questions[q].options.some((option) => option.index === Number(o))) return;
    questions[q].picked = Number(o);
    const { plays, playing, resumeFrom } = this.data;
    this.early[!plays && playing < 0 && resumeFrom < 0 ? "add" : "delete"](Number(q));
    this.setData({ questions, answered: questions.filter((question) => question.picked >= 0).length });
    this.saveDraft();
  },
  saveDraft() {
    const { questions, resumeFrom, plays, review, submitted, step } = this.data;
    if (review || submitted || !["blind", "text"].includes(step)) return;
    try {
      wx.setStorageSync(this.draftKey, {
        picks: questions.map((question) => question.picked), line: resumeFrom, plays, seed: this.seed, early: [...this.early],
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
    const early = review ? [] : questions.filter((question, i) => this.early.has(i));
    const guessed = early.filter((question) => question.picked === question.answer).length;
    this.setData({ questions, submitted: true, correct, early: early.length, guessed, resumeFrom: -1, interrupted: false, error: "" });
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    this.note(questions.map((question, i) => ({
      type: "answer", id: this.id, slot: core.evidenceSlot("blind", review ? review.index : i),
      ok: question.picked === question.answer, again: this.heardBefore, ...(!review && this.early.has(i) ? { aids: ["early"] } : {}),
    })));
    if (!review) {
      const pending = this.save({ type: "blind", day, plays, answered: questions.length, correct }, ...misses);
      if (!this.store.dirty) wx.removeStorageSync(this.draftKey);
      return pending;
    }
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
      const single = phrase ? core.savable(en, new Map(), Number(at), find) : null;
      const word = target && target.word;
      const loose = Boolean(target && target.loose);
      if (this.selection !== selection || this.unloaded) return;
      const definition = phrase ? phrase.zh : word && !loose ? word.zh : "词表未收录，可以对照整句中文理解。";
      this.setData({ selection: { ...selection, definition, word, loose, single, singleText: single ? (single.as ? single.as.term : single.word.word) : "", as: target && target.as, name: !target,
        wordZh: phrase && word && !loose && phrase.term.toLowerCase() !== word.word.toLowerCase() ? word.zh : "",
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
    audio.play(core.wordAudioUrl(this.data.selection.word.rank));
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
      wx.showToast({ title: confirmation[action], icon: "success" });
      this.timer = setTimeout(() => wx.navigateBack(), 800);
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
    const { review, plays, correct } = this.data;
    if (!review || !plays) return;
    if (review.kind === "word" && !this.data.meaning) return;
    if (review.kind === "blind" && !correct) {
      this.stop();
      const questions = this.data.questions;
      questions[0].picked = -1;
      questions[0].options.forEach((o) => { o.state = ""; });
      return this.setData({ questions, submitted: false, plays: 0, answered: 0 });
    }
    const { kind, index, label, plain } = review;
    return this.complete({ type: "reviewed", kind, index, ...(kind === "word" ? { label, ...(plain ? { plain } : {}) } : {}) });
  },
});
