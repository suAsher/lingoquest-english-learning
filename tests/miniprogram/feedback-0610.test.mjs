// From the walk-through report on the trial version 0.61.0: the way back, taps that seem to do
// nothing, and results that are told once and in order.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const event = (dataset = {}) => ({ currentTarget: { dataset } });
const words = require("../../src/vocab/data/words.json").map(([word, ipa, zh, example, form, exampleZh]) => ({ word, ipa, zh, example, form, exampleZh }));
const wait = () => new Promise((done) => setImmediate(done));

/** WeChat's stack of pages, as far as these pages use it. */
function setup(t, { signedIn = false } = {}) {
  const storage = new Map();
  const state = { storage, pages: [], toasts: [], modals: [], clip: null, requests: [], scrolled: [], online: true, revision: 3 };
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2027, 0, 2, 10, 11).getTime() });
  if (signedIn) {
    storage.set("lq.token", "token");
    storage.set("lq.user", { id: "u1", name: "Lin", username: "lin" });
  }
  const load = (name) => {
    let definition;
    globalThis.Page = (value) => { definition = value; };
    const file = require.resolve(`../../miniprogram/pages/${name}.js`);
    delete require.cache[file];
    require(file);
    return { ...definition, route: "pages/" + name, data: structuredClone(definition.data), setData(patch, done) {
      for (const [path, value] of Object.entries(patch)) {
        const keys = path.replace(/\[(\d+)\]/g, ".$1").split(".");
        const last = keys.pop();
        keys.reduce((at, key) => at[key], this.data)[last] = value;
      }
      if (done) done();
    } };
  };
  state.top = () => state.pages.at(-1);
  state.open = async (url) => {
    const [path, query = ""] = url.replace(/^\/pages\//, "").split("?");
    if (state.pages.length) state.top().onHide?.();
    const page = load(path);
    state.pages.push(page);
    await page.onLoad?.(Object.fromEntries(query.split("&").filter(Boolean).map((part) => part.split("="))));
    await page.onShow?.();
    await wait();
    return page;
  };
  /** The button of WeChat itself, or a swipe. */
  state.back = async (delta = 1) => {
    for (const page of state.pages.splice(-delta).reverse()) page.onUnload?.();
    await state.top()?.onShow?.();
    await wait();
    return state.top();
  };
  globalThis.getCurrentPages = () => [...state.pages];
  globalThis.wx = {
    getStorageSync: (key) => structuredClone(storage.get(key) ?? ""),
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    removeStorageSync: (key) => storage.delete(key),
    navigateTo: ({ url }) => { state.going = state.open(url); }, navigateBack: ({ delta } = {}) => { state.going = state.back(delta); },
    switchTab: ({ url }) => { state.tab = url; }, redirectTo() {}, pageScrollTo: (to) => state.scrolled.push(to), nextTick: (run) => run(),
    setNavigationBarTitle() {}, showToast: ({ title }) => state.toasts.push(title), showActionSheet() {}, showModal: (modal) => state.modals.push(modal),
    setClipboardData: (call) => state.clip(call), request(call) { state.requests.push(call); state.answer(call); },
    createInnerAudioContext: () => ({ play() {}, stop() {}, offEnded() {}, offError() {}, onEnded() {}, onError() {} }),
  };
  for (const file of Object.keys(require.cache)) if (file.includes("/miniprogram/")) delete require.cache[file];
  state.core = require("../../miniprogram/lib/core");
  state.progress = require("../../miniprogram/lib/progress");
  state.answer = ({ url, success, fail }) => {
    if (!state.online) return fail({ errMsg: "request:fail" });
    const data = url.includes("/progress") ? { revision: state.revision, progress: state.core.createInitialProgress(), syncVersion: 1 } : url.includes("/session") ? { user: { id: "u1", name: "Lin", username: "lin" }, membership: null } : {};
    success({ statusCode: 200, data: { success: true, data } });
  };
  t.after(() => { for (const page of state.pages) page.onUnload?.(); state.progress.reset(); for (const key of ["wx", "Page", "getCurrentPages"]) delete globalThis[key]; });
  return state;
}

