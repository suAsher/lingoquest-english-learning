import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

/** Ends the clip that is playing, as if it had been heard to the last word. */
const player = { end() {} };
const require = createRequire(import.meta.url);
const event = (dataset) => ({ currentTarget: { dataset } });

async function setup(t, build) {
  for (const file of Object.keys(require.cache))
    if (file.includes("/miniprogram/")) delete require.cache[file];
  const storage = new Map();
  const urls = [];
  globalThis.wx = {
    getStorageSync: (key) => structuredClone(storage.get(key) ?? ""),
    setStorageSync(key, value) {
      if (key.startsWith("lq.rejected.")) throw new Error("a page recorded something that cannot be saved");
      storage.set(key, structuredClone(value));
    },
    removeStorageSync: (key) => storage.delete(key),
    createInnerAudioContext: () => ({ play() {}, stop() {}, offEnded() {}, offError() {}, onEnded(done) { player.end = done; }, onError() {} }),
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
    const file = require.resolve("../../miniprogram/pages/" + (name.endsWith(".js") ? name : name + "/index.js"));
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
  return { core, page, visit, urls, storage, saved: () => core.parseProgress(storage.get("lq.guest")) };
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
  assert.equal(growth.data.report.groups.write.text, "共练习 2 题。独立作答 2 题，第一次答对 1 题。第一次没独立答对的，现在：还要练 1 题");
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
  assert.equal(urls.at(-1), "/pages/episode/index?id=career-2&review=blind&index=1&practice=1&seen=1");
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

const typed = (value) => ({ detail: { value } });
async function finishScene(page, own) {
  const starter = page("starter");
  await starter.onLoad({ id: "trip" });
  starter.play();
  player.end();
  starter.choose(event({ index: starter.data.item.answer }));
  starter.input(typed(own));
  starter.reveal();
  starter.finish();
  assert.equal(starter.data.item.phase, "summary");
  return starter;
}

test("an answer is kept on the phone only after the learner agrees, outside the study record", async (t) => {
  const { page, visit, storage } = await setup(t);
  const asked = [];
  let agree = false;
  globalThis.wx.showModal = ({ content, success }) => { asked.push(content); success({ confirm: agree }); };
  const starter = await finishScene(page, "Go straight, then turn left.");
  assert.equal(starter.data.keep, "offer");
  await starter.keepAnswer();
  assert.match(asked[0], /不会上传/);
  assert.equal(storage.has("lq.kept.guest"), false, "declining must store nothing");
  agree = true;
  await starter.keepAnswer();
  assert.equal(starter.data.keep, "kept");
  assert.ok(!JSON.stringify(storage.get("lq.guest")).includes("Go straight, then turn left."), "it must stay out of what is synced");
  assert.match((await visit()).data.keptNote, /^1 条/);

  const list = await visit("?view=kept");
  assert.equal(list.data.kept[0].answer, "Go straight, then turn left.");
  assert.notEqual(list.data.kept[0].sample, list.data.kept[0].answer);
  agree = false;
  await list.removeKept(event({ at: list.data.kept[0].at }));
  assert.equal(list.data.kept.length, 1);
  agree = true;
  await list.removeKept(event({ at: list.data.kept[0].at }));
  assert.equal(list.data.kept.length, 0);
  list.switchKept(typed(true));
  assert.equal(list.data.off, true);
  starter.select("trip");
  assert.equal(starter.data.keep, "", "nothing is offered while switched off");
});

test("a pattern answer can be kept, and the next question starts clean", async (t) => {
  const { page, storage } = await setup(t, (core) => ({
    listen: core.applyListenEvent(undefined, { type: "blind", id: "work-1", plays: 1, answered: 2, correct: 2 }),
  }));
  let shown = 0;
  globalThis.wx.showModal = ({ success }) => { shown += 1; success({ confirm: true }); };
  const drills = page("drills");
  await drills.onLoad({ id: "work-1", kind: "pattern" });
  assert.equal(drills.data.error, "");
  drills.reveal();
  assert.equal(drills.data.keep, "", "arranged words are not the learner's own text");
  drills.next(event({}));
  drills.input(typed(drills.data.card.reference));
  drills.submit();
  assert.equal(drills.data.keep, "offer");
  await drills.keepAnswer();
  assert.equal(drills.data.keep, "kept");
  drills.next(event({ ok: "1" }));
  assert.equal(drills.data.keep, "");
  drills.input(typed(drills.data.card.reference));
  drills.submit();
  await drills.keepAnswer();
  assert.equal(shown, 1, "the explanation is shown once");
  assert.equal(JSON.parse(storage.get("lq.kept.guest")).items.length, 2);
  drills.onUnload();
});

test("a full phone or damaged data never loses kept answers", async (t) => {
  const { page, visit, storage } = await setup(t);
  globalThis.wx.showModal = ({ success }) => success({ confirm: true });
  const starter = await finishScene(page, "My words.");
  const write = globalThis.wx.setStorageSync;
  globalThis.wx.setStorageSync = () => { throw new Error("full"); };
  await starter.keepAnswer();
  assert.match(starter.data.error, /空间不足/);
  assert.equal(starter.data.keep, "offer");
  globalThis.wx.setStorageSync = write;
  storage.set("lq.kept.guest", "{broken");
  const list = page("growth");
  list.onLoad({ view: "kept" });
  await list.onShow();
  assert.equal(list.data.broken, true);
  assert.equal(storage.get("lq.kept.guest"), "{broken");
  await list.clearKept();
  assert.equal(list.data.broken, false);
  assert.deepEqual(list.data.kept, []);
  assert.equal((await visit()).data.keptNote, "还没有保留过");
});

test("each account has its own kept answers, and the guest's stay with the guest", async (t) => {
  const { page, storage } = await setup(t);
  globalThis.wx.showModal = ({ success }) => success({ confirm: true });
  const starter = await finishScene(page, "Guest words.");
  await starter.keepAnswer();
  const api = require("../../miniprogram/lib/api");
  const session = api.session;
  api.session = () => ({ token: "t", user: { id: "u1" } });
  t.after(() => { api.session = session; });
  const list = page("growth");
  list.onLoad({ view: "kept" });
  await list.onShow();
  assert.deepEqual(list.data.kept, []);
  assert.equal(JSON.parse(storage.get("lq.kept.guest")).items.length, 1);
});

test("the first answer to a new situation stays, with its hint, through corrections and a restart", async (t) => {
  const { core, page, saved, storage } = await setup(t);
  const asked = [];
  globalThis.wx.showModal = ({ content, success }) => { asked.push(content); success({ confirm: true }); };
  const [task] = core.challengeTasks;
  const first = page("challenge");
  await first.onLoad();
  assert.equal(first.data.error, "");
  assert.equal(first.data.task.id, task.id);
  first.input(typed("Could you join the call on Monday? zebra"));
  assert.ok(!JSON.stringify([...storage]).includes("zebra"), "unsent text is not stored");
  await first.showHint();
  assert.match(asked[0], /看提示完成/);
  first.onUnload();

  // Leaving and returning is the same attempt: the text is still there and so is the hint.
  const again = page("challenge");
  await again.onLoad();
  assert.equal(again.data.hint, true);
  again.input(typed("Could you join the call on Monday?"));
  again.submit();
  assert.equal(again.data.result.verdict, "conflict");
  assert.match(again.data.result.message, /周二/);
  again.change();
  again.input(typed(task.sample));
  again.submit();
  assert.equal(again.data.result.verdict, "pass");
  const entry = saved().challenge.items[task.id];
  assert.equal(entry.first.verdict, "conflict");
  assert.equal(entry.first.hint, true);
  assert.equal(entry.last.verdict, "pass");
  assert.ok(!storage.get("lq.guest").includes("conference call on"), "the words are not in the record");
  await again.keepAnswer();
  assert.equal(again.data.records[0].own, task.sample);
  again.done();
  assert.equal(again.data.task, null);
  assert.ok(again.data.opens);
  again.onUnload();
});

test("two situations are compared, and the week lists what it counts", async (t) => {
  const day = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
  const { core, page, visit, urls } = await setup(t, (core) => {
    const [a, b] = core.challengeTasks;
    let challenge = core.applyChallenge(undefined, require("../../miniprogram/pages/challenge/judge").answerChallenge(a, "Could you join the call on Monday?").event, day(8));
    challenge = core.applyChallenge(challenge, require("../../miniprogram/pages/challenge/judge").answerChallenge(b, b.sample).event, day(0));
    return { challenge };
  });
  const challenge = page("challenge");
  await challenge.onLoad();
  assert.match(challenge.data.pair.headline, /上次日期有误，这次五项都说对了/);
  challenge.retryTask(event({ id: "invite-a" }));
  assert.equal(challenge.data.again, true);
  challenge.onUnload();
  const growth = await visit();
  assert.match(growth.data.challengeNote, /独立做到 1 个新情景/);
  growth.week();
  assert.equal(urls.at(-1), "/pages/week/index?choice=this");
  const week = page("week");
  await week.onShow();
  await week.choose(event({ choice: "this" }));
  assert.equal(week.data.error, "");
  assert.equal(week.data.report.scenes.length, 1);
  assert.match(week.data.report.pair, /五项都说对了/);
  week.nextStep();
  assert.ok(urls.at(-1).startsWith("/pages/"));
  assert.equal(core.offerChallenge({ ...core.createInitialProgress() }, core.localDate()), null);
});

test("a full phone keeps the answer waiting and counts it once", async (t) => {
  const { core, page, saved } = await setup(t);
  const challenge = page("challenge");
  await challenge.onLoad();
  challenge.input(typed(core.challengeTasks[0].sample));
  const write = globalThis.wx.setStorageSync;
  globalThis.wx.setStorageSync = () => { throw new Error("full"); };
  challenge.submit();
  assert.equal(challenge.data.result.verdict, "pass");
  assert.match(challenge.data.saveError, /请勿退出/);
  await new Promise((done) => setTimeout(done, 10));
  globalThis.wx.setStorageSync = write;
  assert.equal(await challenge.retry(), true);
  assert.equal(saved().challenge.items["invite-a"].tries, 1);
  challenge.onUnload();
});

test("another account signing in meanwhile refuses the answer and keeps the text", async (t) => {
  const { core, page } = await setup(t);
  const challenge = page("challenge");
  await challenge.onLoad();
  challenge.input(typed(core.challengeTasks[0].sample));
  const api = require("../../miniprogram/lib/api");
  const session = api.session;
  api.session = () => ({ token: "t", user: { id: "u1" } });
  t.after(() => { api.session = session; });
  challenge.submit();
  assert.equal(challenge.data.result, null);
  assert.equal(challenge.data.answer, core.challengeTasks[0].sample);
  assert.match(challenge.data.saveError, /登录状态已变化/);
  challenge.onUnload();
});

test("the workplace route keeps its place, its hints and three separate results", async (t) => {
  const { core, page, saved, storage, urls } = await setup(t);
  globalThis.wx.showModal = ({ success }) => success({ confirm: true });
  const visitStep = async (id) => {
    const step = page("route");
    await step.onLoad(id ? { id } : {});
    assert.equal(step.data.error, "");
    return step;
  };
  const list = await visitStep();
  assert.equal(list.data.report.current.id, "first-day");
  const first = await visitStep("first-day");
  first.input({ currentTarget: { dataset: { index: 0 } }, ...typed("Hi, I'm Wei. zebra") });
  first.submit();
  assert.equal(first.data.short, 1);
  assert.equal(first.data.result, null);
  assert.ok(!JSON.stringify([...storage]).includes("zebra"), "unsent text is not stored");
  first.submit();
  assert.ok(first.data.result);
  first.judge(event({ ok: "1" }));
  assert.equal(saved().route.items["first-day"].self, true);
  first.nextStep();
  assert.equal(urls.at(-1), "/pages/route/index?id=colleagues");

  const second = await visitStep("colleagues");
  second.skip();
  assert.equal(urls.at(-1), "/pages/route/index?id=meeting");

  // Only looking at a later task moves the suggestion there, and the list says what it passes over.
  await list.onShow();
  assert.deepEqual([list.data.report.current.id, list.data.report.passed], ["meeting", 0]);
  const peek = await visitStep(core.routeSteps[3].id);
  await list.onShow();
  assert.deepEqual([list.data.report.current.id, list.data.report.passed], [core.routeSteps[3].id, 2]);
  peek.onUnload?.();
  await visitStep("meeting");

  const final = await visitStep("final");
  const write = (texts) => texts.forEach((text, index) => final.input({ currentTarget: { dataset: { index } }, ...typed(text) }));
  await final.showHint();
  const samples = core.routeParts.map((part) => part.sample);
  write([samples[0], "We could launch on June 13.", samples[2]]);
  final.submit();
  assert.equal(final.data.result.passed, 2);
  assert.equal(final.data.result.parts[1].verdict, "conflict");
  final.change();
  write(samples);
  final.submit();
  assert.equal(final.data.result.all, true);
  const entry = saved().route.items.final;
  assert.equal(entry.first.hint, true);
  assert.deepEqual(entry.first.parts, ["pass", "conflict", "pass"]);

  await list.onShow();
  assert.equal(list.data.report.done, 2);
  assert.match(list.data.report.steps[6].text, /看了提示，说对 2\/3 项，已订正/);
  assert.equal(list.data.report.current.id, "meeting", "a skipped task waits until the rest is done");
  for (const p of [list, first, second, final]) p.onUnload();
});

async function openShort(page) {
  const short = page("drills/short.js");
  await short.onLoad();
  assert.equal(short.data.error, "");
  return short;
}
const pickRight = (short) => short.pick(event({ id: short.data.choice.answer }));

test("the three-minute set goes on where it stopped and changes none of the three parts", async (t) => {
  const { core, page, saved, storage, urls } = await setup(t);
  const first = await openShort(page);
  assert.equal(first.data.step, 1);
  assert.match(first.data.first, /看懂/);
  pickRight(first);
  assert.equal(first.data.right, true);
  first.onUnload();

  const second = await openShort(page);
  assert.equal(second.data.step, 2, "the first step is not asked again");
  second.input(typed("zebra crossing"));
  // The unfinished words stay on this phone and never enter the record.
  assert.ok(!JSON.stringify(saved()).includes("zebra"));
  const back = await openShort(page);
  assert.deepEqual([back.data.step, back.data.text, back.data.ready], [2, "zebra crossing", true]);
  back.onUnload();
  second.input(typed("Let me show you the"));
  second.submit();
  assert.equal(second.data.result, null, "half a sentence stays open");
  assert.ok(second.data.unfinished);
  second.input(typed(second.card.reference));
  second.submit();
  assert.equal(second.data.result.ok, true);
  second.finish(event({}));
  assert.equal(second.data.step, 3);
  assert.equal(second.data.later, "");
  assert.ok(!JSON.stringify([...storage]).includes("zebra"), "handed in, so the draft is gone");
  assert.equal(second.data.finished, 0);
  const record = saved();
  assert.equal(record.evidence.items["work-1"].p1.first.ok, true);
  assert.equal(record.listen, undefined);
  assert.equal(core.studyToday(record, core.localDate(), 10).finished, 0);

  await second.more();
  assert.equal(second.data.step, 1);
  assert.notEqual(second.card.title, undefined);
  assert.equal(second.set.pattern, 1, "the next set uses another pattern");
  second.onUnload();

  // Its record can be opened from the growth page although the episode was never heard.
  const drills = page("drills");
  await drills.onLoad({ id: "work-1", kind: "pattern", index: "1", practice: "1" });
  assert.equal(drills.data.error, "");
  assert.equal(drills.data.review, true);
  drills.onUnload();
  assert.deepEqual(urls, []);
});

test("a due word is reviewed once in the three-minute set, even on a full phone", async (t) => {
  const { core, page, saved } = await setup(t, (core) => ({
    vocab: core.introduce(core.createVocabState(), 9, core.localDate()),
  }));
  const short = await openShort(page);
  assert.match(short.data.first, /复习/);
  const write = globalThis.wx.setStorageSync;
  globalThis.wx.setStorageSync = () => { throw new Error("full"); };
  pickRight(short);
  pickRight(short);
  assert.match(short.data.saveError, /请勿退出/);
  await new Promise((done) => setTimeout(done, 10));
  globalThis.wx.setStorageSync = write;
  assert.equal(await short.retry(), true);
  assert.equal(saved().vocab.log[core.localDate()].r, 1);
  assert.equal(saved().vocab.cards[9].s, 1);
  short.write();
  short.reveal();
  assert.deepEqual(saved().evidence.items["work-1"].p1.first.aids, ["answer"]);
  short.onUnload();
});

const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
/** Words studied on two earlier days, so that this is not a first visit. */
const visits = (core) => ({
  ...core.createVocabState(),
  log: Object.fromEntries([1, 2].map((n) => [core.addDays(core.localDate(), -n), { n: 1, r: 0, c: 0 }])),
});
async function openToday(page) {
  const today = page("today");
  await today.refresh();
  assert.equal(today.data.error, "");
  return today;
}

test("the same clear mistake in two pattern questions becomes one suggestion on Today", async (t) => {
  const { core, page, saved, urls } = await setup(t, (core) => ({ vocab: visits(core) }));
  // Two questions with a day in their answer, each answered with another day.
  const { loadStory } = require("../../miniprogram/lib/content");
  const DAY = /\b(Mon|Tues|Wednes|Thurs|Fri)day\b/;
  const chosen = [];
  for (const story of core.listenCatalog) {
    const { episodes } = await loadStory(story.id);
    for (const episode of episodes)
      episode.patterns.forEach(({ examples }, i) => {
        if (chosen.length < 2 && DAY.test(examples[1].en)) chosen.push([core.episodeId(story.id, episode.n), i * 3 + 1, examples[1].en]);
      });
  }
  assert.equal(chosen.length, 2);
  for (const [id, index, text] of chosen) {
    const drills = page("drills");
    await drills.onLoad({ id, kind: "pattern", index: String(index), practice: "1" });
    assert.equal(drills.data.error, "");
    drills.input(typed(text.replace(DAY, "Sunday")));
    drills.submit();
    assert.equal(drills.data.result.cause, "time");
    drills.onUnload();
  }
  assert.equal(saved().focus.mistakes.length, 2);
  assert.ok(!JSON.stringify(saved().focus).includes("Sunday"));

  // Wrong answers are due tomorrow, so nothing is due yet and the suggestion may speak.
  const today = await openToday(page);
  assert.equal(today.data.suggestion.kind, "focus");
  assert.match(today.data.suggestion.title, /2 道题把时间弄错了/);
  today.takeSuggestion();
  assert.equal(urls.at(-1), "/pages/challenge/index");
  today.otherSuggestion();
  today.takeSuggestion();
  assert.match(urls.at(-1), /review=pattern&.*practice=1|kind=pattern&.*practice=1/);
  await today.laterSuggestion();
  assert.equal(saved().focus.later.time, core.localDate());
  today.onUnload();
  const again = await openToday(page);
  assert.notEqual(again.data.suggestion?.kind, "focus");
  again.onUnload();
});

test("the monthly set is chosen once, each part leads to its page, and it can wait", async (t) => {
  const { core, page, saved, urls } = await setup(t, (core) => ({
    challenge: core.applyChallenge(undefined, require("../../miniprogram/pages/challenge/judge").answerChallenge(core.challengeTasks[0], core.challengeTasks[0].sample).event, daysAgo(31)),
  }));
  const today = await openToday(page);
  assert.equal(today.data.suggestion.kind, "month");
  assert.match(today.data.foxLine, /五项都说对了/);
  today.hideFox();
  today.takeSuggestion();
  assert.equal(urls.at(-1), "/pages/month/index");
  const month = page("month");
  await month.onLoad();
  month.start();
  assert.equal(month.data.report.parts.length, 3);
  assert.equal(month.data.report.status, "听力、阅读、表达待做");
  month.open(event({ index: 0 }));
  assert.match(urls.at(-1), /^\/pages\/episode\/index\?id=/);
  month.open(event({ index: 1 }));
  assert.match(urls.at(-1), /^\/pages\/reader\/index\?id=/);
  assert.equal(saved().month.items[1].day, core.localDate());
  month.onUnload();
  await today.refresh();
  assert.equal(today.data.foxLine, "", "the fox stays hidden");
  await today.laterSuggestion();
  assert.equal(saved().month.skipped, 1);
  today.onUnload();
});

test("the map opens a place, and the preferences switch both extras", async (t) => {
  const { page, visit, saved, storage, urls } = await setup(t);
  const map = page("map");
  map.onLoad({});
  await map.onShow();
  assert.equal(map.data.report.places.length, 10);
  map.visit(event({ id: "trip" }));
  assert.equal(urls.at(-1), "/pages/map/index?place=trip");
  const trip = page("map");
  trip.onLoad({ place: "trip" });
  await trip.onShow();
  assert.equal(trip.data.place.episodes.length, 14);
  trip.episode(event({ id: trip.data.place.next }));
  assert.equal(urls.at(-1), "/pages/episode/index?main=1&id=trip-1");
  const growth = await visit();
  assert.match(growth.data.monthNote, /满 30 天/);
  await growth.switchFocus(typed(false));
  assert.equal(saved().focus.off, true);
  await growth.switchFocus(typed(true));
  assert.equal(saved().focus.off, undefined);
  growth.switchFox(typed(false));
  assert.equal(storage.get("lq.fox.off"), true);
});
