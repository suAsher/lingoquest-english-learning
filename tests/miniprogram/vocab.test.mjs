import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const core = require("../../miniprogram/lib/core");
const progress = require("../../miniprogram/lib/progress");
const event = (dataset) => ({ currentTarget: { dataset } });

async function setup(t) {
  const cache = new Map([["lq.minutes", 5]]);
  const navigations = [];
  const toasts = [];
  const audio = {
    play() {
      wx.plays++;
      if (wx.audioMode === "error") wx.failAudio();
      else if (wx.audioMode !== "pending") wx.endAudio();
    },
    stop() {},
    offEnded() {
      wx.endAudio = null;
    },
    offError() {
      wx.failAudio = null;
    },
    onEnded(fn) {
      wx.endAudio = fn;
    },
    onError(fn) {
      wx.failAudio = fn;
    },
  };
  globalThis.wx = {
    plays: 0,
    getStorageSync: (key) => structuredClone(cache.get(key) ?? ""),
    setStorageSync(key, value) {
      if (key.startsWith("lq.rejected.")) throw new Error("a page recorded something that cannot be saved");
      cache.set(key, structuredClone(value));
    },
    removeStorageSync: (key) => cache.delete(key),
    createInnerAudioContext: () => audio,
    switchTab: ({ url }) => navigations.push(url),
    navigateTo: ({ url }) => navigations.push(url),
    setNavigationBarTitle({ title }) {
      wx.title = title;
    },
    showToast({ title }) {
      toasts.push(title);
    },
    request: ({ success }) =>
      success({
        statusCode: 200,
        data: JSON.parse(
          readFileSync(
            new URL("../../src/vocab/data/words.json", import.meta.url),
            "utf8",
          ),
        ),
      }),
  };
  const page = loadPage("vocab");
  t.after(() => {
    page.onUnload();
    delete globalThis.wx;
    delete globalThis.Page;
  });
  await page.start();
  assert.equal(page.data.error, "");
  return { page, cache, navigations, toasts };
}

function loadPage(name) {
  let definition;
  globalThis.Page = (page) => {
    definition = page;
  };
  const filename = require.resolve(`../../miniprogram/pages/${name}/index.js`);
  delete require.cache[filename];
  require(filename);
  return {
    ...definition,
    data: structuredClone(definition.data),
    setData(patch) {
      Object.assign(this.data, patch);
    },
  };
}

/** Learns every new word and answers every check until the round is over or `stop` says so. */
function play(page, stop = () => false) {
  for (let i = 0; i < 200 && !page.data.done && !stop(page.data.current); i++) {
    const { current } = page.data;
    if (current.type === "intro") page.learn(event({ known: 0 }));
    else {
      page.setData({ heard: true });
      page.pick(event({ rank: current.rank }));
      page.next();
    }
  }
}

test("Today opens the saved test, Me opens the word book, and un-starring clears its reminder", async (t) => {
  const { page, navigations } = await setup(t);
  page.toggleBook(event({ rank: 1 }));
  const today = loadPage("today");
  await today.refresh();
  assert.equal(today.data.error, "");
  assert.equal(today.data.vocab.known, 0);
  assert.match(today.data.vocab.forecast, /含 1 个生词本收藏/);
  const me = loadPage("me");
  await me.onShow();
  assert.equal(me.data.bookCount, 1);
  me.book();
  await page.start();
  assert.equal(page.data.bookRows[0].word, "the");
  assert.equal(page.data.fromMe, true);
  page.toggleBook(event({ rank: 1 }));
  assert.equal(page.data.bookRows.length, 0);
  await page.closeBook();
  assert.equal(page.data.bookRows, null);
  assert.equal(navigations.pop(), "/pages/me/index", "the word book leads back to 我的");
  // Opened on the vocabulary page itself, it stays there.
  await page.start(true);
  page.openBook();
  assert.equal(page.data.fromMe, false);
  await page.closeBook();
  assert.equal(navigations.length, 1);
  today.placement();
  await page.start();
  assert.equal(page.data.placement.phase, "intro");
  page.beginPlacement();
  page.replayPlacement(event({}));
  page.pickPlacement(event({ id: -1 }));
  page.pausePlacement();
  assert.equal(wx.title, undefined, "a tab keeps its own title: another page would inherit it");
  assert.equal(navigations.pop(), "/pages/today/index", "the test leads back to 今天");
  await today.refresh();
  assert.equal(today.data.draft, 1);
  assert.equal(today.data.vocab.forecast, "");
  today.placement();
  await page.start();
  assert.equal(page.data.placement.number, 2);
  assert.deepEqual(navigations, Array(3).fill("/pages/vocab/index"));
  today.onUnload();
});

