// From the report on 0.51.0: one account of every result, on every page.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const event = (dataset = {}) => ({ currentTarget: { dataset } });
const typed = (value) => ({ detail: { value } });
const DAY = "2026-12-30";

function setup(t) {
  const storage = new Map();
  const state = { urls: [], storage, toasts: [], clips: [] };
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2026, 11, 30, 20).getTime() });
  globalThis.wx = {
    getStorageSync: (key) => structuredClone(storage.get(key) ?? ""),
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    removeStorageSync: (key) => storage.delete(key),
    navigateTo: ({ url }) => state.urls.push(url),
    redirectTo: ({ url }) => state.urls.push(url),
    navigateBack() {}, switchTab: ({ url }) => state.urls.push(url), pageScrollTo() {}, setNavigationBarTitle() {},
    showToast: ({ title }) => state.toasts.push(title), showModal: ({ success }) => success({ confirm: true }),
    createInnerAudioContext: () => ({ play() {}, stop() {}, offEnded() {}, offError() {}, onEnded() {}, onError() {} }),
  };
  /** Opens the app again: every module anew, only the storage stays. */
  state.launch = () => {
    if (state.progress) state.progress.reset();
    for (const file of Object.keys(require.cache)) if (file.includes("/miniprogram/")) delete require.cache[file];
    state.core = require("../../miniprogram/lib/core");
    state.progress = require("../../miniprogram/lib/progress");
  };
  state.launch();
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
  return state;
}
const heard = { t: "listen", event: { type: "blind", id: "work-1", day: DAY, plays: 1, answered: 2, correct: 2 } };

test("01: leaving with the reference on the screen does not hide that it was read", async (t) => {
  const state = setup(t);
  state.record(heard);
  const open = async () => { const page = state.page("drills/index"); await page.onLoad({ id: "work-1", kind: "pattern", index: "1", practice: "1" }); return page; };
  const page = await open();
  state.later(1000);
  page.input(typed(`Well, ${page.data.card.reference[0].toLowerCase()}${page.data.card.reference.slice(1)}`));
  page.submit();
  assert.equal(page.data.judge, true);
  page.onUnload();
  state.later(7000);
  const again = await open();
  again.input(typed(again.data.card.reference));
  again.submit();
  assert.equal(again.data.mark.text, "看过答案后答对");
  const { evidence } = await state.saved();
  assert.equal(state.core.standingOf(evidence.items["work-1"].p1), "copied");
});

test("18 and 06: a judged sentence can be changed, and the round says so in one way", async (t) => {
  const state = setup(t);
  state.record(heard);
  const page = state.page("drills/index");
  await page.onLoad({ id: "work-1", kind: "pattern" });
  let changed = false;
  while (!page.data.done) {
    state.later(1000);
    const { card } = page.data;
    if (page.data.board) { page.reveal(); page.next(event()); continue; }
    if (!changed && card.check === "translate") {
      changed = true;
      page.input(typed(`Well, ${card.reference}`));
      page.submit();
      page.revise();
      assert.equal(page.data.text, `Well, ${card.reference}`);
      state.later(1000);
      page.input(typed(`So, ${card.reference}`));
      page.submit();
      page.next(event({ ok: "1" }));
      continue;
    }
    page.input(typed(card.reference));
    page.submit();
    page.next(event({ ok: "1" }));
  }
  assert.equal(page.data.log[1].text, "改过后，自己判断会了");
  assert.match(page.data.history, /后来自己判断会了 1 题/);
  const { evidence } = await state.saved();
  const result = state.core.drillResult(evidence, "work-1", "pattern", 9);
  assert.equal(Object.values(result.counts).reduce((a, b) => a + b), 9);
});

test("13: a sentence written around the gaps is told apart from a full one", async (t) => {
  const state = setup(t);
  state.record(heard);
  const page = state.page("drills/index");
  await page.onLoad({ id: "work-1", kind: "dictation" });
  const whole = page.data.card.reference;
  const words = whole.split(" ");
  const swap = words.findIndex((word) => !page.data.card.answer.includes(word.replace(/\W/g, "")));
  words[swap] = "zebra";
  state.later(1000);
  page.input(typed(words.join(" ")));
  page.submit();
  assert.equal(page.data.mark.text, "空格答对，整句有差异");
  page.revise();
  state.later(1000);
  page.input(typed(whole));
  page.submit();
  assert.equal(page.data.result.ok, true);
});

