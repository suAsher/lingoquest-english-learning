// From the report on 0.49.0: the followed series, what counts as remembered, and what is judged.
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


const TOMORROW = "2026-12-30";
const answerOf = (page) => page.data.card.answer;

test("01: extra practice and a detour leave the followed series alone; choosing one changes it", async (t) => {
  const state = setup(t);
  const { core } = state;
  state.record(...["work-1", "work-2"].flatMap((id) => [{ t: "listen", event: { type: "blind", id, day: DAY, plays: 1, answered: 2, correct: 2 } }, { t: "listen", event: { type: "done", id, day: DAY } }]));
  const { listenCard } = require("../../miniprogram/lib/listen-action");
  const next = async () => listenCard("", (await state.saved()).listen).id;
  assert.equal(await next(), "work-3");
  // A pattern of another series, and an episode opened from a workplace task.
  state.record({ t: "listen", event: { type: "review", id: "city-9", kind: "pattern", index: 1, label: "x", due: TOMORROW, day: DAY } });
  const detour = state.page("episode/index");
  await detour.onLoad({ id: "career-2" });
  detour.playAll();
  detour.onUnload();
  assert.equal(await next(), "work-3");
  // Opened from the list, but not listened to: still the same.
  const chosen = state.page("episode/index");
  await chosen.onLoad({ id: "trip-1", main: "1" });
  assert.equal(await next(), "work-3");
  chosen.playAll();
  assert.equal(await next(), "trip-1");
  chosen.onUnload();
});

test("02: an answer chosen before any sound is not an episode heard", async (t) => {
  const state = setup(t);
  const episode = state.page("episode/index");
  await episode.onLoad({ id: "work-1", main: "1" });
  episode.pick(event({ q: 0, o: 0 }));
  episode.onUnload();
  const { listenCard, pinsOf } = require("../../miniprogram/lib/listen-action");
  const card = listenCard("", (await state.saved()).listen, "work-1");
  assert.deepEqual([card.heard, card.chosen, card.action], [0, 1, "先听一遍"]);
  assert.ok(!pinsOf(card).includes("on"));
});

test("03: a review answered before listening is not understood, and comes back", async (t) => {
  const state = setup(t);
  state.record(
    { t: "listen", event: { type: "blind", id: "work-1", day: DAY, plays: 1, answered: 2, correct: 1 } },
    { t: "evidence", event: { type: "answer", id: "work-1", slot: "b0", ok: false } },
    { t: "listen", event: { type: "review", id: "work-1", kind: "blind", index: 0, day: DAY, label: "x", due: TOMORROW } },
  );
  t.mock.timers.tick(24 * 3600_000);
  const review = state.page("episode/index");
  await review.onLoad({ id: "work-1", review: "blind", index: "0" });
  review.pick(event({ q: 0, o: review.data.questions[0].answer }));
  review.setData({ plays: 1 });
  review.submit();
  assert.equal(review.data.questions[0].mark.word, "没听到就选对");
  await review.finishReview();
  const record = await state.saved();
  assert.deepEqual(record.evidence.items["work-1"].b0.last.aids, ["early"]);
  assert.equal(state.core.isCorrected(record.evidence.items["work-1"].b0), false);
  assert.equal(record.listen.episodes["work-1"].reviews[0].due, "2026-12-31");
  assert.equal(state.core.progressMoment(record, TOMORROW), "");
  review.onUnload();
});

test("03: put right after a hint is not remembered", async (t) => {
  const state = setup(t);
  state.record(heard);
  const page = await open(state, "pattern");
  while (page.data.card.arrange) { page.reveal(); page.next(event()); }
  answer(page, "I will not go anywhere.");
  assert.equal(page.data.fix, true);
  page.revise();
  answer(page, page.data.card.reference);
  assert.equal(page.data.mark.text, "按提示改对");
  const { items } = (await state.saved()).evidence;
  const slot = Object.values(items["work-1"]).find((entry) => entry.last);
  assert.deepEqual([slot.last.ok, slot.last.aids], [true, ["hint"]]);
  assert.equal(state.core.isRemembered(slot), false);
});

