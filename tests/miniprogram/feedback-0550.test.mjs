// From the report on the trial version 0.55.0: work left half done goes on, and every page tells
// the same story about the same question.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const event = (dataset = {}) => ({ currentTarget: { dataset } });
const typed = (value) => ({ detail: { value } });
const TEXT = "new-coworker";

function setup(t, now = new Date(2026, 11, 30, 20)) {
  const storage = new Map();
  const state = { urls: [], storage };
  t.mock.timers.enable({ apis: ["Date"], now: now.getTime() });
  globalThis.wx = {
    getStorageSync: (key) => structuredClone(storage.get(key) ?? ""),
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    removeStorageSync: (key) => storage.delete(key),
    navigateTo: ({ url }) => state.urls.push(url),
    redirectTo: ({ url }) => state.urls.push(url),
    navigateBack() {}, switchTab() {}, pageScrollTo() {}, setNavigationBarTitle() {}, showToast() {},
    createInnerAudioContext: () => ({ play() {}, stop() {}, offEnded() {}, offError() {}, onEnded() {}, onError() {} }),
  };
  for (const file of Object.keys(require.cache)) if (file.includes("/miniprogram/")) delete require.cache[file];
  state.core = require("../../miniprogram/lib/core");
  state.progress = require("../../miniprogram/lib/progress");
  state.day = require("../../miniprogram/lib/day");
  t.after(() => { state.progress.reset(); delete globalThis.wx; delete globalThis.Page; });
  state.page = (name) => {
    let definition;
    globalThis.Page = (value) => { definition = value; };
    const file = require.resolve(`../../miniprogram/pages/${name}.js`);
    delete require.cache[file];
    require(file);
    return { ...definition, data: structuredClone(definition.data), setData(patch, done) { Object.assign(this.data, patch); if (done) done(); } };
  };
  state.record = (...ops) => state.progress.record(state.progress.open(), ops);
  state.saved = async () => (await state.progress.load(false, state.progress.open())).progress;
  return state;
}
const reader = async (state, query = { id: TEXT }) => { const page = state.page("reader/index"); await page.onLoad(query); return page; };
/** Reads the text and answers: `right` tells which questions are right. */
async function read(state, right) {
  const page = await reader(state);
  page.go(event({ step: "questions" }));
  page.data.passage.questions.forEach(({ answer, options }, q) => page.choose(event({ q, o: right[q] ? answer : (answer + 1) % options.length })));
  page.check();
  page.quiet();
  return page.data.passage.questions;
}

test("8: all questions done again go on after leaving, without showing the old answers", async (t) => {
  const state = setup(t);
  const questions = await read(state, [true, true]);
  const first = await reader(state);
  first.again();
  first.choose(event({ q: 0, o: questions[0].answer }));
  const page = await reader(state);
  assert.equal(page.data.step, "questions");
  assert.equal(page.data.submitted, false);
  assert.equal(page.data.retry, null);
  assert.deepEqual(page.data.choices, [questions[0].answer, -1]);
  assert.deepEqual(page.data.orders, first.data.orders, "the options stay where they were");
  // Handed in, it is over. And it can be dropped as well.
  page.choose(event({ q: 1, o: questions[1].answer }));
  page.check();
  assert.equal((await reader(state)).data.step, "summary");
  const again = await reader(state);
  again.again();
  again.choose(event({ q: 0, o: questions[0].answer }));
  const back = await reader(state);
  // Looking at the results throws nothing away. Only starting again does.
  back.seeLast();
  assert.deepEqual([back.data.step, back.data.submitted], ["summary", true]);
  back.again();
  assert.deepEqual(back.data.choices, [questions[0].answer, -1]);
  back.restart();
  assert.deepEqual(back.data.choices, [-1, -1]);
  assert.equal((await reader(state)).data.submitted, true);
});

test("8: so do the wrong ones, and a word of the word book still opens its sentence", async (t) => {
  const state = setup(t);
  const questions = await read(state, [false, false]);
  const first = await reader(state);
  first.redoWrong();
  first.choose(event({ q: 0, o: questions[0].answer }));
  const page = await reader(state);
  assert.deepEqual(page.data.retry, [true, true]);
  assert.equal(page.data.submitted, false);
  assert.deepEqual(page.data.choices, [questions[0].answer, -1]);
  const line = await reader(state, { id: TEXT, line: "1" });
  assert.equal(line.data.step, "read");
  // It scrolls there a moment later.
  await new Promise((done) => setTimeout(done, 320));
  // From Today "只练错题" asks for the same set.
  assert.deepEqual((await reader(state, { id: TEXT, retry: "1" })).data.choices, [questions[0].answer, -1]);
  // Nothing chosen yet: the results come first, as before.
  page.seeLast();
  assert.equal(page.data.step, "summary");
  page.redoWrong();
  assert.deepEqual(page.data.choices, [questions[0].answer, -1], "the results did not empty it");
  page.restart();
  assert.deepEqual(page.data.choices, [-1, -1]);
  assert.equal((await reader(state)).data.step, "summary");
});

