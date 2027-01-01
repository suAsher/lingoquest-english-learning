// From the report on 0.50.0: groups, challenges and rounds that go on where they were left.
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

test("04 and 09: a group of extra words goes on after the app was closed", async (t) => {
  const state = setup(t);
  storageDaily(state, 5);
  const words = state.page("vocab/index");
  await words.onShow();
  const answer = (page, right) => {
    const { current } = page.data;
    state.later(500);
    page.pick(event({ rank: right ? current.rank : -1 }));
    state.later(500);
  };
  await words.start(false, true);
  while (words.data.current.type === "intro") { state.later(500); words.learn(event({ known: 0 })); }
  const [first] = [words.data.current.rank];
  answer(words, false);
  words.next(event());
  answer(words, true);
  words.next(event());
  answer(words, true);
  // The app goes away with the third answer on the screen.
  state.launch();
  const back = state.page("vocab/index");
  await back.onShow();
  assert.equal(back.data.current.label, "新词自测");
  assert.equal(back.data.current.step, 4);
  assert.deepEqual([back.tally.answered, back.tally.correct, back.tally.missed], [3, 2, [first]]);
  while (back.data.current) {
    answer(back, true);
    back.next(event());
  }
  const { summary } = back.data;
  assert.deepEqual([summary.correct, summary.answered, summary.recovered], [4, 5, 1]);
  assert.deepEqual(summary.dayMissed.map(({ rank, state }) => [rank, state]), [[first, "已订正"]]);
  assert.equal(state.storage.has("lq.vocab.group.guest"), false);
  // Missed once more in practice: the two lines of the summary say the same.
  back.practiseMissed(event());
  answer(back, false);
  back.next(event({ defer: 1 }));
  assert.equal(back.data.summary.stillOpen, 1);
  assert.equal(back.data.summary.dayMissed[0].state, "订正过，这次又错了");
  back.practiseMissed(event({ open: 1 }));
  assert.equal(back.data.queue.length, 1);
});
const storageDaily = (state, count) => state.storage.set("lq.minutes", count);

test("16: a challenge left half done keeps its plays, its order and its settled answers", async (t) => {
  const state = setup(t);
  const id = "work-c4";
  const open = async () => { const page = state.page("drills/check"); await page.onLoad({ id }); assert.equal(page.data.error, ""); return page; };
  const page = await open();
  const audio = require("../../miniprogram/lib/audio");
  const plays = [];
  audio.playAll = (paths, onLine, onDone) => { plays.push(paths.length); state.line = onLine; state.done = onDone; onLine(0); return () => {}; };
  page.play();
  state.line(2);
  page.onUnload();
  const half = await open();
  assert.deepEqual([half.data.line, half.data.plays], [2, 0]);
  half.play();
  assert.equal(plays[1], plays[0] - 2);
  state.done(true);
  half.play();
  state.done(true);
  assert.equal(half.data.plays, 2);
  half.pick(event({ q: 0, o: 1 }));
  half.nextQuestion();
  const order = half.data.questions.map(({ options }) => options.map(({ index }) => index));
  half.onUnload();
  const again = await open();
  assert.deepEqual([again.data.plays, again.data.at, again.data.questions[0].picked, again.data.resumed], [2, 1, 1, true]);
  assert.deepEqual(again.data.questions.map(({ options }) => options.map(({ index }) => index)), order);
  again.pick(event({ q: 0, o: 2 }));
  assert.equal(again.data.questions[0].picked, 1);
  again.play();
  assert.equal(plays.length, 3, "no third play");
  while (again.data.at + 1 < again.data.questions.length) { again.pick(event({ q: again.data.at, o: 0 })); again.nextQuestion(); }
  again.pick(event({ q: again.data.at, o: 0 }));
  again.submit();
  again.onUnload();
  // Handed in: the next visit is a new attempt.
  const fresh = await open();
  assert.deepEqual([fresh.data.plays, fresh.data.at, fresh.data.resumed], [0, 0, false]);
  assert.ok(fresh.data.first);
});

function rushSetup(state) {
  const { core } = state;
  state.record(...Array.from({ length: 12 }, (_, i) => ({ t: "intro", rank: i + 1, day: DAY })));
  const page = state.page("drills/rush");
  const answer = (right) => {
    page.pick(event({ rank: right ? page.data.task.rank : 9999 }));
    clearTimeout(page.wait);
    page.next();
  };
  return { page, answer, core };
}
for (const order of ["again first", "rest first"])
  test(`17: missed words and unanswered questions both stay within reach, ${order}`, async (t) => {
    const state = setup(t);
    const { page, answer } = rushSetup(state);
    await page.onLoad();
    page.start();
    for (const ok of [true, false, false, true]) answer(ok);
    page.finish();
    assert.deepEqual([page.data.open, page.data.still, page.data.missed.length], [8, 2, 2]);
    const again = () => { page.again(); while (page.data.state === "play") answer(true); };
    const rest = (miss) => { page.rest(); answer(!miss); while (page.data.state === "play") answer(true); };
    if (order === "again first") {
      again();
      assert.deepEqual([page.data.open, page.data.still], [8, 0]);
      // Closed and opened again on the same day.
      page.onUnload();
      const back = state.page("drills/rush");
      await back.onLoad();
      assert.deepEqual([back.data.last.still, back.data.last.left], [0, 8]);
      back.onUnload();
      rest(false);
      assert.deepEqual([page.data.open, page.data.still, page.data.missed.length], [0, 0, 2]);
    } else {
      rest(true);
      assert.deepEqual([page.data.open, page.data.still, page.data.missed.length], [0, 3, 3]);
      again();
      assert.deepEqual([page.data.open, page.data.still], [0, 0]);
    }
    page.onUnload();
  });

