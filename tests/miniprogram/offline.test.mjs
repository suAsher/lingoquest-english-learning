import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const event = (dataset) => ({ currentTarget: { dataset } });
const input = (value) => ({ detail: { value } });
const json = (path) => JSON.parse(readFileSync(new URL("../../src/" + path, import.meta.url), "utf8"));
const id = "work-1";

function listenThrough(t, ep) {
  const count = ep.data.review ? 1 : ep.data.lines.length;
  const initial = ep.data.plays;
  t.mock.timers.enable({ apis: ["setTimeout"] });
  ep.playAll();
  for (let index = 0; index < count; index++) {
    assert.equal(ep.data.plays, initial);
    wx.endClip();
    if (index + 1 < count) t.mock.timers.tick(250);
  }
  assert.equal(ep.data.plays, initial + 1);
  assert.equal(ep.data.playing, -1);
  t.mock.timers.reset();
}

function page(name) {
  let definition;
  globalThis.Page = (value) => { definition = value; };
  const file = require.resolve("../../miniprogram/pages/" + (name.includes("/") ? name : name + "/index") + ".js");
  delete require.cache[file];
  require(file);
  return { ...definition, data: structuredClone(definition.data), setData(patch) { Object.assign(this.data, patch); } };
}

// Synchronous storage plus a revision-checked remote. Simulate both sides of a dropped PUT.
function fixture(t) {
  for (const key of Object.keys(require.cache)) if (key.includes("/miniprogram/")) delete require.cache[key];
  const core = require("../../miniprogram/lib/core");
  const progress = require("../../miniprogram/lib/progress");
  const api = require("../../miniprogram/lib/api");
  const db = new Map();
  const storage = new Map([["lq.minutes", 5]]);
  const state = { offline: false, full: false, lost: false, puts: [], toast: [], back: 0, routes: [] };
  const player = {
    play() {}, stop() {},
    offEnded() { wx.endClip = null; },
    offError() { state.audioError = null; },
    onEnded(callback) { wx.endClip = callback; },
    onError(callback) { state.audioError = callback; },
  };
  const remote = (owner = "a") => db.get(owner) || { revision: 0, progress: null };
  const signIn = (owner) => api.saveSession({ user: { id: owner }, sessionToken: owner + "-token" });
  globalThis.wx = {
    getStorageSync: (key) => structuredClone(storage.get(key) ?? ""),
    setStorageSync(key, value) {
      if (state.full) throw new Error("storage full");
      storage.set(key, structuredClone(value));
    },
    removeStorageSync: (key) => storage.delete(key),
    createInnerAudioContext: () => player,
    setNavigationBarTitle() {},
    showToast({ title }) { state.toast.push(title); },
    navigateTo({ url }) { state.routes.push(url); },
    navigateBack() { state.back++; },
    pageScrollTo() {},
    onNetworkStatusChange(cb) { state.network = cb; },
    request({ url, method, data, header, success, fail }) {
      const path = new URL(url).pathname;
      if (state.offline) return fail({ errMsg: "offline" });
      if (path.startsWith("/content/")) {
        const file = path.startsWith("/content/vocab/") ? "vocab/data/" + path.split("/").pop() :
          path.includes("/extras/") ? "listen/extras/work.json" : "listen/data/work.json";
        return success({ statusCode: 200, data: json(file) });
      }
      const ok = (value) => success({ statusCode: 200, data: { success: true, data: structuredClone(value) } });
      if (path === "/api/config") return ok({});
      assert.equal(path, "/api/me/progress");
      const owner = header["X-Account-Id"];
      assert.equal(header.Authorization, "Bearer " + owner + "-token");
      const current = remote(owner);
      if (method === "GET") {
        const sync = state.legacy ? {} : { syncVersion: 1 };
        const requestId = new URL(url).searchParams.get("requestId");
        if (requestId && state.receipts) return ok({ ...sync, ...current, requestRevision: state.receipts.get(requestId) ?? null });
        return ok({ ...sync, ...current });
      }
      assert.equal(data.requireExact, true);
      state.puts.push(owner);
      if (data.expectedRevision !== current.revision)
        return success({ statusCode: 409, data: { error: { code: "PROGRESS_CONFLICT" } } });
      const saved = { revision: current.revision + 1, progress: core.parseProgress(JSON.stringify(data.progress)) };
      db.set(owner, saved);
      if (state.receipts) state.receipts.set(data.requestId, saved.revision);
      if (state.lost) return fail({ errMsg: "dropped reply" });
      return ok(saved);
    },
  };
  signIn("a");
  globalThis.App = (definition) => { state.app = definition; };
  require("../../miniprogram/app");
  state.app.onLaunch();
  t.after(() => {
    delete globalThis.wx;
    delete globalThis.Page;
    delete globalThis.App;
  });
  return { state, db, remote, storage, core, progress, api, signIn };
}