test("04: right again on the same day, the question still comes back tomorrow", async (t) => {
  const state = setup(t);
  state.record(heard);
  const page = await open(state, "dictation");
  while (!page.data.done) wrong(page);
  const waiting = async () => ((await state.saved()).listen.episodes["work-1"].reviews || []).length;
  const before = await waiting();
  const again = await open(state, "dictation");
  while (!again.data.done) right(again);
  assert.equal(await waiting(), before);
  t.mock.timers.tick(24 * 3600_000);
  const { reviewUrl, nextReview } = require("../../miniprogram/lib/listen-action");
  const due = state.core.listenReviews((await state.saved()).listen, TOMORROW);
  assert.equal(due.length, before);
  assert.match(reviewUrl(due[0]), /review=dictation/);
  // 17: one after the other, without the way back.
  const review = state.page("drills/index");
  await review.onLoad({ id: "work-1", kind: "dictation", index: String(due[0].index) });
  right(review);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(review.data.more.left, before - 1);
  assert.equal(await waiting(), before - 1, "right on the day it is due, it is done");
  assert.equal(nextReview(undefined, TOMORROW, due[0]), null);
});

test("05: a translated sentence helps its own question only", async (t) => {
  const state = setup(t);
  const { core } = state;
  const passage = core.readerPassages.find((item) => {
    const [a, b] = item.questions.map((_, q) => item.sentences.findIndex((_, i) => core.helpedQuestions(item, [i]).includes(q)));
    return item.questions.length === 2 && a >= 0 && b >= 0 && !core.helpedQuestions(item, [b]).includes(0);
  });
  const lineOf = (q) => passage.sentences.findIndex((_, i) => core.helpedQuestions(passage, [i]).includes(q));
  const reader = state.page("reader/index");
  await reader.onLoad({ id: passage.id });
  reader.go(event({ step: "questions" }));
  reader.choose(event({ q: 0, o: passage.questions[0].answer }));
  reader.go(event({ step: "read" }));
  // Its own sentence, read after the answer was chosen, and the one of the other question.
  reader.translate(event({ index: lineOf(0) }));
  reader.translate(event({ index: lineOf(1) }));
  reader.go(event({ step: "questions" }));
  reader.choose(event({ q: 1, o: passage.questions[1].answer }));
  reader.check();
  const { q0, q1 } = (await state.saved()).evidence.items[passage.id];
  assert.deepEqual([q0.first.aids, q1.first.aids], [undefined, ["translation"]]);
});

test("06: the week counts what was heard, and leads to results instead of a new task", async (t) => {
  const state = setup(t);
  const { core } = state;
  state.record(
    { t: "evidence", event: { type: "answer", id: "city-9", slot: "p1", ok: true } },
    { t: "route", event: require("../../miniprogram/pages/route/judge").answerFinal(["Testing ends on June sixteenth.", "We can launch on June seventeenth.", "Is that okay with you?"]).event },
  );
  const report = core.weekReport(await state.saved(), DAY, "this");
  assert.equal(report.effort.find(({ label }) => label === "听过的场景"), undefined);
  assert.equal(report.scenes.length, 1);
  assert.equal(report.sceneFrom, "route");
  const week = state.page("week/index");
  await week.onShow();
  await week.choose(event({ choice: "this" }));
  week.results(event());
  assert.equal(state.urls.at(-1), "/pages/route/index?view=results");
  const results = state.page("challenge/index");
  await results.onLoad({ view: "results" });
  assert.equal(results.data.task, null);
});

test("09: a sentence practised again is judged as in its dialogue, and repeating is not rewording", (t) => {
  const state = setup(t);
  const talk = state.page("drills/talk");
  talk.onLoad({});
  talk.enter(talk.data.scenes[0].id);
  talk.choose(event({ id: talk.data.turn.choices[0].id }));
  const { accepted } = talk.picked;
  state.storage.set("lq.talk.guest", { again: [{ line: accepted[0], label: "x", partner: "Hi" }] });
  talk.list();
  talk.practise();
  assert.deepEqual([...talk.picked.accepted].sort(), [...new Set(accepted)].sort());
  talk.said = [{ line: "I'd like a large one, please.", mine: "Large, please." }];
  talk.setData({ twist: "对方没听清", right: false });
  talk.input(typed("large please"));
  talk.send();
  assert.equal(talk.data.wrong, true);
  assert.match(talk.data.message, /换个说法/);
});