test("F01: a refused privacy prompt is explained, and can be answered again", async (t) => {
  const state = setup(t);
  const copy = require("../../miniprogram/lib/copy");
  const calls = [];
  state.clip = (call) => { calls.push(call.data); call.fail({ errMsg: "setClipboardData:fail privacy permission is not authorized", errno: 104 }); };
  copy("https://example.test/", { byHand: "也可以在浏览器里输入 example.test。" });
  assert.match(state.modals[0].content, /隐私保护指引.*example\.test/);
  state.clip = (call) => { calls.push(call.data); call.success({}); };
  state.modals[0].success({ confirm: true });
  assert.equal(calls.length, 2);
  state.clip = (call) => call.fail({ errMsg: "setClipboardData:fail" });
  copy("x");
  assert.equal(state.toasts.at(-1), "没能复制，请重试");
  // No page may call WeChat itself and stay silent.
  const root = fileURLToPath(new URL("../../miniprogram/", import.meta.url));
  const files = readdirSync(root, { recursive: true }).filter((file) => file.endsWith(".js"));
  assert.deepEqual(files.filter((file) => readFileSync(join(root, file), "utf8").includes("wx.setClipboardData")), [join("lib", "copy.js")]);
});

test("F04: from the questions back to the text, and from the text back to the list", async (t) => {
  const state = setup(t);
  const { id, questions } = state.core.readerPassages[0];
  await state.open("/pages/today-list-stand-in".replace("today-list-stand-in", "reader/index"));
  state.top().visit(event({ id }));
  await state.going;
  const text = state.top();
  text.go(event({ step: "read" }));
  text.onPageScroll({ scrollTop: 640 });
  text.toQuestions(event());
  await state.going;
  const ask = state.top();
  assert.notEqual(ask, text);
  assert.deepEqual([ask.data.step, ask.data.submitted], ["questions", false]);
  // Left with one answer chosen: the text is where it was, and the choice waits.
  ask.choose(event({ q: 0, o: questions[0].answer }));
  const before = state.scrolled.length;
  assert.equal(await state.back(), text);
  assert.deepEqual([text.data.step, text.data.submitted, state.scrolled.length], ["read", false, before]);
  text.toQuestions(event());
  await state.going;
  assert.equal(state.top().data.choices[0], questions[0].answer);
  questions.forEach(({ answer }, q) => state.top().choose(event({ q, o: answer })));
  state.top().check();
  assert.ok(state.top().data.quietDay);
  // The results, back to the text, and to the results again: the day can still be counted.
  await state.back();
  assert.deepEqual([text.data.submitted, text.data.finished, Boolean(text.data.quietDay)], [true, false, true]);
  text.toQuestions(event());
  await state.going;
  state.top().quiet();
  assert.equal(state.top().data.step, "summary");
  state.top().toText();
  await state.going;
  assert.deepEqual([state.top() === text, text.data.step, text.data.finished], [true, "read", true]);
  // F10: done again without the answers, unless they are asked for.
  text.toQuestions(event({ again: "1" }));
  await state.going;
  assert.deepEqual([state.top().data.step, state.top().data.submitted, state.top().data.explained], ["questions", false, false]);
  // Half of it done again, back at the text that waits as well.
  state.top().choose(event({ q: 0, o: questions[0].answer }));
  await state.back();
  assert.deepEqual([text.data.submitted, text.data.resumed], [false, true]);
  text.toQuestions(event());
  await state.going;
  assert.equal(state.top().data.choices[0], questions[0].answer);
  await state.back();
  text.toQuestions(event({ again: "1" }));
  await state.going;
  state.top().back();
  await state.going;
  assert.equal(state.pages.length, 1, "the list itself, not another copy of it");
  assert.ok(state.top().data.list.find((item) => item.id === id).done);
});