test("an episode star keeps one original sentence review until removed in the word book", async (t) => {
  const { page, cache, navigations } = await setup(t);
  const rank = 2078;
  const listen = core.applyListenEvent(undefined, {
    type: "review",
    kind: "word",
    id: "work-1",
    line: 3,
    index: rank,
    label: "nervous",
    due: core.addDays(progress.today(), 1),
  });
  const vocab = core.toggleBook(core.createVocabState(), rank);
  cache.set(
    "lq.guest",
    core.serializeProgress({ ...core.createInitialProgress(), listen, vocab }),
  );
  const today = loadPage("today");
  await today.refresh();
  assert.equal(today.data.reviews.length, 1);
  assert.equal(today.data.reviews[0].when, "明天");
  assert.equal(today.data.vocab.forecast, "");
  today.review(event({ index: 0 }));
  assert.deepEqual(navigations, [
    "/pages/episode/index?id=work-1&review=word&index=2078&label=nervous",
  ]);
  await page.start();
  page.openBook();
  assert.match(page.data.bookRows[0].reminder, /原句重听/);
  page.toggleBook(event({ rank }));
  await today.refresh();
  assert.equal(today.data.reviews.length, 0);
  today.onUnload();
});

test("a self-report makes room for another word, a correction never changes the first attempt", async (t) => {
  const { page, navigations } = await setup(t);
  page.learn(event({ known: "1" }));
  assert.equal(page.data.current.rank, 6);
  for (let i = 0; i < 5; i++) page.learn(event({ known: "0" }));
  assert.equal(page.data.current.word.word, "a");
  page.pick(event({ rank: 6 }));
  page.next();
  assert.equal(page.data.current.word.word, "be");
  page.pick(event({ rank: -1 }));
  assert.equal(page.data.current.right, false);
  assert.equal(page.data.current.unknown, true);
  page.next();
  for (let i = 0; i < 3; i++) {
    page.pick(event({ rank: page.data.current.rank }));
    page.next();
  }
  assert.equal(page.data.current.retry, true);
  page.pick(event({ rank: -1 }));
  page.next();
  page.pick(event({ rank: 2 }));
  page.next();
  const result = page.data.summary;
  assert.equal(result.fresh, 5);
  assert.equal(result.known, 1);
  assert.equal(result.correct, 4);
  assert.equal(result.answered, 5);
  assert.equal(result.recovered, 1);
  assert.equal(result.retries, 2);
  assert.deepEqual(
    result.missed.map((word) => word.word),
    ["be"],
  );
  assert.match(result.preview, /明天复习 5 个词/);
  const { progress: saved } = await progress.load();
  assert.equal(saved.vocab.cards[1].pending, true);
  assert.equal(saved.vocab.cards[2].l, 1);
  assert.deepEqual(saved.vocab.log[progress.today()], {
    n: 5,
    r: 5,
    c: 4,
    k: 1,
  });
  await page.start();
  assert.equal(page.data.done, true);
  assert.equal(page.data.queue.length, 0);
  // The day is complete, and more is there for whoever wants it.
  assert.equal(page.data.extra, 5);
  await page.learnMore();
  assert.equal(page.data.done, false);
  assert.equal(page.data.current.rank, 7);
  assert.equal(page.data.current.steps, 5);
  play(page);
  assert.equal(page.data.done, true);
  page.listen();
  assert.deepEqual(navigations, ["/pages/listen/index"]);
});