test("10: the counted results add up to all the questions", async (t) => {
  const state = setup(t);
  const { core } = state;
  const at = (minute) => new Date(Date.now() + minute * 60_000).toISOString();
  const note = (slot, minute, ok, more = {}) => ({ t: "evidence", now: at(minute), event: { type: "answer", id: "work-1", slot, ok, ...more } });
  state.record(note("p0", 1, true), note("p1", 2, false), note("p1", 3, true), note("p2", 4, null, { self: true }), note("p3", 5, false, { aids: ["answer"] }), note("p3", 6, true), note("p4", 7, false), note("p5", 8, null, { self: false }), note("p5", 9, true));
  const record = await state.saved();
  assert.equal(core.drillText(core.drillResult(record.evidence, "work-1", "pattern", 6)), "第一次答对 1/6，第一次自己判断会了 1 题，看过答案后答对 3 题，还要练 1 题");
  const growth = state.page("growth/index");
  growth.onLoad({});
  await growth.refresh();
  const redo = growth.data.tickets.list.reduce((sum, { count }) => sum + count.redo, 0);
  assert.equal(redo, growth.data.report.corrected);
});

test("11: a half-written sentence is still there", async (t) => {
  const state = setup(t);
  state.record(heard);
  const page = await open(state, "dictation");
  page.input(typed("good mor"));
  page.onUnload();
  const back = await open(state, "dictation");
  assert.deepEqual(back.data.half, { at: 1, total: page.data.total, text: true });
  back.resume();
  assert.deepEqual([back.data.text, back.data.ready], ["good mor", true]);
  right(back);
  assert.equal(back.data.text, "", "the next question starts empty");
});

test("12: only the sentences that were changed lose their marks", async (t) => {
  const state = setup(t);
  const page = state.page("scripts/index");
  await page.onLoad({});
  page.create();
  const write = (field, value) => page.input({ detail: { value }, currentTarget: { dataset: { field } } });
  write("title", "Pitch");
  write("text", "Hello everyone. We sell coffee. Thank you.");
  await page.save();
  for (const index of [0, 1, 2]) { page.change(event({ index })); await page.mark(event({ field: "sentenceChecks" })); }
  page.editSaved();
  write("text", "Yes! Hello everyone. We sell tea. Thank you.");
  await page.save();
  assert.deepEqual(page.data.flags.map(({ checked }) => checked), [false, true, false, true]);
});

test("14: the same slip in the whole sentence and in the gap is judged alike", async (t) => {
  const state = setup(t);
  state.record(heard);
  const page = await open(state, "dictation");
  const gap = answerOf(page).split(" ");
  const slip = gap[0] + "s";
  answer(page, page.data.card.reference.replace(new RegExp(`\\b${gap[0]}\\b`, "i"), slip));
  assert.equal(page.data.result.ok, false);
  assert.match(page.data.result.message, /拼写差一点/);
});

test("16: every word missed today can be seen and practised after leaving", async (t) => {
  const state = setup(t);
  const { noteMiss, missedToday } = require("../../miniprogram/lib/day");
  noteMiss("", DAY, 5, false);
  noteMiss("", DAY, 9, false);
  noteMiss("", DAY, 9, true);
  noteMiss("", DAY, 11, true);
  assert.deepEqual(missedToday("", DAY), [{ rank: 5, ok: false }, { rank: 9, ok: true, was: true }]);
  assert.deepEqual(missedToday("", TOMORROW), []);
  const vocab = state.page("vocab/index");
  await vocab.start();
  vocab.setData({ queue: [], current: null });
  vocab.finish();
  assert.deepEqual(vocab.data.summary.dayMissed.map(({ rank }) => rank), [5, 9]);
  const log = JSON.stringify((await state.saved()).vocab);
  vocab.practiseMissed();
  assert.equal(vocab.data.current.retry, true);
  vocab.changedAt = 0;
  vocab.pick(event({ rank: vocab.data.current.rank }));
  assert.equal(JSON.stringify((await state.saved()).vocab), log, "the plan stays as it was");
});

test("19: the settings keep their rows while they are open", (t) => {
  const state = setup(t);
  const vocab = state.page("vocab/index");
  vocab.bar = () => {};
  vocab.setData({ index: 3, current: { rank: 1 }, answered: false });
  vocab.toggleSettings();
  assert.equal(vocab.data.sheetPlaces, false);
  vocab.setData({ index: 0 });
  assert.equal(vocab.data.sheetPlaces, false);
});
