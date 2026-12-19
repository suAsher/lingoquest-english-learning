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
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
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
  for (const passage of core.readerPassages.slice(1)) reader.open(passage.id);
  reader.open(id);
  assert.equal(reader.data.next, null);
  reader.nextPassage();
  assert.equal(reader.data.passage, null);
  assert.equal(reader.data.list[0].status, "待补朗读");
  assert.equal(entry().pendingAloud, true);
});

test("full-text reading preserves every sentence, translation and question without credit for switching", async (t) => {
  const { open, today, entry } = setup(t);
  const reader = await open();
  for (const passage of core.readerPassages) {
    reader.open(passage.id);
    reader.go(event({ step: "read" }));
    assert.equal(reader.data.mode, "full");
    assert.equal(reader.data.paragraphs.join(" "), passage.sentences.map((s) => s.en).join(" "));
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