test("offline vocab persists each answer before the next tap, resumes on relaunch and uploads once", async (t) => {
  const { progress, state, remote, storage } = fixture(t);
  const v = page("vocab");
  await v.start();
  state.offline = true;
  for (let i = 0; i < 5; i++) v.learn(event({ known: "0" }));
  v.pick(event({ rank: v.data.current.rank }));
  assert.equal(storage.get("lq.pending.a").ops.length, 6);
  v.next();
  for (let i = 0; i < 4; i++) {
    v.pick(event({ rank: v.data.current.rank }));
    v.next();
  }
  assert.equal(await v.flush(), false);
  assert.equal(v.data.done, true);
  assert.match(v.data.saveError, /尚未同步/);
  assert.equal(remote().revision, 0);
  v.onUnload();
  await progress.retry();
  progress.reset();
  const reopened = page("vocab");
  await reopened.start();
  assert.equal(reopened.data.done, true);
  assert.equal(reopened.data.pending, true);
  assert.equal(reopened.data.error, "");
  await reopened.flush();
  state.offline = false;
  state.network({ isConnected: true });
  await Promise.all([reopened.flush(), reopened.flush(), progress.retry()]);
  assert.deepEqual(state.puts, ["a"]);
  assert.equal(reopened.data.saveError, "");
  assert.equal(reopened.data.pending, false);
  assert.equal(storage.has("lq.pending.a"), false);
  assert.deepEqual(remote().progress.vocab.log[progress.today()], { n: 5, r: 5, c: 5 });
});

test("old servers receive no partial records and pending work resumes after the upgrade", async (t) => {
  const { progress, state, remote } = fixture(t);
  state.legacy = true;
  const ep = page("episode");
  await ep.onLoad({ id });
  await ep.favorite();
  assert.match(ep.data.saveError, /云端版本/);
  assert.equal(ep.data.pending, true);
  assert.deepEqual(state.puts, []);
  state.legacy = false;
  assert.equal(await progress.retry(), true);
  assert.equal(ep.data.pending, false);
  assert.equal(remote().progress.listen.episodes[id].favorite, true);
  ep.onUnload();
});

test("a lost acknowledgement and intervening web edit do not double-count the first batch", async (t) => {
  const { progress, state, db, remote } = fixture(t);
  const first = progress.open();
  const day = progress.today();
  const ops = [{ t: "intro", rank: 1, day }, { t: "answer", rank: 1, correct: true, day }];
  state.lost = true;
  progress.record(first, ops);
  assert.equal(await progress.retry(first), false);
  const { progress: saved } = remote();
  db.set("a", { revision: 2, progress: { ...saved, name: "更新后" } });
  progress.record(first, [{ t: "known", rank: 2, day }]);
  progress.reset();
  state.lost = false;
  state.app.onShow();
  assert.equal(await progress.retry(), true);
  const { progress: latest } = remote();
  assert.equal(latest.name, "更新后");
  assert.equal(latest.vocab.cards[1].s, 1);
  assert.equal(latest.vocab.cards[2].pending, true);
  assert.equal(latest.vocab.log[day].r, 1);
  assert.equal(remote().revision, 3);
});

test("a receipt prevents replay even after the web edited the same card", async (t) => {
  const { progress, state, db, remote, core } = fixture(t);
  const store = progress.open();
  const day = progress.today();
  state.receipts = new Map();
  state.lost = true;
  progress.record(store, [{ t: "intro", rank: 1, day }, { t: "answer", rank: 1, day, correct: true }]);
  assert.equal(await progress.retry(store), false);
  const { progress: saved } = remote();
  const nextDay = saved.vocab.cards[1].d;
  const vocab = core.answer(saved.vocab, 1, false, nextDay);
  db.set("a", { revision: 2, progress: { ...saved, vocab } });
  progress.reset();
  state.lost = false;
  assert.equal(await progress.retry(), true);
  assert.deepEqual(state.puts, ["a"]);
  assert.deepEqual(remote().progress.vocab.log[nextDay], { n: 0, r: 1, c: 0 });
});