test("word audio is opt-in, remembered, and never needed for text answers", async (t) => {
  const { page } = await setup(t);
  assert.equal(wx.plays, 0);
  page.learn(event({ known: 0 }));
  assert.equal(wx.plays, 0);
  page.playWord();
  assert.equal(wx.plays, 1);
  page.toggleAudio();
  page.learn(event({ known: 0 }));
  assert.ok(wx.plays >= 2);
  const reopened = loadPage("vocab");
  await reopened.start();
  assert.equal(reopened.data.autoRead, true);
  reopened.toggleAudio();
  const before = wx.plays;
  reopened.pick(event({ rank: reopened.data.current.rank }));
  assert.equal(reopened.data.answered, true);
  reopened.next();
  reopened.onHide();
  await reopened.onShow();
  assert.equal(reopened.data.autoRead, false);
  assert.equal(wx.plays, before);
  reopened.onUnload();
});

test("manual placement waits for a successful tap on each listening question", async (t) => {
  const { page } = await setup(t);
  page.beginPlacement();
  assert.equal(wx.plays, 0);
  page.pickPlacement(event({ id: -1 }));
  assert.equal(page.data.placement.number, 1);
  page.replayPlacement(event({}));
  page.pickPlacement(event({ id: -1 }));
  assert.equal(page.data.placement.number, 2);
  assert.equal(wx.plays, 1);
  assert.equal(page.data.heard, false);
});

test("a repeated miss can wait until tomorrow without erasing the other retry", async (t) => {
  const { page } = await setup(t);
  for (let i = 0; i < 5; i++) page.learn(event({ known: 0 }));
  for (let i = 0; i < 2; i++) {
    page.pick(event({ rank: -1 }));
    page.next();
  }
  play(page, (current) => current.retry);
  assert.equal(page.data.current.rank, 1);
  assert.equal(page.data.current.retry, true);
  page.pick(event({ rank: -1 }));
  page.next(event({ defer: 1 }));
  assert.equal(page.data.current.rank, 2);
  play(page);
  const result = page.data.summary;
  assert.equal(result.retries, 2);
  assert.equal(result.recovered, 1);
  assert.deepEqual(result.missed.map((w) => w.deferred), [true, false]);
  const day = progress.today();
  const { progress: saved } = await progress.load();
  assert.deepEqual(saved.vocab.log[day], { n: 5, r: 5, c: 3 });
  assert.equal(saved.vocab.cards[1].d, core.addDays(day, 1));
  assert.equal(saved.vocab.cards[1].l, 1);

  page.onHide();
  await page.onShow();
  assert.deepEqual(page.data.summary, result);
  const reopened = loadPage("vocab");
  await reopened.start();
  const daily = reopened.data.summary;
  assert.equal(daily.daily, true);
  assert.equal(daily.fresh, 5);
  assert.equal(daily.known, 0);
  assert.equal(daily.answered, 5);
  assert.equal(daily.correct, 3);
  assert.deepEqual(daily.missed, []);
  reopened.onUnload();
});

test("completed summaries never leak across plan or account changes", async (t) => {
  const { page, cache } = await setup(t);
  play(page);
  cache.set("lq.minutes", 10);
  await page.onShow();
  assert.equal(page.data.summary, null);
  assert.equal(page.data.current.steps, 5);
  play(page);
  assert.equal(page.data.summary.fresh, 5);
  progress.reset();
  cache.delete("lq.guest");
  await page.onShow();
  assert.equal(page.data.summary, null);
  assert.equal(page.data.current.steps, 10);
});

