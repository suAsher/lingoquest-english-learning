// From the report on the trial version 0.57.0: a review that waits can always be reached, nothing
// unfinished is thrown away, and a prepared sentence explains itself without a service.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const event = (dataset = {}) => ({ currentTarget: { dataset } });
const typed = (value, dataset = {}) => ({ currentTarget: { dataset }, detail: { value } });
const words = require("../../src/vocab/data/words.json").map(([word, ipa, zh, example, form, exampleZh]) => ({ word, ipa, zh, example, form, exampleZh }));

function setup(t) {
  const storage = new Map();
  const state = { storage, toasts: [], sheets: [], urls: [] };
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2027, 0, 1, 20).getTime() });
  globalThis.wx = {
    getStorageSync: (key) => structuredClone(storage.get(key) ?? ""),
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    removeStorageSync: (key) => storage.delete(key),
    navigateTo: ({ url }) => state.urls.push(url), switchTab: ({ url }) => state.urls.push(url),
    redirectTo() {}, navigateBack() {}, pageScrollTo() {}, setNavigationBarTitle() {}, setClipboardData() {},
    showToast: ({ title }) => state.toasts.push(title),
    showActionSheet: (options) => state.sheets.push(options),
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
    return { ...definition, data: structuredClone(definition.data), setData(patch) {
      for (const [path, value] of Object.entries(patch)) {
        const keys = path.replace(/\[(\d+)\]/g, ".$1").split(".");
        const last = keys.pop();
        keys.reduce((at, key) => at[key], this.data)[last] = value;
      }
    } };
  };
  return state;
}

/** The vocabulary page in the middle of a group: reviews, some of them to be heard, then new words. */
function vocabulary(state) {
  const { core } = state;
  const day = state.progress.today();
  let vocab = core.createVocabState();
  for (const rank of [300, 301, 302, 303]) vocab = core.introduce(vocab, rank, "2026-12-31");
  for (const rank of [300, 301, 302, 303]) vocab = { ...vocab, cards: { ...vocab.cards, [rank]: { ...vocab.cards[rank], d: day } } };
  const page = state.page("vocab/index");
  const queue = [
    { rank: 300, kind: "sound" }, { rank: 301, kind: "sight" }, { rank: 302, kind: "build" }, { rank: 303, kind: "sight" },
    { rank: 1, kind: "intro" }, { rank: 2, kind: "intro" }, { rank: 1, kind: "sight", fresh: true }, { rank: 2, kind: "sight", fresh: true },
  ];
  Object.assign(page, { store: state.progress.open(), day, words, vocab, deferred: [], planDaily: 10, seed: 1, tally: core.sessionTally(), knownRun: 0, planned: [300, 301, 302, 303, 1, 2], held: false, changedAt: 0, bar() {}, stopClip() {}, reveal() {} });
  page.setData({ queue });
  page.show(0, true);
  return page;
}
const answer = (page) => {
  const { current } = page.data;
  page.setData({ heard: true });
  page.pick(event({ rank: current.rank }));
  page.next();
};

test("3: a review put off because it has to be heard is counted, offered and reached", (t) => {
  const state = setup(t);
  const page = vocabulary(state);
  const owner = page.store.id;
  page.textFirst();
  assert.deepEqual([page.data.current.rank, page.data.heldSound], [301, 2]);
  answer(page);
  answer(page);
  // The written ones are done. Before the first new word it says what is left.
  assert.equal(page.data.current.type, "intro");
  assert.deepEqual([page.data.heldSound, page.data.heldOpen], [2, true]);
  assert.equal(state.day.heldSounds(owner, page.day), 2);
  page.keepText();
  assert.deepEqual([page.data.heldSound, page.data.heldOpen], [2, false]);
  // "去复习" from any page leads to what is due, not to new word one of ten.
  page.reviewsFirst();
  assert.deepEqual([page.data.current.rank, page.data.current.needsAudio], [300, true]);
  assert.equal(state.day.heldSounds(owner, page.day), 0);
});

test("3: hearing them can be taken up again at once, and the new words keep their places", (t) => {
  const state = setup(t);
  const page = vocabulary(state);
  page.textFirst();
  answer(page);
  page.soundFirst();
  assert.deepEqual(page.data.queue.slice(page.data.index).map(({ rank, kind }) => `${rank} ${kind}`), ["300 sound", "302 build", "303 sight", "1 intro", "2 intro", "1 sight", "2 sight"]);
  // Nothing was answered twice, and nothing was left out.
  assert.equal(new Set(page.data.queue.map(({ rank, kind }) => rank + kind)).size, page.data.queue.length);
});