test("a web revision conflict rebases pending answers and additions during upload drain in order", async (t) => {
  const { progress, db, core, remote } = fixture(t);
  await progress.load();
  const store = progress.open();
  const day = progress.today();
  db.set("a", { revision: 1, progress: { ...core.createInitialProgress(), name: "网页端" } });
  const request = wx.request;
  let sent = false;
  wx.request = (options) => {
    if (!sent && options.method === "PUT" && options.data.expectedRevision === 1) {
      sent = true;
      progress.record(store, [{ t: "answer", rank: 4, day, correct: false }]);
    }
    request(options);
  };
  progress.record(store, [{ t: "intro", rank: 4, day }]);
  assert.equal(await progress.retry(store), true);
  assert.equal(remote().revision, 3);
  assert.equal(remote().progress.name, "网页端");
  assert.deepEqual(remote().progress.vocab.log[day], { n: 1, r: 1, c: 0 });
});

test("pending actions, late 401s, session lookups and stale page handles cannot cross accounts", async (t) => {
  const { progress, state, api, remote, storage, signIn } = fixture(t);
  const original = progress.open();
  const op = { t: "intro", rank: 7, day: progress.today() };
  await progress.load();
  progress.record(original, [op]);
  const request = wx.request;
  const delayed = [];
  wx.request = (o) => delayed.push(o);
  const session = api.currentUser();
  const saving = progress.retry(original);
  await new Promise((resolve) => setImmediate(resolve));
  signIn("b");
  wx.request = request;
  delayed[0].success({ statusCode: 200, data: { success: true, data: { user: { id: "a" } } } });
  delayed[1].success({ statusCode: 401, data: { error: { code: "SESSION_EXPIRED" } } });
  assert.equal(await saving, false);
  assert.equal((await session).id, "b");
  assert.equal(api.session().token, "b-token");
  progress.record(original, [{ ...op, rank: 8 }]);
  assert.equal(storage.get("lq.pending.a").ops.length, 1);
  assert.equal((await progress.load()).progress.vocab, undefined);
  assert.equal(remote("b").revision, 0);
  api.clearSession();
  assert.equal((await progress.load()).progress.vocab, undefined);
  signIn("a");
  assert.equal(await progress.retry(), true);
  assert.deepEqual(state.puts, ["a"]);
  assert.deepEqual(Object.keys(remote().progress.vocab.cards), ["7"]);
});

