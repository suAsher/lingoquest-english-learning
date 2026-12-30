// Steps from the 2026-12-26 retest report, played on the real pages with guest storage.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const event = (dataset) => ({ currentTarget: { dataset } });
const settle = () => new Promise((resolve) => setImmediate(resolve));

function setup(t, record = {}) {
  for (const file of Object.keys(require.cache))
    if (file.includes("/miniprogram/")) delete require.cache[file];
  const storage = new Map();
  const player = {
    play() {}, stop() {}, offEnded() {}, offError() {},
    onEnded(fn) { this.end = fn; },
    onError() {},
  };
  globalThis.wx = {
    getStorageSync: (key) => structuredClone(storage.get(key) ?? ""),
    setStorageSync(key, value) {
      if (key.startsWith("lq.rejected.")) throw new Error("a page recorded something that cannot be saved");
      storage.set(key, structuredClone(value));
    },
    removeStorageSync: (key) => storage.delete(key),
    createInnerAudioContext: () => player,
    setNavigationBarTitle() {}, pageScrollTo() {}, navigateBack() {}, showToast() {},
    navigateTo() {},
  };
  t.after(() => {
    delete globalThis.wx;
    delete globalThis.Page;
  });
  const core = require("../../miniprogram/lib/core");
  storage.set("lq.guest", core.serializeProgress({ ...core.createInitialProgress(), ...record }));
  const page = (name) => {
    let definition;
    globalThis.Page = (value) => { definition = value; };
    const file = require.resolve("../../miniprogram/pages/" + name + "/index.js");
    delete require.cache[file];
    require(file);
    return {
      ...definition, data: structuredClone(definition.data),
      setData(patch) { Object.assign(this.data, patch); },
    };
  };
  return { core, page, storage, saved: () => core.parseProgress(storage.get("lq.guest")) };
}

/** Finishes the blind listen so that the transcript can be opened. */
const studied = (core, id) =>
  core.applyListenEvent(undefined, { type: "blind", id, day: "2026-12-25", plays: 1, answered: 2, correct: 2 });

async function tap(page, text, word) {
  const line = page.data.lines.findIndex((item) => item.en.includes(text));
  const part = page.data.lines[line].parts.find((item) => item.word && item.text === word);
  await page.lookup(event({ token: word, line, at: part.at }));
  return page.data.selection;
}

test("either word of held … up saves one phrase, and every later view keeps its meaning", async (t) => {
  const { core, page, saved } = setup(t);
  const listen = studied(core, "career-1");
  wx.setStorageSync("lq.guest", core.serializeProgress({ ...core.createInitialProgress(), listen }));
  const episode = page("episode");
  await episode.onLoad({ id: "career-1" });
  const up = await tap(episode, "held everything up", "up");
  assert.deepEqual([up.token, up.definition, up.word.word, up.starred], ["hold up", "拖延，耽误", "hold", false]);
  episode.starWord();
  const held = await tap(episode, "held everything up", "held");
  assert.equal(held.starred, true, "the other word shares the saved state");
  episode.onUnload();

  const { vocab, listen: after } = saved();
  assert.equal(vocab.book.length, 1);
  const [review] = after.episodes["career-1"].reviews;
  assert.equal(review.label, "hold up");

  const words = page("vocab");
  await words.start();
  words.openBook();
  assert.deepEqual(words.data.bookRows.map((row) => [row.word, row.zh, row.base]), [["hold up", "拖延，耽误", "hold"]]);
  words.onUnload();

  const again = page("episode");
  await again.onLoad({ id: "career-1", review: "word", index: String(review.index) });
  assert.equal(again.data.review.label, "hold up");
  again.setData({ plays: 1 });
  await again.showMeaning();
  assert.equal(again.data.meaning, "拖延，耽误");
  again.finishReview();
  again.onUnload();
  // The book still explains the phrase after its review is done.
  assert.deepEqual(saved().vocab.bookAs, { [review.index]: { term: "hold up", zh: "拖延，耽误" } });
});

