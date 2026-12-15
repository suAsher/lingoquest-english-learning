import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const event = (dataset) => ({ currentTarget: { dataset } });
const id = "work-1";

function page(name) {
  let definition;
  globalThis.Page = (value) => { definition = value; };
  const file = require.resolve("../../miniprogram/pages/" + name + "/index.js");
  delete require.cache[file];
  require(file);
  return {
    ...definition, data: structuredClone(definition.data),
    setData(patch) { Object.assign(this.data, patch); },
  };
}

// Use the actual player, lesson data, scoring and guest storage code.
function setup(t) {
  for (const file of Object.keys(require.cache))
    if (file.includes("/miniprogram/")) delete require.cache[file];
  const storage = new Map();
  const scrolls = [];
  const routes = [];
  const player = {
    play() {}, stop() {},
    offEnded() { this.end = null; },
    offError() { this.fail = null; },
    onEnded(fn) { this.end = fn; },
    onError(fn) { this.fail = fn; },
  };
  globalThis.wx = {
    getStorageSync: (key) => storage.get(key) ?? "",
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    removeStorageSync: (key) => storage.delete(key),
    createInnerAudioContext: () => player,
    setNavigationBarTitle() {},
    pageScrollTo({ scrollTop }) { scrolls.push(scrollTop); },
    navigateTo({ url }) { routes.push(url); },
  };
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.after(() => {
    delete globalThis.wx;
    delete globalThis.Page;
  });
  const advance = () => {
    player.end();
    t.mock.timers.tick(250);
  };
  return { player, advance, routes, scrolls, entry: () => JSON.parse(storage.get("lq.guest")).listen.episodes[id] };
}

test("interruptions replay the whole current sentence without skipping any part of a blind listen", async (t) => {
  const { player, advance, entry } = setup(t);
  const ep = page("episode");
  await ep.onLoad({ id });
  ep.data.questions.forEach((question, q) => ep.pick(event({ q, o: question.answer })));
  ep.playAll();
  advance();
  advance();
  const third = player.src;
  const late = player.end;
  ep.playAll(); // pause
  assert.equal(ep.data.playing, -1);
  assert.equal(ep.data.resumeFrom, 2);
  ep.playAll();
  late();
  assert.equal(player.src, third);
  assert.equal(ep.data.playing, 2);
  advance();
  player.fail();
  assert.equal(ep.data.resumeFrom, 3);
  assert.match(ep.data.error, /播放中断/);
  ep.playAll();
  assert.equal(ep.data.error, "");
  assert.equal(ep.data.playing, 3);
  ep.onHide();
  ep.onShow();
  ep.playAll();
  for (let i = 3; i < ep.data.lines.length; i++) {
    assert.equal(ep.data.playing, i);
    ep.submit();
    assert.equal(entry().blind, null);
    advance();
  }
  assert.equal(ep.data.resumeFrom, -1);
  assert.equal(ep.data.plays, 1);
  await ep.submit();
  assert.deepEqual(entry().blind, { plays: 1, answered: 2, correct: 2 });
  ep.onUnload();
});

test("restarting and reopening discard the play cursor while preserving pending choices", async (t) => {
  const { advance, entry } = setup(t);
  const ep = page("episode");
  await ep.onLoad({ id });
  ep.pick(event({ q: 0, o: 1 }));
  ep.playAll();
  advance();
  ep.playAll();
  ep.restart();
  assert.equal(ep.data.playing, 0);
  advance();
  ep.onUnload();
  const reopened = page("episode");
  await reopened.onLoad({ id });
  assert.equal(reopened.data.resumeFrom, -1);
  assert.equal(reopened.data.answered, 1);
  reopened.playAll();
  assert.equal(reopened.data.playing, 0);
  assert.equal(entry().blind, null);
  reopened.onUnload();
});

test("the list names the actual next episode and distinguishes transcript study from a new listen", async (t) => {
  const { advance, routes, scrolls } = setup(t);
  const list = page("listen");
  await list.onShow();
  assert.equal(list.data.next, id);
  assert.equal(list.data.resume.title, list.data.stories[0].episodes[0].titleZh);
  assert.match(list.data.resume.source, /第 1 集/);
  assert.equal(list.data.resume.action, "开始听");
  list.open(event({ id: list.data.next }));
  assert.deepEqual(routes, ["/pages/episode/index?id=work-1"]);
  list.onHide();
  const ep = page("episode");
  await ep.onLoad({ id });
  await list.onShow();
  assert.equal(list.data.resume.action, "开始听");
  list.onHide();
  ep.pick(event({ q: 0, o: 1 }));
  await list.onShow();
  assert.equal(list.data.resume.action, "继续听");
  list.onHide();
  ep.playAll();
  ep.data.lines.forEach(advance);
  ep.data.questions.forEach((question, q) => ep.pick(event({ q, o: question.answer })));
  await ep.submit();
  await ep.toStudy();
  assert.deepEqual(scrolls, [0, 0]);
  await list.onShow();
  assert.equal(list.data.resume.action, "继续看原文");
  list.onHide();
  await ep.finish();
  ep.onUnload();
  await list.onShow();
  assert.equal(list.data.next, "work-2");
  assert.equal(list.data.resume.action, "开始听");
  assert.match(list.data.resume.source, /第 2 集/);
  list.onUnload();
});