test("a reconnection signal arriving before the request timeout still retries the batch", async (t) => {
  const { progress, state, remote } = fixture(t);
  const store = progress.open();
  await progress.load();
  progress.record(store, [{ t: "intro", rank: 1, day: progress.today() }]);
  const request = wx.request;
  wx.request = (requestOptions) => {
    state.network({ isConnected: true });
    wx.request = request;
    requestOptions.fail({ errMsg: "timeout" });
  };
  assert.equal(await progress.retry(store), false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(remote().revision, 1);
  assert.equal(store.ops.length, 0);
});

test("unsubmitted blind choices survive a return but stay on the original account", async (t) => {
  const { signIn, progress } = fixture(t);
  const first = page("episode");
  await first.onLoad({ id });
  await first.retry();
  first.pick(event({ q: 0, o: 1 }));
  first.onUnload();
  signIn("b");
  const other = page("episode");
  await other.onLoad({ id });
  await other.retry();
  assert.equal(other.data.answered, 0);
  other.onUnload();
  signIn("a");
  const restored = page("episode");
  await restored.onLoad({ id });
  await progress.retry();
  assert.equal(restored.data.answered, 1);
  assert.equal(restored.data.questions[0].picked, 1);
  assert.equal(restored.data.plays, 0);
  restored.onUnload();
});

test("interruption, hiding, playing a single line and delayed callbacks cannot finish a blind listen", async (t) => {
  const { state, remote } = fixture(t);
  const ep = page("episode");
  await ep.onLoad({ id });
  await ep.retry();
  ep.data.questions.forEach((question, q) => ep.pick(event({ q, o: question.answer })));
  t.mock.timers.enable({ apis: ["setTimeout"] });
  ep.playAll();
  ep.submit();
  assert.equal(ep.data.submitted, false);
  wx.endClip();
  t.mock.timers.tick(250);
  assert.equal(ep.data.playing, 1);
  const late = wx.endClip;
  ep.playAll();
  late();
  t.mock.timers.tick(250);
  assert.equal(ep.data.playing, -1);
  ep.submit();
  assert.equal(ep.data.submitted, false);
  ep.playAll();
  wx.endClip();
  ep.onHide();
  t.mock.timers.tick(250);
  assert.equal(ep.data.playing, -1);
  ep.playAll();
  wx.endClip();
  t.mock.timers.tick(250);
  state.audioError();
  assert.match(ep.data.error, /播放中断/);
  ep.playAll();
  ep.playLine(event({ index: 2 }));
  wx.endClip();
  ep.submit();
  assert.equal(ep.data.plays, 0);
  assert.equal(ep.data.submitted, false);
  assert.equal(remote().progress.listen.episodes[id].blind, null);
  ep.onUnload();
});

test("listening rejects empty or partial answers and playback errors, and an offline finish counts at once and uploads later", async (t) => {
  const { progress, state, remote } = fixture(t);
  const ep = page("episode");
  await ep.onLoad({ id });
  await ep.retry();
  ep.submit();
  ep.toStudy();
  ep.finish();
  assert.equal(ep.data.step, "blind");
  listenThrough(t, ep);
  ep.submit();
  ep.pick(event({ q: 0, o: ep.data.questions[0].answer }));
  ep.submit();
  assert.equal(ep.data.submitted, false);
  ep.pick(event({ q: 1, o: ep.data.questions[1].answer }));
  ep.playAll();
  state.audioError();
  assert.equal(ep.data.plays, 1);
  await ep.submit();
  await ep.toStudy();
  state.offline = true;
  assert.equal(await ep.finish(), false);
  assert.equal(ep.data.pending, true);
  assert.match(ep.data.saveError, /尚未同步/);
  assert.equal(remote().progress.listen.episodes[id].done, null);
  assert.equal((await progress.load()).progress.listen.episodes[id].done, progress.today(), "every page sees it as done");
  assert.equal(ep.data.step, "summary");
  assert.equal(ep.data.action, "", "the extra practice is open");
  assert.deepEqual(state.toast, []);
  assert.equal(state.back, 0);
  ep.onUnload();
  progress.reset();
  const next = page("episode");
  await next.onLoad({ id });
  assert.equal(next.data.step, "study");
  assert.equal(next.data.completed, true);
  assert.equal(next.data.action, "");
  state.offline = false;
  await Promise.all([next.retry(), next.retry()]);
  assert.deepEqual(state.toast, []);
  next.setData({ step: "summary" });
  await next.refreshReport();
  assert.equal(remote().progress.listen.episodes[id].done, progress.today());
  assert.equal(next.data.step, "summary");
  assert.deepEqual(next.data.report.stats, ["首次答对 2/2"]);
  next.reader();
  next.scripts();
  assert.deepEqual(state.routes, ["/pages/reader/index?id=new-coworker", "/pages/scripts/index?scene=work"]);
  next.onUnload();
});

test("guest storage full blocks a false success and can be retried in place", async (t) => {
  const { api, state, storage } = fixture(t);
  api.clearSession();
  const ep = page("episode");
  await ep.onLoad({ id });
  listenThrough(t, ep);
  ep.data.questions.forEach((question, q) => ep.pick(event({ q, o: q ? question.answer : (question.answer + 1) % 3 })));
  await ep.submit();
  await ep.toStudy();
  state.full = true;
  assert.equal(await ep.finish(), false);
  assert.match(ep.data.saveError, /存储/);
  assert.deepEqual(state.toast, []);
  assert.equal(JSON.parse(storage.get("lq.guest")).listen.episodes[id].done, null);
  state.full = false;
  assert.equal(await ep.retry(), true);
  assert.equal(ep.data.step, "summary");
  assert.equal(ep.data.report.count, 1);
  assert.equal(ep.data.report.when, "明天");
  assert.deepEqual(ep.data.report.stats, ["首次答对 1/2"]);
  ep.replayNext();
  assert.deepEqual(state.routes, [`/pages/episode/index?id=${id}&review=blind&index=0`]);
  assert.deepEqual(state.toast, []);
  ep.onUnload();
});

test("favorite and skip leave the episode unfinished, a missed question can be replayed without changing the first score", async (t) => {
  const { core, progress, remote } = fixture(t);
  const ep = page("episode");
  await ep.onLoad({ id });
  await ep.favorite();
  await ep.skip();
  const saved = () => remote().progress.listen.episodes[id];
  assert.equal(saved().favorite, true);
  assert.equal(saved().done, null);
  assert.equal(core.nextEpisodeId(remote().progress.listen), "work-2");
  ep.onUnload();
  const list = page("listen");
  await list.onShow();
  assert.equal(list.data.favorites[0].id, id);
  assert.equal(list.data.stories[0].episodes[0].skipped, true);
  assert.equal(list.data.stories[0].done, 0);
  list.onUnload();
  const again = page("episode");
  await again.onLoad({ id });
  listenThrough(t, again);
  again.data.questions.forEach((question, q) => again.pick(event({ q, o: q ? question.answer : (question.answer + 1) % 3 })));
  await again.submit();
  assert.equal(again.data.correct, 1);
  assert.equal(saved().reviews.length, 1);
  assert.equal(saved().reviews[0].due, core.addDays(progress.today(), 1));
  assert.ok(saved().reviews[0].line >= 0);
  again.onUnload();
  const review = page("episode");
  await review.onLoad({ id, review: "blind", index: "0" });
  listenThrough(t, review);
  review.pick(event({ q: 0, o: review.data.questions[0].answer }));
  review.submit();
  await review.finishReview();
  assert.equal(saved().reviews.length, 1, "right again on the same day, it still comes back tomorrow");
  assert.equal(saved().blind.correct, 1);
  assert.equal(saved().done, null);
  review.onUnload();
});

test("a transcript bookmark retains its source line and a word review never completes an episode", async (t) => {
  const { remote, progress, core } = fixture(t);
  const ep = page("episode");
  await ep.onLoad({ id });
  listenThrough(t, ep);
  ep.data.questions.forEach((question, q) => ep.pick(event({ q, o: question.answer })));
  await ep.submit();
  await ep.toStudy();
  const tapped = ep.data.lines[3].parts.find((part) => part.text === "nervous");
  await ep.lookup(event({ token: "nervous", line: 3, at: tapped.at }));
  assert.equal(ep.data.selection.word.rank, 2078);
  await ep.starWord();
  const saved = () => remote().progress.listen.episodes[id];
  assert.deepEqual(remote().progress.vocab.book, [2078]);
  assert.equal(saved().reviews[0].line, 3);
  assert.equal(saved().reviews[0].due, core.addDays(progress.today(), 1));
  ep.onUnload();
  const review = page("episode");
  await review.onLoad({ id, review: "word", index: "2078" });
  assert.match(review.data.wordLine.en, /nervous/);
  listenThrough(t, review);
  await review.showMeaning();
  assert.ok(review.data.meaning);
  await review.finishReview();
  // Practised before its day: it still comes back then.
  assert.equal(saved().reviews.length, 1);
  assert.equal(saved().done, null);
  assert.deepEqual(remote().progress.vocab.book, [2078]);
  review.onUnload();
});

test("tapping part of a phrase shows its meaning in this dialogue before the single word", async (t) => {
  fixture(t);
  const ep = page("episode");
  await ep.onLoad({ id: "career-1" });
  const tap = async (word) => {
    const line = ep.data.lines.find((item) => item.parts.some((part) => part.text === word));
    const { at } = line.parts.find((part) => part.text === word);
    await ep.lookup(event({ token: word, line: line.index, at }));
    return ep.data.selection;
  };
  const held = await tap("held");
  assert.equal(held.token, "hold up");
  assert.equal(held.definition, "拖延，耽误");
  assert.match(held.wordZh, /拿着/);
  assert.equal((await tap("into")).definition, "调查，研究");
  const plain = await tap("system");
  assert.equal(plain.token, "system");
  assert.equal(plain.wordZh, "");
  ep.onUnload();
});

test("a half sentence stays open and a different wording is saved only as the learner judges it", async (t) => {
  const { progress, remote } = fixture(t);
  const saved = () => remote().progress.listen.episodes[id];
  const ep = page("episode");
  await ep.onLoad({ id });
  listenThrough(t, ep);
  ep.data.questions.forEach((question, q) => ep.pick(event({ q, o: question.answer })));
  await ep.submit();
  await ep.toStudy();
  const d = page("drills");
  await d.onLoad({ id, kind: "pattern" });
  d.reveal();
  d.next(event({}));
  d.input(input("Let me show you the"));
  d.submit();
  assert.equal(d.data.result, null);
  assert.match(d.data.unfinished, /还没说完/);
  d.input(input("Let me show you the best way there."));
  assert.equal(d.data.unfinished, "");
  d.submit();
  assert.equal(d.data.result.self, true);
  assert.equal(d.data.judge, true);
  await progress.retry();
  assert.deepEqual(saved().reviews.map((r) => r.index), [0]);
  d.next(event({ ok: "0" }));
  await progress.retry();
  assert.deepEqual(saved().reviews.map((r) => r.index).sort(), [0, 1]);
  d.input(input("Let me show you how it all works."));
  d.submit();
  d.next(event({ ok: "1" }));
  await progress.retry();
  assert.equal(saved().reviews.length, 2);
  // Their own verdict is counted apart from answers the app could check.
  assert.deepEqual([d.tally.firstTry, d.tally.self], [0, 1]);
  d.onUnload();
  ep.onUnload();
});

test("a sentence that is clearly off is changed first, with the learner's words kept", async (t) => {
  const { progress, core, remote } = fixture(t);
  const entry = () => remote().progress.evidence.items[id];
  await progress.load();
  progress.record(progress.open(), [{ t: "listen", event: { id, type: "blind", day: progress.today(), plays: 1, answered: 2, correct: 2 } }]);
  const d = page("drills");
  await d.onLoad({ id, kind: "pattern" });
  d.reveal();
  d.next(event({}));
  // A wrong sentence: the reference waits, and the first try stays on record.
  d.input(input("I do not know"));
  d.submit();
  assert.deepEqual([d.data.fix, d.data.shown, d.data.judge], [true, false, false]);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 5000 });
  d.revise();
  assert.deepEqual([d.data.result, d.data.text], [null, "I do not know"]);
  d.input(input(d.data.card.reference));
  d.submit();
  assert.deepEqual([d.data.fix, d.data.shown, d.data.result.ok], [false, true, true]);
  d.next(event({}));
  await progress.retry();
  assert.deepEqual([entry().p1.first.ok, entry().p1.last.ok], [false, true]);
  assert.deepEqual([d.tally.firstTry, d.tally.fixed], [0, 1]);
  // Someone else does it now. "My meaning is right too" is still there, but no longer first.
  d.input(input("Let me show you how it all works, and ask Tom to help."));
  d.submit();
  assert.deepEqual([d.data.fix, d.data.judge, d.data.result.self], [true, true, true]);
  assert.match(d.data.result.message, /Tom/);
  d.revise();
  t.mock.timers.tick(5000);
  d.input(input(d.data.card.reference));
  d.submit();
  await progress.retry();
  assert.deepEqual([entry().p2.first.ok, entry().p2.first.self, entry().p2.last.ok], [null, false, true]);
  const report = core.growthReport(remote().progress, progress.today(), "week");
  const item = report.items.find(({ key }) => key === id + ":p2");
  assert.equal(item.result, "第一次系统提示要改，已订正（按提示改对）");
  assert.match(item.trail, /第一次系统提示要改.*最近按提示改对（同一天）/);
  assert.equal(report.corrected, 2);
  assert.deepEqual(remote().progress.listen.episodes[id].reviews.map(({ index }) => index), [0, 1, 2], "all three come back tomorrow");
  d.onUnload();
});

