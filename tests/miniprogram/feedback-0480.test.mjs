// From the report on 0.48.0: what is counted, what counts as understood, and coming back.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const event = (dataset = {}) => ({ currentTarget: { dataset } });
const typed = (value) => ({ detail: { value } });
const DAY = "2026-12-29";

function setup(t) {
  for (const file of Object.keys(require.cache))
    if (file.includes("/miniprogram/")) delete require.cache[file];
  const storage = new Map();
  const state = { urls: [], tops: 0, storage, confirm: true };
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2026, 11, 29, 20).getTime() });
  globalThis.wx = {
    getStorageSync: (key) => structuredClone(storage.get(key) ?? ""),
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    removeStorageSync: (key) => storage.delete(key),
    navigateTo: ({ url }) => state.urls.push(url),
    navigateBack() {},
    switchTab: ({ url }) => state.urls.push(url),
    pageScrollTo: ({ scrollTop }) => { if (scrollTop === 0) state.tops += 1; },
    setNavigationBarTitle() {}, showToast() {},
    showModal: ({ success }) => success({ confirm: state.confirm }),
    createInnerAudioContext: () => ({ play() {}, stop() {}, offEnded() {}, offError() {}, onEnded() {}, onError() {} }),
  };
  state.core = require("../../miniprogram/lib/core");
  const progress = (state.progress = require("../../miniprogram/lib/progress"));
  t.after(() => {
    progress.reset();
    delete globalThis.wx;
    delete globalThis.Page;
  });
  state.page = (name) => {
    let definition;
    globalThis.Page = (value) => { definition = value; };
    const file = require.resolve(`../../miniprogram/pages/${name}.js`);
    delete require.cache[file];
    require(file);
    return { ...definition, tick: (ms) => t.mock.timers.tick(ms), data: structuredClone(definition.data), setData(patch, done) { Object.assign(this.data, patch); if (done) done(); } };
  };
  state.saved = async () => (await progress.load(false, progress.open())).progress;
  state.record = (...ops) => progress.record(progress.open(), ops);
  return state;
}
const heard = { t: "listen", event: { type: "blind", id: "work-1", day: DAY, plays: 1, answered: 2, correct: 2 } };
async function open(state, kind) {
  const drills = state.page("drills/index");
  await drills.onLoad({ id: "work-1", kind });
  return drills;
}
const answer = (page, text) => {
  page.tick(1000);
  page.input(typed(text));
  page.submit();
};
const wrong = (page) => {
  answer(page, page.data.card.answer.split(" ").map(() => "zebra").join(" "));
  page.next(event());
};
const right = (page) => {
  answer(page, page.data.card.answer);
  page.next(event());
};

test("P1-01: practising again never replaces the first dictation result", async (t) => {
  const state = setup(t);
  state.record(heard);
  const page = await open(state, "dictation");
  const { total } = page.data;
  right(page);
  while (!page.data.done) wrong(page);
  assert.equal(page.data.summary, `第一次答对 1 / ${total}`);
  assert.equal(page.data.missed, total - 1);
  // P3-17: the missed ones at once.
  page.redo();
  assert.equal(page.data.total, total - 1);
  while (!page.data.done) right(page);
  assert.equal(page.data.summary, `这次做完 ${total - 1} 题，${total - 1} 题通过`);
  assert.equal(page.data.history, `一共 ${total} 题：第一次答对 1/${total}，看过答案后答对 ${total - 1} 题。`);
  const { dictation, reviews } = (await state.saved()).listen.episodes["work-1"];
  assert.equal(dictation.firstTry, 1);
  assert.equal(reviews.filter(({ kind }) => kind === "dictation").length, total - 1, "tomorrow's review stays");
  // A whole new round says the same first result.
  const second = await open(state, "dictation");
  while (!second.data.done) right(second);
  assert.match(second.data.history, new RegExp(`第一次答对 1/${total}，看过答案后答对 ${total - 1} 题`));
  assert.equal((await state.saved()).listen.episodes["work-1"].dictation.firstTry, 1);
});

test("P1-04: choosing before the line with the answer is not understanding", async (t) => {
  const state = setup(t);
  const episode = state.page("episode/index");
  await episode.onLoad({ id: "work-1" });
  const { questions } = episode.data;
  const last = questions.findIndex(({ line }) => line > 0);
  const { line } = questions[last];
  const pick = () => episode.pick(event({ q: last, o: questions[last].options[0].index }));
  episode.setData({ playing: line - 1 });
  pick();
  assert.equal(episode.early.has(last), true);
  episode.setData({ playing: line });
  pick();
  assert.equal(episode.early.has(last), false);
  episode.onUnload();
});

test("P1-05: the learner turned the sentence round, so it is changed first", (t) => {
  setup(t);
  const { feedback } = require("../../miniprogram/pages/drills/tasks");
  const card = { keywords: ["sits"], reference: "She sits near the window." };
  assert.equal(feedback(card, "She does not sit near the window.").fix, true);
  assert.ok(!feedback(card, "She sits by the window.").fix);
});

