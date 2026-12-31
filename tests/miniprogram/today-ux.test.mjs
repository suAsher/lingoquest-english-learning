import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const progress = require("../../miniprogram/lib/progress");
const event = (dataset) => ({ currentTarget: { dataset } });
const quietId = "new-coworker";

function setup(t) {
  const storage = new Map();
  const routes = [];
  const pages = [];
  t.mock.timers.enable({
    apis: ["Date"],
    now: new Date(2026, 11, 15, 23, 59).getTime(),
  });
  globalThis.wx = {
    getStorageSync: (key) => storage.get(key) ?? "",
    setStorageSync(key, value) {
      if (key.startsWith("lq.rejected.")) throw new Error("a page recorded something that cannot be saved");
      storage.set(key, structuredClone(value));
    },
    removeStorageSync: (key) => storage.delete(key),
    navigateTo: ({ url }) => routes.push(url),
  };
  t.after(() => {
    for (const page of pages) page.onUnload();
    progress.reset();
    delete globalThis.Page;
    delete globalThis.wx;
  });

  function page(name) {
    let definition;
    globalThis.Page = (value) => {
      definition = value;
    };
    const file = require.resolve(`../../miniprogram/pages/${name}/index.js`);
    delete require.cache[file];
    require(file);
    const instance = {
      ...definition,
      data: structuredClone(definition.data),
      setData(patch) {
        Object.assign(this.data, patch);
      },
    };
    pages.push(instance);
    return instance;
  }
  async function quietReading() {
    const reader = page("reader");
    await reader.onLoad({ id: quietId });
    reader.go(event({ step: "read" }));
    reader.go(event({ step: "questions" }));
    reader.data.passage.questions.forEach(({ answer }, q) =>
      reader.choose(event({ q, o: answer })),
    );
    reader.check();
    reader.quiet();
    assert.equal(reader.data.pendingAloud, true);
  }
  async function followReaderLink(expected) {
    const path = routes.shift();
    assert.equal(path, "/pages/reader/index?" + expected);
    const reader = page("reader");
    const params = new URLSearchParams(path.split("?")[1]);
    await reader.onLoad(Object.fromEntries(params));
    assert.equal(reader.data.error, "");
    return reader;
  }
  return {
    page,
    quietReading,
    followReaderLink,
    nextDay: () => t.mock.timers.tick(120_000),
    saved: () => JSON.parse(storage.get("lq.guest")),
  };
}

test("finishing a warm-up clears its highlight until the next day's role swap and review", async (t) => {
  const { page, nextDay, saved } = setup(t);
  const today = page("today");
  await today.refresh();
  assert.equal(today.data.highlight, true);
  const scene = page("starter");
  await scene.onLoad();
  const id = scene.data.item.id;
  scene.toggle();
  scene.choose(event({ index: 0 }));
  scene.bookmark();
  await today.refresh();
  const listen = page("listen");
  await listen.onShow();
  assert.equal(today.data.listen.started, false);
  assert.equal(today.data.listen.action, "开始听");
  assert.equal(listen.data.resume.action, today.data.listen.action);
  listen.onHide();
  assert.equal(today.data.starter.phase, "answer");
  assert.equal(today.data.highlight, true);
  assert.equal(today.data.warmup, false);
  scene.reveal();
  scene.finish();
  await today.refresh();
  assert.equal(today.data.warmup, true);
  assert.equal(today.data.finished, 0);
  assert.notEqual(today.data.starter.id, id);
  assert.equal(today.data.highlight, false);
  assert.equal(today.data.dueCount, 0);
  assert.equal(today.data.reviewLater, true);
  assert.equal(today.data.reviews[0].when, "明天");

  nextDay();
  await today.refresh();
  assert.equal(today.data.warmup, false);
  assert.equal(today.data.starter.id, id);
  assert.equal(today.data.starter.phase, "recall");
  assert.equal(today.data.highlight, true);
  assert.equal(today.data.dueCount, 1);
  assert.equal(today.data.reviewLater, false);
  const recall = page("starter");
  await recall.onLoad();
  assert.equal(recall.data.item.phase, "recall");
  recall.reveal();
  recall.finish();
  await today.refresh();
  assert.equal(today.data.warmup, true);
  assert.equal(today.data.highlight, false);
  assert.equal(today.data.finished, 0);
  assert.deepEqual(saved().starter.days, ["2026-12-15", "2026-12-16"]);
});