test("a retelling of prompt words asks for sentences, and follow-up questions store nothing", async (t) => {
  const { progress, remote } = fixture(t);
  const ep = page("episode");
  await ep.onLoad({ id: "ideas-1" });
  listenThrough(t, ep);
  ep.data.questions.forEach((question, q) => ep.pick(event({ q, o: question.answer })));
  await ep.submit();
  await ep.toStudy();
  const d = page("drills");
  await d.onLoad({ id: "ideas-1", kind: "speak" });
  while (d.data.index + 1 < d.data.total) {
    d.reveal();
    d.next(event({ ok: "0" }));
  }
  d.input(input(d.data.card.keywords.join(" ")));
  d.submit();
  assert.equal(d.data.result, null);
  assert.match(d.data.unfinished, /提示词/);
  d.input(input("Tom works from home. He saves two hours. They agree a mix is best."));
  d.submit();
  assert.match(d.data.result.message, /对照故事自查/);
  d.onUnload();
  await progress.retry();
  const before = JSON.stringify(remote().progress);
  ep.discuss();
  const talk = page("drills/discuss");
  await talk.onLoad({ id: "ideas-1" });
  assert.equal(talk.data.error, "");
  assert.match(talk.data.evidence.en, /heating every flat/);
  talk.reveal();
  talk.next();
  talk.input(input("I think nurses can't, because they touch patients."));
  talk.submit();
  assert.deepEqual(talk.data.check.parts.map((p) => p.found), [true, true, false]);
  talk.next();
  talk.next();
  assert.equal(talk.data.done, true);
  await progress.retry();
  assert.equal(JSON.stringify(remote().progress), before);
  talk.onUnload();
  ep.onUnload();
});