test("pauses and resumes the 58-question test including a sentence in progress", async (t) => {
  const { page, cache } = await setup(t);
  page.toggleAudio();
  cache.set("lq.startPlacement", true);
  await page.start();
  assert.equal(page.data.placement.phase, "intro");
  page.beginPlacement();
  const skip = () => page.pickPlacement(event({ id: -1 }));
  skip();
  page.pausePlacement();
  assert.match(page.data.placementLabel, /继续定级 · 1\/58/);
  await page.start();
  page.openPlacement();
  assert.equal(page.data.placement.number, 2);
  for (let i = 1; i < 24; i++) skip();
  for (let i = 0; i < 24; i++)
    page.pickPlacement(event({ id: page.sample.sight[i] }));
  for (let i = 0; i < 4; i++) skip();
  page.toggleToken(event({ id: 0 }));
  page.pausePlacement();
  await page.start();
  page.openPlacement();
  assert.equal(page.data.placement.board.built[0].text, "My");
  for (const id of [1, 2, 3]) page.toggleToken(event({ id }));
  page.pickPlacement(event({ id: 0 }));
  for (let i = 0; i < 5; i++) skip();
  assert.equal(page.data.placement.result.sentences.correct, 1);
  page.pausePlacement();
  page.openPlacement();
  assert.equal(page.data.placement.result.startRank, 2001);
  const save = wx.setStorageSync;
  wx.setStorageSync = () => {
    throw new Error("full");
  };
  await page.applyPlacement();
  assert.equal(page.data.placement.phase, "result");
  assert.equal(cache.has(core.placementDraftKey()), true);
  wx.setStorageSync = save;
  await page.applyPlacement();
  assert.equal(page.data.current.rank, 2001);
  const { progress: saved } = await progress.load();
  assert.equal(saved.vocab.placements.length, 1);
  assert.equal(saved.vocab.startRank, 2001);
  assert.equal(cache.has(core.placementDraftKey()), false);
});

test("runs due listening and sentence reviews before new words", async (t) => {
  const { page, cache } = await setup(t);
  const today = progress.today();
  const vocab = {
    ...core.createVocabState(),
    cards: { 1: { s: 5, d: today, l: 0 }, 2: { s: 2, d: today, l: 0 } },
  };
  cache.set(
    "lq.guest",
    core.serializeProgress({ ...core.createInitialProgress(), vocab }),
  );
  await page.start();
  assert.equal(page.data.current.kind, "build");
  assert.equal(wx.plays, 0);
  page.pick(event({ rank: -1 }));
  assert.equal(page.data.answered, false);
  page.playExample();
  for (const id of [0, 1, 2, 3]) page.toggleToken(event({ id }));
  page.pick(event({ rank: 0 }));
  assert.equal(page.data.current.right, true);
  page.next();
  assert.equal(page.data.current.kind, "sound");
  assert.equal(wx.plays, 1);
  page.pick(event({ rank: 2 }));
  assert.equal(page.data.answered, false);
  page.playWord();
  page.pick(event({ rank: 2 }));
  page.next();
  assert.equal(page.data.current.type, "intro");
});

test("starting the day goes straight to yesterday's misses and stars", async (t) => {
  const { page, cache } = await setup(t);
  const yesterday = core.addDays(progress.today(), -1);
  let vocab = core.createVocabState();
  for (const rank of [1, 3, 44])
    vocab = core.answer(
      core.introduce(vocab, rank, yesterday),
      rank,
      rank !== 44,
      yesterday,
    );
  vocab = core.toggleBook(vocab, 3, yesterday);
  assert.equal(
    core.studyToday(
      { ...core.createInitialProgress(), vocab },
      progress.today(),
      5,
    ).vocab.priority,
    2,
  );
  cache.set(
    "lq.guest",
    core.serializeProgress({ ...core.createInitialProgress(), vocab }),
  );
  await page.start();
  assert.equal(page.data.current.rank, 44);
  assert.equal(page.data.current.label, "上次答错");
  page.pick(event({ rank: 44 }));
  page.next();
  assert.equal(page.data.current.rank, 3);
  assert.equal(page.data.current.label, "生词本复习");
});

