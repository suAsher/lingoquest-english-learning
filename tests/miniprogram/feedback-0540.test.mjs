// From the report on the trial version 0.54.0: what was just read proves nothing, and nobody is
// told they looked when they did not.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const event = (dataset = {}) => ({ currentTarget: { dataset } });
const typed = (value) => ({ detail: { value } });
const HOUR = 3_600_000;
const TEXT = "my-morning";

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
  t.after(() => { state.progress.reset(); delete globalThis.wx; delete globalThis.Page; });
  state.page = (name) => {
    let definition;
    globalThis.Page = (value) => { definition = value; };
    const file = require.resolve(`../../miniprogram/pages/${name}.js`);
    delete require.cache[file];
    require(file);
    return { ...definition, data: structuredClone(definition.data), setData(patch, done) { Object.assign(this.data, patch); if (done) done(); } };
  };
  state.saved = async () => (await state.progress.load(false, state.progress.open())).progress;
  state.record = (...ops) => state.progress.record(state.progress.open(), ops);
  state.later = (ms) => t.mock.timers.tick(ms);
  state.entry = async (slot, id = TEXT) => (await state.saved()).evidence.items[id][slot];
  state.standing = async (slot, id = TEXT) => state.core.STANDINGS[state.core.standingOf(await state.entry(slot, id))];
  return state;
}
const reader = async (state, query = { id: TEXT }) => { const page = state.page("reader/index"); await page.onLoad(query); return page; };
const go = (page, step) => page.go(event({ step }));
/** Answers every open question, right or wrong, by what is on the screen. */
function answer(page, right = true) {
  const { passage, orders, retry } = page.data;
  passage.questions.forEach((question, q) => {
    if (retry && !retry[q]) return;
    const shown = orders[q].map((o) => question.options[o]);
    const place = shown.findIndex((text) => (text === question.options[question.answer]) === right);
    page.choose(event({ q, o: orders[q][place] }));
  });
  page.check();
}
/** Read two days ago: the first question wrong, and put right at once. */
async function readBefore(state, right) {
  const page = await reader(state);
  go(page, "questions");
  answer(page, right);
  page.quiet();
  page.hush();
  state.later(40 * HOUR);
}

test("1: done again right after the answers were on the screen is not remembering", async (t) => {
  const state = setup(t);
  await readBefore(state, false);
  const page = await reader(state);
  go(page, "questions");
  state.later(9_000);
  page.again();
  answer(page);
  for (const slot of ["q0", "q1"]) {
    const entry = await state.entry(slot);
    assert.equal(state.core.isRemembered(entry), false);
    assert.equal(await state.standing(slot), "看过答案后答对");
  }
  assert.ok(page.data.marks.every(({ text }) => text === "看过答案后答对"));
});

test("1: nor for a text that had been right the first time", async (t) => {
  const state = setup(t);
  await readBefore(state, true);
  const page = await reader(state);
  go(page, "questions");
  page.again();
  answer(page);
  assert.equal(state.core.isRemembered(await state.entry("q0")), false);
  const growth = state.page("growth/index");
  growth.onLoad({ view: "read" });
  await growth.onShow();
  for (const item of growth.data.items) {
    assert.match(item.trail, /最近看过答案后答对/);
    assert.doesNotMatch(item.state, /独立做对$/);
  }
});

test("1: a later day without looking counts, and the answers stay covered until asked for", async (t) => {
  const state = setup(t);
  await readBefore(state, false);
  const page = await reader(state);
  assert.equal(page.data.step, "summary");
  assert.equal(page.data.explained, false);
  assert.equal(page.data.justSeen, false);
  page.again();
  assert.equal(page.data.step, "questions");
  answer(page);
  assert.equal(await state.standing("q0"), "隔天独立答对");
  assert.equal((await reader(state)).data.justSeen, true, "the page does not promise too much now");
  // Seen on the day before, it is no help any more the day after.
  state.later(30 * HOUR);
  const next = await reader(state);
  next.again();
  answer(next);
  assert.equal((await state.entry("q0")).last.aids, undefined);
});

test("1: with the translation open, doing it again is not alone either", async (t) => {
  const state = setup(t);
  await readBefore(state, false);
  const page = await reader(state);
  go(page, "read");
  page.data.passage.sentences.forEach((_, index) => page.translate(event({ index })));
  page.again();
  answer(page);
  const entry = await state.entry("q0");
  assert.deepEqual(entry.last.aids, ["translation"]);
  assert.equal(state.core.isRemembered(entry), false);
  assert.equal(page.data.marks[0].text, "看过翻译后答对");
});

const due = { id: "work-1", kind: "pattern", index: "1" };
async function missed(state) {
  state.record({ t: "listen", event: { type: "blind", id: "work-1", day: "2026-12-31", plays: 1, answered: 2, correct: 2 } });
  const page = state.page("drills/index");
  await page.onLoad({ ...due, practice: "1" });
  page.input(typed("Can you help with the moon?"));
  page.submit();
  return page;
}
test("2: right after midnight says how short the gap was, not that the answer was looked up", async (t) => {
  const state = setup(t, new Date(2026, 11, 31, 23, 20));
  const first = await missed(state);
  first.reveal();
  first.next(event({ ok: "0" }));
  state.later(HOUR);
  const page = state.page("drills/index");
  await page.onLoad(due);
  page.input(typed(page.data.card.reference));
  page.submit();
  assert.equal(page.data.mark.text, "答对了，离上次不到 6 小时");
  page.next(event());
  // On the result, in the summary and in the record: the same account.
  assert.equal(page.data.again, page.data.summary);
  assert.match(page.data.summary, /没看答案就写对了。离上次练习不到 6 小时/);
  assert.equal(await state.standing("p1", "work-1"), "隔了不到 6 小时答对");
  assert.equal(state.core.comesBack(await state.entry("p1", "work-1")), true);
  const growth = state.page("growth/index");
  growth.onLoad({ view: "write" });
  await growth.onShow();
  assert.doesNotMatch(JSON.stringify(growth.data.items), /看过答案/);
});