const daily = (state, count) => state.storage.set("lq.minutes", count);
test("02: another number of words a day begins with the next group", async (t) => {
  const state = setup(t);
  daily(state, 10);
  const words = state.page("vocab/index");
  await words.onShow();
  const pick = (page) => { state.later(500); page.pick(event({ rank: page.data.current.rank })); state.later(500); };
  while (words.data.current.type === "intro") { state.later(500); words.learn(event({ known: 0 })); }
  for (let i = 0; i < 3; i += 1) { pick(words); words.next(event()); }
  const { current } = words.data;
  assert.equal(current.step, 4);
  words.toggleSettings();
  words.setDaily(event({ value: 5 }));
  assert.deepEqual([words.data.current.rank, words.data.current.step, words.data.current.steps], [current.rank, 4, 10]);
  words.toggleSettings();
  assert.equal(words.data.current.rank, current.rank);
  state.launch();
  const back = state.page("vocab/index");
  await back.onShow();
  assert.deepEqual([back.data.current.rank, back.data.current.step, back.data.current.steps, back.data.daily], [current.rank, 4, 10, 5]);
  while (back.data.current) { pick(back); back.next(event()); }
  assert.deepEqual([back.data.summary.correct, back.data.summary.answered], [10, 10]);
  assert.deepEqual(back.data.summary.groups.map(({ answered }) => answered), [10]);
});

test("35: a removed word comes back with the days it had", async (t) => {
  const state = setup(t);
  const { core } = state;
  state.record(
    { t: "book", rank: 5, value: true, day: "2026-12-29", as: null },
    { t: "book", rank: 9, value: true, day: "2026-12-29", as: null },
    { t: "listen", event: { type: "review", id: "work-1", kind: "word", index: 5, label: "x", plain: true, line: 3, due: "2027-01-02" } },
  );
  const before = await state.saved();
  const words = state.page("vocab/index");
  await words.onShow();
  words.openBook();
  const [first, second] = words.data.bookRows;
  state.later(1000);
  words.toggleBook({ timeStamp: 1, ...event({ rank: first.rank, key: first.key }) });
  words.toggleBook({ timeStamp: 2, ...event({ rank: second.rank, key: second.key }) });
  assert.equal(words.data.bookRows.length, 1, "the second tap of a double tap removes nothing");
  assert.ok(words.data.undo);
  words.undoRemove();
  assert.equal(words.data.undo, "");
  const after = await state.saved();
  assert.deepEqual(after.vocab.bookDue, before.vocab.bookDue);
  assert.deepEqual([...after.vocab.book].sort(), [...before.vocab.book].sort());
  assert.equal(core.listenReviews(after.listen, "9999-12-31")[0].due, "2027-01-02");
  words.onUnload();
});

test("34: the whole round is one result, whatever its parts", async (t) => {
  const state = setup(t);
  state.record(...Array.from({ length: 12 }, (_, i) => ({ t: "intro", rank: i + 1, day: DAY })));
  const page = state.page("drills/rush");
  const answer = (right) => { page.pick(event({ rank: right ? page.data.task.rank : 9999 })); clearTimeout(page.wait); page.next(); };
  await page.onLoad();
  page.start();
  for (const ok of [true, true, false, true, false, true, true]) answer(ok);
  page.finish();
  page.rest(); answer(false); answer(true); page.finish();
  page.rest(); while (page.data.state === "play") answer(true);
  assert.deepEqual([page.data.whole.right, page.data.whole.answered], [9, 12]);
  assert.deepEqual([page.data.whole.fixed, page.data.whole.missed], [0, 3]);
  page.again(); while (page.data.state === "play") answer(true);
  assert.deepEqual([page.data.whole.right, page.data.whole.answered, page.data.whole.fixed], [9, 12, 3]);
  page.onUnload();
  const back = state.page("drills/rush");
  await back.onLoad();
  assert.deepEqual([back.data.last.whole.right, back.data.last.whole.answered], [9, 12]);
  back.onUnload();
});

test("05 and 24: a sentence practised again keeps the facts of its dialogue", async (t) => {
  const state = setup(t);
  state.storage.set("lq.talk.type", true);
  const talk = state.page("drills/talk");
  talk.onLoad({});
  talk.enter("hotel");
  talk.choose(event({ id: "reserved" }));
  talk.show();
  talk.settle({});
  assert.ok(state.storage.get("lq.talk.guest").again[0].rule);
  talk.practise(event({ round: "1" }));
  talk.input(typed("I have a booking for nine nights."));
  talk.send();
  assert.match(talk.data.message, /晚数不对/);
  // Kept by an earlier version, without its rule.
  const [old] = state.storage.get("lq.talk.guest").again;
  state.storage.set("lq.talk.guest", { again: [{ line: old.line, label: old.label, partner: old.partner }] });
  talk.practise(event());
  talk.input(typed("I have a booking for nine nights."));
  talk.send();
  assert.match(talk.data.message, /晚数不对/);
});