test("F04: from the results to a part of the text, and back to the results", async (t) => {
  const state = setup(t);
  const { id, questions } = state.core.readerPassages[0];
  const first = await state.open("/pages/reader/index?id=" + id);
  first.go(event({ step: "questions" }));
  questions.forEach(({ answer }, q) => first.choose(event({ q, o: q ? answer : (answer + 1) % 3 })));
  first.check();
  first.quiet();
  state.pages.length = 0;
  const results = await state.open("/pages/reader/index?id=" + id);
  assert.deepEqual([results.data.step, results.data.back, results.data.mistakes], ["summary", true, 1]);
  const visit = async (part) => { results.toPart(event({ part })); await state.going; return state.top(); };
  for (const [part, step, submitted] of [["answers", "questions", true], ["again", "questions", false], ["check", "check", true], ["read", "read", true]]) {
    const page = await visit(part);
    assert.deepEqual([part, page !== results, page.data.step, page.data.submitted], [part, true, step, submitted]);
    assert.equal(await state.back(), results);
    assert.equal(results.data.step, "summary");
  }
  // From the questions on top of the results, the text itself opens, not the results again.
  const ask = await visit("answers");
  ask.toText();
  assert.deepEqual([state.top() === ask, ask.data.step], [true, "read"]);
  await state.back();
  const wrong = await visit("wrong");
  assert.deepEqual(wrong.data.retry, [true, false]);
  wrong.choose(event({ q: 0, o: questions[0].answer }));
  wrong.check();
  await state.back();
  assert.deepEqual([results.data.mistakes, results.data.justSeen], [0, true]);
});

test("F04: the next text opens in the place of the one that is done", async (t) => {
  const state = setup(t);
  const { id, questions } = state.core.readerPassages[0];
  const text = await state.open("/pages/reader/index?id=" + id);
  text.go(event({ step: "read" }));
  text.toQuestions(event());
  await state.going;
  questions.forEach(({ answer }, q) => state.top().choose(event({ q, o: answer })));
  state.top().check();
  state.top().quiet();
  const { next } = state.top().data;
  state.top().nextPassage();
  await state.going;
  assert.deepEqual([state.pages.length, state.top() === text, text.data.passage.id, text.data.step], [1, true, next.id, "preview"]);
});

test("F04: a dialogue, a sentence and a script lead back to their lists", async (t) => {
  const state = setup(t);
  const talks = await state.open("/pages/drills/talk");
  talks.visit(event({ id: talks.data.scenes[0].id }));
  await state.going;
  assert.ok(state.top().data.scene && state.top() !== talks);
  state.top().choose(event({ id: state.top().data.turn.choices[0].id }));
  state.top().show();
  state.top().next();
  assert.equal(await state.back(), talks);
  assert.equal(talks.data.scene, null);
  assert.ok(talks.data.open, "left in the middle, the list offers to go on");
  talks.visit(event({ how: "on" }));
  await state.going;
  assert.equal(state.top().data.rounds, 1);
  state.top().back();
  await state.going;
  assert.equal(state.top(), talks);

  state.pages.length = 0;
  const list = await state.open("/pages/sentence/index");
  list.search({ detail: { value: "我想要一杯加冰的水" } });
  const [hit] = list.data.sections[0].items;
  list.visit(event({ id: hit.id, via: hit.via }));
  await state.going;
  assert.equal(state.top().data.practice[state.top().data.sought].zh, hit.via);
  await state.back();
  assert.deepEqual([state.top() === list, list.data.query, list.data.lesson], [true, "我想要一杯加冰的水", null]);

  state.pages.length = 0;
  const scripts = await state.open("/pages/scripts/index");
  scripts.visit(event({ how: "new" }));
  await state.going;
  assert.equal(state.top().data.view, "edit");
  for (const [field, value] of [["title", "Update"], ["text", "We are on track. I will send the plan."]]) state.top().input({ currentTarget: { dataset: { field } }, detail: { value } });
  await state.back();
  assert.deepEqual([state.top() === scripts, scripts.data.draft, scripts.data.draftTitle], [true, true, "Update"]);
  scripts.visit(event({ how: "draft" }));
  await state.going;
  assert.equal(state.top().data.title, "Update");
  await state.top().save();
  assert.equal(state.top().data.view, "practice");
  await state.back();
  assert.deepEqual([scripts.data.draft, scripts.data.items.length], [false, 1]);
  scripts.visit(event({ index: 0 }));
  await state.going;
  assert.equal(state.top().data.lines.length, 2);
});