test("2: what was looked up yesterday does not follow into the review of today", async (t) => {
  const state = setup(t, new Date(2026, 11, 31, 12));
  const first = await missed(state);
  // Left with the reference open and no verdict.
  first.revise();
  first.input(typed("Can you help me with a thing?"));
  first.submit();
  first.showReference();
  first.onUnload();
  state.later(24 * HOUR);
  const page = state.page("drills/index");
  await page.onLoad({ ...due, practice: "1" });
  page.input(typed(page.data.card.reference));
  page.submit();
  assert.equal(await state.standing("p1", "work-1"), "隔天独立答对");
  assert.equal(page.data.back, false);
});

test("17: a sentence that is remembered leads to the same pattern for something else", async (t) => {
  const state = setup(t, new Date(2026, 11, 30, 12));
  const first = await missed(state);
  first.reveal();
  first.next(event({ ok: "0" }));
  assert.equal(first.data.other, undefined, "not before it is managed");
  state.later(24 * HOUR);
  let page = state.page("drills/index");
  await page.onLoad(due);
  page.input(typed(page.data.card.reference));
  page.submit();
  page.next(event());
  const seen = new Set();
  for (const variant of ["0", "1"]) {
    page.tryOther();
    const query = Object.fromEntries(new URLSearchParams(state.urls.at(-1).split("?")[1]));
    assert.deepEqual([query.index, query.variant], ["2", variant]);
    page = state.page("drills/index");
    await page.onLoad(query);
    seen.add(page.data.card.prompt);
    page.input(typed(page.data.card.reference));
    page.submit();
    page.next(event());
    const entry = await state.entry(variant === "0" ? "p2" : "p2.1", "work-1");
    assert.equal(entry.first.again, undefined, "a first try of its own");
  }
  assert.equal(seen.size, 2);
  assert.equal(page.data.other, "", "nothing new is left");
});

test("6: the options keep their order until the question has been answered, then change", async (t) => {
  const state = setup(t);
  let page = await reader(state);
  go(page, "questions");
  const { orders } = page.data;
  page.choose(event({ q: 0, o: orders[0][1] }));
  page = await reader(state);
  assert.deepEqual(page.data.orders, orders, "the same after leaving");
  assert.equal(page.data.choices[0], orders[0][1]);
  go(page, "questions");
  answer(page);
  assert.deepEqual(page.data.orders, orders, "the same with the answers");
  page = await reader(state);
  assert.deepEqual(page.data.orders, orders);
  page.again();
  const { questions } = page.data.passage;
  questions.forEach(({ answer }, q) => assert.notEqual(page.data.orders[q].indexOf(answer), orders[q].indexOf(answer)));
});

const talk = (state, query = {}) => { const page = state.page("drills/talk"); page.onLoad(query); return page; };
test("7: a reply practised again brings its situation along", async (t) => {
  const state = setup(t);
  const page = talk(state);
  const content = require("../../miniprogram/pages/drills/talk-content");
  const seen = [];
  for (const [times, diet] of [[0, "不吃肉"], [1, "不能吃坚果"], [2, "不吃乳制品"]]) {
    state.storage.set("lq.talk.guest", { restaurant: { times, alone: 1, rounds: 1 } });
    page.enter("restaurant");
    for (let i = 0; i < 12 && !seen[times]; i += 1) {
      const { choices } = page.data.turn;
      if (!page.data.choice) page.choose(event({ id: choices[0].id }));
      page.show();
      if (page.node === "menu") {
        seen[times] = true;
        page.settle({});
        page.practise(event({}));
        while (page.data.drill && !page.data.choice.label.includes("符合要求")) { page.show(); page.next(); }
        assert.match(page.data.drill.about, new RegExp(diet));
        assert.match(page.data.choice.label, new RegExp(diet));
        // Kept by an earlier version, without the situation.
        const [item] = page.again().filter(({ label }) => label.includes("符合要求"));
        assert.match(content.ruleOf(item.partner, item.line).about, new RegExp(diet));
        break;
      }
      page.next();
    }
    assert.ok(seen[times], `menu reached with ${diet}`);
  }
});

test("9: asked for another way, the words just used are not the suggestion", async (t) => {
  const state = setup(t);
  const page = talk(state);
  const { allWays } = { allWays: ["What time does breakfast start?", "When is breakfast?"] };
  page.said = [{ line: allWays[1], mine: allWays[0] }];
  assert.deepEqual(page.another([allWays[0], "When does breakfast begin?"]), ["When does breakfast begin?"]);
  // It was the only other one: the wording of the recording is new to the learner.
  assert.deepEqual(page.another([allWays[0]]), [allWays[1]]);
  page.said = [];
  assert.deepEqual(page.another(allWays), allWays);
});

test("14: looking back at the warm-up opens the latest one", (t) => {
  const { core } = setup(t);
  let starter;
  const play = (id, day, then) => {
    starter = core.applyStarterEvent(starter, { type: "choose", id, choice: 0, day });
    starter = core.applyStarterEvent(starter, { type: "finish", id, day });
    starter = core.applyStarterEvent(starter, { type: "recall", id, day: then });
  };
  play("work", "2026-12-28", "2026-12-30");
  play("trip", "2026-12-28", "2026-12-29");
  play("career", "2026-12-29", "2027-01-01");
  assert.equal(core.starterLesson(starter, "2027-01-01").id, "career");
  assert.equal(core.starterLesson(starter, "2027-01-01", "trip").id, "trip");
});
