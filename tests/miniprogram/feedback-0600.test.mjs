// From the report on the trial version 0.60.0: results that are told the same everywhere, and a
// sentence that is looked up is never taken for the translation of another one.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const event = (dataset = {}) => ({ currentTarget: { dataset } });
const typed = (value, dataset = {}) => ({ currentTarget: { dataset }, detail: { value } });
const words = require("../../src/vocab/data/words.json").map(([word, ipa, zh, example, form, exampleZh]) => ({ word, ipa, zh, example, form, exampleZh }));

function setup(t) {
  const storage = new Map();
  const state = { storage, urls: [], scrolled: [] };
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2027, 0, 2, 20).getTime() });
  globalThis.wx = {
    getStorageSync: (key) => structuredClone(storage.get(key) ?? ""),
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    removeStorageSync: (key) => storage.delete(key),
    navigateTo: ({ url }) => state.urls.push(url), switchTab: ({ url }) => state.urls.push(url),
    redirectTo() {}, navigateBack() {}, pageScrollTo: (to) => state.scrolled.push(to), nextTick: (run) => run(),
    setNavigationBarTitle() {}, showToast() {}, showActionSheet() {}, showModal() {},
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
    return { ...definition, data: structuredClone(definition.data), setData(patch, done) {
      for (const [path, value] of Object.entries(patch)) {
        const keys = path.replace(/\[(\d+)\]/g, ".$1").split(".");
        const last = keys.pop();
        keys.reduce((at, key) => at[key], this.data)[last] = value;
      }
      if (done) done();
    } };
  };
  return state;
}

test("1 and 12: what is found says what it is, and opens where it stands", (t) => {
  const state = setup(t);
  const page = state.page("sentence/index");
  page.onLoad({});
  page.search(typed("我不爱你"));
  const [part] = page.data.sections;
  assert.deepEqual([part.title, part.items[0].zh, part.items[0].opposite], ["结构相近的句子", "我爱你。", true]);
  assert.match(part.items[0].differs, /^意思相反/);
  assert.match(part.note, /不能当成它的英文/);
  page.search(typed("我把昨天借的两本书都还给小王了"));
  assert.deepEqual([page.data.sections, page.data.found], [[], []]);
  page.search(typed("我想要一杯加冰的水"));
  const [hit] = page.data.sections[0].items;
  assert.deepEqual([page.data.sections[0].title, hit.via], ["就是这一句", "我想要一杯加冰的水。"]);
  page.pick(event({ id: hit.id, via: hit.via }));
  assert.equal(page.data.practice[page.data.sought].zh, "我想要一杯加冰的水。");
  assert.equal(state.scrolled.at(-1).selector, `#try${page.data.sought}`);
  page.pick(event({ id: "busy" }));
  assert.equal(page.data.sought, -1);
});

test("2, 3 and 6: phrases, what goes together, and the order of the Chinese", (t) => {
  const state = setup(t);
  const page = state.page("sentence/index");
  page.onLoad({ id: "forgot-keys" });
  assert.ok(page.data.enRows.every(({ phrase }) => !phrase), "the simple view stays flat");
  page.setMode(event({ mode: "deep" }));
  const row = page.data.enRows.find(({ phrase }) => phrase);
  assert.deepEqual([row.phrase.text, row.phrase.role, row.blocks.map(({ role }) => role)], ["to bring my keys", "宾语", ["不定式", "定语", "bring 的宾语"]]);
  page.choose(event({ id: row.blocks[2].id }));
  assert.equal(page.data.detail.phrase.kind, "不定式短语");
  page.show("homework");
  assert.deepEqual(page.data.orders[0].words, ["I", "homework", "finished"]);
});