test("P1-06: the number on Today opens exactly those questions", async (t) => {
  const state = setup(t);
  const note = (slot, ok, minute, more = {}) => ({ t: "evidence", now: new Date(Date.now() + minute * 60_000).toISOString(), event: { type: "answer", id: "work-1", slot, ok, ...more } });
  state.record(note("d0", false, 1), note("d0", true, 2), note("p1", null, 3, { self: false }), note("p1", true, 4), note("d1", false, 5));
  const { corrected } = state.core.doneToday(await state.saved(), DAY);
  assert.equal(corrected, 2);
  const growth = state.page("growth/index");
  growth.onLoad({ view: "corrected", day: DAY });
  await growth.refresh();
  assert.deepEqual([growth.data.count, growth.data.judged, growth.data.rangeLabel], [2, 1, "今天"]);
});

test("P2-07: extra practice leaves the finished day finished", async (t) => {
  const state = setup(t);
  const { questions } = state.core.findPassage("new-coworker");
  const now = new Date().toISOString();
  state.record(
    ...[{ type: "step", step: "read" }, { type: "questions", choices: questions.map(({ answer }) => answer), answered: questions.length, correct: questions.length }, { type: "quiet" }]
      .map((e) => ({ t: "reader", event: { ...e, id: "new-coworker" }, now })),
    heard, { t: "listen", event: { type: "done", id: "work-1", day: DAY } },
    ...Array.from({ length: 10 }, (_, i) => [{ t: "intro", rank: i + 1, day: DAY }, { t: "answer", rank: i + 1, correct: true, day: DAY }]).flat(),
  );
  const today = state.page("today/index");
  await today.refresh();
  assert.equal(today.data.complete, true);
  // Ten more words, not answered yet.
  state.record(...Array.from({ length: 10 }, (_, i) => ({ t: "intro", rank: i + 11, day: DAY })));
  await today.refresh();
  assert.deepEqual([today.data.over, today.data.complete], [true, true]);
  await today.goOn();
  assert.deepEqual([today.data.over, today.data.complete], [true, false]);
  assert.equal(today.data.under.find(({ id }) => id === "vocab").done, "今天已完成");
  await today.seeResult();
  assert.equal(today.data.complete, true);
  today.onUnload();
});

test("P2-09: a drill goes on where it was left, or starts again", async (t) => {
  const state = setup(t);
  state.record(heard);
  const page = await open(state, "dictation");
  const { total } = page.data;
  wrong(page);
  page.onUnload();
  const back = await open(state, "dictation");
  assert.deepEqual(back.data.half, { at: 2, total, text: false });
  back.resume();
  assert.equal(back.data.pos, 1);
  while (!back.data.done) right(back);
  assert.equal(back.data.summary, `第一次答对 ${total - 1} / ${total}`);
  assert.equal(back.data.log.length, total);
  assert.ok(!(await open(state, "dictation")).data.half, "a finished set starts from the beginning");
  assert.ok(!(await open(state, "pattern")).data.half);
});

test("P2-09: starting again does not turn a second try into a first one", async (t) => {
  const state = setup(t);
  state.record(heard);
  const page = await open(state, "dictation");
  const { total } = page.data;
  wrong(page);
  const back = await open(state, "dictation");
  back.restart();
  while (!back.data.done) right(back);
  assert.equal(back.data.summary, `这次做完 ${total} 题，${total} 题通过`);
  assert.match(back.data.history, new RegExp(`第一次答对 ${total - 1}/${total}，看过答案后答对 1 题`));
  assert.equal((await state.saved()).listen.episodes["work-1"].dictation.firstTry, total - 1);
});

const say = (talk) => {
  talk.choose(event({ id: talk.data.turn.choices[0].id }));
  talk.input(typed(talk.line));
  talk.send();
  talk.next();
};
test("P2-09: a dialogue goes on at the turn where it was left", (t) => {
  const state = setup(t);
  const talk = state.page("drills/talk");
  talk.onLoad({});
  talk.enter(talk.data.scenes[0].id);
  talk.switchTyping();
  say(talk);
  const { partner } = talk.data.turn;
  const lines = talk.data.log.length;
  talk.back();
  assert.equal(talk.data.open.rounds, 1);
  talk.onUnload();
  const later = state.page("drills/talk");
  later.onLoad({});
  assert.ok(later.data.open, "looking at the list does not lose it");
  later.goOn();
  assert.deepEqual([later.data.turn.partner, later.data.log.length, later.said.length], [partner, lines, 1]);
  for (let i = 0; i < 20 && !later.data.over; i++) {
    if (later.data.choice) later.other();
    say(later);
  }
  assert.equal(later.data.over, true);
  assert.equal(later.said.length, later.data.rounds, "no sentence is counted twice");
  later.back();
  assert.equal(later.data.open, null);
});

