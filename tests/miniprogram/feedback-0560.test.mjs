// From the report on the trial version 0.56.0: what is covered stays covered, and no word of a
// group goes missing.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const event = (dataset = {}) => ({ currentTarget: { dataset } });
const typed = (value) => ({ detail: { value } });

function setup(t) {
  const storage = new Map();
  const state = { storage };
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2027, 0, 1, 20).getTime() });
  globalThis.wx = {
    getStorageSync: (key) => structuredClone(storage.get(key) ?? ""),
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    removeStorageSync: (key) => storage.delete(key),
    navigateTo() {}, redirectTo() {}, navigateBack() {}, switchTab() {}, pageScrollTo() {}, setNavigationBarTitle() {}, showToast() {},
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
  return state;
}
async function script(state, text) {
  const page = state.page("scripts/index");
  await page.onLoad({});
  page.create();
  for (const [field, value] of [["title", "T"], ["text", text]]) page.input({ currentTarget: { dataset: { field } }, detail: { value } });
  await page.save();
  return page;
}
const mode = (page, name) => page.setMode(event({ mode: name }));

test("6: a covered sentence is never quoted, in whatever order it was checked and covered", async (t) => {
  const page = await script(setup(t), "Sales rose by 25%.");
  page.answer(typed("Sales rose by 24%."));
  page.check();
  assert.match(page.data.feedback, /25%/);
  for (const name of ["hide", "hint"]) {
    mode(page, name);
    assert.doesNotMatch(page.data.feedback, /25%/);
    // Checked while it is covered.
    page.check();
    assert.doesNotMatch(page.data.feedback, /25%/);
    assert.equal(page.data.more, true);
    mode(page, "show");
    assert.match(page.data.feedback, /25%/);
    mode(page, name);
    assert.doesNotMatch(page.data.feedback, /25%/);
    // Asked for, it is there. Covered once more, it is gone.
    page.showDiff();
    assert.match(page.data.feedback, /25%/);
    mode(page, "show");
    mode(page, name);
    assert.doesNotMatch(page.data.feedback, /25%/);
    mode(page, "show");
  }
});

test("6: nor by a note that the same date was written another way", async (t) => {
  const page = await script(setup(t), "Our trip starts on July 4, 2027.");
  mode(page, "hide");
  page.answer(typed("Our trip starts on 2027-07-04."));
  page.check();
  assert.doesNotMatch(page.data.feedback, /July/);
  assert.match(page.data.feedback, /意思一致/);
  page.showDiff();
  assert.match(page.data.feedback, /July 4, 2027/);
});

test("6: writing it again starts with an empty box and a covered sentence", async (t) => {
  const state = setup(t);
  const page = await script(state, "Sales rose by 25%.");
  page.answer(typed("Sales rose by 24%."));
  page.check();
  page.rewrite();
  const { answer, feedback, more, seen } = page.data;
  assert.deepEqual([answer, feedback, more, page.data.mode], ["", "", false, "hide"]);
  assert.doesNotMatch(seen[0].text, /Sales/);
  // Nothing of the old sentence comes back with the next visit.
  const again = state.page("scripts/index");
  await again.onLoad({});
  again.pick(event({ index: 0 }));
  assert.equal(again.data.answer, "");
});

test("8: each group says where all of its words were answered", (t) => {
  const state = setup(t);
  const { core } = state;
  const day = state.progress.today();
  const words = Array.from({ length: 30 }, (_, i) => ({ word: "w" + i, zh: "词" + i }));
  const vocab = state.page("vocab/index");
  Object.assign(vocab, { store: state.progress.open(), day, words, vocab: core.createVocabState(), deferred: [], planDaily: 10 });
  const group = (from, misses) => {
    vocab.elsewhere = null;
    vocab.planned = Array.from({ length: 10 }, (_, i) => from + i);
    vocab.tally = core.sessionTally();
    for (let rank = from; rank < from + 10; rank += 1) { vocab.vocab = core.introduce(vocab.vocab, rank, day); vocab.tally.fresh += 1; }
    for (let i = 0; i < 10; i += 1) {
      const right = !misses.includes(i);
      vocab.vocab = core.answer(vocab.vocab, from + i, right, day);
      state.day.noteSource("guest", day, i < 8 ? "rush" : "cards", from + i, right);
      if (i >= 8) vocab.tally = core.scoreAnswer(vocab.tally, { rank: from + i, kind: "sight", fresh: true }, right);
    }
    vocab.addGroup();
  };
  vocab.data.queue = [{ rank: 1, kind: "sight" }];
  group(1, [0, 9]);
  group(11, [3, 8]);
  const { groups, whole, today } = vocab.summary();
  assert.deepEqual(groups.map(({ allRight, all, places }) => [allRight, all, places]), [
    [8, 10, "词汇页自测 2 个，单词快闯 8 个"],
    [8, 10, "词汇页自测 2 个，单词快闯 8 个"],
  ]);
  assert.deepEqual([whole.allRight, whole.all], [8, 10]);
  assert.deepEqual(today, { fresh: 20, answered: 20, correct: 16 });
  // An answer to a word of no group is given to none.
  vocab.vocab = core.introduce(vocab.vocab, 21, day);
  vocab.vocab = core.answer(vocab.vocab, 21, true, day);
  state.day.noteSource("guest", day, "rush", 21, true);
  vocab.vocab = core.introduce(vocab.vocab, 22, day);
  vocab.vocab = core.answer(vocab.vocab, 22, true, day);
  vocab.planned = [22];
  assert.deepEqual(vocab.answeredElsewhere(), {});
  assert.equal(vocab.summary().loose, 1);
});

test("9: the overview and the list behind it have one name and one count", async (t) => {
  const state = setup(t);
  const now = new Date().toISOString();
  state.progress.record(state.progress.open(), [0, 1].map((i) => ({ t: "evidence", now, event: { type: "answer", id: "work-1", slot: "b" + i, ok: true, aids: i ? ["early"] : [] } })));
  const growth = state.page("growth/index");
  growth.onLoad({});
  await growth.onShow();
  const list = growth.data.tickets.list;
  assert.match(list[0].detail, /^共练习 2 题。提前选择 1 题/);
  for (const { id, name } of list) {
    const page = state.page("growth/index");
    page.onLoad({ view: id });
    assert.equal(page.data.title, name);
  }
  const page = state.page("growth/index");
  page.onLoad({ view: "listen" });
  await page.onShow();
  assert.deepEqual(page.data.groupLines, ["共练习 2 题", "独立作答 1 题，第一次答对 1 题", "提前选择 1 题"]);
});
