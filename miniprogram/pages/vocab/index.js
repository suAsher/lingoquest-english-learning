const api = require("../../lib/api");
const progress = require("../../lib/progress");
const content = require("../../lib/content");
const audio = require("../../lib/audio");
const core = require("../../lib/core");

const { methods } = require("./placement");
const { sentenceBoard, fit, twoByTwo, dayText } = require("./board");
const { report } = require("../../lib/report");
const settle = require("../../lib/meanings");
const haptic = require("../../lib/haptic");
const { stand, hideBar } = require("../../lib/bar");

const { DAILY_WORDS } = core;
const SAVE_EVERY = 8;
const EASY_RUN = 4;
const AUTO = "lq.vocab.autoRead";
const { markDone, missedToday, noteMiss, noteSource, wordSources, wordPlaces, readGroup, keepGroup, needsAudio, takeReview } = require("../../lib/day");
const DOUBLE_TAP = 280;

// A new word appears twice. Count introductions and checks separately, and
// keep corrections from inflating the number of words in either round.
function round(item) {
  return item.kind === "intro" ? "intro" : item.retry ? "retry" : item.fresh ? "check" : "review";
}

// Parsing a saved record normalizes property order (notably bookDue).
function stamp(v) {
  return JSON.stringify([v.startRank, v.cards, v.book, v.bookAs, v.bookMore, v.bookDue, v.log, v.placements]);
}

function task(item, words, seed) {
  const word = words[item.rank - 1];
  const parts = word.example.split(new RegExp("\\b(" + word.form + ")\\b")).map((text) => ({ text, hit: text === word.form }));
  const size = fit(word.word);
  if (item.kind === "intro") return { type: "intro", rank: item.rank, word, parts, size };
  const card = {
    ...item, parts, size, type: "choice", word, needsAudio: needsAudio(item), showWord: item.kind === "sight",
    label: item.retry ? "错词重练" : item.missed ? "上次答错" : item.fromBook ? "生词本复习" : item.fresh ? "新词自测" : "到期复习",
  };
  if (item.kind === "build") {
    return { ...card, prompt: "听句排词", board: sentenceBoard(word.example, seed) };
  }
  // "in" fits several glosses alone. Ask it in its example, and retry it as a blank.
  const grammar = item.kind === "sight" && core.needsContext(word.word);
  const cloze = item.kind === "cloze" || (grammar && item.retry);
  const english = cloze || item.kind === "recall";
  const key = (rank) => {
    if (cloze && rank === item.rank) return word.form.toLowerCase();
    return english ? words[rank - 1].word : words[rank - 1].zh;
  };
  const ranks = core.shuffled([item.rank, ...core.distractors(item.rank, seed, key, (rank) => words[rank - 1].zh)], seed + item.rank);
  const prompt = item.kind === "sound" ? "听音选义" : item.kind === "cloze" ? "听句填词" : cloze ? "读句填词" : english ? "看义选词" : grammar ? "看例句选义" : "看词选义";
  const sentence = cloze ? word.example.replace(new RegExp("\\b" + word.form + "\\b"), "_____") : "";
  const options = ranks.map((rank) => ({ rank, text: key(rank), state: "" }));
  return { ...card, prompt, sentence, english, context: grammar && !cloze ? parts : null, showWord: item.kind === "sight" && !cloze, options, grid: twoByTwo(options) };
}

/** What the button after an answer leads to. Missed words come back in between, and the last one ends the group. */
function onward(queue, index) {
  const [item, next] = [queue[index], queue[index + 1]];
  if (!next) return "看结果";
  if (next.retry) {
    const rest = queue.slice(index + 1);
    const other = rest.findIndex((entry) => !entry.retry);
    return item.retry ? "下一个" : `先重练 ${other < 0 ? rest.length : other} 个错词`;
  }
  return item.retry ? { check: "接着自测", review: "接着复习", intro: "接着学新词" }[round(next)] : "下一个";
}

/** A group of words in numbers: all its answers, and where each part of them was given. */
function groupText(item) {
  const { answered = 0, correct = 0, rush = 0, short = 0, right = 0 } = item;
  const places = [answered && `词汇页自测 ${answered} 个`, rush && `单词快闯 ${rush} 个`, short && `3 分钟练习 ${short} 个`].filter(Boolean);
  return { ...item, all: answered + rush + short, allRight: correct + right, places: rush || short ? places.join("，") : "" };
}

