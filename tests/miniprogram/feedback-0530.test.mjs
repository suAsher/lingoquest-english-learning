// From the report on the trial version 0.53.0: records that say what happened, and nothing written that gets lost.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import test from "node:test";

/** Ends the clip that is playing, as if it had been heard to the last word. */
const player = { end() {} };
const require = createRequire(import.meta.url);
const event = (dataset = {}) => ({ currentTarget: { dataset } });
const typed = (value) => ({ detail: { value } });
const DAY = "2026-12-31";
const NEXT = "2027-01-01";

function setup(t) {
  const storage = new Map();
  const state = { urls: [], storage };
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2026, 11, 31, 12).getTime() });
  globalThis.wx = {
    getStorageSync: (key) => structuredClone(storage.get(key) ?? ""),
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    removeStorageSync: (key) => storage.delete(key),
    navigateTo: ({ url }) => state.urls.push(url),
    redirectTo: ({ url }) => state.urls.push(url),
    navigateBack() {}, switchTab: ({ url }) => state.urls.push(url), pageScrollTo() {}, setNavigationBarTitle() {},
    showToast() {}, showModal: ({ success }) => success({ confirm: true }),
    createInnerAudioContext: () => ({ play() {}, stop() {}, offEnded() {}, offError() {}, onEnded(done) { player.end = done; }, onError() {} }),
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
      for (const [key, value] of Object.entries(patch)) {
        const [first, second] = key.split(".");
        if (second) this.data[first] = { ...this.data[first], [second]: value };
        else this.data[key] = value;
      }
      if (done) done();
    } };
  };
  state.saved = async () => (await state.progress.load(false, state.progress.open())).progress;
  state.record = (...ops) => state.progress.record(state.progress.open(), ops);
  state.later = (ms) => t.mock.timers.tick(ms);
  return state;
}
const heard = (id = "work-1") => ({ t: "listen", event: { type: "blind", id, day: DAY, plays: 1, answered: 2, correct: 2 } });
const answer = (id, slot, ok, more = {}, minute = 0) => ({ t: "evidence", now: new Date(2026, 11, 31, 9, minute).toISOString(), event: { type: "answer", id, slot, ok, ...more } });
const extras = (story) => JSON.parse(readFileSync(new URL(`../../src/listen/extras/${story}.json`, import.meta.url)));
const open = async (state, query) => { const page = state.page("drills/index"); await page.onLoad(query); return page; };

test("1: every question on the growth page is the one that was asked", async (t) => {
  const state = setup(t);
  const items = [];
  for (const story of ["work", "campus"]) for (const { n, patterns } of extras(story).episodes) patterns.forEach((_, i) => {
    for (const variant of [0, 1]) items.push({ story, n, i, variant, slot: `p${i * 3 + 2}${variant ? ".1" : ""}` });
  });
  state.record(...items.map(({ story, n, slot }, i) => answer(`${story}-${n}`, slot, false, {}, i % 60)));
  const growth = state.page("growth/index");
  growth.onLoad({ view: "write" });
  await growth.onShow();
  while (growth.data.items.length < growth.data.count) await growth.more();
  const shown = new Map(growth.data.items.map((item) => [item.key, item.line]));
  assert.equal(shown.size, items.length);
  for (const { story, n, i, variant, slot } of items) {
    const { zh, sample } = extras(story).episodes.find((item) => item.n === n).patterns[i].situations[variant];
    assert.deepEqual(shown.get(`${story}-${n}:${slot}`), { zh, en: sample });
  }
  // And it opens that very question.
  const row = growth.data.items.findIndex(({ key }) => key === "work-1:p2.1");
  growth.item(event({ index: row }));
  const url = new URL("https://x" + state.urls.at(-1));
  assert.deepEqual([url.searchParams.get("index"), url.searchParams.get("variant")], ["2", "1"]);
  const page = await open(state, { ...Object.fromEntries(url.searchParams), kind: "pattern" });
  assert.equal(page.data.card.prompt, extras("work").episodes[0].patterns[0].situations[1].zh);
});

test("1: without the situations there is no sentence rather than a wrong one", async (t) => {
  const { core } = setup(t);
  const story = await require("../../miniprogram/lib/content").loadStory("work");
  assert.equal(core.itemLine({ review: { id: "work-1", kind: "pattern", index: 2 } }, story.episodes[0]), null);
});