test("a word saved by 0.29 is reviewed with the meaning of its phrase", async (t) => {
  const { core, page } = setup(t);
  const find = await require("../../miniprogram/lib/content").wordFinder();
  const { rank } = find("held");
  const listen = core.applyListenEvent(studied(core, "career-1"), {
    type: "review", kind: "word", id: "career-1", index: rank, label: "hold", due: "2026-12-26",
    line: require("../../src/listen/data/career.json").episodes[0].lines.findIndex((l) => l.en.includes("held everything up")),
  });
  wx.setStorageSync("lq.guest", core.serializeProgress({
    ...core.createInitialProgress(), listen, vocab: core.toggleBook(core.createVocabState(), rank),
  }));
  const episode = page("episode");
  await episode.onLoad({ id: "career-1", review: "word", index: String(rank) });
  assert.equal(episode.data.error, "");
  assert.equal(episode.data.review.label, "hold up");
  episode.setData({ plays: 1 });
  await episode.showMeaning();
  assert.equal(episode.data.meaning, "拖延，耽误");
  episode.onUnload();
});

test("the four words of the deadline call are explained as used there", async (t) => {
  const { core, page } = setup(t);
  wx.setStorageSync("lq.guest", core.serializeProgress({ ...core.createInitialProgress(), listen: studied(core, "career-2") }));
  const episode = page("episode");
  await episode.onLoad({ id: "career-2" });
  const willing = await tap(episode, "Would you be willing", "willing");
  assert.equal(willing.definition, "愿意的");
  // The list files it under "will", which is another word, so it is kept by its sentence.
  assert.deepEqual([willing.loose, willing.as, willing.starred], [true, { term: "willing", zh: "愿意的" }, false]);
  episode.starWord();
  assert.equal(episode.data.selection.starred, true);
  assert.match((await tap(episode, "provided we get", "provided")).definition, /前提/);
  assert.match((await tap(episode, "still hit March", "hit")).definition, /赶上/);
  assert.match((await tap(episode, "so straight with me", "straight")).definition, /坦率/);
  assert.equal((await tap(episode, "cutting corners", "corners")).token, "cut corners");
  episode.onUnload();
});

test("the summary counts what was chosen early and what of it was right", async (t) => {
  const { core, page } = setup(t);
  const episode = page("episode");
  await episode.onLoad({ id: "career-2" });
  const [first, second] = episode.data.questions;
  episode.pick(event({ q: 0, o: first.answer }));
  episode.pick(event({ q: 1, o: (second.answer + 1) % 3 }));
  episode.setData({ plays: 1 });
  episode.submit();
  assert.deepEqual([episode.data.early, episode.data.guessed, episode.data.correct], [2, 1, 1]);
  assert.ok(!episode.data.episode.scene.includes("积分"), "the summary must not answer question one");
  episode.onUnload();
});

test("dictation and word order say what is actually wrong", async (t) => {
  setup(t);
  const { feedback } = require("../../miniprogram/pages/drills/tasks");
  assert.match(feedback({ answer: "honest corners" }, "honset corners").message, /看看 e 和 s 的顺序/);
  assert.equal(feedback({ answer: "core phase" }, "Core, phase.").ok, true);
  const card = { arrange: true, reference: "I'll put together a short report for the team." };
  const other = feedback(card, "I'll put a short report together for the team");
  assert.equal(other.ok, false);
  assert.match(other.message, /英语里也说得通/);
  assert.equal(feedback(card, "I'll put together a short report for the team").ok, true);
});

test("looking back at the text keeps practising the one wrong question", async (t) => {
  const { core, page } = setup(t);
  const reader = page("reader");
  await reader.onLoad({ id: "my-morning" });
  assert.equal(reader.data.passage?.titleZh, "我的早晨");
  reader.go(event({ step: "questions" }));
  const [first, second] = reader.data.passage.questions;
  reader.choose(event({ q: 0, o: first.answer }));
  reader.choose(event({ q: 1, o: (second.answer + 1) % second.options.length }));
  reader.check();
  reader.redoWrong();
  reader.choose(event({ q: 1, o: second.answer }));
  reader.go(event({ step: "read" }));
  assert.equal(reader.data.retryCount, 1);
  assert.ok(reader.data.retry, "the text still belongs to the correction");
  reader.go(event({ step: "questions" }));
  assert.deepEqual(reader.data.retry, [false, true]);
  assert.equal(reader.data.choices[1], second.answer);
  assert.equal(reader.data.submitted, false);
  reader.check();
  assert.equal(reader.data.mistakes, 0);
  reader.go(event({ step: "read" }));
  assert.equal(reader.data.retry, null, "a finished correction shows everything again");
  reader.onUnload?.();
  assert.ok(core);
});