test("dictation, all nine pattern tasks, independent answers and retell share review indices with web", async (t) => {
  const { progress, remote } = fixture(t);
  const saved = () => remote().progress.listen.episodes[id];
  const ep = page("episode");
  await ep.onLoad({ id });
  listenThrough(t, ep);
  ep.data.questions.forEach((question, q) => ep.pick(event({ q, o: question.answer })));
  await ep.submit();
  await ep.toStudy();
  for (const kind of ["dictation", "pattern", "speak"]) {
    const d = page("drills");
    await d.onLoad({ id, kind });
    assert.equal(d.data.error, "");
    d.submit();
    assert.equal(d.data.result, null);
    for (let i = 0; i < d.data.total; i++) {
      if (d.data.board) {
        const tokens = [...d.data.board.bank].sort((a, b) => a.id - b.id);
        tokens.forEach((token) => d.toggleToken(event({ id: token.id })));
      } else {
        const card = d.data.card;
        const text = card.personal ? "I feel relaxed." : card.answer || card.reference;
        d.input(input(kind === "pattern" && i === 1 ? "I will not go." : text));
      }
      d.submit();
      if (kind === "speak" && i === 1) assert.match(d.data.result.message, /开放题/);
      d.next(event({ ok: "1" }));
    }
    await progress.retry();
    assert.equal(d.data.done, true);
    d.onUnload();
  }
  assert.deepEqual(saved().dictation, { total: 3, firstTry: 3, shown: 0 });
  assert.deepEqual(saved().pattern, { items: 9, firstTry: 8 });
  assert.equal(saved().speak.answers, 3);
  assert.equal(saved().speak.selfOk, 3);
  assert.equal(saved().speak.keywordTotal, 9);
  assert.equal(saved().reviews.length, 1);
  assert.equal(saved().reviews[0].index, 1);
  const retry = page("drills");
  await retry.onLoad({ id, kind: "pattern", index: "1" });
  assert.equal(retry.data.review, true);
  retry.input(input(retry.data.card.reference));
  retry.submit();
  retry.next();
  await progress.retry();
  assert.equal(saved().reviews.length, 1, "it still comes back tomorrow");
  assert.equal(saved().pattern.firstTry, 8);
  assert.equal(saved().done, null);
  retry.onUnload();
  ep.onUnload();
});