test("2: the parts of the corrected questions add up to the headline", async (t) => {
  const state = setup(t);
  state.record(
    // Missed, looked up, written with the answer in sight.
    answer("work-1", "p1", false), answer("work-1", "p1", true, { aids: ["answer"] }, 1),
    // Missed and put right, by a hint, by oneself, and in listening and reading.
    answer("work-1", "p4", false), answer("work-1", "p4", true, { aids: ["hint"] }, 1),
    answer("work-1", "d0", false), answer("work-1", "d0", true, {}, 1),
    answer("work-1", "b0", false), answer("work-1", "b0", true, {}, 1),
    answer("asking-the-way", "q0", false), answer("asking-the-way", "q0", true, {}, 1),
    answer("work-1", "p7", null, { self: false, changed: "told" }), answer("work-1", "p7", true, { aids: ["hint"] }, 1),
    answer("work-1", "p0", true), answer("work-1", "p3", false));
  const growth = state.page("growth/index");
  growth.onLoad({});
  await growth.onShow();
  const parts = growth.data.tickets.list.map(({ count }) => count.redo);
  assert.equal(growth.data.report.corrected, 5);
  assert.deepEqual(parts, [1, 1, 3]);
  const write = growth.data.tickets.list[2];
  assert.equal(write.detail, "共练习 6 题。写完又改过 1 题。第一次没独立答对的，现在：按提示改对 2 题，看过答案后答对 2 题，还要练 1 题。订正了 3 题");
  assert.equal(Object.values(write.count).reduce((sum, n) => sum + n, 0), write.total);
  const list = state.page("growth/index");
  list.onLoad({ view: "corrected" });
  await list.onShow();
  assert.equal(list.data.count, 5);
  assert.ok(list.data.items.every(({ seal }) => seal === "redo"));
});

test("3: what the app pointed out is not called the learner's own verdict", async (t) => {
  const state = setup(t);
  state.record(heard("work-6"));
  const page = await open(state, { id: "work-6", kind: "pattern", index: "8", practice: "1" });
  page.input(typed("Next time, I'll bring a heavier bag."));
  page.submit();
  assert.equal(page.data.fix, true);
  page.revise();
  state.later(60_000);
  page.input(typed(page.data.card.reference));
  page.submit();
  page.next(event());
  const [item] = state.core.growthReport(await state.saved(), DAY, "week").items;
  assert.match(item.result, /系统提示要改/);
  assert.match(item.trail, /系统提示要改.*最近按提示改对/);
  assert.doesNotMatch(item.result + item.trail, /自己判断/);
  assert.equal(item.corrected, true);
});

test("3: going back to a sentence on one's own is said as such, a verdict stays a verdict", async (t) => {
  const { core } = setup(t);
  const told = (more) => core.growthReport({ ...core.createInitialProgress(), evidence: core.applyEvidence(undefined, { type: "answer", id: "work-1", slot: "p1", ok: null, self: false, ...more }, new Date(2026, 11, 31, 9).toISOString()) }, DAY, "week").items[0].result;
  assert.equal(told({ changed: "edit" }), "第一次写完又回去改");
  assert.equal(told({}), "第一次自己判断还要练");
});

test("4: the changed sentence is there again after leaving, at every point", async (t) => {
  const state = setup(t);
  state.record(heard());
  let page = await open(state, { id: "work-1", kind: "pattern" });
  // To the second question, which is typed.
  page.reveal(); page.next(event());
  const { reference } = page.data.card;
  const low = reference[0].toLowerCase() + reference.slice(1);
  const one = `Well, ${low}`;
  const two = `Oh, ${low}`;
  page.input(typed(one)); page.submit();
  assert.deepEqual([page.data.judge, page.data.fix], [true, false]);
  page.revise();
  page.input(typed(two)); page.submit();
  page.onUnload();
  page = await open(state, { id: "work-1", kind: "pattern" });
  assert.equal(page.data.half.at, 2);
  page.resume();
  assert.equal(page.data.text, two);
  // Half a change counts too, and going on is still a correction.
  page.input(typed("Oh, half")); page.onUnload();
  page = await open(state, { id: "work-1", kind: "pattern" });
  page.resume();
  assert.equal(page.data.text, "Oh, half");
  state.later(1000);
  page.input(typed(reference)); page.submit();
  const { evidence } = await state.saved();
  assert.equal(evidence.items["work-1"].p1.first.changed, "edit");
  assert.deepEqual(evidence.items["work-1"].p1.last.aids, ["answer"]);
  // Right and on record: next time the set goes on with the third question.
  page.onUnload();
  page = await open(state, { id: "work-1", kind: "pattern" });
  assert.equal(page.data.half.at, 3);
});

