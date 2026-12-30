import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const event = (dataset) => ({ currentTarget: { dataset } });

function setup(t) {
  for (const file of Object.keys(require.cache))
    if (file.includes("/miniprogram/")) delete require.cache[file];
  const storage = new Map();
  const routes = [];
  const played = [];
  const player = {
    set src(value) { played.push(value); },
    play() {}, stop() {}, offEnded() { this.end = null; }, offError() {},
    onEnded(fn) { this.end = fn; }, onError(fn) { this.fail = fn; },
  };
  globalThis.wx = {
    getStorageSync: (key) => storage.get(key) ?? "",
    setStorageSync(key, value) {
      if (key.startsWith("lq.rejected.")) throw new Error("a page recorded something that cannot be saved");
      storage.set(key, structuredClone(value));
    },
    removeStorageSync: (key) => storage.delete(key),
    createInnerAudioContext: () => player,
    setNavigationBarTitle() {}, pageScrollTo() {},
    navigateTo: ({ url }) => routes.push(url),
    switchTab: ({ url }) => routes.push(url),
  };
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: Date.now() });
  t.after(() => {
    delete globalThis.wx;
    delete globalThis.Page;
  });
  const core = require("../../miniprogram/lib/core");
  const progress = require("../../miniprogram/lib/progress");
  return { core, progress, player, played, routes, storage };
}
function page(name) {
  let definition;
  globalThis.Page = (value) => { definition = value; };
  const file = require.resolve(`../../miniprogram/pages/${name}.js`);
  delete require.cache[file];
  require(file);
  return { ...definition, data: structuredClone(definition.data), setData(patch) { Object.assign(this.data, patch); } };
}

test("a challenge is heard at most twice, scored once, and shown on the map", async (t) => {
  const { player, progress, core, routes } = setup(t);
  const check = page("drills/check");
  await check.onLoad({ id: "school-c5" });
  assert.equal(check.data.error, "");
  assert.equal(check.data.questions.length, 4);
  check.pick(event({ q: 0, o: 0 }));
  assert.equal(check.data.answered, 0, "nothing can be answered before listening");
  const listen = () => {
    check.play();
    for (let i = 0; i < check.data.total; i++) {
      player.end();
      t.mock.timers.tick(250);
    }
  };
  listen();
  assert.equal(check.data.plays, 1);
  check.play();
  check.play(); // Stopping half-way does not use up a listen.
  assert.equal(check.data.plays, 1);
  listen();
  check.play();
  assert.equal(check.data.playing, -1, "a third listen is refused");
  // One question at a time: the next one can tell the answer to this one.
  check.data.questions.forEach((question, q) => {
    check.pick(event({ q: q + 1, o: 0 }));
    assert.equal(check.data.answered, q, "a later question is not open yet");
    check.pick(event({ q, o: q ? question.answer : (question.answer + 1) % 3 }));
    check.nextQuestion();
    if (q === 1) check.pick(event({ q: 0, o: check.data.questions[0].answer }));
  });
  check.submit();
  assert.equal(check.data.correct, 3);
  const { progress: saved } = await progress.load();
  assert.deepEqual(
    saved.listen.checks["school-c5"].map(({ plays, correct, total }) => ({ plays, correct, total })),
    [{ plays: 2, correct: 3, total: 4 }],
  );
  const map = page("map/index");
  map.onLoad({ place: "school" });
  await map.onShow();
  const boss = map.data.levels.find((item) => item.check);
  assert.deepEqual(boss.first, { correct: 3, total: 4 });
  assert.equal(map.data.levels.indexOf(boss), 5, "it stands right after episode five");
  assert.equal(map.data.levels.length, core.listenCatalog.find((s) => s.id === "school").episodes.length + 2);
  map.check(event({ id: boss.id }));
  assert.equal(routes.at(-1), "/pages/drills/check?id=school-c5");
  check.onUnload();
});