// 0.39.0 and 0.40.0 stored a finished dialogue in a way that no saved record may have. Every
// later answer then stayed on the phone, and the pages that waited for the upload locked up.
test("a finished dialogue is uploaded, and later answers with it", async (t) => {
  const { progress, remote, core, storage } = fixture(t);
  const talk = page("drills/talk");
  talk.onLoad({ id: "cafe" });
  for (let guard = 0; guard < 10 && !talk.data.over; guard++) {
    talk.choose(event({ id: talk.data.turn.choices[0].id }));
    talk.show();
    talk.next();
  }
  assert.equal(await progress.retry(), true);
  assert.deepEqual(remote().progress.starter.days, [progress.today()]);
  assert.equal(core.growthReport(remote().progress, progress.today(), "week").days, 1, "the day counts");
  assert.equal(storage.has("lq.pending.a"), false);
});

test("a queue blocked by 0.40.0 is uploaded in full after the update", async (t) => {
  const { progress, remote, storage } = fixture(t);
  const now = "2026-12-28T07:20:20.000Z";
  storage.set("lq.pending.a", { sent: null, ops: [
    { t: "intro", rank: 1, day: "2026-12-28", now },
    { t: "talk", day: "2026-12-28", now },
    { t: "answer", rank: 1, correct: true, day: "2026-12-28", now },
    { t: "evidence", event: { type: "answer", id: "career-3", slot: "p1", ok: true }, now },
  ] });
  await progress.load();
  assert.deepEqual(remote().progress.starter.days, ["2026-12-28"]);
  assert.equal(remote().progress.evidence.items["career-3"].p1.first.ok, true);
  assert.ok(remote().progress.vocab.cards[1]);
  assert.equal(storage.has("lq.pending.a"), false);
});

