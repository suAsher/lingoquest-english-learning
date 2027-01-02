// From the report on the published 0.52.0: one plan for one result, and words that lead back to their sentence.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const event = (dataset = {}) => ({ currentTarget: { dataset } });
const typed = (value) => ({ detail: { value } });
const DAY = "2026-12-31";
const NEXT = "2027-01-01";

function setup(t) {
  const storage = new Map();
  const state = { urls: [], storage, toasts: [], sounds: [] };
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2026, 11, 31, 12).getTime() });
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
const heard = (id = "work-1") => ({ t: "listen", event: { type: "blind", id, day: DAY, plays: 1, answered: 2, correct: 2 } });

test("P1-01: leaving and coming back plans the same review as changing the sentence in place", async (t) => {
  const plans = [];
  // Another wording shows the reference at once; one that differs is only told so.
  for (const [way, first] of [["leave", "Can you please help with it now?"], ["revise", "Can you please help with it now?"], ["leave", ""], ["revise", ""]]) {
    const state = setup(t);
    state.record(heard());
    const open = async () => { const page = state.page("drills/index"); await page.onLoad({ id: "work-1", kind: "pattern", index: "1", practice: "1" }); return page; };
    let page = await open();
    const { reference } = page.data.card;
    page.input(typed(first ? `Well, ${reference}` : reference.replace(/\.$/, ", thank you.")));
    page.submit();
    assert.equal(page.data.judge, true, "another wording is for the learner to judge");
    state.later(60_000);
    if (way === "leave") { page.onUnload(); page = await open(); } else page.revise();
    page.input(typed(reference));
    page.submit();
    assert.equal(page.data.result.ok, true);
    assert.equal(page.data.back, true);
    page.next(event());
    const saved = await state.saved();
    plans.push(saved.listen.episodes["work-1"].reviews.map(({ kind, index, due }) => [kind, index, due]));
    assert.match(page.data.log[0].text, /明天再独立写一次/);
    page.onUnload();
    t.mock.timers.reset();
  }
  assert.deepEqual(plans, Array(4).fill([["pattern", 1, NEXT]]));
});

test("P1-01: a sentence managed alone is not planned again", async (t) => {
  const state = setup(t);
  state.record(heard());
  const page = state.page("drills/index");
  await page.onLoad({ id: "work-1", kind: "pattern", index: "1", practice: "1" });
  page.input(typed(page.data.card.reference));
  page.submit();
  page.next(event());
  assert.equal((await state.saved()).listen.episodes["work-1"].reviews, undefined);
});

test("P1-01: the three minutes follow the same rule after a hint", async (t) => {
  const state = setup(t);
  const page = state.page("drills/short");
  await page.onLoad();
  if (page.data.choice) { page.pick(event({ id: page.data.choice.answer })); page.write(); }
  page.input(typed("I'm a little hungry."));
  page.submit();
  assert.equal(page.data.fix, true);
  page.revise();
  state.later(1000);
  page.input(typed(page.card.reference));
  page.submit();
  page.finish(event());
  assert.deepEqual([page.data.wrote, page.data.later], [true, "明天"]);
  const { listen } = await state.saved();
  assert.deepEqual(listen.episodes[page.set.id].reviews.map(({ due }) => due), [NEXT]);
});

test("P1-03: the first comparison of a workplace task stays, also one from an earlier version", async (t) => {
  const { core } = setup(t);
  const at = (hour) => new Date(2026, 11, 30, hour).toISOString();
  const old = { items: { "first-day": { first: { at: at(9), rules: 1 }, self: false, tries: 1 } } };
  let route = core.applyRoute(old, { type: "answer", id: "first-day" }, at(10));
  route = core.applyRoute(route, { type: "self", id: "first-day", ok: true }, at(11));
  const [row] = core.routeResults({ ...core.createInitialProgress(), route });
  assert.equal(row.first.text, "自己对照：还要改");
  assert.equal(row.last.text, "自己对照：说到了");
  const report = core.routeReport({ ...core.createInitialProgress(), route });
  assert.match(report.steps[0].text, /第一次自己对照：还要改，最近一次自己对照：说到了/);
});