const heard = (id) => ({ t: "listen", now: new Date().toISOString(), event: { type: "blind", id, plays: 1, answered: 2, correct: 2 } });
const drill = async (state, query) => { const page = state.page("drills/index"); await page.onLoad(query); return page; };
const wrong = (page) => { page.input(typed(Array(page.data.card.answer.split(" ").length).fill("zzz").join(" "))); page.submit(); page.next(event()); };
const right = (page) => { page.input(typed(page.data.card.answer)); page.submit(); page.next(event()); };

test("8: a dictation done again goes on at its question, and another set loses nothing", async (t) => {
  const state = setup(t);
  state.record(heard("work-10"), heard("work-11"));
  const query = { id: "work-10", kind: "dictation" };
  const page = await drill(state, query);
  while (!page.data.done) wrong(page);
  page.redo();
  right(page);
  page.input(typed("laptop clo"));
  page.onUnload();
  // Another set begun in between has a place of its own.
  const other = await drill(state, { id: "work-11", kind: "dictation" });
  assert.equal(other.data.half, undefined);
  right(other);
  other.onUnload();
  const back = await drill(state, query);
  assert.deepEqual(back.data.half, { at: 2, total: 3, again: true, text: true });
  back.resume();
  assert.equal(back.data.pos, 1);
  assert.equal(back.data.text, "laptop clo");
  right(back);
  right(back);
  assert.equal(back.data.done, true);
  assert.equal((await drill(state, query)).data.half, undefined);
  assert.equal((await drill(state, { id: "work-11", kind: "dictation" })).data.half.at, 2);
});

test("8: the place kept by an older version is still found", async (t) => {
  const state = setup(t);
  state.record(heard("work-10"));
  state.storage.set("lq.drill.guest", { id: "work-10", kind: "dictation", total: 3, pos: 1, text: "", day: state.progress.today(), tally: { shown: 0, firstTry: 1, self: 0, answers: 0, keywordHits: 0, keywordTotal: 0, selfOk: 0, fixed: 0 }, log: [] });
  const page = await drill(state, { id: "work-10", kind: "dictation" });
  assert.equal(page.data.half.at, 2);
});

test("6: practised again, the words that were not heard are still no other way", (t) => {
  const state = setup(t);
  const talk = state.page("drills/talk");
  talk.onLoad({});
  talk.enter(talk.data.scenes[0].id);
  talk.choose(event({ id: talk.data.turn.choices[0].id }));
  const [line] = talk.picked.accepted;
  const rule = talk.rule();
  talk.line = line;
  talk.setData({ typing: true, text: line });
  talk.send();
  assert.equal(talk.data.right, true);
  // Not heard: shown this time, so it comes back.
  const choice = talk.picked;
  talk.setData({ right: false, choice: null });
  talk.present({ partner: "Pardon? It's a bit noisy in here.", intent: "对方没听清。换个说法，再说一遍。", choices: [{ ...choice, id: "again", labelZh: choice.labelZh + "（换个说法）" }] }, "对方没听清");
  talk.show();
  talk.settle({});
  talk.practise(event({ round: "1" }));
  assert.equal(talk.data.drill.unheard, line);
  talk.setData({ typing: true });
  talk.input(typed(line));
  talk.send();
  assert.equal(talk.data.right, false);
  assert.match(talk.data.message, /换个说法/);
  talk.input(typed(choice.accepted.find((text) => state.core.answerKey(text) !== state.core.answerKey(line))));
  talk.send();
  assert.equal(talk.data.right, true);
  // Kept by 0.55, which did not write down what had been said.
  state.storage.set("lq.talk.guest", { again: [{ line: choice.accepted[1], label: "x（换个说法）", partner: "Pardon? It's a bit noisy in here.", rule: { ...rule, accepted: choice.accepted.slice(1) } }] });
  talk.practise(event());
  assert.ok(!talk.picked.accepted.includes(talk.data.drill.unheard || ""));
});

test("8: leaving a round of sentences keeps what was done and what was being written", (t) => {
  const state = setup(t);
  const talk = state.page("drills/talk");
  talk.onLoad({});
  state.storage.set("lq.talk.guest", { again: [{ line: "I can wait, thank you.", label: "a", partner: "A?" }, { line: "Then I'll walk.", label: "b", partner: "B?" }] });
  talk.practise(event());
  talk.setData({ typing: true });
  state.storage.set("lq.talk.type", true);
  talk.input(typed("I can wait, thank you."));
  talk.send();
  talk.next();
  talk.input(typed("Then I wal"));
  talk.onUnload();
  const next = state.page("drills/talk");
  next.onLoad({});
  assert.equal(next.data.waiting, 1);
  next.practise(event());
  assert.equal(next.line, "Then I'll walk.");
  assert.equal(next.data.text, "Then I wal");
});