test("a failed sound or listening placement question is never scored, even after a pause", async (t) => {
  const { page, cache, toasts } = await setup(t);
  page.toggleAudio();
  page.beginPlacement();
  wx.audioMode = "error";
  page.pickPlacement(event({ id: -1 }));
  assert.equal(page.data.placement.number, 2);
  assert.equal(page.data.audioFailed, true);
  page.pickPlacement(event({ id: -1 }));
  page.pausePlacement();
  page.openPlacement();
  assert.equal(page.data.placement.number, 2);
  assert.deepEqual(cache.get(page.draftKey).sound, [null]);
  wx.audioMode = "pending";
  page.replayPlacement();
  page.pickPlacement(event({ id: page.sample.sound[1] }));
  assert.equal(page.data.placement.number, 2);
  const late = wx.endAudio;
  page.replayPlacement();
  late();
  assert.equal(page.data.heard, false);
  wx.audioMode = "ok";
  wx.endAudio();
  page.pickPlacement(event({ id: page.sample.sound[1] }));
  assert.equal(page.draft.sound[1], true);
  for (let i = 2; i < 48; i++) {
    if (i === 47) wx.audioMode = "error";
    page.pickPlacement(event({ id: -1 }));
  }
  assert.equal(page.data.placement.phase, "listening");
  page.pickPlacement(event({ id: -1 }));
  assert.equal(page.data.placement.number, 49);
  assert.deepEqual(page.draft.listening, []);
  wx.audioMode = "ok";
  page.replayPlacement();
  page.pickPlacement(event({ id: core.placementListening[0].answer }));
  assert.deepEqual(page.draft.listening, [true]);
  assert.deepEqual(toasts, []);
});

test("blocked audio leaves listening due and allows text practice without toasts", async (t) => {
  const { page, cache, navigations, toasts } = await setup(t);
  page.toggleAudio();
  const d = progress.today();
  const vocab = {
    ...core.createVocabState(),
    cards: {
      1: { s: 5, d, l: 0 },
      2: { s: 2, d, l: 0 },
      3: { s: 3, d, l: 0 },
    },
  };
  cache.set(
    "lq.guest",
    core.serializeProgress({ ...core.createInitialProgress(), vocab }),
  );
  wx.audioMode = "error";
  await page.start();
  assert.equal(page.data.current.kind, "build");
  page.pick(event({ rank: -1 }));
  assert.equal(page.data.answered, false);
  page.textFirst();
  assert.equal(page.data.current.kind, "cloze");
  assert.equal(page.data.current.prompt, "读句填词");
  assert.equal(page.data.audioFailed, false);
  assert.equal(wx.endAudio, null);
  page.pick(event({ rank: 3 }));
  assert.equal(page.data.current.right, true);
  assert.equal(page.tally.answered, 1);
  assert.deepEqual(
    page.data.queue.slice(-2).map((item) => item.rank),
    [1, 2],
  );
  page.show(page.data.queue.length - 1);
  assert.equal(page.data.current.kind, "sound");
  assert.equal(wx.endAudio, null);
  page.pick(event({ rank: -1 }));
  page.pauseAudio();
  assert.equal(page.tally.answered, 1);
  assert.deepEqual(navigations, ["/pages/today/index"]);
  const { progress: saved } = await progress.load();
  assert.deepEqual(core.dueRanks(saved.vocab, d), [1, 2]);
  wx.audioMode = "ok";
  page.playWord();
  page.pick(event({ rank: 2 }));
  assert.equal(page.data.current.right, true);
  assert.deepEqual(toasts, []);
});