test("one action that cannot be replayed is put aside and holds nothing back", async (t) => {
  const { api, progress, remote, storage } = fixture(t);
  const day = progress.today();
  const broken = { t: "listen", event: { id, type: "review", kind: "word", index: 0, label: "", due: day } };
  const store = progress.open();
  assert.equal(progress.record(store, [{ t: "intro", rank: 1, day }, broken, { t: "intro", rank: 2, day }]), true);
  assert.equal(Object.keys((await progress.load()).progress.vocab.cards).length, 2);
  assert.equal(store.saveError, "");
  assert.deepEqual(Object.keys(remote().progress.vocab.cards), ["1", "2"]);
  const kept = storage.get("lq.rejected.a");
  assert.equal(kept.ops.length, 1);
  assert.equal(kept.ops[0].event.index, 0);
  // An update tries it once more. It is still wrong, so it goes back to where it was.
  storage.set("lq.rejected.a", { ...kept, version: "0.0.1" });
  progress.reset();
  await progress.load();
  assert.equal(progress.open().saveError, "");
  assert.equal(storage.get("lq.rejected.a").ops.length, 1);
  // The same for someone without an account, whose record is only on this phone.
  api.clearSession();
  assert.equal(progress.record(progress.open(), [broken, { t: "intro", rank: 3, day }]), true);
  assert.deepEqual(Object.keys(JSON.parse(storage.get("lq.guest")).vocab.cards), ["3"]);
});

test("a failed upload is tried again without a tap, and pages do not wait for it", async (t) => {
  const { progress, state, remote } = fixture(t);
  await progress.load();
  const day = progress.today();
  state.offline = true;
  t.mock.timers.enable({ apis: ["setTimeout"] });
  progress.record(progress.open(), [{ t: "intro", rank: 1, day }]);
  assert.equal(await progress.retry(), false);
  assert.ok((await progress.load()).progress.vocab.cards[1]);
  state.offline = false;
  t.mock.timers.tick(60_000);
  await progress.open().flight;
  assert.equal(progress.open().saveError, "");
  assert.ok(remote().progress.vocab.cards[1]);
});

test("the short practice can be finished, again and again, while the upload is failing", async (t) => {
  const { progress, state, storage } = fixture(t);
  await progress.load();
  state.offline = true;
  progress.record(progress.open(), [{ t: "listen", event: { id, type: "open" } }]);
  await progress.retry();
  const short = page("drills/short");
  await short.onLoad();
  for (const self of [false, true]) {
    assert.match(short.data.saveError, /尚未同步/);
    short.pick(event({ id: short.data.choice.answer }));
    short.input(input(self ? "This is a completely different sentence about my long day." : short.card.reference));
    short.submit();
    assert.ok(short.data.result, "the check answers at once");
    short.finish(event({ ok: "1" }));
    assert.equal(short.data.step, 3);
    assert.equal(JSON.parse(storage.get("lq.short.a")).step, 3, "Today shows it as finished");
    await short.more();
  }
  short.onUnload();
});

test("a word saved with its common meaning gets the one of its sentence in the book and in the review", async (t) => {
  const { core, progress, remote } = fixture(t);
  const day = progress.today();
  const career = json("listen/data/career.json").episodes[2];
  const line = career.lines.findIndex(({ en }) => en.includes("ten work for me"));
  const rank = json("vocab/data/words.json").findIndex(([word]) => word === "work") + 1;
  progress.record(progress.open(), [
    { t: "book", rank, value: true, as: null },
    { t: "listen", event: { id: "career-3", type: "review", kind: "word", index: rank, label: "work", line, due: core.addDays(day, 1) } },
  ]);
  const v = page("vocab");
  await v.start();
  v.openBook();
  await new Promise((resolve) => setTimeout(resolve, 20));
  await v.flush();
  assert.deepEqual(v.data.bookRows.map(({ word, zh, common }) => [word, zh, common]), [["work", "合适；方便", false]]);
  assert.deepEqual(core.savedMeanings(remote().progress.vocab, rank), [{ term: "work", zh: "合适；方便" }]);
  v.onUnload();
});

test("an answer noted without asking for an upload is sent by itself", async (t) => {
  const { progress, remote } = fixture(t);
  await progress.load();
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const seen = [];
  const store = progress.open();
  progress.watch(store, ({ waiting, saving, pending }) => seen.push(waiting ? "waiting" : saving ? "saving" : pending ? "pending" : "saved"));
  progress.record(store, [{ t: "evidence", now: new Date().toISOString(), event: { type: "answer", id, slot: "p1", ok: true } }]);
  assert.equal(seen.at(-1), "waiting");
  t.mock.timers.tick(3000);
  await store.flight;
  assert.equal(seen.at(-1), "saved");
  assert.equal(remote().progress.evidence.items[id].p1.first.ok, true);
});