test("11: the sentences of this round and all that wait are two buttons", async (t) => {
  const state = setup(t);
  state.storage.set("lq.talk.guest", { again: [{ line: "I have a booking for two nights.", label: "x", partner: "Welcome.", scene: "酒店入住" }] });
  const talk = state.page("drills/talk");
  talk.onLoad({ id: "cafe" });
  let first = true;
  while (!talk.data.over) {
    if (!talk.data.choice) talk.choose(event({ id: talk.source.choices[0].id }));
    if (first) talk.show();
    else {
      for (const { id } of talk.data.board.answer) talk.toggleToken(event({ id }));
      talk.say();
    }
    first = false;
    talk.next();
  }
  assert.deepEqual([talk.data.results.open, talk.data.waiting], [1, 2]);
  talk.practise(event({ round: "1" }));
  assert.equal(talk.data.drill.left, 1);
  assert.notEqual(talk.line, "I have a booking for two nights.");
  talk.back();
  talk.practise(event());
  assert.equal(talk.data.drill.left, 2);
  assert.ok(talk.data.drill.from);
});

test("06 and 08: typing in a dialogue uses what is settled, and any other wording once more", async (t) => {
  const state = setup(t);
  state.storage.set("lq.talk.type", true);
  const talk = state.page("drills/talk");
  talk.onLoad({});
  talk.enter("hotel");
  talk.slots = { nights: "two nights", booking: "reserved", checked: "yes", room: "203", direction: "left", question: "breakfast" };
  talk.turn("confirm", talk.slots);
  talk.choose(event({ id: "confirm" }));
  talk.input(typed("I'm in room 205 for three nights. I'll go to my room."));
  talk.send();
  assert.match(talk.data.message, /晚数不对：是 2 晚，你写的是 3 晚。房号不对：是 203，你写的是 205/);
  assert.equal(talk.data.right, false);
  // The other person did not hear. The wording shown as reference is one of the answers now.
  talk.data.twist = "对方没听清";
  const [shown, other] = talk.picked.accepted;
  talk.picked = { ...talk.picked, accepted: [other] };
  talk.line = other;
  talk.said = [{ line: shown, mine: "I will go up now, thanks." }];
  talk.input(typed(shown));
  talk.send();
  assert.equal(talk.data.right, true);
});

test("12: a short retelling goes on in the same box and stays one answer", async (t) => {
  const state = setup(t);
  state.record(heard);
  const page = state.page("drills/index");
  await page.onLoad({ id: "work-1", kind: "speak" });
  while (!page.data.card.retell) { state.later(1000); page.input(typed("I think it is a nice day for me.")); page.submit(); page.next(event({ ok: "1" })); }
  state.later(1000);
  page.input(typed("Lin starts her new job at a big office today."));
  page.submit();
  assert.equal(page.data.said, 1);
  const before = page.tally.answers;
  page.extend();
  assert.equal(page.data.text, "Lin starts her new job at a big office today.");
  page.input(typed(page.data.text + " She is a little nervous. A colleague shows her around."));
  assert.equal(page.data.said, 3);
  page.submit();
  assert.equal(page.tally.answers, before);
  page.next(event({ ok: "1" }));
  assert.equal(page.data.done, true);
});

test("19: feedback on a sentence goes when the sentence changes", async (t) => {
  const state = setup(t);
  const page = state.page("starter/index");
  await page.onLoad({ id: "trip" });
  page.toggle();
  page.choose(event({ index: page.data.item.answer }));
  page.input(typed("Turn left, then left."));
  page.input(typed("Straight, then right."));
  page.reveal();
  assert.match(page.data.check, /右转/);
  page.input(typed("Straight, then left. Is that right?"));
  assert.deepEqual([page.data.check, page.data.recheck], ["", true]);
  page.reveal();
  assert.deepEqual([page.data.check, page.data.recheck], ["", false]);
});

test("15: a wrong break in a script can be joined and split again, on this phone only", async (t) => {
  const state = setup(t);
  const { core } = state;
  const now = new Date().toISOString();
  const script = require("../../miniprogram/pages/scripts/judge").parseScriptDocument({ id: "00000000-0000-4000-8000-000000000001", revision: 1, createdAt: now, updatedAt: now, title: "T", text: "I met J. Lee at N.A.S.A. Lin came too. It cost $4.50 there.", study: require("../../miniprogram/pages/scripts/judge").emptyStudy() });
  state.storage.set("lq.guestScripts.v1", [script]);
  const page = state.page("scripts/index");
  await page.onLoad();
  page.pick(event({ index: 0 }));
  const { length } = page.data.lines;
  page.join();
  assert.equal(page.data.lines.length, length - 1);
  assert.equal(page.data.joinedHere, true);
  assert.deepEqual(state.storage.get("lq.guestScripts.v1")[0], JSON.parse(JSON.stringify(script)));
  page.split();
  assert.equal(page.data.lines.length, length);
  page.change(event({ index: length - 1 }));
  page.answer(typed("It cost $450 there."));
  page.check();
  assert.equal(page.data.feedback, "金额不同：原文是 $4.50，你写的是 $450");
});

test("13: the weekly page leads to results with their days", async (t) => {
  const state = setup(t);
  state.record({ t: "route", event: { type: "answer", id: "final", parts: ["pass", "conflict", "pass"] } });
  state.later(1000);
  state.record({ t: "route", event: { type: "answer", id: "final", parts: ["pass", "pass", "pass"] } });
  const page = state.page("route/index");
  await page.onLoad({ view: "results" });
  assert.equal(page.data.history.length, 1);
  assert.match(page.data.history[0].first.text, /没说清：提出日期/);
  assert.equal(page.data.history[0].last.text, "3 项都说清了");
  assert.equal(page.data.report, null);
});