test("every dialogue can be finished along every branch by building the sentences", async (t) => {
  const { core, progress, storage } = setup(t);
  const talk = page("drills/talk");
  talk.onLoad();
  assert.equal(talk.data.scenes.length, 12);
  for (const { id } of talk.data.scenes)
    for (let visit = 0; visit < 3; visit++) {
      talk.enter(id);
      for (let guard = 0; guard < 10 && !talk.data.over; guard++) {
        const { choices } = talk.data.turn;
        talk.choose(event({ id: choices[visit % choices.length].id }));
        for (const { id: token } of talk.data.board.answer) talk.toggleToken(event({ id: token }));
        talk.say();
        assert.equal(talk.data.right, true, `${id}: ${talk.line}`);
        talk.next();
      }
      assert.equal(talk.data.over, true, id);
      assert.equal(talk.data.alone, talk.data.rounds);
    }
  const { progress: saved } = await progress.load();
  assert.deepEqual(saved.starter, { entries: {}, days: [progress.today()] });
  assert.deepEqual([saved.conversation.practiceDays, saved.conversation.history], [[], []], "the dialogue itself is not stored");
  // What counts is the stored copy, read back through the same checks as on the next start.
  assert.equal(core.growthReport(core.parseProgress(storage.get("lq.guest")), progress.today(), "week").days, 1);
});

test("a wrong order can be corrected, and looking at the sentence is not counted as built alone", (t) => {
  setup(t);
  const talk = page("drills/talk");
  talk.onLoad({ id: "cafe" });
  talk.choose(event({ id: talk.data.turn.choices[0].id }));
  const order = talk.data.board.answer.map(({ id }) => id);
  for (const id of [...order].reverse()) talk.toggleToken(event({ id }));
  talk.say();
  assert.equal(talk.data.wrong, true);
  assert.equal(talk.data.right, false);
  talk.show();
  assert.equal(talk.data.right, true);
  assert.deepEqual([talk.data.rounds, talk.data.alone], [1, 0]);
});

test("the end of a dialogue names each sentence, and those not built alone wait to be tried again", (t) => {
  const { storage } = setup(t);
  const talk = page("drills/talk");
  const build = (order) => order.forEach(({ id }) => talk.toggleToken(event({ id })));
  talk.onLoad({ id: "cafe" });
  for (let round = 0; !talk.data.over; round++) {
    talk.choose(event({ id: talk.data.turn.choices[0].id }));
    const { answer } = talk.data.board;
    if (round === 0) talk.show();
    else {
      if (round === 1) {
        build([...answer].reverse());
        talk.say();
        assert.match(talk.data.message, /语序还差一点/);
        build([...answer].reverse());
      }
      build(answer);
      talk.say();
    }
    talk.next();
  }
  const { results, rounds } = talk.data;
  assert.deepEqual([results.shown, results.fixed, results.alone, results.open], [1, 1, rounds - 2, 2]);
  assert.deepEqual(results.lines.slice(0, 3).map(({ how }) => how), ["shown", "fixed", "alone"]);
  // Leaving and coming back keeps them.
  const later = page("drills/talk");
  later.onLoad();
  assert.equal(later.data.waiting, 2);
  later.practise();
  for (const left of [2, 1]) {
    assert.equal(later.data.drill.left, left);
    for (const { id } of later.data.board.answer) later.toggleToken(event({ id }));
    later.say();
    later.next();
  }
  assert.equal(later.data.over, true);
  assert.equal(later.data.results.alone, 2);
  assert.equal(later.data.waiting, 0);
  assert.deepEqual(storage.get("lq.talk.guest").again, []);
  assert.equal(storage.get("lq.talk.guest").cafe.rounds, rounds, "the result of the dialogue stays");
  later.back();
  assert.equal(later.data.waiting, 0);
});

test("from the second visit something does not go to plan, and the facts stay right", (t) => {
  setup(t);
  const talk = page("drills/talk");
  const seen = [];
  const visit = (first) => {
    talk.enter("cafe");
    const replies = [first, ...Array(9).fill(0)];
    for (let turn = 0; !talk.data.over; turn++) {
      if (talk.data.twist) seen.push([talk.data.twist, talk.data.turn.partner]);
      if (!talk.data.choice) talk.choose(event({ id: talk.data.turn.choices[talk.data.twist ? 0 : replies.shift() ?? 0].id }));
      for (const { id } of talk.data.board.answer) talk.toggleToken(event({ id }));
      talk.say();
      assert.equal(talk.data.right, true, talk.line);
      talk.next();
    }
    return talk.data.log.map(({ text }) => text);
  };
  talk.onLoad();
  visit(1);
  assert.deepEqual(seen, [], "the first visit goes to plan");
  visit(1);
  visit(1);
  const last = visit(1);
  assert.deepEqual(seen.map(([label]) => label), ["对方没听清", "对方听错了", "情况变了"]);
  assert.match(seen[1][1], /, right\?$/);
  // No table is free, so it becomes "to go", and the order is read back that way.
  assert.match(seen[2][1], /tables are full/);
  assert.match(last.at(-2), /to go\. Is that right\?$/);
});