test("3 and 5: every page asks the vocabulary page for its reviews", (t) => {
  const state = setup(t);
  const { nextStep } = require("../../miniprogram/lib/growth-links");
  nextStep({ target: { type: "vocab", review: true } }, {});
  assert.deepEqual([state.urls.at(-1), state.day.takeReview(), state.day.takeReview()], ["/pages/vocab/index", true, false]);
  nextStep({ target: { type: "vocab" } }, {});
  assert.equal(state.day.takeReview(), false);
  const me = state.page("me/index");
  me.openPart(event({ part: "words", count: 8 }));
  assert.deepEqual([state.urls.at(-1), state.day.takeReview()], ["/pages/vocab/index", true]);
});

test("13: after an update, answers of no known word are given to no group", (t) => {
  const state = setup(t);
  const { core } = state;
  const day = state.progress.today();
  // What 0.56 left behind on the day of the update: counts without words, and groups without them.
  state.storage.set("lq.vocab.sources.guest", { day, cards: 2, rush: 16, short: 0 });
  state.storage.set("lq.vocab.groups.guest", { day, list: [{ fresh: 2, answered: 2, correct: 1, missed: 1, recovered: 1 }] });
  const page = state.page("vocab/index");
  Object.assign(page, { store: state.progress.open(), day, words, vocab: core.createVocabState(), deferred: [], planDaily: 10, elsewhere: null, planned: Array.from({ length: 10 }, (_, i) => i + 1), tally: { ...core.sessionTally(), fresh: 10, answered: 2, correct: 2 } });
  page.setData({ queue: [{ rank: 1, kind: "sight" }] });
  for (let rank = 1; rank <= 8; rank += 1) state.day.noteSource("guest", day, "rush", rank, rank !== 3);
  // The same word again in the rush is practice: the first answer stays.
  state.day.noteSource("guest", day, "rush", 3, true);
  page.addGroup();
  const { groups, loose } = page.summary();
  assert.deepEqual(groups.map(({ allRight, all }) => `${allRight}/${all}`), ["1/2", "9/10"]);
  assert.equal(loose, 17, "told apart instead of added to the latest group");
});

test("10: without a key sentence left all sentences come back", async (t) => {
  const state = setup(t);
  const page = state.page("scripts/index");
  await page.onLoad({});
  page.create();
  page.input(typed("Talk", { field: "title" }));
  page.input(typed("Good morning. Sales went up. Thank you.", { field: "text" }));
  await page.save();
  page.change(event({ index: 1 }));
  await page.mark(event({ field: "focusSentences" }));
  page.toggleFocus();
  assert.deepEqual(page.data.seen.map(({ hidden }) => hidden), [true, false, true]);
  await page.mark(event({ field: "focusSentences" }));
  assert.deepEqual([page.data.onlyFocus, page.data.seen.some(({ hidden }) => hidden)], [false, false]);
  assert.match(state.toasts.at(-1), /已显示全部/);
  // Changing the words of the last key sentence does the same.
  await page.mark(event({ field: "focusSentences" }));
  page.toggleFocus();
  page.editSaved();
  page.input(typed("Good morning. Sales went down a little. Thank you.", { field: "text" }));
  await page.save();
  assert.deepEqual([page.data.onlyFocus, page.data.seen.some(({ hidden }) => hidden)], [false, false]);
});

test("11: a guest script is copied into the account once, unless a second copy is asked for", async (t) => {
  const state = setup(t);
  const page = state.page("scripts/index");
  await page.onLoad({});
  page.create();
  page.input(typed("Intro", { field: "title" }));
  page.input(typed("Hello. I am Lin.", { field: "text" }));
  await page.save();
  const [guest] = state.storage.get("lq.guestScripts.v1");
  // Signed in now. The account already holds a copy that was changed since.
  Object.assign(page, { token: "t", owner: "u1", key: "lq.scriptDraft.u1", guard() {}, load: async () => {} });
  page.items = [{ ...guest, id: "account-1", text: "Hello. I am Lin Wei." }];
  state.storage.set("lq.scriptImports.u1", { [guest.id]: "account-1" });
  page.guests();
  page.copy(event({ index: 0 }));
  const [sheet] = state.sheets;
  assert.match(sheet.alertText, /已经复制到账号里了，账号里的那篇后来改过/);
  sheet.success({ tapIndex: 0 });
  assert.equal(page.current.id, "account-1");
  assert.equal(page.current.text, "Hello. I am Lin Wei.", "nothing was written over");
  page.copy(event({ index: 0 }));
  state.sheets[1].success({ tapIndex: 1 });
  assert.deepEqual([page.data.view, page.data.text, page.source], ["edit", "Hello. I am Lin.", guest.id]);
  // The same words without a note, as on another phone, are recognised as well.
  state.storage.delete("lq.scriptImports.u1");
  page.items = [{ ...guest, id: "account-2" }];
  assert.equal(page.copyOf(guest).id, "account-2");
});