test("a level test begun with sound can go on with its reading half", async (t) => {
  const { core, page, storage } = setup(t);
  storage.set(core.placementDraftKey(), {
    seed: 5, sound: [true], sight: [], listening: [], sentences: [], built: [],
  });
  const words = page("vocab");
  await words.start();
  assert.equal(words.data.placementLabel, "继续定级 · 1/58");
  words.openPlacement();
  assert.equal(words.data.placement.canSwitch, true);
  words.readFirst();
  assert.deepEqual(
    [words.data.placement.phase, words.data.placement.number, words.data.placement.total, words.data.placement.canSwitch],
    ["sight", 1, 30, false],
  );
  for (let i = 0; i < 30; i++) words.pickPlacement(event({ id: -1 }));
  assert.equal(words.data.placement.reading, true);
  assert.equal(words.data.placement.result.heard, 0, "one heard word is not a listening result");
  assert.equal(words.data.placement.listeningLeft, 27);
  words.continueListening();
  assert.deepEqual([words.data.placement.phase, words.data.placement.number], ["sound", 32]);
  words.onUnload();
  await settle();
});

// First tries and help, from the product requirements of 2026-12-26.
test("the first listen keeps its result, and answers chosen early or after reading are marked", async (t) => {
  const { page, saved } = setup(t);
  const first = page("episode");
  await first.onLoad({ id: "career-2" });
  const [one, two] = first.data.questions;
  first.pick(event({ q: 0, o: one.answer }));
  first.setData({ interrupted: true, plays: 0 });
  first.readInstead();
  first.onUnload();
  // Leaving after reading the transcript does not clear the mark.
  const again = page("episode");
  await again.onLoad({ id: "career-2" });
  again.setData({ plays: 1 });
  again.pick(event({ q: 1, o: (two.answer + 1) % 3 }));
  again.submit();
  let { b0, b1 } = saved().evidence.items["career-2"];
  assert.deepEqual([b0.first.ok, b0.first.aids], [true, ["early", "text"]]);
  assert.deepEqual([b1.first.ok, b1.first.aids, b1.tries], [false, ["text"], 1]);
  again.onUnload();

  const review = page("episode");
  await review.onLoad({ id: "career-2", review: "blind", index: "1" });
  review.setData({ plays: 1 });
  review.pick(event({ q: 0, o: two.answer }));
  review.submit();
  ({ b0, b1 } = saved().evidence.items["career-2"]);
  assert.deepEqual([b1.first.ok, b1.last.ok, b1.tries], [false, true, 2]);
  assert.equal(b0.tries, 1);
  review.onUnload();
});

test("a pattern the learner judged right is not counted as checked", async (t) => {
  const { core, page, saved } = setup(t);
  wx.setStorageSync("lq.guest", core.serializeProgress({ ...core.createInitialProgress(), listen: studied(core, "work-1") }));
  const drills = page("drills");
  await drills.onLoad({ id: "work-1", kind: "pattern" });
  for (let i = 0; i < 9; i++) {
    const { card } = drills.data;
    if (i === 1) {
      drills.input({ detail: { value: "Let me show you the best way there." } });
      drills.submit();
      assert.equal(drills.data.result.self, true);
      drills.next(event({ ok: "1" }));
    } else if (!card.arrange && i !== 2) {
      drills.input({ detail: { value: card.reference } });
      drills.submit();
      drills.next(event({}));
    } else {
      drills.reveal();
      drills.next(event({}));
    }
  }
  assert.match(drills.data.summary, /第一次答对 4 \/ 9，另有 1 题你判断意思对/);
  const { pattern } = saved().listen.episodes["work-1"];
  assert.deepEqual(pattern, { items: 9, firstTry: 4, self: 1 });
  const { p0, p1, p2, p4 } = saved().evidence.items["work-1"];
  assert.deepEqual([p0.first.ok, p0.first.aids], [false, ["answer"]]);
  assert.deepEqual([p1.first.ok, p1.first.self], [null, true]);
  assert.deepEqual(p2.first.aids, ["answer"]);
  assert.deepEqual([p4.first.ok, p4.first.aids], [true, undefined]);
  drills.onUnload();
});