test("P2-01: word answers are counted by where they were given", async (t) => {
  const state = setup(t);
  const { core } = state;
  for (const rank of [1, 2, 3, 4, 5, 6, 7]) state.record({ t: "intro", rank, day: "2026-12-30" });
  // One answer on the website, as far as this phone can tell.
  state.record({ t: "answer", rank: 1, correct: true, day: DAY });
  const vocab = state.page("vocab/index");
  await vocab.onShow();
  while (vocab.data.current && vocab.data.current.type !== "intro") {
    state.later(1000);
    vocab.setData({ heard: true });
    vocab.pick(event({ rank: vocab.data.current.rank }));
    if (vocab.data.current.board) break;
    state.later(1000);
    vocab.next(event());
    if (core.dueRanks(vocab.vocab, DAY).length <= 3) break;
  }
  const { sources, unknown } = vocab.summary();
  assert.equal(unknown, 1);
  assert.match(sources, /^词汇页 \d+ 次，没有记下来源 1 次$/);
  assert.doesNotMatch(sources, /快闯|3 分钟/);
  const day = require("../../miniprogram/lib/day");
  day.noteSource("", DAY, "rush");
  assert.match(vocab.summary().sources, /单词快闯 1 次$/);
  vocab.onUnload();
});

test("3-1: only what is due today counts as waiting", async (t) => {
  const state = setup(t);
  state.record(heard(),
    { t: "listen", event: { type: "review", id: "work-1", kind: "pattern", index: 1, label: "我有点冷", due: DAY, day: DAY } },
    { t: "listen", event: { type: "review", id: "work-1", kind: "pattern", index: 2, label: "看情景说", due: NEXT, day: DAY } },
    { t: "listen", event: { type: "review", id: "work-1", kind: "word", index: 300, label: "write down", line: 2, due: NEXT, day: DAY } });
  const [passage] = state.core.readerPassages;
  const choices = passage.questions.map((q) => q.answer);
  state.record({ t: "reader", event: { type: "questions", id: passage.id, answered: choices.length, correct: choices.length, choices } }, { t: "reader", event: { type: "quiet", id: passage.id } });
  const groups = state.core.dueGroups(state.core.studyToday(await state.saved(), DAY, 10), DAY);
  assert.deepEqual(groups.map(({ id, items }) => [id, items.length]), [["today", 1], ["tomorrow", 2], ["optional", 1]]);
  // By kind, with the same numbers as the line that ends the day.
  assert.deepEqual(groups[1].parts.map(({ name, count, unit }) => `${name} ${count} ${unit}`), ["句型复习 1 道", "收藏的词句 1 条"]);
  assert.equal(state.core.tomorrowNote(await state.saved(), DAY), "明天先复习 2 道题、1 个收藏的原句。");
});

test("3-2 and 3-3: a word kept in a text brings its sentence back, a review and a sentence of one's own", async (t) => {
  const state = setup(t);
  const { core } = state;
  const reader = state.page("reader/index");
  await reader.onLoad({ id: "asking-the-way" });
  reader.go(event({ step: "read" }));
  const line = reader.data.sentences.findIndex(({ en }) => /\bblocks\b/.test(en));
  const word = reader.data.sentences[line].words.find(({ text }) => text === "blocks");
  await reader.lookup(event({ line, token: word.text, at: word.at }));
  assert.equal(reader.data.selection.token.includes("block"), true);
  assert.ok(reader.data.selection.definition);
  reader.starWord();
  assert.equal(reader.data.selection.starred, true);
  const { vocab, reader: read } = await state.saved();
  const [[key, from]] = Object.entries(vocab.bookFrom);
  assert.equal(from.at, `asking-the-way:${line}`);
  assert.ok(read.passages["asking-the-way"].lookups > 0);
  const rank = Number(key.split("|")[0]);
  const term = key.split("|")[1];
  // It comes back tomorrow: a phrase with its sentence, a plain word with the word cards.
  assert.equal(term ? from.due : vocab.bookDue[rank], NEXT);

  const book = state.page("vocab/index");
  await book.onShow();
  book.openBook();
  book.openSaved(event({ rank, key: book.data.bookRows[0].key }));
  const url = new URL("https://x" + state.urls.at(-1));
  assert.equal(url.pathname, "/pages/saved/index");
  const saved = state.page("saved/index");
  await saved.onLoad(Object.fromEntries([...url.searchParams].map(([k, v]) => [k, encodeURIComponent(v)])));
  assert.equal(saved.data.error, "");
  assert.match(saved.data.sentence.place, /问路/);
  assert.ok(saved.data.sentence.audio);
  assert.ok(saved.data.sentence.parts.some(({ hit }) => hit));
  saved.recall();
  assert.equal(saved.data.mode, "recall");
  saved.reveal();
  saved.judge(event({ ok: "1" }));
  assert.equal(saved.data.due, "明天复习", "an early review does not move the day");
  saved.input(typed("I like it."));
  saved.check();
  assert.equal(saved.data.result.ok, false);
  saved.input(typed("Walk two blocks and you will see my school."));
  saved.check();
  assert.equal(saved.data.result.ok, true);
  assert.equal(saved.data.keep, "offer");
  saved.place();
  assert.equal(state.urls.at(-1), `/pages/reader/index?id=asking-the-way&line=${line}`);

  // Taken out by accident, it comes back with its sentence and its day.
  state.later(1000);
  book.openBook();
  book.toggleBook(event({ rank, key: book.data.bookRows[0].key }));
  assert.equal((await state.saved()).vocab.bookFrom, undefined);
  book.undoRemove();
  assert.deepEqual((await state.saved()).vocab.bookFrom, vocab.bookFrom);
  book.onUnload();
  assert.equal(core.savedCount((await state.saved()).vocab), 1);
});

