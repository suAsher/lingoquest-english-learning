import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const core = require("../../miniprogram/lib/core");
const progress = require("../../miniprogram/lib/progress");
const event = (dataset) => ({ currentTarget: { dataset } });
const [{ id }, second] = core.readerPassages;

function setup(t) {
  t.mock.timers.enable({
    apis: ["Date"],
    now: new Date(2026, 11, 19, 23, 59).getTime(),
  });
  const storage = new Map();
  globalThis.wx = {
    getStorageSync: (key) => storage.get(key) ?? "",
    setStorageSync(key, value) {
      if (key.startsWith("lq.rejected.")) throw new Error("a page recorded something that cannot be saved");
      storage.set(key, structuredClone(value));
    },
    removeStorageSync: (key) => storage.delete(key),
  };
  let definition;
  globalThis.Page = (value) => { definition = value; };
  const file = require.resolve("../../miniprogram/pages/reader/index");
  delete require.cache[file];
  require(file);
  let page;
  async function open(query = { id }) {
    page?.onUnload();
    page = {
      ...definition,
      data: structuredClone(definition.data),
      setData(patch) { Object.assign(this.data, patch); },
    };
    await page.onLoad(query);
    assert.ok(!page.data.error);
    return page;
  }
  t.after(() => {
    page?.onUnload();
    progress.reset();
    delete globalThis.Page;
    delete globalThis.wx;
  });
  const record = () => JSON.parse(storage.get("lq.guest"));
  return {
    open,
    nextDay: () => t.mock.timers.tick(120_000),
    entry: () => record().reader.passages[id],
    today: () => core.studyToday(record(), progress.today(), 10),
  };
}

function answer(page) {
  page.go(event({ step: "questions" }));
  page.data.passage.questions.forEach(({ answer }, q) =>
    page.choose(event({ q, o: answer })),
  );
  page.check();
}

test("pending narration can be deferred for a new text without crediting yesterday's answers", async (t) => {
  const { open, entry, today, nextDay } = setup(t);
  const first = await open();
  answer(first);
  first.quiet();
  nextDay();
  const reader = await open({ id, aloud: "1" });
  assert.equal(reader.data.step, "check");
  reader.quiet();
  assert.deepEqual(entry().quietDays, ["2026-12-19"]);
  assert.equal(today().finished, 0);
  assert.equal(reader.data.next.id, second.id);
  reader.nextPassage();
  reader.nextPassage(); // A duplicate tap should not skip the next article.
  assert.equal(reader.data.passage.id, second.id);
  assert.equal(reader.data.step, "preview");
  assert.equal(reader.data.submitted, false);
  assert.equal(entry().pendingAloud, true);
  reader.go(event({ step: "read" }));
  assert.equal(today().reading.id, second.id);
  assert.equal(today().finished, 0);
  const resumed = await open({ id, aloud: "1" });
  resumed.aloud();
  assert.deepEqual(entry().readDays, ["2026-12-20"]);
  assert.equal(entry().pendingAloud, undefined);
  assert.equal(today().finished, 1);
});

test("old answers stay visible but only a fresh attempt enables quiet reading again", async (t) => {
  const { open, entry, nextDay } = setup(t);
  const reader = await open();
  answer(reader);
  reader.quiet();
  nextDay();
  reader.go(event({ step: "questions" }));
  assert.equal(reader.data.submitted, true);
  reader.check();
  reader.quiet();
  assert.deepEqual(entry().quietDays, ["2026-12-19"]);
  reader.again();
  answer(reader);
  reader.go(event({ step: "check" }));
  reader.quiet();
  assert.deepEqual(entry().quietDays, ["2026-12-19", "2026-12-20"]);
  assert.deepEqual(entry().checks, []);
});

test("an unfinished first attempt can resume on the same day, but expires at midnight", async (t) => {
  const { open, nextDay, entry } = setup(t);
  answer(await open());
  const resumed = await open();
  assert.ok(resumed.data.quietDay);
  nextDay();
  resumed.quiet();
  assert.ok(!resumed.data.quietDay);
  assert.equal(entry().quietDays, undefined);
  assert.equal(entry().questions.correct, 2);
});

test("resuming new answers on the same day lets the reader finish quietly", async (t) => {
  const { open, entry } = setup(t);
  answer(await open());
  const reader = await open();
  reader.quiet();
  assert.deepEqual(entry().quietDays, ["2026-12-19"]);
  assert.equal(entry().pendingAloud, true);
  reader.nextPassage();
  assert.equal(reader.data.passage.id, second.id);
});

test("the last available passage leads to the list and keeps pending narration visible", async (t) => {
  const { open, entry } = setup(t);
  const reader = await open();
  answer(reader);
  reader.quiet();
  for (const passage of core.readerPassages.slice(1)) {
    reader.open(passage.id);
    reader.go(event({ step: "read" })); // Its word list alone does not count as reading.
  }
  reader.open(id);
  assert.equal(reader.data.next, null);
  reader.nextPassage();
  assert.equal(reader.data.passage, null);
  assert.deepEqual([reader.data.list[0].todo, reader.data.list[0].aloud], ["", "可选 · 朗读练习"]);
  assert.match(reader.data.list[0].done, /^✓ 精读完成，第一次答对 \d\/\d$/);
  assert.equal(entry().pendingAloud, true);
});

