import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const event = (dataset) => ({ currentTarget: { dataset } });

async function setup(t, build) {
  for (const file of Object.keys(require.cache))
    if (file.includes("/miniprogram/")) delete require.cache[file];
  const storage = new Map();
  const urls = [];
  globalThis.wx = {
    getStorageSync: (key) => structuredClone(storage.get(key) ?? ""),
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    removeStorageSync: (key) => storage.delete(key),
    createInnerAudioContext: () => ({ play() {}, stop() {}, offEnded() {}, offError() {}, onEnded() {}, onError() {} }),
    setNavigationBarTitle() {}, pageScrollTo() {}, showToast() {}, navigateBack() {},
    navigateTo: ({ url }) => urls.push(url),
    switchTab: ({ url }) => urls.push(url),
    redirectTo: ({ url }) => urls.push(url),
  };
  t.after(() => {
    delete globalThis.wx;
    delete globalThis.Page;
  });
  const core = require("../../miniprogram/lib/core");
  storage.set("lq.guest", core.serializeProgress({ ...core.createInitialProgress(), ...build?.(core) }));
  const page = (name) => {
    let definition;
    globalThis.Page = (value) => { definition = value; };
    const file = require.resolve("../../miniprogram/pages/" + name + "/index.js");
    delete require.cache[file];
    require(file);
    return { ...definition, data: structuredClone(definition.data), setData(patch) { Object.assign(this.data, patch); } };
  };
  const visit = async (url) => {
    const growth = page("growth");
    growth.onLoad(Object.fromEntries(new URLSearchParams(url?.split("?")[1])));
    await growth.onShow();
    assert.equal(growth.data.error, "");
    return growth;
  };
  return { core, page, visit, urls, saved: () => core.parseProgress(storage.get("lq.guest")) };
}

const now = (minute) => new Date(Date.now() - 3_600_000 + minute * 60_000).toISOString();
const answers = (core, ...list) => list.reduce(
  (state, [id, slot, ok, more], i) => core.applyEvidence(state, { type: "answer", id, slot, ok, ...more }, now(i)), undefined);

test("a new learner sees where to start instead of zeros", async (t) => {
  const { visit, urls } = await setup(t);
  const growth = await visit();
  assert.equal(growth.data.report.empty, true);
  growth.today();
  assert.deepEqual(urls, ["/pages/today/index"]);
});

test("numbers open their records, and a record opens its question", async (t) => {
  const { visit, page, urls, saved } = await setup(t, (core) => ({
    evidence: answers(core,
      ["my-morning", "q0", false], ["my-morning", "q0", true],
      ["career-2", "b1", false], ["career-2", "p2", true], ["career-2", "p2.1", false]),
    listen: core.applyListenEvent(undefined, { type: "blind", id: "career-2", plays: 1, answered: 2, correct: 1 }),
  }));
  const growth = await visit();
  assert.equal(growth.data.report.corrected, 1);
  assert.equal(growth.data.report.groups.write.text, "第一次独立答对 1/2 题");
  growth.open(event({ view: "corrected" }));
  const corrected = await visit(urls.at(-1));
  assert.equal(corrected.data.range, "week");
  assert.deepEqual(corrected.data.items.map((item) => item.title), ["《我的早晨》"]);
  corrected.item(event({ index: 0 }));
  assert.equal(urls.at(-1), "/pages/reader/index?id=my-morning");

  // Nothing is waiting for review, and the question can still be practised.
  growth.open(event({ view: "listen" }));
  const listen = await visit(urls.at(-1));
  listen.item(event({ index: 0 }));
  assert.equal(urls.at(-1), "/pages/episode/index?id=career-2&review=blind&index=1&practice=1");
  const episode = page("episode");
  await episode.onLoad(Object.fromEntries(new URLSearchParams(urls.at(-1).split("?")[1])));
  assert.equal(episode.data.error, "");
  assert.equal(episode.data.questions.length, 1);
  episode.setData({ plays: 1 });
  episode.pick(event({ q: 0, o: episode.data.questions[0].answer }));
  episode.submit();
  episode.finishReview();
  assert.equal(saved().evidence.items["career-2"].b1.last.ok, true);
  assert.deepEqual(saved().listen.episodes["career-2"].blind, { plays: 1, answered: 2, correct: 1 });
  episode.onUnload();
  // The list is up to date when the learner comes back.
  await listen.onShow();
  assert.match(listen.data.items[0].result, /已订正/);

  growth.open(event({ view: "write" }));
  const write = await visit(urls.at(-1));
  write.item(event({ index: write.rows.findIndex((row) => row.key.endsWith("p2.1")) }));
  assert.match(urls.at(-1), /review=pattern&index=2&practice=1&variant=1$/);
  const redirect = page("episode");
  await redirect.onLoad(Object.fromEntries(new URLSearchParams(urls.at(-1).split("?")[1])));
  const drills = page("drills");
  await drills.onLoad(Object.fromEntries(new URLSearchParams(urls.at(-1).split("?")[1])));
  assert.equal(drills.data.error, "");
  const extra = require("../../src/listen/extras/career.json").episodes[1].patterns[0];
  assert.equal(drills.data.card.prompt, extra.situations[1].zh);
  drills.onUnload();
});

test("word stages list their words, and one next step is offered", async (t) => {
  const { visit, urls } = await setup(t, (core) => {
    const today = core.localDate();
    let vocab = core.createVocabState();
    for (const rank of [1, 2, 3]) vocab = core.introduce(vocab, rank, today);
    vocab = core.answer(vocab, 1, true, today);
    vocab = core.answer(vocab, 2, false, today);
    return { vocab };
  });
  const growth = await visit();
  const counts = Object.fromEntries(growth.data.report.stages.map((stage) => [stage.id, stage.count]));
  assert.deepEqual(counts, { solid: 0, kept: 0, seen: 1, new: 1, weak: 1, pending: 0 });
  growth.open(event({ stage: "weak" }));
  const weak = await visit(urls.at(-1));
  assert.equal(weak.data.title, "需要巩固");
  assert.deepEqual(weak.data.items.map((item) => item.title), ["be"]);
  assert.match(weak.data.items[0].result, /下次复习/);
  growth.nextStep();
  assert.equal(urls.at(-1), "/pages/vocab/index");
});

test("listening repeated after an earlier result is not shown as a first try", async (t) => {
  const { page, saved } = await setup(t, (core) => ({
    listen: core.applyListenEvent(
      core.applyListenEvent(undefined, { type: "blind", id: "career-2", plays: 1, answered: 2, correct: 1 }),
      { type: "review", kind: "blind", id: "career-2", index: 1, label: "条件是什么？", due: "2026-12-26" }),
  }));
  const episode = page("episode");
  await episode.onLoad({ id: "career-2", review: "blind", index: "1" });
  episode.setData({ plays: 1 });
  episode.pick(event({ q: 0, o: episode.data.questions[0].answer }));
  episode.submit();
  assert.equal(saved().evidence.items["career-2"].b1.first.again, true);
  episode.onUnload();
});