test("3: a word put right in the rush is put right on the vocabulary page, and the other way round", async (t) => {
  const state = setup(t);
  const day = state.progress.today();
  for (let rank = 1; rank <= 8; rank += 1) state.record({ t: "intro", rank, day });
  const rush = state.page("drills/rush");
  await rush.onLoad();
  t.after(() => rush.clear());
  const play = (right) => {
    while (rush.data.state === "play") {
      const { rank } = rush.data.task;
      const other = rush.data.task.options.find((option) => option.rank !== rank).rank;
      rush.pick(event({ rank: rank === 4 && !right ? other : rank }));
      clearTimeout(rush.wait);
      rush.next();
    }
  };
  rush.start();
  play(false);
  assert.deepEqual(state.day.missedToday("guest", day), [{ rank: 4, ok: false }]);
  rush.again();
  play(true);
  assert.equal(rush.data.still, 0);
  const [word] = state.day.missedToday("guest", day);
  assert.equal(word.ok, true);
  const vocab = state.page("vocab/index");
  Object.assign(vocab, { store: state.progress.open(), day, words: rush.words, vocab: rush.vocab, tally: state.core.sessionTally(), deferred: [] });
  const summary = vocab.summary();
  assert.equal(summary.stillOpen, 0);
  assert.equal(summary.dayMissed[0].state, "已订正");
  // Missed once more on the vocabulary page: the rush offers it again.
  state.day.noteMiss("guest", day, 4, false);
  rush.prepare();
  assert.equal(rush.data.last.still, 1);
  // A word that was never on the list of the day is not put there by extra practice.
  state.day.noteMiss("guest", day, 7, false, true);
  assert.equal(state.day.missedToday("guest", day).length, 1);
});

test("9: covering a sentence covers what was said about it", async (t) => {
  const state = setup(t);
  const page = state.page("scripts/index");
  await page.onLoad({});
  page.create();
  for (const [field, value] of [["title", "T"], ["text", "It costs $4.50 from June 17, 2027."]]) page.input({ currentTarget: { dataset: { field } }, detail: { value } });
  await page.save();
  page.answer(typed("It costs $5.40 from 17 June 2027."));
  page.check();
  assert.match(page.data.feedback, /4\.50/);
  page.setMode(event({ mode: "hide" }));
  assert.doesNotMatch(page.data.feedback, /4\.50/);
  assert.match(page.data.feedback, /还有 1 处和原文不同/);
  page.setMode(event({ mode: "show" }));
  assert.match(page.data.feedback, /4\.50/);
});

test("10: the map leads to the episode the other pages name, and to the ones left out", async (t) => {
  const state = setup(t);
  const day = state.progress.today();
  for (const n of [13, 6]) state.record({ t: "listen", now: new Date().toISOString(), event: { type: "open", id: "work-" + n, course: true } }, heard("work-" + n), { t: "listen", now: new Date().toISOString(), event: { type: "done", id: "work-" + n, day } });
  const map = state.page("map/index");
  map.onLoad({ place: "work" });
  await map.onShow();
  const { next, nextN, gap, gapN } = map.data.place;
  assert.deepEqual([next, nextN, gap, gapN], ["work-7", 7, "work-1", 1]);
  const { nextListenId } = require("../../miniprogram/lib/listen-action");
  assert.equal(nextListenId("guest", (await state.saved()).listen), "work-7");
});

test("14, 16: nothing to cover without English, and a long day stays short", async (t) => {
  const state = setup(t);
  const now = () => new Date().toISOString();
  const day = state.progress.today();
  const texts = state.core.readerPassages.slice(0, 4);
  for (const { id, questions } of texts) {
    state.record(...["open", "questions", "quiet"].map((type) => ({ t: "reader", now: now(), event: type === "questions" ? { type, id, answered: questions.length, correct: questions.length, choices: questions.map(({ answer }) => answer) } : { type, id } })));
    state.record(...questions.map((_, i) => ({ t: "evidence", now: now(), event: { type: "answer", id, slot: "q" + i, ok: true } })));
    t.mock.timers.tick(60_000);
  }
  const week = state.page("week/index");
  week.onLoad({ choice: "this" });
  await week.onShow();
  assert.ok(week.data.report.learned.rows.length);
  assert.equal(week.data.coverTop, false);
  assert.equal(week.data.coverLow, false);
  state.day.markDone("guest", day);
  const today = state.page("today/index");
  await today.refresh();
  const gain = today.data.result.find(({ text }) => text.startsWith("读完 4 篇"));
  assert.ok(gain.text.includes(texts[3].titleZh) && !gain.text.includes(texts[0].titleZh));
  assert.ok(gain.all.includes(texts[0].titleZh));
  assert.match(today.data.tomorrow, /^明天/);
});