test("ten new words a day show one introduction per word and counts checks separately", async (t) => {
  const { page, cache } = await setup(t);
  cache.set("lq.minutes", 10);
  await page.start();
  const step = () => [page.data.current.step, page.data.current.steps];
  assert.deepEqual(step(), [1, 10]);
  page.learn(event({ known: 1 }));
  assert.deepEqual(step(), [1, 10]);
  assert.equal(page.data.current.rank, 11);
  for (let i = 0; i < 10; i++) page.learn(event({ known: 0 }));
  assert.equal(page.data.current.label, "新词自测");
  assert.deepEqual(step(), [1, 10]);
  page.pick(event({ rank: -1 }));
  page.next();
  assert.deepEqual(step(), [2, 10]);
  assert.ok(page.data.queue.some((item) => item.retry));
});

test("a tab switch keeps the next new word and a missed answer without recording twice", async (t) => {
  const { page } = await setup(t);
  page.learn(event({ known: 0 }));
  page.toggleBook(event({ rank: 2 }));
  page.onHide();
  await page.onShow();
  assert.equal(page.data.current.rank, 2);
  assert.equal(page.data.current.step, 2);
  assert.equal(page.data.starred, true);
  for (let i = 0; i < 4; i++) page.learn(event({ known: 0 }));
  page.pick(event({ rank: -1 }));
  page.onHide();
  await page.onShow();
  assert.equal(page.data.answered, true);
  assert.equal(page.data.current.right, false);
  page.pick(event({ rank: 1 }));
  assert.equal(page.tally.answered, 1);
  page.next();
  play(page);
  assert.equal(page.data.summary.recovered, 1);
  assert.equal(page.data.summary.correct, 4);
});

test("a changed owner, day, plan or external update rebuilds the current round", async (t) => {
  const { page, cache } = await setup(t);
  page.learn(event({ known: 0 }));
  assert.equal(page.data.current.rank, 2);
  progress.reset();
  await page.onShow();
  // The same person on the same day goes on where the group was left.
  assert.equal(page.data.current.rank, 2);
  cache.delete("lq.vocab.group.guest");
  progress.reset();
  await page.onShow();
  assert.equal(page.data.current.rank, 1);
  assert.equal(page.data.current.type, "choice");
  page.day = "2000-01-01";
  await page.onShow();
  assert.equal(page.day, progress.today());
  cache.set("lq.minutes", 10);
  await page.onShow();
  assert.equal(
    page.data.queue.filter((item) => item.kind === "intro").length,
    9,
  );
  const vocab = core.answer(page.vocab, 1, true, progress.today());
  cache.set(
    "lq.guest",
    core.serializeProgress({ ...core.createInitialProgress(), vocab }),
  );
  await page.onShow();
  assert.equal(page.data.current.rank, 2);
  assert.equal(page.data.current.type, "intro");
});

test("a listening review resumes a partially built sentence and deferring never autoplays", async (t) => {
  const { page, cache } = await setup(t);
  page.toggleAudio();
  const d = progress.today();
  const vocab = {
    ...core.createVocabState(),
    cards: { 1: { s: 5, d, l: 0 } },
  };
  cache.set(
    "lq.guest",
    core.serializeProgress({ ...core.createInitialProgress(), vocab }),
  );
  await page.start();
  assert.equal(page.data.current.kind, "build");
  assert.equal(page.data.heard, true);
  page.toggleToken(event({ id: 0 }));
  page.onHide();
  await page.onShow();
  assert.equal(page.data.current.board.built[0].text, "Please");
  page.toggleToken(event({ id: 0 }));
  page.textFirst();
  assert.equal(page.data.current.type, "intro");
  assert.equal(wx.endAudio, null);
  play(page, (current) => current.kind === "build");
  assert.equal(page.data.current.kind, "build");
  assert.equal(wx.endAudio, null);
  page.pick(event({ rank: -1 }));
  assert.equal(page.tally.answered, 5);
  page.playExample();
  assert.equal(page.data.heard, true);
});