test("7: only what was practised again is counted as practised again", (t) => {
  const state = setup(t);
  const page = state.page("drills/talk");
  const { talkScenes } = require("../../miniprogram/pages/drills/talk-content");
  const [first, second] = talkScenes;
  const said = (hows) => hows.map((how, i) => ({ how, line: `Line ${i}.`, label: "", partner: "" }));
  page.store = state.progress.open();
  page.keep = page.hear = page.follow = () => {};
  const finish = (scene, hows) => {
    page.said = said(hows);
    page.picked = { updates: {} };
    page.setData({ scene, right: true, rounds: hows.length, alone: hows.filter((how) => how === "alone").length, drill: null });
    page.next();
  };
  const note = (scene) => {
    page.list();
    return page.data.scenes.find(({ id }) => id === scene.id).note;
  };
  finish(first, ["alone", "judged", "fixed", "fixed", "shown"]);
  assert.equal(note(first), "上次独立完成 1/5 句，自己判断通过 1 句，还有 3 句要重练");
  page.setData({ drill: { left: 0 }, scene: { title: "重练" } });
  page.said = [2, 3, 4].map((i) => ({ how: "alone", line: `Line ${i}.` }));
  page.settle({});
  assert.equal(page.data.results.scenes[0].text, "那一局独立完成 1/5 句，自己判断通过 1 句，重练通过 3 句");
  assert.equal(note(first), "上次独立完成 1/5 句，自己判断通过 1 句，重练通过 3 句");
  // Nothing was practised again here at all.
  finish(second, ["alone", "alone", "alone", "alone", "judged"]);
  assert.equal(note(second), "上次独立完成 4/5 句，自己判断通过 1 句");
  // A result from before keeps its two numbers and claims nothing else.
  state.storage.set("lq.talk.guest", { [first.id]: { rounds: 5, alone: 1, times: 1, title: first.title } });
  assert.equal(note(first), "上次独立完成 1/5 句，没有要重练的句子了");
});

test("8: a merged sentence is checked when each of its sentences is", async (t) => {
  const state = setup(t);
  const page = state.page("scripts/index");
  await page.onLoad({});
  page.create();
  page.input(typed("Talk", { field: "title" }));
  page.input(typed("Good morning. Sales went up. Costs went down. Thank you.", { field: "text" }));
  await page.save();
  const count = () => `${page.data.flags.filter(({ checked }) => checked).length}/${page.data.flags.length}`;
  page.change(event({ index: 1 }));
  await page.mark(event({ field: "sentenceChecks" }));
  await page.mark(event({ field: "focusSentences" }));
  assert.equal(count(), "1/4");
  page.join();
  assert.equal(count(), "0/3", "one of its two sentences was never checked");
  assert.equal(page.data.flags[1].focus, true, "a key sentence stays one");
  page.split();
  assert.equal(count(), "1/4");
  // Checked as a whole it counts, and so do its parts later.
  page.change(event({ index: 1 }));
  page.join();
  await page.mark(event({ field: "sentenceChecks" }));
  assert.equal(count(), "1/3");
  page.split();
  assert.equal(count(), "2/4");
  page.change(event({ index: 1 }));
  page.join();
  await page.mark(event({ field: "sentenceChecks" }));
  assert.equal(count(), "0/3");
});

test("9: the plural of a noun names its singular, not the verb it comes from", (t) => {
  const { core } = setup(t);
  assert.deepEqual(core.baseNote("bookings", "book"), { text: "单数 booking", same: false });
  assert.equal(core.baseNote("booking", "book").text, "相关动词 book");
  assert.equal(core.baseNote("went", "go").text, "原形 go");
  assert.equal(core.baseNote("put off", "put").text, "单词 put");
  assert.equal(core.baseNote("book", "book").text, "");
});

test("15: the last review says so before the first new word", (t) => {
  const state = setup(t);
  const { core } = state;
  const day = state.progress.today();
  let vocab = core.createVocabState();
  for (const rank of [300, 301]) vocab = core.introduce(vocab, rank, "2027-01-01");
  for (const rank of [300, 301]) vocab = { ...vocab, cards: { ...vocab.cards, [rank]: { ...vocab.cards[rank], d: day } } };
  const page = state.page("vocab/index");
  const queue = [{ rank: 300, kind: "sight" }, { rank: 301, kind: "sight" }, { rank: 1, kind: "intro" }, { rank: 2, kind: "intro" }, { rank: 1, kind: "sight", fresh: true }, { rank: 2, kind: "sight", fresh: true }];
  Object.assign(page, { store: state.progress.open(), day, words, vocab, deferred: [], planDaily: 10, seed: 1, tally: core.sessionTally(), knownRun: 0, planned: [300, 301, 1, 2], held: false, changedAt: 0, bar() {}, stopClip() {}, reveal() {} });
  page.setData({ queue, remainingDue: 0 });
  page.show(0, true);
  assert.equal(page.data.reviewsDone, null);
  for (let i = 0; i < 2; i += 1) {
    page.setData({ heard: true });
    page.pick(event({ rank: page.data.current.rank }));
    page.next();
  }
  assert.equal(page.data.current.type, "intro");
  assert.deepEqual(page.data.reviewsDone, { all: true, count: 2, right: 2 });
  page.goOn();
  assert.equal(page.data.reviewsDone, null);
  page.next();
  assert.equal(page.data.reviewsDone, null, "said once");
  page.rest();
  assert.equal(state.urls.at(-1), "/pages/today/index");
});