test("3-2: a phrase from a text is due the next day, on Today and in 我的", async (t) => {
  const state = setup(t);
  const { core } = state;
  state.record({ t: "book", rank: 500, value: true, as: { term: "turn left", zh: "向左转" }, day: DAY, at: "asking-the-way:3" });
  state.later(24 * 3_600_000);
  const today = core.studyToday(await state.saved(), NEXT, 10);
  assert.deepEqual(today.phrases.map(({ term, due }) => [term, due]), [["turn left", NEXT]]);
  assert.equal(core.dueGroups(today, NEXT)[0].items[0].name, "turn left");
  state.record({ t: "saved", key: "500|turn left", ok: false, day: NEXT });
  assert.equal((await state.saved()).vocab.bookFrom["500|turn left"].due, "2027-01-02");
  state.record({ t: "saved", key: "500|turn left", ok: true, day: "2027-01-02" });
  assert.deepEqual((await state.saved()).vocab.bookFrom["500|turn left"], { at: "asking-the-way:3" });
});

test("3-2: a word saved in an episode before its place was kept still finds the sentence", async (t) => {
  const state = setup(t);
  state.record(heard("work-5"));
  const story = await require("../../miniprogram/lib/content").loadStory("work");
  const episode = story.episodes.find(({ n }) => n === 5);
  const find = await require("../../miniprogram/lib/content").wordFinder();
  const [line, at, meaning] = episode.lines.flatMap(({ en }, i) => [...state.core.lineMeanings("work-5", en, episode.glossary)].map(([at, item]) => [i, at, item])).find(([, , item]) => /\s/.test(item.term) && item.base !== null);
  const { word } = state.core.savable(episode.lines[line].en, state.core.lineMeanings("work-5", episode.lines[line].en, episode.glossary), at, find);
  state.record({ t: "book", rank: word.rank, value: true, as: { term: meaning.term, zh: meaning.zh } });
  const page = state.page("saved/index");
  await page.onLoad({ rank: String(word.rank), term: encodeURIComponent(meaning.term) });
  assert.match(page.data.sentence.place, /^听过的剧集/);
  assert.ok(page.data.sentence.parts.some(({ hit }) => hit));
});

test("3-5: ending the day says the same thing wherever it is done", async (t) => {
  const state = setup(t);
  state.record(heard(), { t: "listen", event: { type: "done", id: "work-1", day: DAY } });
  const episode = state.page("episode/index");
  episode.rest();
  assert.equal(state.urls.at(-1), "/pages/today/index");
  const today = state.page("today/index");
  await today.refresh();
  assert.deepEqual([today.data.rested, today.data.complete, today.data.front], [true, false, null]);
  assert.match(today.data.result.map(({ text }) => text).join(), /听完 1 集/);
  assert.match(today.data.tomorrow, /^明天/);
  await today.goOn();
  assert.equal(today.data.rested, false);
  assert.ok(today.data.front, "one tap brings the next task back");
});

test("4: the week tells what can be said, understood and read, from answers given alone", async (t) => {
  const state = setup(t);
  const { core } = state;
  const [passage] = core.readerPassages;
  const answer = (id, slot, ok, more = {}) => ({ t: "evidence", event: { type: "answer", id, slot, ok, ...more } });
  state.record(heard(), answer("work-1", "p1", true), answer("work-1", "p4", true, { aids: ["answer"] }), answer("work-1", "p0", true), answer("work-1", "b0", true),
    ...passage.questions.map((_, i) => answer(passage.id, `q${i}`, true)));
  const { learned } = core.weekReport(await state.saved(), DAY, "this", 10);
  assert.deepEqual(learned.rows.map(({ kind, key }) => [kind, key]), [["say", "work-1:p1"], ["hear", "work-1:b0"], ["read", passage.id]]);
  assert.match(learned.rows[2].text, new RegExp(`独立读懂《${passage.titleZh}》，一篇 \\d+ 词的短文`));
  const story = await require("../../miniprogram/lib/content").loadStory("work");
  assert.deepEqual(core.itemLine(learned.rows[0].item, story.episodes[0]), story.episodes[0].patterns[0].examples[1]);
});