test("Today offers to finish a correction before opening the actual recap", async (t) => {
  const { page } = await setup(t);
  play(page, (current) => current.type === "choice" && current.rank === 5);
  page.pick(event({ rank: -1 }));
  page.next();
  page.onHide();
  const today = loadPage("today");
  await today.refresh();
  assert.equal(today.data.vocabAction, "继续重练");
  assert.equal(today.data.focus.action, "继续重练");
  today.onHide();
  await page.onShow();
  page.pick(event({ rank: 5 }));
  page.next();
  page.onHide();
  await today.refresh();
  assert.equal(today.data.vocabAction, "看小结");
  assert.equal(today.data.vocabDetail, "新学 5 个");
  today.onUnload();
});

test("without sound the level test gives a reading result, then adds listening later", async (t) => {
  const { page, cache } = await setup(t);
  page.openPlacement();
  page.beginPlacement(event({ order: "text" }));
  assert.equal(page.data.placement.phase, "sight");
  assert.equal(page.data.placement.total, 30);
  const plays = wx.plays;
  for (let i = 0; i < 24; i++) page.pickPlacement(event({ id: i < 6 ? page.sample.sight[i] : -1 }));
  for (let i = 0; i < 6; i++) page.pickPlacement(event({ id: -1 }));
  assert.equal(page.data.placement.reading, true);
  assert.equal(page.data.placement.result.startRank, 301);
  assert.equal(wx.plays, plays, "no sound may be needed");
  await page.applyPlacement();
  assert.equal(page.data.current.rank, 301);
  assert.equal(page.data.placementLabel, "补测听力 · 28 题");
  page.openPlacement();
  assert.equal(page.data.placement.phase, "sound");
  assert.equal(page.data.placement.number, 31);
  for (let i = 0; i < 28; i++) {
    page.setData({ heard: true });
    page.pickPlacement(event({ id: -1 }));
  }
  assert.equal(page.data.placement.reading, false);
  await page.applyPlacement();
  assert.equal(cache.has(core.placementDraftKey()), false);
  const { progress: saved } = await progress.load();
  assert.deepEqual(saved.vocab.placements.map((p) => p.listening.answered), [0, 4]);
});

test("grammar words are asked in their example, retried as a blank, and known words offer a test", async (t) => {
  const { page } = await setup(t);
  page.learn(event({ known: "0" }));
  for (let i = 0; i < 4; i++) page.learn(event({ known: "1" }));
  assert.equal(page.data.easy, true);
  for (let i = 0; i < 4; i++) page.learn(event({ known: "0" }));
  const card = page.data.current;
  assert.equal(card.word.word, "the");
  assert.equal(card.context.filter((part) => part.hit).length, 1);
  assert.equal(card.context.map((part) => part.text).join(""), card.word.example);
  page.pick(event({ rank: -1 }));
  page.next(event({}));
  play(page, (current) => current.retry);
  assert.equal(page.data.current.retry, true);
  assert.equal(page.data.current.showWord, false);
  assert.match(page.data.current.sentence, /_____/);
  assert.ok(page.data.current.options.some((option) => option.text === "the"));
  page.skipAhead();
  assert.equal(page.data.easy, false);
  assert.equal(page.data.placement.phase, "sight");
});

test("a used word keeps its slot and cannot be tapped by accident", () => {
  const { sentenceBoard } = require("../../miniprogram/pages/vocab/board");
  const empty = sentenceBoard("My name is Lin.", 3);
  const one = sentenceBoard("My name is Lin.", 3, [empty.slots[0].id]);
  assert.deepEqual(one.slots.map((s) => s.id), empty.slots.map((s) => s.id));
  assert.deepEqual(one.slots.map((s) => s.used), [true, false, false, false]);
  assert.equal(one.bank.length, 3);
});