test("4: a single question keeps its sentence too, but not over night once it was checked", async (t) => {
  const state = setup(t);
  state.record(heard());
  const query = { id: "work-1", kind: "pattern", index: "1", practice: "1" };
  let page = await open(state, query);
  page.input(typed("I am half")); page.onUnload();
  page = await open(state, query);
  assert.equal(page.data.text, "I am half");
  page.input(typed("I want to bought it.")); page.submit(); page.onUnload();
  page = await open(state, query);
  assert.equal(page.data.text, "I want to bought it.");
  page.onUnload();
  state.later(24 * 3_600_000);
  page = await open(state, query);
  assert.equal(page.data.text, "");
});

test("4: every sentence of a script keeps what was written for it", async (t) => {
  const state = setup(t);
  const { core } = state;
  const at = new Date(2026, 11, 31).toISOString();
  const script = { id: "11111111-1111-4111-8111-111111111111", title: "One", text: "Good morning, everyone. Today I will show the plan. Thank you.", study: require("../../miniprogram/pages/scripts/judge").emptyStudy(), revision: 1, createdAt: at, updatedAt: at };
  state.storage.set("lq.guestScripts.v1", [script]);
  const start = async () => { const page = state.page("scripts/index"); await page.onLoad(); page.pick(event({ index: 0 })); return page; };
  let page = await start();
  page.answer(typed("Good morning, every"));
  page.change(event({ index: 1 }));
  assert.equal(page.data.answer, "");
  page.answer(typed("Today I will"));
  page.change(event({ index: 0 }));
  assert.equal(page.data.answer, "Good morning, every");
  page.back();
  page = await start();
  page.change(event({ index: 1 }));
  assert.equal(page.data.answer, "Today I will");
  page.answer(typed("Today I will show the plan"));
  page.check();
  assert.match(page.data.feedback, /文字一致/);
  page.change(event({ index: 0 })); page.change(event({ index: 1 }));
  assert.equal(page.data.answer, "", "right once, it starts from an empty box");
});

test("5: putting the whole sentence right asks for the whole sentence, and tomorrow for it again", async (t) => {
  const state = setup(t);
  const story = await require("../../miniprogram/lib/content").loadStory("work");
  const found = story.episodes.flatMap(({ n, dictation, lines }) => dictation.map(({ line }, index) => ({ n, index, en: lines[line].en }))).find(({ en }) => /can you help with the tests/i.test(en));
  const id = `work-${found.n}`;
  state.record(heard(id));
  const page = await open(state, { id, kind: "dictation", index: String(found.index), practice: "1" });
  page.input(typed(found.en.replace("Lin", "Emma"))); page.submit();
  assert.match(page.data.result.message, /整句和原文有差异/);
  assert.equal(page.data.back, true);
  page.revise();
  assert.equal(page.data.whole, true);
  state.later(1000);
  page.input(typed(page.data.card.answer)); page.submit();
  assert.equal(page.data.result, null);
  assert.match(page.data.unfinished, /把整句写完整/);
  page.input(typed(found.en)); page.submit();
  assert.match(page.data.result.message, /整句都写对了/);
  page.next(event());
  assert.equal(page.data.summary, "写对了。刚看过参考或提示，所以明天再独立写一次。");
  const saved = await state.saved();
  const { first, last } = saved.evidence.items[id][`d${found.index}`];
  assert.deepEqual([first.ok, first.loose, last.ok, last.loose], [true, true, true, undefined]);
  const tomorrow = state.core.dueGroups(state.core.studyToday(saved, DAY, 10), DAY).find((group) => group.id === "tomorrow");
  assert.deepEqual(tomorrow.items.map(({ review }) => [review.kind, review.index, review.due]), [["dictation", found.index, NEXT]]);
});