Page({
  ...methods,
  // Placement calls this without a tap as it advances. Only a completed
  // playback, manual or automatic, can unlock the question.
  replayPlacement(tap) {
    if (tap || this.data.autoRead) methods.replayPlacement.call(this);
  },
  toggleAudio() {
    const autoRead = !this.data.autoRead;
    if (!autoRead) this.stopClip();
    this.setData({ autoRead });
    try {
      wx.setStorageSync(AUTO, autoRead);
    } catch {
      wx.showToast({ title: "发音偏好仅本次生效", icon: "none" });
    }
  },
  toggleSettings() {
    const { settings, current, index, answered } = this.data;
    // Decided once: a row that comes or goes while it is open would move every button.
    if (settings && this.replan) {
      this.replan = false;
      if (this.data.done || (index === 0 && !answered)) {
        this.setData({ settings: false });
        keepGroup(this.store.id, null);
        return this.flush().then(() => this.start());
      }
    }
    this.setData({ settings: !settings, sheetPlaces: Boolean(current && index === 0 && !answered) });
    this.bar();
  },
  /** On a short screen the explanation needs the room of the tab bar until the next card. */
  bar() {
    const { settings, answered, current, error, bookRows } = this.data;
    if (this.short === undefined) this.short = Boolean(wx.getWindowInfo) && wx.getWindowInfo().windowHeight < 640;
    const aside = Boolean(this.short && answered && current && !error && !bookRows);
    if (aside !== Boolean(this.data.aside)) this.setData({ aside });
    hideBar(this, Boolean(settings || aside));
  },
  /** The second half of a double tap must not answer the card that has just appeared. Counted from the first tap. */
  early(event) {
    return Boolean(event && event.timeStamp) && Date.now() - this.changedAt < DOUBLE_TAP;
  },
  changed() {
    this.changedAt = Date.now();
  },
  data: { signedIn: false, loading: true, error: "", easy: false, daily: 10, extra: 0, dailyChoices: DAILY_WORDS, rates: ["慢速", "正常", "加快"], settings: false, sounding: "", queue: [], index: 0, current: null, answered: false, done: false, summary: null, saving: false },
  onShow() {
    stand(this, 1);
    return this.start(true);
  },
  report() {
    const { word, prompt } = this.data.current;
    report(`词汇 · ${word.word} · ${prompt}`);
  },
  onHide() {
    stand(this, 1);
    // Retries are local to this tab. A first miss already advances the
    // schedule, so the shared record alone cannot describe the next screen.
    const { current, answered, queue, index, placement, bookRows } = this.data;
    if (this.store) {
      const correcting = current && !placement && !bookRows &&
        (current.retry && !(answered && current.right) || queue.slice(index + 1).some((q) => q.retry));
      this.store.correctingDay = correcting ? this.day : "";
    }
    this.stopClip();
    this.flush();
  },
  onUnload() {
    if (this.store) this.store.correctingDay = "";
    this.stopClip();
    if (this.unsubscribe) this.unsubscribe();
    this.flush();
  },
  /** "再学一组" after the day's words are done. */
  async learnMore() {
    await this.dayDone();
    return this.start(false, true);
  },
  async start(resume = false, more = false) {
    this.stopClip();
    const daily = Number(wx.getStorageSync("lq.minutes"));
    const keep = resume === true && !this.data.placement && !this.data.bookRows && !this.data.loading;
    this.setData({ signedIn: Boolean(api.session().token), autoRead: wx.getStorageSync(AUTO) === true, rate: audio.rate().label, loading: true, error: "", daily: DAILY_WORDS.includes(daily) ? daily : 10, bookRows: null, placement: null });
    try {
      if (this.unsubscribe) this.unsubscribe();
      const store = progress.open();
      if (store !== this.store) this.setData({ queue: [], current: null, summary: null, done: false, placement: null });
      this.store = store;
      this.unsubscribe = progress.watch(store, (patch) => this.setData(patch));
      const [words, { progress: record }, find] = await Promise.all([content.loadWords(), progress.load(true, store), content.wordFinder()]);
      if (this.store !== store) return;
      this.words = words;
      this.find = find;
      this.unsentCount = 0;
      const today = progress.today();
      const vocab = record.vocab || core.createVocabState();
      this.bookChanged = false;
      this.settled = false;
      this.setWaiting(record.listen);
      const placement = wx.getStorageSync("lq.startPlacement");
      const book = wx.getStorageSync("lq.openBook");
      // "去复习" means the words that are due, wherever the group was left.
      const reviewing = takeReview() && !placement && !book;
      // The test opens from 今天 and the word book from 我的, and closing them leads back there.
      const { returning } = this;
      this.returning = null;
      this.from = placement ? "today" : book ? (returning ? returning.from : "me") : "";
      // Keep the current card or final recap when switching tabs. Rebuild
      // for a new owner, day, plan, remote edit or another batch of reviews.
      if (keep && (this.data.current || (this.data.done && !this.data.remainingDue)) &&
        !placement && !book && this.day === today &&
        ((this.data.current && this.data.index > 0) || this.planDaily === this.data.daily) && stamp(this.vocab) === stamp(vocab)) {
        // Words may have been put right elsewhere in the meantime.
        this.setData({ loading: false, ...(this.data.done && this.data.summary ? { summary: this.summary() } : {}) });
        if (reviewing) this.reviewsFirst();
        return;
      }
      const sameDay = this.day === today;
      this.day = today;
      this.quiet = false;
      this.vocab = vocab;
      const group = resume === true && !more ? this.leftGroup() : null;
      // A group goes on as it was planned. Another number of words a day begins with the next one.
      this.planDaily = group ? group.daily : this.data.daily;
      // One that cannot go on still counts among the groups of the day.
      if (!group && sameDay && this.tally && this.data.index > 0 && this.data.current) this.addGroup();
      this.elsewhere = null;
      this.tally = group ? group.tally : core.sessionTally();
      this.knownRun = group ? group.knownRun : 0;
      this.deferred = group ? group.deferred : [];
      // Another helping holds new words only. Coming back to it later is an ordinary session.
      const plan = more ? core.moreWords(vocab, this.planDaily) : core.buildSession(vocab, today, this.planDaily);
      this.seed = group ? group.seed : Date.now() % 100000;
      const queue = group ? group.queue : core.sessionQueue(plan);
      this.held = Boolean(group && group.held);
      // The words of this group as it was planned, also those answered in the rush meanwhile.
      this.planned = (group && group.planned) || [...new Set(queue.map(({ rank }) => rank))];
      const at = group ? group.index : 0;
      this.setData({ loading: false, queue, index: at, done: queue.length === 0, summary: null, remainingDue: group ? group.remainingDue : plan.remainingDue, bookCount: core.savedCount(this.vocab) });
      this.placementStatus();
      if (placement) wx.removeStorageSync("lq.startPlacement");
      if (book) wx.removeStorageSync("lq.openBook");
      this.show(at, Boolean(placement || book));
      if (reviewing) this.reviewsFirst();
      if (placement) this.openPlacement();
      else if (book) {
        this.openBook();
        const row = returning ? this.data.bookRows.findIndex((item) => item.key === returning.key) : -1;
        if (row > 3 && wx.pageScrollTo) wx.pageScrollTo({ selector: "#b" + row, offsetTop: -220, duration: 0 });
      }
    } catch (error) {
      this.setData({ loading: false, error: error.message });
      this.bar();
    }
  },
  /**
   * The group left earlier today, from the question after the last answer: its words, its own
   * results and the ones still to be tried again. What was answered elsewhere since is left out.
   */
  leftGroup() {
    const saved = readGroup(this.store.id, this.day);
    if (!saved) return null;
    const { cards } = this.vocab;
    const due = new Set(core.dueRanks(this.vocab, this.day));
    const left = saved.queue.slice(saved.index);
    // Put right in the word rush since: there is nothing left to try again.
    const fixed = new Set(missedToday(this.store.id, this.day).filter(({ ok }) => ok).map(({ rank }) => rank));
    const coming = new Set(left.filter(({ kind, rank }) => kind === "intro" && !cards[rank]).map(({ rank }) => rank));
    const rest = left.filter((item) => item.kind === "intro" ? coming.has(item.rank) : item.retry ? cards[item.rank] && !fixed.has(item.rank) : due.has(item.rank) || coming.has(item.rank));
    const waiting = new Set(rest.map(({ rank }) => rank));
    return { ...saved, queue: [...saved.queue.slice(0, saved.index), ...rest], remainingDue: [...due].filter((rank) => !waiting.has(rank)).length };
  },
  /** `index` is the next question to ask. */
  saveGroup(index, queue = this.data.queue) {
    keepGroup(this.store.id, { day: this.day, daily: this.planDaily, seed: this.seed, queue, index, tally: this.tally, deferred: this.deferred, knownRun: this.knownRun, held: this.held, planned: this.planned });
  },
  // Only a completed playback of the current question can unlock an answer.
  stopClip() {
    clearTimeout(this.clipTimer);
    this.clipTimer = null;
    audio.stop();
    if (this.data.sounding) this.setData({ sounding: "" });
  },
  playClip(path, required = false) {
    this.stopClip();
    this.setData({ audioFailed: false, sounding: path });
    const finish = (ok) => {
      clearTimeout(this.clipTimer);
      this.clipTimer = null;
      this.setData({ audioFailed: !ok, sounding: "", ...(required && ok ? { heard: true } : {}) });
    };
    // A blocked media URL can leave the player without an end or error event.
    if (required) {
      this.clipTimer = setTimeout(() => {
        this.stopClip();
        finish(false);
      }, 20000);
    }
    try {
      audio.play(path, finish);
    } catch (error) {
      finish(false);
    }
  },
  pauseAudio() {
    this.stopClip();
    this.flush();
    wx.switchTab({ url: "/pages/today/index" });
  },
  textFirst() {
    const { current, index, queue, answered } = this.data;
    if (answered || !current || !current.needsAudio) return;
    // Keep every listening item due, without inventing an answer or changing the schedule.
    const remaining = queue.slice(index);
    const text = remaining.filter((item) => !needsAudio(item));
    if (!text.length) return;
    this.quiet = true;
    this.held = true;
    this.setData({ queue: [...queue.slice(0, index), ...text, ...remaining.filter(needsAudio)] });
    this.show(index);
  },
  /** What is due comes next: in writing first, then what has to be heard. New words wait. */
  reviewsFirst() {
    const { queue, index, answered, current } = this.data;
    if (!current) return;
    const from = answered ? index + 1 : index;
    const rest = queue.slice(from);
    const due = rest.filter((item) => round(item) === "review");
    if (!due.length || round(rest[0]) === "review") return;
    const text = due.filter((item) => !needsAudio(item));
    this.reorder(from, [...text, ...due.filter(needsAudio), ...rest.filter((item) => !due.includes(item))]);
  },
  /** The ones put off because they have to be heard come back at once. */
  soundFirst() {
    const { queue, index, answered } = this.data;
    const from = answered ? index + 1 : index;
    const rest = queue.slice(from);
    const sounds = rest.filter((item) => needsAudio(item) && !item.retry);
    this.held = false;
    this.quiet = false;
    this.reorder(from, [...sounds, ...rest.filter((item) => !sounds.includes(item))]);
  },
  /** On with the new words, or later: the group stays where it is. */
  goOn() {
    this.setData({ reviewsDone: null });
  },
  rest() {
    wx.switchTab({ url: "/pages/today/index" });
  },
  keepText() {
    this.setData({ heldOpen: false });
  },
  reorder(from, rest) {
    const { queue, index, answered } = this.data;
    this.setData({ queue: [...queue.slice(0, from), ...rest] });
    if (!answered) return this.show(index);
    this.setData({ onward: onward(this.data.queue, index) });
    this.saveGroup(from);
    this.setData({ heldSound: 0, heldOpen: false });
  },
  show(index, silent = false) {
    this.stopClip();
    const item = this.data.queue[index];
    if (!item) return this.finish();
    const current = task(item, this.words, this.seed + index);
    if (this.quiet && current.needsAudio) {
      silent = true;
      this.quiet = false;
    }
    if ((this.quiet || !this.data.autoRead) && item.kind === "cloze") current.prompt = "读句填词";
    const group = this.data.queue.filter((entry) => round(entry) === round(item));
    current.step = group.indexOf(item) + 1;
    current.steps = group.length;
    // Missed words come back between the others, and the page says that the others go on afterwards.
    current.between = Boolean(item.retry) && this.data.queue.slice(index + 1).some((entry) => !entry.retry);
    if (current.needsAudio) this.held = false;
    const heldSound = this.held ? this.data.queue.slice(index).filter((entry) => needsAudio(entry) && !entry.retry).length : 0;
    // Said in full once the written reviews are done and the first new word would come.
    const heldOpen = heldSound > 0 && round(item) === "intro" && !this.heldTold;
    if (heldOpen) this.heldTold = true;
    // The reviews are an achievement of their own, so the first new word does not just follow.
    const before = this.data.queue.slice(0, index);
    const reviewed = before.filter((entry) => round(entry) === "review" && !entry.retry).length;
    const reviewsDone = round(item) === "intro" && reviewed > 0 && !heldSound && !before.some((entry) => round(entry) === "intro")
      ? { all: !this.data.remainingDue, count: reviewed, right: Math.min(this.tally.correct, reviewed) } : null;
    const canDefer = current.needsAudio && this.data.queue.slice(index + 1).some((item) => !needsAudio(item));
    this.setData({ index, current, audioFailed: false, heard: false, canDefer: Boolean(canDefer), heldSound, heldOpen, reviewsDone, answered: false, starred: core.isSavedAs(this.vocab, current.rank) });
    this.saveGroup(index);
    this.changed();
    this.bar();
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    if (silent || this.quiet || !this.data.autoRead) return;
    if (item.kind === "sound" || item.kind === "intro") this.playWord();
    else if (item.kind === "build" || item.kind === "cloze") this.playExample();
  },
  /** Takes effect from the next sentence. */
  changeRate(event) {
    const { value } = event.currentTarget.dataset;
    let { rate } = this.data;
    for (let i = 0; i < 2 && rate !== value; i++) rate = audio.nextRate().label;
    this.setData({ rate });
  },
  playWord() {
    const current = this.data.current;
    if (current) this.playClip(core.wordAudioUrl(current.rank), current.kind === "sound");
  },
  playExample() {
    const current = this.data.current;
    if (current) this.playClip(core.exampleAudioUrl(current.rank), current.kind === "build");
  },
  setWaiting(listen) {
    this.heard = listen;
    this.wordReviews = core.listenReviews(listen, "9999-12-31").filter((item) => item.kind === "word");
  },
  playMiss(event) {
    this.playClip(core.wordAudioUrl(Number(event.currentTarget.dataset.rank)));
  },
  openBook() {
    this.stopClip();
    this.setData({ audioFailed: false, settings: false });
    const bookRows = this.vocab.book.flatMap((rank) => core.savedMeanings(this.vocab, rank).map((as) => {
      const { word, zh } = this.words[rank - 1];
      const episode = this.wordReviews.find((item) => item.index === rank &&
        (as ? item.label === as.term && !item.plain : item.plain || item.label === word));
      const due = !as && this.vocab.bookDue && this.vocab.bookDue[rank];
      const reminder = episode ? dayText(episode.due, progress.today()) + "原句重听" : due ? dayText(due, progress.today()) + "复习" : "";
      // A phrase saved from an episode keeps the meaning it had there.
      // Saved by its sentence: the word it is filed under is not worth showing or playing.
      const loose = Boolean(as) && !as.term.split(/\s+/).some((part) => (this.find(part) || {}).rank === rank);
      const common = !as && Boolean(episode) && !episode.plain;
      // Saved from a text before its sense there was described: the sentence still tells.
      const here = as ? null : core.meaningMet(this.vocab, rank, word, this.find);
      const met = core.savedKey(rank, as);
      const from = (this.vocab.bookFrom || {})[met];
      const waits = !reminder && from && from.due ? dayText(from.due, progress.today()) + "原句复习" : reminder;
      return { key: rank + (as ? as.term : ""), rank, as, common, word: as ? as.term : word, zh: as ? as.zh : here ? here.zh : zh, base: as && !loose ? core.baseNote(as.term, word) : null, loose, reminder: waits };
    }));
    this.setData({ bookRows, fromMe: this.from === "me" });
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    this.bar();
    this.settle();
  },
  /** One saved word or phrase: its sentence, where it was met, a review and a sentence with it. */
  openSaved(event) {
    const { rank, key } = event.currentTarget.dataset;
    const row = this.data.bookRows.find((item) => item.key === key);
    this.stopClip();
    // Coming back finds the word book again, at this word.
    wx.setStorageSync("lq.openBook", true);
    this.returning = { from: this.from, key };
    wx.navigateTo({ url: `/pages/saved/index?rank=${rank}` + (row && row.as ? "&term=" + encodeURIComponent(row.as.term) : "") });
  },
  /** Entries saved before their meaning in the episode was known get it, once per visit. */
  async settle() {
    if (this.settled || !this.heard) return;
    this.settled = true;
    const { store } = this;
    const changed = await settle(store, { vocab: this.vocab, listen: this.heard }).catch(() => null);
    if (!changed || store !== this.store) return;
    this.vocab = changed.vocab;
    this.setWaiting(changed.listen);
    if (this.data.bookRows) this.openBook();
    this.flush();
  },
  /** Back to the page that opened this part of the tab. False when it was opened here. */
  leave() {
    const { from } = this;
    this.from = "";
    if (from) wx.switchTab({ url: `/pages/${from}/index` });
    return Boolean(from);
  },
  closeBook() {
    this.stopClip();
    this.setData({ bookRows: null, audioFailed: false });
    if (this.from) {
      // The words of today are put together again on the next visit.
      if (this.bookChanged && !this.data.done) this.day = "";
      this.leave();
      return;
    }
    if (this.bookChanged && !this.data.done) return this.start(true);
  },
  // The star on a card is about the plain word. A row of the word book names its own meaning.
  toggleBook(event) {
    const rank = Number(event.currentTarget.dataset.rank);
    const row = this.data.bookRows && this.data.bookRows.find((item) => item.key === event.currentTarget.dataset.key);
    const as = (row && row.as) || null;
    const value = !core.isSavedAs(this.vocab, rank, as);
    // The row below moves up under the finger. A second tap right after the first is not meant for it.
    if (!value && row && this.early(event)) return;
    const mine = (item) => item.index === rank && (as ? item.label === as.term && !item.plain : item.plain || item.label === (this.words[rank - 1] || {}).word);
    const from = value ? null : (this.vocab.bookFrom || {})[core.savedKey(rank, as)];
    const before = value ? null : { from, due: !as && this.vocab.bookDue && this.vocab.bookDue[rank], reviews: this.wordReviews.filter(mine) };
    const day = progress.today();
    const vocab = value ? core.saveToBook(this.vocab, rank, as, day) : core.removeFromBook(this.vocab, rank, as);
    if (vocab === this.vocab) return wx.showToast({ title: "生词本已满，请先整理收藏", icon: "none" });
    const saved = this.record({ t: "book", rank, value, day, as });
    this.vocab = vocab;
    if (!value) this.wordReviews = this.wordReviews.filter((item) => item.index !== rank ||
      (as ? item.label !== as.term : core.savedMeanings(vocab, rank).some((kept) => kept && kept.term === item.label) && !item.plain));
    const starred = Boolean(this.data.current && core.isSavedAs(vocab, this.data.current.rank));
    this.setData({ starred, bookCount: core.savedCount(vocab), summary: this.data.done ? this.summary() : null });
    if (this.data.bookRows) {
      this.changed();
      this.bookChanged = true;
      this.openBook();
    }
    if (value && saved) wx.showToast({ title: "已收进生词本，明天复习", icon: "none" });
    if (!value && row) this.offerUndo({ rank, as, word: row ? row.word : (this.words[rank - 1] || {}).word, before });
    this.flush();
  },
  /** For a few seconds a removed word can come back with the very days it had. */
  offerUndo(removed) {
    clearTimeout(this.undoTimer);
    this.removed = removed;
    this.setData({ undo: removed.word });
    this.undoTimer = setTimeout(() => this.setData({ undo: "" }), 6000);
    if (this.undoTimer.unref) this.undoTimer.unref();
  },
  undoRemove() {
    const { removed } = this;
    if (!this.data.undo || !removed) return;
    clearTimeout(this.undoTimer);
    const { rank, as, before } = removed;
    // The check comes the day after the day it was saved on.
    const due = before.due || (before.from && before.from.due);
    const day = due ? core.addDays(due, -1) : undefined;
    const at = before.from && before.from.at;
    const vocab = core.saveToBook(this.vocab, rank, as, day, at);
    this.record({ t: "book", rank, value: true, as, ...(day ? { day } : {}), ...(at ? { at } : {}) });
    for (const { id, ...review } of before.reviews)
      progress.record(this.store, [{ t: "listen", event: { type: "review", id, ...review } }]);
    this.vocab = vocab;
    this.wordReviews = [...this.wordReviews, ...before.reviews];
    this.setData({ undo: "", starred: Boolean(this.data.current && core.isSavedAs(vocab, this.data.current.rank)), bookCount: core.savedCount(vocab) });
    if (this.data.bookRows) this.openBook();
    this.flush();
  },
  learn(event) {
    if (!this.data.current || this.data.current.type !== "intro" || this.early(event)) return;
    haptic.tap();
    const known = Number(event.currentTarget.dataset.known) === 1;
    const rank = this.data.current.rank;
    const day = progress.today();
    this.record({ t: known ? "known" : "intro", rank, day });
    this.vocab = (known ? core.markKnown : core.introduce)(this.vocab, rank, day);
    this.tally[known ? "known" : "fresh"] += 1;
    // Several known words in a row suggest a later start than the first band.
    this.knownRun = known ? this.knownRun + 1 : 0;
    if (this.knownRun === EASY_RUN && !this.vocab.placements.length && !this.draft) this.setData({ easy: true });
    if (known) {
      // Its place goes to the next unseen word, so the page number stays the same.
      this.setData({ queue: core.swapKnown(this.data.queue, this.data.index, this.vocab, day) });
      return this.show(this.data.index);
    }
    this.next();
  },
  pick(event) {
    if (this.data.answered || this.early(event)) return;
    const rank = Number(event.currentTarget.dataset.rank);
    const current = this.data.current;
    if (!current || current.type !== "choice" || (current.needsAudio && !this.data.heard)) return;
    const right = current.board ? rank !== -1 && current.board.correct : rank === current.rank;
    haptic.tap();
    current.right = right;
    current.unknown = rank === -1;
    for (const option of current.options || []) {
      option.state = option.rank === current.rank ? "right" : option.rank === rank ? "wrong" : "";
      // What the chosen answer does mean is worth one line.
      if (option.state === "wrong") current.mixed = this.words[rank - 1];
    }
    this.tally = core.scoreAnswer(this.tally, current, right);
    const queue = right || current.retry ? this.data.queue : core.requeueMiss(this.data.queue, this.data.index);
    // Tried again at once, or after the next few words.
    current.later = Boolean(queue[this.data.index + 1]) && queue[this.data.index + 1].rank !== current.rank;
    // The result is on its way to the screen while the answer is written, all in this one step.
    this.setData({ current, queue, answered: true, onward: onward(queue, this.data.index) });
    this.changed();
    this.bar();
    if (!current.retry) {
      const day = progress.today();
      this.record({ t: "answer", rank: current.rank, correct: right, day });
      const before = this.vocab;
      this.vocab = core.answer(before, current.rank, right, day);
      if (this.vocab !== before) noteSource(this.store.id, day, "cards", current.rank, right);
    }
    // Left now, the next visit goes on after this answer.
    this.saveGroup(this.data.index + 1, current.retry && !right ? core.requeueMiss(queue, this.data.index) : queue);
    if (!right || current.retry) noteMiss(this.store.id, this.day, current.rank, right);
    if (current.kind !== "sound" && !this.quiet && this.data.autoRead) this.playWord();
    this.reveal();
  },
  /** In a small window the sentence and its translation would start behind the bar. */
  reveal() {
    if (!wx.createSelectorQuery || !this.createSelectorQuery) return;
    setTimeout(() => {
      const query = this.createSelectorQuery();
      // The reason and what happens to the word next stand below the sentence.
      query.select(".next").boundingClientRect();
      query.select(".use").boundingClientRect();
      query.select(".dock").boundingClientRect();
      query.select(".lead .big").boundingClientRect();
      query.selectViewport().scrollOffset();
      query.exec(([why, use, bar, word, view]) => {
        if (!use || !bar || !view || !this.data.answered) return;
        // Only as far as the explanation needs: a page that moves for less makes the next tap miss.
        const wanted = (why || use).bottom + 12 - bar.top;
        // The word itself and its right meaning come first. What does not fit is a scroll away.
        const hidden = word ? Math.min(wanted, word.top - 12) : wanted;
        if (hidden > 0) wx.pageScrollTo({ scrollTop: view.scrollTop + hidden, duration: 250 });
      });
    }, 380);
  },
  skipAhead() {
    this.setData({ easy: false });
    this.beginPlacement({ currentTarget: { dataset: { order: "text" } } });
  },
  /** Skips to the next band without a test. Words already begun keep their reviews. */
  jump() {
    const next = core.vocabBands.find((band) => band.from > this.vocab.startRank);
    if (!next || !this.record({ t: "start", rank: next.from })) return;
    this.setData({ easy: false });
    return this.flush().then(() => this.start());
  },
  stay() {
    this.setData({ easy: false });
  },
  /** The words missed today, all or only those still open. First answers and the review plan stay. */
  practiseMissed(event) {
    const open = event && event.currentTarget.dataset.open;
    const ranks = this.data.summary.dayMissed.filter(({ ok }) => !open || !ok).map(({ rank }) => rank);
    if (!ranks.length) return;
    this.elsewhere = null;
    this.tally = { ...core.sessionTally(), missed: ranks };
    this.deferred = [];
    this.seed = Date.now() % 100000;
    this.setData({ queue: core.shuffled(ranks, this.seed).map((rank) => ({ rank, kind: "sight", retry: true })), done: false, summary: null });
    this.show(0);
  },
  /** The groups of today, in order. Kept on this phone, for the summary only. */
  groups() {
    const saved = wx.getStorageSync("lq.vocab.groups." + (this.store.id || "guest"));
    return saved && saved.day === this.day && Array.isArray(saved.list) ? saved.list : [];
  },
  /**
   * Words of this very group that were answered in the rush or the three minutes. Others answered
   * there belong to no group, and the page says so instead of adding them to the latest one.
   */
  answeredElsewhere() {
    const places = wordPlaces(this.store.id, this.day);
    const found = (this.planned || []).flatMap((rank) => (places[rank] && places[rank][0] !== "cards" ? [places[rank]] : []));
    const count = (source) => found.filter(([name]) => name === source).length;
    return found.length ? { rush: count("rush"), short: count("short"), right: found.filter(([, ok]) => ok).length } : {};
  },
  addGroup() {
    const { fresh, known, answered, correct, missed, recovered } = this.tally;
    if (!answered && !fresh && !known) return;
    this.elsewhere = this.answeredElsewhere();
    try {
      wx.setStorageSync("lq.vocab.groups." + (this.store.id || "guest"), { day: this.day, list: [...this.groups(), { fresh, answered, correct, missed: missed.length, recovered, ...this.elsewhere }].slice(-20) });
    } catch (error) {
      // Today's totals come from the study record.
    }
  },
  summary() {
    // Only first attempts and word counts survive a relaunch.
    const day = this.vocab.log[this.day];
    const log = !this.data.queue.length && day;
    const dayMissed = missedToday(this.store.id, this.day).flatMap(({ rank, ok, was }) => (this.words[rank - 1] ? [{ ...this.words[rank - 1], rank, ok, state: ok ? "已订正" : was ? "订正过，这次又错了" : "还没答对" }] : []));
    // Answers given elsewhere count for the day as well. Each is named by where it was given.
    const { cards, rush, short } = wordSources(this.store.id, this.day);
    const unknown = day ? Math.max(0, day.r - cards - rush - short) : 0;
    // What the questions of this group were. Said only when it adds up to what was answered.
    const asked = (kind) => this.data.queue.filter((item) => round(item) === kind).length;
    const [reviews, checks] = [asked("review"), asked("check")];
    const kinds = !log && reviews && checks && reviews + checks === this.tally.answered ? `${reviews + checks} 题里，到期复习 ${reviews} 题，新词自测 ${checks} 题。` : "";
    const more = Boolean(day && !log && (day.r > this.tally.answered || day.n > this.tally.fresh));
    return {
      ...this.tally,
      ...(log ? { daily: true, fresh: log.n, known: log.k || 0, answered: log.r, correct: log.c } : {}),
      // Another group was done today as well, so the day and this group are told apart.
      today: more ? { fresh: day.n, answered: day.r, correct: day.c } : null,
      kinds,
      groups: this.groups().map(groupText),
      // The group just finished with what was answered elsewhere for it.
      whole: !log && this.elsewhere && this.elsewhere.right !== undefined ? groupText({ ...this.tally, missed: 0, ...this.elsewhere }) : null,
      unknown,
      sources: day && (rush || short || unknown) ? [
        cards && `词汇页 ${cards} 次`, rush && `单词快闯 ${rush} 次`, short && `3 分钟练习 ${short} 次`,
        // Another device, the website, or an answer from before the place was noted.
        unknown && `没有记下来源 ${unknown} 次`,
      ].filter(Boolean).join("，") : "",
      // Answered in the rush or the three minutes without being in any group of the day.
      loose: Math.max(0, rush + short - [...this.groups()].reduce((sum, item) => sum + (item.rush || 0) + (item.short || 0), 0)),
      dayMissed,
      stillOpen: dayMissed.filter(({ ok }) => !ok).length,
      missed: this.tally.missed.map((rank) => ({ ...this.words[rank - 1], deferred: this.deferred.includes(rank) })),
      preview: core.reviewPreview(this.vocab, progress.today()),
    };
  },
  /** Where the numbers of the day come from, for whoever wants to check them. */
  toggleWhence() {
    this.setData({ whence: !this.data.whence });
  },
  /** These words may have been the last of the three parts. What follows is extra. */
  async dayDone() {
    const { store, day, planDaily } = this;
    try {
      const { progress: record } = await progress.load(false, store);
      if (core.studyToday(record, day, planDaily).finished === 3) markDone(store.id, day);
    } catch (error) {
      // Today works it out from the record again. Learning goes on either way.
    }
  },
  listen() {
    wx.switchTab({ url: "/pages/listen/index" });
  },
  next(event) {
    const { current, answered, index, queue } = this.data;
    if (!current || (current.type !== "intro" && !answered) || this.early(event)) return;
    if (current.retry && !current.right) {
      // The first miss already scheduled tomorrow's review.
      if (event?.currentTarget.dataset.defer) this.deferred.push(current.rank);
      else this.setData({ queue: core.requeueMiss(queue, index) });
    }
    if (this.unsentCount >= SAVE_EVERY) this.flush();
    this.show(index + 1);
  },
  record(op) {
    this.unsentCount += 1;
    return progress.record(this.store, [op]);
  },
  // Each answer is already on the phone; only the upload is batched.
  flush() {
    this.unsentCount = 0;
    return progress.retry(this.store);
  },
  finish() {
    haptic.done();
    this.stopClip();
    keepGroup(this.store.id, null);
    this.addGroup();
    this.dayDone();
    const extra = core.moreWords(this.vocab, this.planDaily).fresh.length;
    this.setData({ audioFailed: false, done: true, whence: false, current: null, extra, summary: this.summary() });
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    this.bar();
    this.flush();
  },
  setDaily(event) {
    const value = Number(event.currentTarget.dataset.value);
    if (!DAILY_WORDS.includes(value) || value === this.data.daily) return;
    wx.setStorageSync("lq.minutes", value);
    this.setData({ daily: value });
    // Nothing on the page behind may change while the sheet is open, least of all the question.
    if (this.data.current && this.data.index > 0) return wx.showToast({ title: "从下一组开始", icon: "none" });
    this.replan = true;
  },
  login() {
    wx.navigateTo({ url: "/pages/login/index" });
  },
});