test("replies can be typed: facts are checked and the rest is the learner's call", (t) => {
  const { storage } = setup(t);
  const talk = page("drills/talk");
  const type = (value) => {
    talk.input({ detail: { value } });
    talk.send();
  };
  talk.onLoad({ id: "cafe" });
  talk.switchTyping();
  talk.choose(event({ id: "second-drink" }));
  type("   ");
  assert.equal(talk.data.wrong, false, "nothing is judged before something is written");
  type("I want coffee");
  assert.match(talk.data.message, /想说的应该是 tea/);
  assert.deepEqual([talk.data.wrong, talk.data.right], [true, false]);
  type("Tea for me, thanks!");
  assert.deepEqual([talk.data.doubt, talk.data.right], [true, false]);
  talk.understood();
  assert.equal(talk.data.right, true);
  assert.equal(talk.data.log.at(-1).text, "Tea for me, thanks!", "the dialogue shows the learner's words");
  talk.next();
  talk.choose(event({ id: "small" }));
  type("i would like a small one please");
  assert.equal(talk.data.right, true);
  talk.next();
  while (!talk.data.over) {
    talk.choose(event({ id: talk.data.turn.choices[0].id }));
    type(talk.line);
    talk.next();
  }
  const { results } = talk.data;
  // Wrong at first, so it counts as corrected whatever the last verdict was.
  assert.deepEqual([results.fixed, results.judged, results.shown], [1, 0, 0]);
  assert.equal(results.alone, results.lines.length - 1);
  // The choice stays for the next visit, and tiles are one tap away.
  const later = page("drills/talk");
  later.onLoad({ id: "cafe" });
  assert.equal(later.data.typing, true);
  later.switchTyping();
  assert.equal(storage.get("lq.talk.type"), false);
});

test("the ninety-second round counts due words as reviews and nothing else", async (t) => {
  const { core, progress, storage, routes } = setup(t);
  const day = progress.today();
  const few = page("drills/rush");
  await few.onLoad();
  assert.equal(few.data.need, 8);
  few.learn();
  assert.equal(routes.at(-1), "/pages/vocab/index");
  few.onUnload();

  let vocab = core.createVocabState();
  const before = core.addDays(day, -1);
  for (let rank = 101; rank <= 110; rank++) vocab = core.answer(core.introduce(vocab, rank, before), rank, true, before);
  vocab = { ...vocab, cards: { ...vocab.cards, 110: { ...vocab.cards[110], d: core.addDays(day, 5) } } };
  storage.set("lq.guest", core.serializeProgress({ ...core.createInitialProgress(), vocab }));
  storage.set("lq.rush.quiet", true);
  const rush = page("drills/rush");
  await rush.onLoad();
  assert.equal(rush.data.due, 9);
  rush.start();
  const first = rush.data.task.rank;
  rush.pick(event({ rank: rush.data.task.options.find((o) => o.rank !== first).rank }));
  rush.pick(event({ rank: first })); // A second tap changes nothing.
  assert.deepEqual(rush.data.score.wrong, [first]);
  t.mock.timers.tick(1100);
  for (let i = 0; i < 9; i++) {
    assert.notEqual(rush.data.task.kind, "sound");
    rush.pick(event({ rank: rush.data.task.rank }));
    t.mock.timers.tick(350);
  }
  assert.equal(rush.data.state, "over");
  assert.equal(rush.data.score.right, 9);
  assert.equal(rush.data.score.best, 9);
  assert.equal(rush.data.missed[0].rank, first);
  assert.equal(rush.data.missed[0].next, "明天复习");
  assert.deepEqual([rush.data.answered, rush.data.result.reviewed, rush.data.due], [10, 9, 0]);
  assert.deepEqual(rush.data.result.best, { right: 9, run: 9 });
  // The missed word once more: practice only, and no record to beat.
  rush.again();
  assert.deepEqual([rush.data.total, rush.data.extra, rush.data.task.rank], [1, true, first]);
  rush.pick(event({ rank: first }));
  t.mock.timers.tick(350);
  assert.equal(rush.data.state, "over");
  assert.deepEqual([rush.data.result.reviewed, rush.data.result.best.right], [0, 9]);
  const { progress: saved } = await progress.load();
  assert.deepEqual(saved.vocab.log[day], { n: 0, r: 9, c: 8 });
  assert.equal(saved.vocab.cards[110].d, core.addDays(day, 5), "a word not due keeps its date");

  rush.start();
  t.mock.timers.tick(90_000);
  assert.equal(rush.data.state, "over", "time ends the round");
  rush.onUnload();
});