test("10: the translation of the sentence waits for a tap and then counts as help", async (t) => {
  const state = setup(t);
  const { core } = state;
  const page = state.page("reader/index");
  await page.onLoad({ id: "project-update" });
  page.go(event({ step: "read" }));
  const passage = core.findPassage("project-update");
  const helped = passage.sentences.findIndex((_, i) => core.helpedQuestions(passage, [i]).length);
  const word = page.data.sentences[helped].words.find((part) => part.word);
  await page.lookup(event({ line: helped, token: word.text, at: word.at }));
  assert.equal(page.data.selection.open, false);
  const [question] = core.helpedQuestions(passage, [helped]);
  const aids = async () => (await state.saved()).evidence?.items["project-update"]?.[`q${question}`]?.aids;
  assert.equal(await aids(), undefined);
  page.wordLine();
  assert.equal(page.data.selection.open, true);
  assert.deepEqual(await aids(), ["translation"]);
});

test("11: weekdays and months have a meaning and can be kept", async (t) => {
  const { core } = setup(t);
  const find = await require("../../miniprogram/lib/content").wordFinder();
  for (const [line, name, zh] of [["We can meet on Friday.", "Friday", "星期五"], ["Is it open on Wednesday?", "Wednesday", "星期三"], ["Tuesday is fine.", "Tuesday", "星期二"], ["It starts in May.", "May", "五月"], ["We met last September.", "September", "九月"]]) {
    const words = line.match(/[A-Za-z]+/g);
    const meanings = core.lineMeanings("work-1", line, []);
    assert.equal(meanings.get(words.indexOf(name)).zh, zh);
    assert.equal(core.savable(line, meanings, words.indexOf(name), find).as.term, name);
  }
  assert.equal(core.lineMeanings("work-1", "May I come in?", []).get(0), undefined);
  assert.equal(core.savable("I met Emma today.", core.lineMeanings("work-1", "I met Emma today.", []), 2, find), null);
});

test("12: the warm-up is answered after hearing or reading the line, not before", async (t) => {
  const state = setup(t);
  const page = state.page("starter/index");
  await page.onLoad({});
  const { answer: right } = page.data.item;
  page.choose(event({ index: right }));
  assert.equal(page.data.item.phase, "listen");
  assert.equal(page.data.nudge, true);
  page.play();
  // A second in, the sentence has not been heard yet.
  page.choose(event({ index: right }));
  assert.equal(page.data.item.phase, "listen");
  player.end();
  page.choose(event({ index: right }));
  assert.equal(page.data.item.phase, "answer");
  assert.equal(page.data.mark.label, "自己听懂");
});

test("13: the week can cover the English, and what was read there is no proof of remembering", async (t) => {
  const state = setup(t);
  state.record(heard(), answer("work-1", "p1", true), answer("work-1", "p4", false), answer("work-1", "p4", true, {}, 5));
  const week = state.page("week/index");
  week.onLoad({ choice: "this" });
  await week.onShow();
  week.gained(event({ key: "work-1:p1" }));
  assert.match(state.urls.at(-1), /&seen=1$/);
  week.cover();
  assert.equal(week.data.covered, true);
  week.gained(event({ key: "work-1:p1" }));
  assert.doesNotMatch(state.urls.at(-1), /seen/);
  week.uncover(event({ key: "work-1:p4" }));
  week.item(event({ index: 0 }));
  assert.match(state.urls.at(-1), /&seen=1$/);
  const page = await open(state, { id: "work-1", kind: "pattern", index: "4", practice: "1", seen: "1" });
  page.input(typed(page.data.card.reference)); page.submit();
  assert.equal(page.data.mark.text, "看过答案后答对");
});

test("15: a finished text opens with the ways back into it", async (t) => {
  const state = setup(t);
  const [passage] = state.core.readerPassages;
  const choices = passage.questions.map((q) => q.answer);
  state.record({ t: "reader", event: { type: "questions", id: passage.id, answered: choices.length, correct: choices.length, choices } }, { t: "reader", event: { type: "quiet", id: passage.id } }, { t: "reader", event: { type: "step", id: passage.id, step: "check" } });
  const page = state.page("reader/index");
  await page.onLoad({ id: passage.id });
  assert.deepEqual([page.data.step, page.data.back], ["summary", true]);
  page.go(event({ step: "read" }));
  assert.equal(page.data.step, "read");
  const aloud = state.page("reader/index");
  await aloud.onLoad({ id: passage.id, aloud: "1" });
  assert.equal(aloud.data.step, "check");
});