test("the single word can be saved next to its phrase and is reviewed with its own meaning", async (t) => {
  const { core, page, saved } = setup(t);
  wx.setStorageSync("lq.guest", core.serializeProgress({ ...core.createInitialProgress(), listen: studied(core, "career-1") }));
  const episode = page("episode");
  await episode.onLoad({ id: "career-1" });
  const held = await tap(episode, "held everything up", "held");
  assert.deepEqual([held.inPhrase, held.common], [true, false]);
  episode.starWord();
  episode.starWord(event({ plain: "1" }));
  assert.deepEqual([episode.data.selection.starred, episode.data.selection.wordStarred], [true, true]);
  const common = await tap(episode, "held everything up", "payment");
  assert.equal(common.common, true);
  assert.match(common.zh, /支付那部分/);
  episode.onUnload();

  const me = page("me");
  await me.onShow();
  const waiting = me.data.reviews.filter((item) => item.kind === "word");
  assert.deepEqual(waiting.map((item) => item.label), ["hold up", "hold"]);
  const urls = [];
  wx.navigateTo = ({ url }) => urls.push(url);
  for (const item of waiting) me.review(event({ index: me.data.reviews.indexOf(item) }));
  const meanings = [];
  for (const url of urls) {
    const review = page("episode");
    await review.onLoad(Object.fromEntries([...new URL("https://x" + url).searchParams].map(([k, v]) => [k, encodeURIComponent(v)])));
    review.setData({ plays: 1 });
    await review.showMeaning();
    meanings.push([review.data.reviewTitle, review.data.meaning]);
    review.finishReview();
    review.onUnload();
  }
  assert.deepEqual(meanings, [["hold up", "拖延，耽误"], ["hold", "拿着；握住"]]);
  // Both were practised before their day, so both still wait for it.
  assert.equal(core.episodeReviews("career-1", saved().listen.episodes["career-1"]).length, 2);
  // Both stay in the word book, and removing one leaves the other.
  const words = page("vocab");
  await words.start();
  words.openBook();
  assert.deepEqual(words.data.bookRows.map((row) => row.word), ["hold up", "hold"]);
  const [phrase] = words.data.bookRows;
  words.toggleBook(event({ rank: phrase.rank, key: phrase.key }));
  assert.deepEqual(words.data.bookRows.map((row) => row.word), ["hold"]);
  words.onUnload();
});

test("a word saved under another entry before 0.30 can still be finished", async (t) => {
  const { core, page, saved } = setup(t);
  const find = await require("../../miniprogram/lib/content").wordFinder();
  const { rank, word } = find("willing");
  const lines = require("../../src/listen/data/career.json").episodes[1].lines;
  const listen = core.applyListenEvent(studied(core, "career-2"), {
    type: "review", kind: "word", id: "career-2", index: rank, label: word, due: "2026-12-26",
    line: lines.findIndex((line) => line.en.includes("be willing")),
  });
  wx.setStorageSync("lq.guest", core.serializeProgress({
    ...core.createInitialProgress(), listen, vocab: core.saveToBook(core.createVocabState(), rank),
  }));
  const review = page("episode");
  await review.onLoad({ id: "career-2", review: "word", index: String(rank) });
  assert.equal(review.data.reviewTitle, "willing");
  review.setData({ plays: 1 });
  await review.showMeaning();
  assert.equal(review.data.meaning, "愿意的");
  review.finishReview();
  review.onUnload();
  assert.equal(saved().listen.episodes["career-2"].reviews, undefined);
});

test("answers chosen while correcting are still there after leaving", async (t) => {
  const { page, saved } = setup(t);
  let reader = page("reader");
  await reader.onLoad({ id: "my-morning" });
  reader.go(event({ step: "read" }));
  reader.translate(event({ index: 0 }));
  reader.go(event({ step: "questions" }));
  const [first, second] = reader.data.passage.questions;
  const miss = (q) => (q.answer + 1) % q.options.length;
  reader.choose(event({ q: 0, o: miss(first) }));
  reader.onUnload?.();
  // An unfinished first attempt comes back too.
  reader = page("reader");
  await reader.onLoad({ id: "my-morning" });
  assert.deepEqual(reader.data.choices, [miss(first), -1]);
  reader.choose(event({ q: 1, o: miss(second) }));
  reader.check();
  reader.redoWrong();
  reader.choose(event({ q: 1, o: second.answer }));
  reader.onUnload?.();

  reader = page("reader");
  await reader.onLoad({ id: "my-morning", retry: "1" });
  assert.deepEqual([reader.data.choices, reader.data.canSubmit], [[-1, second.answer], false]);
  reader.choose(event({ q: 0, o: first.answer }));
  reader.check();
  const { q0, q1 } = saved().evidence.items["my-morning"];
  // The sentence that was translated belongs to neither question.
  for (const entry of [q0, q1])
    assert.deepEqual([entry.first.ok, entry.first.aids, entry.last.ok, entry.tries], [false, undefined, true, 2]);
  reader.onUnload?.();
});