test("9: leaving with records that are not in the account yet is a decision", async (t) => {
  const state = setup(t);
  state.storage.set("lq.token", "t");
  state.storage.set("lq.user", { id: "u1" });
  globalThis.wx.request = ({ fail }) => fail({ errMsg: "request:fail" });
  const store = state.progress.open();
  state.progress.record(store, [{ t: "intro", rank: 5, day: state.progress.today() }]);
  const me = state.page("me/index");
  me.onShow = async () => {};
  const asked = [];
  globalThis.wx.showModal = (options) => { asked.push(options.content); options.success({ confirm: false }); };
  await me.logout();
  assert.match(asked[0], /1 条学习记录还没传到账号/);
  assert.equal(state.storage.get("lq.token"), "t");
  assert.match(me.data.sync.text, /1 条记录还只在本机/);
  globalThis.wx.showModal = (options) => options.success({ confirm: true });
  await me.logout();
  assert.equal(state.storage.has("lq.token"), false);
  assert.ok([...state.storage.entries()].some(([key, value]) => key.includes("u1") && value.ops && value.ops.length === 1), "they stay on the phone for the next sign-in");
});

test("中英拆句: both ways light up, the two views share one explanation, and nothing is recorded", (t) => {
  const state = setup(t);
  const page = state.page("sentence/index");
  page.onLoad({});
  assert.deepEqual([page.data.by, page.data.groups.flatMap(({ items }) => items).length, page.data.total], ["scene", 30, 60]);
  page.setBy(event({ by: "grammar" }));
  assert.deepEqual([page.data.groups[0].name, page.data.groups.flatMap(({ items }) => items).length], ["基础句型", 30]);
  page.search(typed("发烧"));
  assert.deepEqual([page.data.found[0].id, page.data.found[0].via], ["headache", "她发烧了。"]);
  page.search(typed("下雨"));
  assert.equal(page.data.found[0].zh, "如果明天下雨，我就不出去了。");
  page.search(typed("宇宙飞船"));
  assert.deepEqual(page.data.found, []);
  page.pick(event({ id: "busy" }));
  const before = JSON.stringify([...state.storage]);
  const of = (text) => [...page.data.zh, ...page.data.en].find((block) => block.text === text);
  page.choose(event({ id: of("吗").id }));
  // 吗 is no word of the English: the whole question goes with it, marked apart from a translation.
  assert.match(of("Are").look, /kin/);
  assert.match(of("you").look, /kin/);
  assert.match(of("busy").look, /dim/);
  page.choose(event({ id: of("busy").id }));
  assert.match(of("忙").look, /mate/);
  const { lesson } = page.data;
  page.setMode(event({ mode: "deep" }));
  assert.equal(page.data.lesson, lesson);
  page.write(typed("Are you tired today?", { index: 0 }));
  page.check(event({ index: 0 }));
  assert.deepEqual([page.data.practice[0].ok, page.data.practice[0].shown], [true, true]);
  page.write(typed("You is tired", { index: 0 }));
  assert.equal(page.data.practice[0].message, "", "changed words need a new check");
  const kept = JSON.stringify([...state.storage].filter(([key]) => key !== "lq.sentence.mode"));
  assert.equal(kept, before, "looking is not learning");
  for (const { en } of page.data.practice) assert.match(require("../../miniprogram/pages/sentence/lessons").sentenceAudioUrl(en), /^\/media\/sentence\/[a-f0-9]{24}\.m4a$/);
  // Another page can hand over a sentence.
  const linked = state.page("sentence/index");
  linked.onLoad({ zh: encodeURIComponent("我爱你") });
  assert.equal(linked.data.lesson.translation, "I love you.");
});
