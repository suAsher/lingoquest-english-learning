// From the phone and desktop report on 0.47.1.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

/** Ends the clip that is playing, as if it had been heard to the last word. */
const player = { end() {} };
const require = createRequire(import.meta.url);
const event = (dataset = {}) => ({ currentTarget: { dataset } });
const typed = (value) => ({ detail: { value } });
const DAY = "2026-12-29";

function setup(t) {
  for (const file of Object.keys(require.cache))
    if (file.includes("/miniprogram/")) delete require.cache[file];
  const storage = new Map();
  const state = { urls: [], tops: 0, storage };
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2026, 11, 29, 20).getTime() });
  globalThis.wx = {
    getStorageSync: (key) => storage.get(key) ?? "",
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    removeStorageSync: (key) => storage.delete(key),
    navigateTo: ({ url }) => state.urls.push(url),
    switchTab: ({ url }) => state.urls.push(url),
    pageScrollTo: ({ scrollTop }) => { if (scrollTop === 0) state.tops += 1; },
    setNavigationBarTitle() {},
    createInnerAudioContext: () => ({ play() {}, stop() {}, offEnded() {}, offError() {}, onEnded(done) { player.end = done; }, onError() {} }),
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
    return { ...definition, data: structuredClone(definition.data), setData(patch, done) { Object.assign(this.data, patch); if (done) done(); } };
  };
  state.saved = async () => (await progress.load(false, progress.open())).progress;
  return state;
}
/** Reads one text to the end and hears one episode, all today. */
async function studied(state, { words } = {}) {
  const { core, progress } = state;
  const now = new Date().toISOString();
  const store = progress.open();
  const id = "new-coworker";
  const { questions } = core.findPassage(id);
  progress.record(store, [
    ...[{ type: "step", step: "read" }, { type: "questions", choices: questions.map(({ answer }) => answer), answered: questions.length, correct: questions.length }, { type: "quiet" }]
      .map((e) => ({ t: "reader", event: { ...e, id }, now })),
    { t: "listen", event: { type: "blind", id: "work-1", day: DAY, plays: 1, answered: 2, correct: 1 } },
    { t: "listen", event: { type: "done", id: "work-1", day: DAY } },
    ...(words ? Array.from({ length: 10 }, (_, i) => [{ t: "intro", rank: i + 1, day: DAY }, { t: "answer", rank: i + 1, correct: true, day: DAY }]).flat() : []),
  ]);
}

test("a finished part of the day names what was done, and what is next on its own line", async (t) => {
  const state = setup(t);
  await studied(state);
  const today = state.page("today/index");
  await today.refresh();
  const row = (id) => today.data.under.find((item) => item.id === id);
  assert.match(row("listen").detail, /第 1 集 · 第一天/);
  assert.match(row("listen").next, /^下一集：.*第 2 集/);
  assert.equal(row("reader").detail, "《新同事》");
  assert.match(row("reader").next, /^下一篇：《/);
  assert.ok(!row("reader").next.includes("听音乐的豆子"), "81 words are not followed by 291");
  assert.equal(today.data.complete, false);
  // The same suggestion in both places.
  const reader = state.page("reader/index");
  await reader.onLoad({ id: "new-coworker" });
  assert.equal(row("reader").next, `下一篇：《${reader.data.next.titleZh}》`);
  today.onUnload();
});

test("three parts done is an end, not another next step", async (t) => {
  const state = setup(t);
  await studied(state, { words: true });
  const today = state.page("today/index");
  await today.refresh();
  assert.equal(today.data.finished, 3);
  assert.equal(today.data.complete, true);
  assert.equal(today.data.front, null);
  assert.ok(today.data.result.some(({ text }) => text.includes("第一天")));
  assert.ok(today.data.result.some(({ text }) => text.includes("《新同事》")));
  today.enough();
  assert.equal(today.data.rested, true);
  await today.refresh();
  assert.equal(today.data.rested, true, "it stays quiet for the day");
  await today.goOn();
  assert.equal(today.data.complete, false);
  today.onUnload();
});

test("looking at a word list does not make a text the main task", async (t) => {
  const state = setup(t);
  const reader = state.page("reader/index");
  await reader.onLoad({ id: "new-coworker" });
  const today = state.page("today/index");
  await today.refresh();
  assert.equal(today.data.reading.started, false);
  assert.notEqual(today.data.focus?.target, "reader");
  reader.go(event({ step: "read" }));
  await today.refresh();
  assert.equal(today.data.focus.target, "reader");
  today.onUnload();
});

