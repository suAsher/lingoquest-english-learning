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
function setup(t, clock = { apis: ["setTimeout"] }) {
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
  t.mock.timers.enable(clock);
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

test("restarting goes back to the first line, and reopening continues from the saved one", async (t) => {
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
  assert.equal(reopened.data.resumeFrom, 1);
  assert.equal(reopened.data.answered, 1);
  assert.deepEqual(reopened.data.questions.map((q) => q.options), ep.data.questions.map((q) => q.options));
  reopened.playAll();
  assert.equal(reopened.data.playing, 1);
  assert.equal(entry().blind, null);
  reopened.onUnload();
});

test("leaving at sentence seven, returning and finishing counts as one complete listen", async (t) => {
  const { advance, entry } = setup(t);
  const first = page("episode");
  await first.onLoad({ id });
  first.data.questions.forEach((question, q) => first.pick(event({ q, o: question.answer })));
  first.playAll();
  for (let i = 0; i < 6; i++) advance();
  first.onUnload();
  const list = page("listen");
  await list.onShow();
  assert.equal(list.data.resume.action, "继续听");

  const second = page("episode");
  await second.onLoad({ id });
  assert.equal(second.data.resumeFrom, 6);
  await second.submit();
  assert.equal(second.data.submitted, false, "the rest has not been heard yet");
  second.playAll();
  assert.equal(second.data.playing, 6);
  for (let i = 6; i < second.data.lines.length; i++) advance();
  assert.equal(second.data.plays, 1);
  second.onUnload();
  await list.onShow();
  assert.equal(list.data.resume.action, "继续答题");

  const third = page("episode");
  await third.onLoad({ id });
  assert.equal(third.data.plays, 1);
  assert.equal(third.data.resumeFrom, -1);
  const key = third.draftKey;
  await third.submit();
  assert.deepEqual(entry().blind, { plays: 1, answered: 2, correct: 2 });
  assert.equal(wx.getStorageSync(key), "");
  third.onUnload();
});

test("answers chosen before any sound are pointed out, and changing one after listening clears it", async (t) => {
  const { advance } = setup(t);
  const ep = page("episode");
  await ep.onLoad({ id: "ideas-1" });
  const right = (q) => ep.pick(event({ q, o: ep.data.questions[q].answer }));
  right(0);
  right(1);
  ep.onUnload();
  const again = page("episode");
  await again.onLoad({ id: "ideas-1" });
  again.playAll();
  again.data.lines.forEach(advance);
  again.pick(event({ q: 1, o: again.data.questions[1].answer }));
  await again.submit();
  assert.equal(again.data.correct, 2);
  assert.equal(again.data.guessed, 1);
  assert.equal(again.data.discuss, true);
  again.onUnload();
});

test("a new learner answers two questions, starts at once, and the role decides what comes first", async (t) => {
  const { routes } = setup(t);
  const today = page("today");
  await today.refresh();
  assert.equal(today.data.welcome, 1);
  today.chooseRole(event({ id: "nowhere" }));
  assert.equal(today.data.welcome, 1);
  today.chooseRole(event({ id: "abroad" }));
  assert.equal(today.data.welcome, 2);
  await today.chooseLevel(event({ id: "c" }));
  assert.equal(today.data.welcome, 0);
  assert.equal(today.data.role.label, "准备出国");
  assert.equal(today.data.listen.id, "trip-1");
  assert.equal(today.data.starter.id, "trip");
  assert.equal(routes.at(-1), "/pages/starter/index?id=trip");
  assert.equal(today.data.vocab.fresh, 10);
  const { progress: saved } = await require("../../miniprogram/lib/progress").load();
  assert.equal(saved.vocab.startRank, 1001);
  // Until the first practice there is one thing to do, with a way to see the rest.
  assert.equal(today.data.firstStep, true);
  await today.showEverything();
  assert.equal(today.data.firstStep, false);
  const ep = page("episode");
  await ep.onLoad({ id: "career-1" });
  ep.pick(event({ q: 0, o: 0 }));
  ep.onUnload();
  await today.refresh();
  assert.equal(today.data.listen.id, "career-1");
  assert.equal(today.data.welcome, 0);
  today.onUnload();
});

test("starting from zero slows speech down and offers the text first; looking around skips the questions", async (t) => {
  setup(t);
  const today = page("today");
  await today.refresh();
  today.chooseRole(event({ id: "zero" }));
  await today.chooseLevel(event({ id: "none" }));
  assert.equal(today.data.vocab.fresh, 5);
  const ep = page("episode");
  await ep.onLoad({ id: "work-1" });
  assert.equal(ep.data.rate, "慢速");
  assert.equal(ep.data.gentle, true);
  ep.readInstead();
  assert.equal(ep.data.step, "text");
  assert.equal(ep.data.showZh, true);
  ep.questionsOnly();
  ep.changeRate();
  assert.equal(ep.data.rate, "加快");
  ep.onUnload();
  today.onUnload();
});

test("choices saved by 0.28.8 still open, and a damaged draft starts over", async (t) => {
  setup(t);
  wx.setStorageSync("lq.blind.guest." + id, [2, -1]);
  const old = page("episode");
  await old.onLoad({ id });
  assert.equal(old.data.questions[0].picked, 2);
  assert.equal(old.data.resumeFrom, -1);
  assert.equal(old.data.plays, 0);
  old.onUnload();
  wx.setStorageSync("lq.blind.guest." + id, { picks: [9], line: 999, plays: "x", seed: -1 });
  const damaged = page("episode");
  await damaged.onLoad({ id });
  assert.equal(damaged.data.answered, 0);
  assert.equal(damaged.data.resumeFrom, -1);
  assert.equal(damaged.data.plays, 0);
  damaged.onUnload();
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

test("a vocabulary bookmark cannot replace a real blind-listening draft in the list", async (t) => {
  setup(t, { apis: ["Date"], now: new Date(2026, 11, 15).getTime() });
  const core = require("../../miniprogram/lib/core");
  const { draftKey } = require("../../miniprogram/lib/listen-action");
  const old = "2026-12-12T10:00:00Z";
  const progress = core.createInitialProgress();
  progress.listen = core.applyListenEvent(undefined, { type: "open", id: "trip-1" }, old);
  wx.setStorageSync("lq.guest", core.serializeProgress(progress));
  wx.setStorageSync(draftKey("", "trip-1"), [-1, 0]);
  const scene = page("starter");
  await scene.onLoad({ id: "work" });
  scene.choose(event({ index: 0 }));
  scene.bookmark();
  scene.onUnload();
  const list = page("listen");
  await list.onShow();
  assert.equal(list.data.next, "trip-1");
  assert.equal(list.data.resume.action, "继续听");
  assert.equal(list.data.expanded.trip, true);
  list.onUnload();
});

test("resume prioritizes this account's latest work and never reads unrelated drafts", (t) => {
  setup(t);
  const core = require("../../miniprogram/lib/core");
  const { draftKey, nextListenId } = require("../../miniprogram/lib/listen-action");
  let listen;
  let time = 0;
  const apply = (e) => {
    listen = core.applyListenEvent(listen, e, new Date(++time * 1000).toISOString());
  };
  const blind = (id) => apply({ type: "blind", id, plays: 1, answered: 2, correct: 1 });
  const owner = "sam";
  const keys = [
    draftKey(owner, "work-1"), draftKey(owner, "work-2"),
    draftKey(owner, "work-3"), draftKey("", "trip-1"),
  ];
  for (const key of keys) wx.setStorageSync(key, [0, -1]);
  const read = wx.getStorageSync;
  const reads = [];
  wx.getStorageSync = (key) => { reads.push(key); return read(key); };
  wx.getStorageInfoSync = () => ({ keys });
  assert.equal(nextListenId(owner), "work-1");
  // Before any episode only the chosen purpose is looked up, never another draft.
  assert.deepEqual(reads.splice(0), ["lq.role.sam", "lq.goal.sam"]);
  blind("work-2");
  apply({ type: "done", id: "work-2", day: "2026-12-12" });
  blind("work-3");
  apply({ type: "skip", id: "work-3", day: "2026-12-12" });
  assert.equal(nextListenId(owner, listen), core.nextEpisodeId(listen));
  blind("career-1");
  assert.equal(nextListenId(owner, listen), "career-1");
  assert.deepEqual(reads.filter((key) => !key.startsWith("lq.role.")), []);
  apply({ type: "open", id: "work-1" });
  apply({ type: "open", id: "trip-1" });
  apply({ type: "favorite", id: "career-2", value: true });
  assert.equal(nextListenId("alex", listen), "career-1");
  assert.deepEqual(reads.filter((key) => !key.startsWith("lq.role.")), []);
  assert.equal(nextListenId(owner, listen), "work-1");
  assert.deepEqual(reads.filter((key) => !key.startsWith("lq.role.")), [keys[0]]);
  assert.equal(nextListenId("", listen), "trip-1");
  assert.deepEqual(reads.filter((key) => !key.startsWith("lq.role.")), [keys[0], keys[3]]);
  wx.setStorageSync(keys[0], [-1, 999]);
  assert.equal(nextListenId(owner, listen), "career-1");
  wx.getStorageInfoSync = () => { throw new Error("unavailable"); };
  assert.equal(nextListenId("", listen), "trip-1");
});

test("an old role-swap summary does not claim today's check-in, even after another warm-up", async (t) => {
  setup(t, { apis: ["Date"], now: new Date(2026, 11, 15, 23, 59).getTime() });
  const core = require("../../miniprogram/lib/core");
  const day = core.localDate();
  const previous = core.addDays(day, -1);
  const progress = core.createInitialProgress();
  for (const type of ["choose", "finish", "recall"]) {
    progress.starter = core.applyStarterEvent(progress.starter, {
      type, id: "work", choice: 0, day: type === "recall" ? previous : core.addDays(day, -2),
    });
  }
  wx.setStorageSync("lq.guest", core.serializeProgress(progress));
  const scene = page("starter");
  await scene.onLoad({ id: "work" });
  assert.equal(scene.data.item.phase, "summary");
  assert.ok(scene.data.summaryNote.includes(previous));
  assert.doesNotMatch(scene.data.summaryNote, /今天已打卡/);
  scene.change(event({ id: "trip" }));
  scene.choose(event({ index: 1 }));
  scene.reveal();
  scene.finish();
  assert.match(scene.data.summaryNote, /今天已打卡/);
  scene.change(event({ id: "work" }));
  assert.ok(scene.data.summaryNote.includes(previous));
  assert.doesNotMatch(scene.data.summaryNote, /今天已打卡/);
  scene.change(event({ id: "trip" }));
  t.mock.timers.tick(120000);
  scene.onShow();
  assert.equal(scene.data.item.phase, "recall");
  scene.reveal();
  scene.finish();
  assert.match(scene.data.summaryNote, /今天已打卡/);
  t.mock.timers.tick(86400000);
  scene.onShow();
  assert.ok(scene.data.summaryNote.includes(core.addDays(day, 1)));
  assert.doesNotMatch(scene.data.summaryNote, /今天已打卡/);
  scene.onUnload();
});

test("after an interruption the offline transcript is optional, unscored, and preserves the cursor and draft", async (t) => {
  const { player, advance, routes } = setup(t);
  const ep = page("episode");
  await ep.onLoad({ id: "work-2" });
  ep.questionsOnly();
  assert.equal(ep.data.step, "blind");
  ep.pick(event({ q: 0, o: 1 }));
  ep.playAll();
  advance();
  const second = player.src;
  player.fail();
  assert.equal(ep.data.interrupted, true);
  ep.readInstead();
  assert.equal(ep.data.step, "text");
  assert.equal(ep.data.plays, 0);
  assert.equal(ep.data.resumeFrom, 1);
  assert.equal(ep.data.questions[0].picked, 1);
  ep.pick(event({ q: 1, o: 1 }));
  assert.equal(ep.data.answered, 1);
  ep.toggleZh();
  assert.equal(ep.data.showZh, true);
  ep.submit();
  ep.finish();
  const entry = () => JSON.parse(wx.getStorageSync("lq.guest")).listen.episodes["work-2"];
  assert.equal(entry().blind, null);
  assert.ok(!entry().done);
  assert.deepEqual(wx.getStorageSync(ep.draftKey).picks, [1, -1]);
  ep.questionsOnly();
  assert.equal(ep.data.step, "blind");
  ep.offlineEpisode();
  assert.deepEqual(routes, ["/pages/episode/index?id=work-1"]);
  ep.playAll();
  assert.equal(player.src, second);
  assert.equal(ep.data.interrupted, false);
  ep.data.lines.slice(1).forEach(advance);
  ep.pick(event({ q: 1, o: 0 }));
  await ep.submit();
  assert.equal(entry().blind.plays, 1);
  ep.readInstead();
  assert.equal(ep.data.step, "blind");
  ep.onUnload();
});

test("episode recap follows the same course and keeps the paused draft of another one close", async (t) => {
  const { advance, routes } = setup(t);
  const other = page("episode");
  await other.onLoad({ id: "trip-1" });
  other.pick(event({ q: 1, o: 0 }));
  other.onUnload();
  const ep = page("episode");
  await ep.onLoad({ id: "work-2" });
  ep.playAll();
  ep.data.lines.forEach(advance);
  ep.data.questions.forEach((question, q) => ep.pick(event({ q, o: question.answer })));
  await ep.submit();
  await ep.toStudy();
  await ep.finish();
  await ep.refreshReport();
  assert.equal(ep.data.report.more.id, "work-3");
  assert.equal(ep.data.report.other.id, "trip-1");
  assert.equal(ep.data.report.other.action, "继续听");
  const today = page("today");
  await today.refresh();
  assert.equal(today.data.listen.id, "trip-1");
  assert.equal(today.data.focus.target, "listen");
  today.resume();
  assert.deepEqual(routes, ["/pages/episode/index?id=trip-1"]);
  const redirects = [];
  wx.redirectTo = ({ url }) => redirects.push(url);
  ep.nextEpisode(event({ other: "1" }));
  assert.deepEqual(redirects, routes);
  ep.nextEpisode(event({}));
  assert.equal(redirects.at(-1), "/pages/episode/index?id=work-3");
  ep.onUnload();
  today.onUnload();
});

test("stalled audio times out without scoring or letting an old callback advance a retry", async (t) => {
  const { player, routes } = setup(t);
  const ep = page("episode");
  await ep.onLoad({ id });
  ep.playAll();
  const stale = player.end;
  t.mock.timers.tick(30000);
  assert.equal(ep.data.interrupted, true);
  assert.equal(ep.data.plays, 0);
  ep.offlineEpisode();
  assert.deepEqual(routes, []);
  ep.playAll();
  stale();
  t.mock.timers.tick(500);
  assert.equal(ep.data.playing, 0);
  ep.onHide();
  t.mock.timers.tick(30000);
  assert.equal(ep.data.interrupted, false);
  ep.onUnload();
});

test("finishing the bundled fallback returns to the interrupted episode and its original cursor", async (t) => {
  const { advance, player } = setup(t);
  const pending = page("episode");
  await pending.onLoad({ id: "work-2" });
  pending.playAll();
  advance();
  player.fail();
  pending.onHide();
  const first = page("episode");
  await first.onLoad({ id });
  globalThis.getCurrentPages = () => [
    { route: "pages/episode/index", options: { id: "work-2" } }, first,
  ];
  t.after(() => { delete globalThis.getCurrentPages; });
  first.playAll();
  first.data.lines.forEach(advance);
  first.data.questions.forEach(({ answer }, q) => first.pick(event({ q, o: answer })));
  await first.submit();
  await first.toStudy();
  await first.finish();
  await first.refreshReport();
  assert.equal(first.data.report.more.id, "work-2");
  let back = 0;
  wx.navigateBack = () => back++;
  wx.redirectTo = () => assert.fail("would duplicate the interrupted screen");
  first.nextEpisode();
  assert.equal(back, 1);
  assert.equal(pending.data.resumeFrom, 1);
  first.onUnload();
  pending.onUnload();
});