test("14: the map tells how far an episode is", async (t) => {
  const state = setup(t);
  const { draftKey } = require("../../miniprogram/lib/listen-action");
  const level = async () => { const page = state.page("map/index"); page.onLoad({ place: "work" }); await page.onShow(); return page.data.levels.find(({ n, check }) => n === 5 && !check).text; };
  assert.equal(await level(), "还没听");
  const put = (draft) => state.storage.set(draftKey("", "work-5"), { picks: [-1, -1], line: -1, plays: 0, seed: 1, early: [], ...draft });
  put({ line: 6 });
  assert.match(await level(), /^听到第 7 句，共 \d+ 句$/);
  put({ plays: 1 });
  assert.equal(await level(), "听完了，还没答题");
  put({ plays: 1, picks: [0, 1] });
  assert.equal(await level(), "听完了，答案选好了，还没提交");
});

test("17: what is explained, heard and kept is one word", async (t) => {
  const state = setup(t);
  const { core } = state;
  const content = require("../../miniprogram/lib/content");
  const find = await content.wordFinder();
  const seen = { short: 0, phrase: 0 };
  for (const { id: story, episodes } of core.listenCatalog.slice(0, 4))
    for (const { n } of episodes.slice(0, 6)) {
      const page = state.page("episode/index");
      await page.onLoad({ id: `${story}-${n}` });
      for (const line of page.data.lines)
        for (const part of line.parts.filter(({ word, text }) => word && /['’]/.test(text))) {
          await page.lookup(event({ token: part.text, line: line.index, at: part.at }));
          const { selection } = page.data;
          if (/\s/.test(selection.token)) {
            seen.phrase += 1;
            if (selection.single) assert.equal(selection.spoken.word, selection.single.word.word, `${line.en}: ${part.text}`);
          } else if (!/['’]s$/.test(part.text)) {
            seen.short += 1;
            assert.equal(selection.loose || !selection.word, true, `${line.en}: ${part.text}`);
          }
        }
      page.onUnload();
    }
  assert.ok(seen.short > 20 && seen.phrase > 0, JSON.stringify(seen));
  assert.ok(find("hold"));
});

test("28 to 30: a kept answer says which attempt it was, and doing it again is one tap", async (t) => {
  const state = setup(t);
  state.storage.set("lq.kept.guest", JSON.stringify({ mode: "on", items: [] }));
  const write = async (texts) => {
    const page = state.page("route/index");
    await page.onLoad({ id: "final", from: "results" });
    texts.forEach((value, index) => page.input({ detail: { value }, currentTarget: { dataset: { index } } }));
    page.submit();
    return page;
  };
  const wrong = await write(["I'm sorry, but the testing won't be finished until June 16.", "We could launch on July 17.", "Would that work for you?"]);
  await wrong.keepAnswer();
  state.later(1000);
  await write(["I'm sorry, but the testing won't be finished until June 16.", "We could launch on June 17.", "Would that work for you?"]);
  const page = state.page("route/index");
  await page.onLoad({ view: "results" });
  const [row] = page.data.history;
  assert.equal(row.last.text, "3 项都说清了");
  assert.equal(row.own.about, "第 1 次提交，说清 2/3 项，没说清：提出日期");
  page.redo(event({ id: "final" }));
  page.redo(event({ id: "invite-a", invite: true }));
  assert.deepEqual(state.urls.slice(-2), ["/pages/route/index?id=final&from=results", "/pages/challenge/index?retry=invite-a"]);
});

test("33: a script opens as it was left, with the sentence still covered", async (t) => {
  const state = setup(t);
  const { core } = state;
  const now = new Date().toISOString();
  const script = require("../../miniprogram/pages/scripts/judge").parseScriptDocument({ id: "00000000-0000-4000-8000-000000000001", revision: 1, createdAt: now, updatedAt: now, title: "T", text: "One is here. Two is here. Three is here.", study: { ...require("../../miniprogram/pages/scripts/judge").emptyStudy(), focusSentences: [1] } });
  state.storage.set("lq.guestScripts.v1", [script]);
  // The place as 0.51 kept it.
  state.storage.set("lq.scriptPlace.guest", { [script.id]: 2 });
  const open = async () => { const page = state.page("scripts/index"); await page.onLoad(); page.pick(event({ index: 0 })); return page; };
  const page = await open();
  assert.deepEqual([page.data.index, page.data.mode], [2, "show"]);
  page.setMode(event({ mode: "hide" }));
  page.toggleFocus();
  page.answer(typed("Two is"));
  const back = await open();
  assert.deepEqual([back.data.index, back.data.mode, back.data.onlyFocus, back.data.answer], [1, "hide", true, "Two is"]);
  assert.equal(back.data.seen[0].text, "已遮住");
});