async function sentence(state) {
  const short = state.page("drills/short");
  await short.onLoad();
  if (short.data.step === 1) {
    short.pick(event({ id: short.data.choice.answer }));
    short.write();
  }
  short.card = { ...short.card, prompt: "我有点冷。", reference: "I'm a little cold.", frame: ["I'm", "a little"] };
  return short;
}
test("the opposite of what was asked is changed first, and the learner can still disagree", async (t) => {
  const state = setup(t);
  const short = await sentence(state);
  short.input(typed("I'm a little hot."));
  short.submit();
  assert.equal(short.data.result.self, true);
  assert.equal(short.data.fix, true);
  assert.match(short.data.result.message, /cold.*hot/);
  short.revise();
  assert.equal(short.data.text, "I'm a little hot.");
  short.input(typed("I'm a little cold."));
  short.submit();
  assert.equal(short.data.result.ok, true);
});

test("still to practise: once more at once, or tomorrow where it says", async (t) => {
  const state = setup(t);
  const short = await sentence(state);
  const { id } = short.set;
  short.reveal();
  short.finish(event());
  assert.deepEqual([short.data.step, short.data.later], [3, "明天"]);
  const [waiting] = (await state.saved()).listen.episodes[id].reviews;
  assert.deepEqual([waiting.kind, waiting.due], ["pattern", "2026-12-30"]);
  // Tomorrow it is among what is due, and opens this very sentence.
  const reviews = state.core.listenReviews((await state.saved()).listen, "2026-12-30");
  assert.equal(reviews.length, 1);
  short.redo();
  assert.deepEqual([short.data.step, short.data.text, short.data.result], [2, "", null]);
  short.input(typed("I'm a little cold."));
  short.submit();
  short.finish(event());
  // Written with the reference just seen: right, and still to be shown tomorrow.
  assert.deepEqual([short.data.step, short.data.wrote, short.data.later], [3, true, "明天"]);
});

test("a natural order of one's own is kept, next to the recorded one", (t) => {
  const state = setup(t);
  const talk = state.page("drills/talk");
  talk.onLoad({ id: "drink" });
  if (!talk.data.scene) talk.open(event({ id: talk.data.scenes[0].id }));
  talk.choose(event({ id: talk.data.turn.choices[0].id }));
  talk.line = "Can I have coffee, please?";
  talk.picked = { ...talk.picked, accepted: [talk.line] };
  const { sentenceBoard } = require("../../miniprogram/pages/vocab/board");
  talk.setData({ board: sentenceBoard(talk.line, talk.seed) });
  for (const word of ["Can", "I", "please", "have", "coffee"])
    talk.toggleToken(event({ id: talk.data.board.slots.find((item) => item.text === word).id }));
  talk.say();
  assert.equal(talk.data.right, true);
  assert.equal(talk.data.log.at(-1).text, "Can I please have coffee?");
  assert.deepEqual([talk.said[0].mine, talk.said[0].line], ["Can I please have coffee?", "Can I have coffee, please?"]);
});

test("every step of the warm-up starts at its heading, and the chosen level is explained", async (t) => {
  const state = setup(t);
  const starter = state.page("starter/index");
  await starter.onLoad({ id: "trip", level: "b" });
  assert.match(starter.data.level.text, /第 301 个.*一个人的旅行/);
  starter.play();
  player.end();
  for (const act of [() => starter.choose(event({ index: 0 })), () => (starter.reveal(), starter.finish())]) {
    const before = state.tops;
    act();
    assert.ok(state.tops > before);
  }
  assert.equal(starter.data.item.phase, "summary");
});

test("growth: helped answers wait to be tried alone, they are not a zero", async (t) => {
  const state = setup(t);
  let minute = 0;
  const note = (id, slot, ok, more = {}) => ({ t: "evidence", now: new Date(Date.now() - 3_600_000 + (minute += 1) * 60_000).toISOString(), event: { type: "answer", id, slot, ok, ...more } });
  state.progress.record(state.progress.open(), [
    note("new-coworker", "q0", true, { aids: ["translation"] }), note("new-coworker", "q1", true, { aids: ["translation"] }),
    note("work-1", "b0", false), note("work-1", "b0", true, { again: true }), note("work-1", "b1", true),
  ]);
  const growth = state.page("growth/index");
  growth.onLoad({});
  await growth.refresh();
  const of = (id) => growth.data.tickets.list.find((item) => item.id === id);
  assert.deepEqual([of("read").result, of("read").detail], ["待独立验证", "共练习 2 题。借助翻译 2 题"]);
  assert.deepEqual([of("listen").result, of("listen").detail], ["独立答对 1 题", "共练习 2 题。其余现在：看过答案后答对 1 题。其中订正 1 题"]);
  assert.equal(of("write").result, "还没有练");
});

test("a long word stays inside its ticket on a narrow window", (t) => {
  setup(t);
  const { fit } = require("../../miniprogram/pages/vocab/board");
  for (const windowWidth of [320, 375, 430]) {
    globalThis.wx.getWindowInfo = () => ({ windowWidth });
    // Heavy letters on Windows and Android are about 0.95 em for m and w, 0.66 for the rest.
    assert.ok(fit("recommend") * 6.5 <= windowWidth - 68, String(windowWidth));
    assert.ok(fit("the") <= 56);
  }
});