test("F06: synced means that the account was asked just now", async (t) => {
  const state = setup(t, { signedIn: true });
  const me = await state.open("/pages/me/index");
  await wait();
  assert.equal(me.data.sync.text, "上次同步 今天 10:11");
  t.mock.timers.setTime(new Date(2027, 0, 2, 10, 20).getTime());
  const before = state.requests.length;
  await me.syncNow();
  assert.ok(state.requests.slice(before).some(({ url }) => url.includes("/progress")));
  assert.deepEqual([me.data.sync.text, state.toasts.at(-1), me.data.syncing], ["上次同步 今天 10:20", "已同步", false]);
  state.online = false;
  t.mock.timers.setTime(new Date(2027, 0, 2, 10, 30).getTime());
  await me.syncNow();
  assert.deepEqual([me.data.sync.text, state.toasts.at(-1)], ["上次同步 今天 10:20", "没连上网络，记录仍在本机"]);
});

function vocabulary(state, definition) {
  const content = require("../../miniprogram/lib/content");
  content.loadWords = async () => words;
  content.wordFinder = async () => () => null;
  return definition;
}

test("F05, F07 and F09: a group says what comes next, and its own result comes first", async (t) => {
  const state = setup(t);
  vocabulary(state);
  const page = await state.open("/pages/vocab/index");
  const later = () => { page.changedAt = 0; };
  while (page.data.current.type === "intro") { later(); page.learn(event({ known: "0" })); }
  const labels = [];
  let asked = 0;
  for (let guard = 0; page.data.current && guard < 60; guard += 1) {
    const { current } = page.data;
    later();
    // The second one is not known. The impatient finger taps everything twice.
    const rank = !current.retry && (asked += 1) === 2 ? -1 : current.rank;
    const pick = { ...event({ rank }), timeStamp: 1 };
    page.pick(pick);
    page.pick(pick);
    labels.push([current.label, page.data.onward]);
    if (rank === -1) assert.equal(page.data.current.later, true);
    if (current.retry) assert.equal(current.between, true);
    const { index } = page.data;
    page.next({ ...event(), timeStamp: 1 });
    assert.equal(page.data.index, index, "the second half of a double tap does not go on");
    later();
    page.next(event());
  }
  assert.deepEqual(labels.filter(([, text]) => text !== "下一个"), [["新词自测", "先重练 1 个错词"], ["错词重练", "接着自测"], ["新词自测", "看结果"]]);
  assert.equal(labels.length, 11);
  const { summary, done } = page.data;
  assert.deepEqual([done, summary.correct, summary.answered, summary.recovered, summary.retries], [true, 9, 10, 1, 1]);
});

test("F03 and F14: more practice opens at once, before the account has answered", async (t) => {
  const state = setup(t, { signedIn: true });
  const page = await state.open("/pages/today/index");
  const { enough } = page;
  state.storage.set("lq.day.u1", "2027-01-02");
  await page.refresh();
  assert.equal(page.data.complete, true);
  const answer = state.answer;
  const waiting = [];
  state.answer = (call) => waiting.push(call);
  const going = page.goOn();
  assert.deepEqual([page.data.complete, page.data.rested, page.data.still], [false, false, true], "nothing was waited for, and a second tap is caught");
  state.answer = answer;
  waiting.forEach(answer);
  await going;
  assert.deepEqual([page.data.complete, page.data.over], [false, true]);
  enough.call(page);
  assert.equal(page.data.rested, true);
  await page.goOn();
  assert.deepEqual([page.data.rested, page.data.waking], [false, false]);
});

test("F09 and F12: one way to tell a text, and its own line to read it aloud", async (t) => {
  const state = setup(t);
  const entry = { checks: [], quietDays: ["2027-01-01"], step: "summary", choices: [0, 0], openedAt: "2027-01-01T08:00:00.000Z", pendingAloud: true };
  const said = (questions, firstQuestions) => state.core.readingMark("my-morning", { ...entry, questions, firstQuestions }).done;
  assert.equal(said({ correct: 2, answered: 2 }), "✓ 精读完成，第一次答对 2/2");
  assert.equal(said({ correct: 2, answered: 2 }, { correct: 0, answered: 2 }), "✓ 精读完成，第一次答对 0/2，最近 2/2");
  const listen = await state.open("/pages/listen/index");
  listen.readAloud(event({ id: "my-morning" }));
  await state.going;
  assert.equal(state.top().route, "pages/reader/index");
});