test("P2-11, P2-12: short polite answers pass, a comparison shows both, and the list starts at its top", (t) => {
  const state = setup(t);
  const talk = state.page("drills/talk");
  talk.onLoad({});
  talk.enter(talk.data.scenes[0].id);
  talk.choose(event({ id: talk.data.turn.choices[0].id }));
  talk.input(typed("My brother plays football on Sundays."));
  talk.send();
  if (talk.data.doubt) assert.equal(talk.data.sample, talk.line);
  const before = state.tops;
  talk.back();
  assert.ok(state.tops > before);
});

test("P2-13, P2-14: one layout for the round, a full result, and the rest without a clock", async (t) => {
  const state = setup(t);
  state.record(...Array.from({ length: 12 }, (_, i) => ({ t: "intro", rank: i + 1, day: "2026-12-27" })));
  const rush = state.page("drills/rush");
  await rush.onLoad();
  rush.start();
  const { total } = rush.data;
  assert.ok(total > 3);
  rush.pick(event({ rank: rush.data.task.rank }));
  clearTimeout(rush.wait);
  rush.next();
  rush.pick(event({ rank: rush.data.task.options.find(({ rank }) => rank !== rush.data.task.rank).rank }));
  clearTimeout(rush.wait);
  rush.finish();
  assert.deepEqual([rush.data.score.right, rush.data.wrong, rush.data.open, rush.data.rate], [1, 1, total - 2, 50]);
  const best = rush.best();
  rush.rest();
  assert.deepEqual([rush.data.calm, rush.data.total], [true, total - 2]);
  while (rush.data.state === "play") {
    rush.pick(event({ rank: rush.data.task.rank }));
    clearTimeout(rush.wait);
    rush.next();
  }
  assert.deepEqual([rush.data.open, rush.data.score.right], [0, total - 2]);
  assert.deepEqual(rush.best(), best, "without a clock there is no record to break");
  rush.onUnload();
});

const script = (state, text = "Hello everyone. Our team sells coffee. Thank you.") => {
  const page = state.page("scripts/index");
  return page.onLoad({}).then(async () => {
    page.create();
    page.input({ ...typed("Pitch"), currentTarget: { dataset: { field: "title" } } });
    page.input({ ...typed(text), currentTarget: { dataset: { field: "text" } } });
    await page.save();
    return page;
  });
};
test("P1-02: a covered sentence is covered in the list as well", async (t) => {
  const state = setup(t);
  const page = await script(state);
  assert.equal(page.data.view, "practice");
  assert.equal(page.data.seen[1].text, "Our team sells coffee.");
  page.setMode(event({ mode: "hide" }));
  assert.ok(!JSON.stringify(page.data.seen).includes("coffee"));
  page.setMode(event({ mode: "hint" }));
  assert.equal(page.data.seen[1].text, "O__ t___ s____ c_____.");
});

test("P2-15: a script is changed in place, practised by its focus, left and deleted", async (t) => {
  const state = setup(t);
  const page = await script(state);
  page.change(event({ index: 1 }));
  await page.mark(event({ field: "focusSentences" }));
  page.toggleFocus();
  assert.deepEqual(page.data.seen.map(({ hidden }) => hidden), [true, false, true]);
  assert.equal(page.data.next, -1);
  const { id } = page.current;
  page.editSaved();
  assert.equal(page.data.updating, true);
  page.input({ ...typed("Pitch, shorter"), currentTarget: { dataset: { field: "title" } } });
  await page.save();
  assert.deepEqual(page.items.map((item) => [item.id, item.title]), [[id, "Pitch, shorter"]]);
  assert.equal(page.data.flags[1].focus, true, "a new title keeps the marks");
  assert.equal(page.data.index, 1, "it opens where it was left");
  assert.match(page.data.items[0].note, /^已自查 0\/3 句，重点 1 句，上次练到第 2 句$/);
  state.confirm = false;
  await page.remove();
  assert.equal(page.items.length, 1);
  state.confirm = true;
  await page.remove();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(page.items.length, 0);
});

test("P2-16: the whole sentence is right, and too many words are no mistake", async (t) => {
  const state = setup(t);
  state.record(heard);
  const page = await open(state, "dictation");
  answer(page, page.data.card.reference + " And more words than this");
  assert.equal(page.data.result, null);
  assert.match(page.data.unfinished, /这次不算错/);
  assert.equal(page.evidence?.items["work-1"]?.d0, undefined);
  answer(page, page.data.card.reference);
  assert.equal(page.data.result.ok, true);
});

test("P2-08: the day and this group are told apart", async (t) => {
  const state = setup(t);
  const vocab = state.page("vocab/index");
  vocab.store = state.progress.open();
  vocab.day = DAY;
  vocab.words = [{ word: "a", zh: "一" }];
  vocab.deferred = [];
  vocab.vocab = { ...state.core.createInitialProgress().vocab, cards: {}, log: { [DAY]: { n: 20, r: 50, c: 45 } } };
  vocab.tally = { fresh: 10, known: 0, answered: 20, correct: 18, missed: [1], recovered: 1 };
  vocab.addGroup();
  vocab.data.queue = [1];
  const { today, answered, groups } = vocab.summary();
  assert.deepEqual([today.answered, answered, groups.length], [50, 20, 1]);
});