test("full-text reading preserves every sentence, translation and question without credit for switching", async (t) => {
  const { open, today, entry } = setup(t);
  const reader = await open();
  for (const passage of core.readerPassages) {
    reader.open(passage.id);
    reader.go(event({ step: "read" }));
    assert.equal(reader.data.mode, "full");
    assert.equal(reader.data.paragraphs.map((group) => group.map((i) => reader.data.sentences[i].words.map(({ text }) => text).join("")).join("")).join("").trim(), passage.sentences.map((s) => s.en).join(" "));
    assert.equal(reader.data.words, core.passageWords(passage));
    reader.readMode(event({ mode: "line" }));
    reader.translate(event({ index: 1 }));
    reader.readMode(event({ mode: "full" }));
    assert.equal(reader.data.revealed[1], true);
    reader.go(event({ step: "questions" }));
    reader.choose(event({ q: 0, o: 1 }));
    reader.go(event({ step: "read" }));
    reader.readMode(event({ mode: "line" }));
    assert.equal(reader.data.choices[0], 1);
  }
  assert.equal(entry().translations, 1);
  assert.equal(today().finished, 0);
});

test("the next text stays at the same level before moving on", async (t) => {
  const { open } = setup(t);
  const stage = (id) => core.findPassage(id).stage;
  const page = await open({ id: "project-update" });
  assert.equal(stage("project-update"), "connected");
  assert.equal(stage(page.data.next.id), "connected");
  const first = await open({ id });
  assert.equal(stage(first.data.next.id), stage(id));
});

test("wrong answers stay in the review list after another text, and are corrected on their own", async (t) => {
  // From the 2026-12-25 experience report: 0/2 on one text, then 2/2 on a later one.
  const { open, entry, nextDay, today } = setup(t);
  let page = await open();
  page.go(event({ step: "questions" }));
  page.data.passage.questions.forEach(({ answer, options }, q) =>
    page.choose(event({ q, o: (answer + 1) % options.length })));
  page.check();
  const total = page.data.passage.questions.length;
  assert.equal(page.data.mistakes, total);
  page.quiet();
  assert.equal(page.data.step, "summary");
  page.back();
  assert.equal(page.data.list.find((p) => p.id === id).todo, total + " 题再练");
  page = await open({ id: second.id });
  answer(page);
  page.quiet();
  assert.equal(page.data.mistakes, 0);

  let tasks = today().readingTasks;
  assert.deepEqual(tasks.mistakes.map((m) => [m.id, m.wrong]), [[id, total]]);
  assert.deepEqual(tasks.aloud.map((m) => m.id).sort(), [second.id, id].sort());

  nextDay();
  const days = entry().quietDays;
  page = await open({ id, retry: "1" });
  assert.equal(page.data.step, "questions");
  assert.deepEqual(page.data.retry, page.data.passage.questions.map(() => true));
  assert.equal(entry().step, "summary", "leaving now must not reopen a finished text");
  const [first, ...rest] = page.data.passage.questions;
  page.choose(event({ q: 0, o: first.answer }));
  rest.forEach(({ answer, options }, i) => page.choose(event({ q: i + 1, o: (answer + 1) % options.length })));
  page.check();
  assert.equal(page.data.step, "questions");
  assert.equal(page.data.submitted, true);
  assert.equal(page.data.quietDay, "", "a correction is not another reading day");
  page.redoWrong();
  assert.deepEqual(page.data.retry, page.data.passage.questions.map((_, i) => i > 0));
  assert.equal(page.data.choices[0], first.answer);
  rest.forEach(({ answer }, i) => page.choose(event({ q: i + 1, o: answer })));
  page.check();
  page.go(event({ step: "summary" }));
  assert.deepEqual(page.data.questions, { answered: total, correct: total });
  assert.deepEqual(page.data.first, { answered: total, correct: 0 });
  assert.deepEqual(entry().firstQuestions, { answered: total, correct: 0 });
  assert.deepEqual(entry().quietDays, days);
  tasks = today().readingTasks;
  assert.deepEqual(tasks.mistakes, []);
  page = await open({ id, retry: "1" });
  assert.equal(page.data.step, "summary", "an old link cannot restart corrected questions");
});

test("reading aloud offers the translation, and a finished text stays finished when opened again", async (t) => {
  const { open, entry, today } = setup(t);
  const reader = await open();
  answer(reader);
  reader.translate(event({ index: 0 }));
  reader.go(event({ step: "check" }));
  assert.deepEqual(reader.data.revealed, [], "translations start hidden");
  const scored = structuredClone([entry().questions, reader.record.evidence]);
  reader.translate(event({ index: 1 }));
  assert.equal(reader.data.revealed[1], true);
  assert.deepEqual([entry().questions, reader.record.evidence], scored, "help after answering changes no result");
  reader.aloud();
  reader.go(event({ step: "read" }));
  assert.equal(entry().step, "read");
  reader.back();
  assert.match(reader.data.list.find((item) => item.id === id).done, /^✓ 精读完成/);
  assert.equal(today().finished, 1);
});