test("Today resumes pending narration in check without credit until the user confirms reading aloud", async (t) => {
  const { page, quietReading, nextDay, followReaderLink, saved } = setup(t);
  await quietReading();
  const today = page("today");
  await today.refresh();
  assert.equal(today.data.reading.id, "my-morning");
  assert.equal(today.data.reading.pending, quietId);
  assert.equal(today.data.reading.quiet, true);
  assert.equal(today.data.reading.aloud, false);
  assert.equal(today.data.finished, 1);
  nextDay();
  await today.refresh();
  assert.equal(today.data.reading.id, "my-morning");
  assert.equal(today.data.reading.pending, quietId);
  assert.equal(today.data.finished, 0);
  assert.equal(today.data.reading.started, false);
  today.reader();
  const next = await followReaderLink("id=my-morning");
  assert.equal(next.data.step, "preview");
  assert.equal(saved().reader.passages[quietId].pendingAloud, true);
  today.aloud();
  const reader = await followReaderLink(`id=${quietId}&aloud=1`);
  assert.equal(reader.data.step, "check");
  assert.equal(reader.data.checks, 0);
  assert.equal(reader.data.pendingAloud, true);
  await today.refresh();
  assert.equal(today.data.finished, 0);
  reader.aloud();
  await today.refresh();
  const entry = saved().reader.passages[quietId];
  assert.deepEqual(entry.quietDays, ["2026-12-15"]);
  assert.deepEqual(entry.readDays, ["2026-12-16"]);
  assert.equal(entry.checks.length, 1);
  assert.equal(today.data.reading.aloud, true);
  assert.equal(today.data.reading.pending, null);
  assert.equal(today.data.finished, 1);

  // A stale shortcut cannot start another check once the reminder is cleared.
  const reopened = page("reader");
  await reopened.onLoad({ id: quietId, aloud: "1" });
  assert.equal(reopened.data.step, "summary");
  assert.equal(reopened.data.checks, 1);
});

test("Today keeps an unfinished passage separate from narration due on Today and Me", async (t) => {
  const { page, quietReading, nextDay, followReaderLink, saved } = setup(t);
  await quietReading();
  nextDay();
  const other = page("reader");
  await other.onLoad({ id: "my-morning" });
  other.go(event({ step: "read" }));
  const today = page("today");
  await today.refresh();
  assert.equal(today.data.reading.started, true);
  assert.equal(today.data.reading.pending, quietId);
  today.reader();
  const resumed = await followReaderLink("id=my-morning");
  assert.equal(resumed.data.step, "read");
  const me = page("me");
  await me.onShow();
  // Reading aloud is a choice, and is not counted with what is due.
  assert.deepEqual(me.data.today.items, []);
  assert.deepEqual(me.data.groups.map(({ id, items }) => [id, items.map((item) => item.id)]), [["optional", [quietId]]]);
  for (const open of [() => today.aloud(), () => me.openDue(event({ group: "optional", index: 0 }))]) {
    open();
    const pending = await followReaderLink(`id=${quietId}&aloud=1`);
    assert.equal(pending.data.step, "check");
    assert.equal(pending.data.pendingAloud, true);
    assert.equal(pending.data.checks, 0);
  }
  assert.equal(saved().reader.passages["my-morning"].step, "read");
  await today.refresh();
  assert.equal(today.data.finished, 0);
});

test("the main action resumes the unfinished text, including after opening an optional narration", async (t) => {
  const { page, quietReading, followReaderLink, nextDay } = setup(t);
  await quietReading();
  nextDay();
  const today = page("today");
  await today.refresh();
  today.reader();
  const started = await followReaderLink("id=my-morning");
  started.go(event({ step: "read" }));
  await today.refresh();
  today.aloud();
  const other = await followReaderLink(`id=${quietId}&aloud=1`);
  assert.equal(other.data.step, "check");
  await today.refresh();
  assert.equal(today.data.focus.target, "reader");
  assert.equal(today.data.focus.title, "我的早晨");
  assert.equal(today.data.finished, 0);
  today.resume();
  const resumed = await followReaderLink("id=my-morning");
  assert.equal(resumed.data.step, "read");
});

test("a partial vocabulary session has a direct continuation before a fresh warm-up", async (t) => {
  const { page } = setup(t);
  const store = progress.open();
  progress.record(store, [{ t: "known", rank: 1, day: progress.today() }]);
  const today = page("today");
  await today.refresh();
  const tabs = [];
  wx.switchTab = ({ url }) => tabs.push(url);
  assert.equal(today.data.focus.target, "vocab");
  assert.equal(today.data.highlight, false);
  today.resume();
  assert.deepEqual(tabs, ["/pages/vocab/index"]);
});
