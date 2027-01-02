// The tickets of 换个玩法: each shows a small, true piece of its own page.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

function setup(t) {
  const storage = new Map();
  globalThis.wx = {
    getStorageSync: (key) => structuredClone(storage.get(key) ?? ""), setStorageSync: (key, value) => storage.set(key, structuredClone(value)), removeStorageSync: (key) => storage.delete(key),
    pageScrollTo() {}, createInnerAudioContext: () => ({ play() {}, stop() {}, offEnded() {}, offError() {}, onEnded() {}, onError() {} }),
  };
  for (const file of Object.keys(require.cache)) if (file.includes("/miniprogram/")) delete require.cache[file];
  t.after(() => { require("../../miniprogram/lib/progress").reset(); delete globalThis.wx; delete globalThis.Page; });
  const page = (name) => {
    let definition;
    globalThis.Page = (value) => { definition = value; };
    require(`../../miniprogram/pages/${name}.js`);
    return { ...definition, data: structuredClone(definition.data), setData(patch) { Object.assign(this.data, patch); } };
  };
  return { storage, page };
}

test("the tickets on 今天 show what their pages really hold", (t) => {
  const state = setup(t);
  const { plays, touch: press, opened, isNew, TALKS, LINES } = require("../../miniprogram/lib/plays");
  const talk = state.page("drills/talk");
  talk.onLoad({});
  assert.deepEqual(TALKS, talk.data.scenes.map(({ id, title, line }) => [id, title, line]));
  const lessons = require("../../miniprogram/pages/sentence/lessons");
  assert.equal(LINES.length, 7);
  for (const [id, zh, en, zhEnd, enEnd] of LINES) {
    const lesson = lessons.openLesson(id);
    assert.equal(zh.map(([text]) => text).join("") + zhEnd, lesson.originalText, id);
    assert.equal(en.map(([text]) => text).join(" ") + enEnd, lesson.translation, id);
    // Two blocks that light up together belong together in the lesson as well.
    const real = lessons.blocksOf(lesson);
    for (const [text, mate] of zh.filter(([, number]) => number)) {
      const mine = real.zh.filter((block) => text.includes(block.text));
      const allowed = new Set(mine.flatMap((block) => { const { ids, kin } = lessons.detailOf(lesson, block.id); return [...ids, ...kin]; }));
      for (const [word] of en.filter(([, number]) => number === mate)) assert.ok(real.en.some((block) => block.text === word && allowed.has(block.id)), `${id}: ${text} ${word}`);
    }
  }
  const core = require("../../miniprogram/lib/core");
  const record = core.createInitialProgress();
  const today = plays(record, "", "2027-01-02");
  assert.deepEqual([today.places.length, today.route.stops.length, today.route.now, today.talk.on], [10, 7, "第一天", false]);
  assert.notEqual(plays(record, "", "2027-01-03").talk.id, today.talk.id);
  state.storage.set("lq.talk.open.guest", { id: "hotel", rounds: 2, day: "2027-01-01" });
  assert.deepEqual([plays(record, "", "2027-01-02").talk.id, plays(record, "", "2027-01-02").talk.note], ["hotel", "上次说到第 3 句"]);
  const line = press(today.line, "z0");
  const lit = [...line.zh, ...line.en].filter(({ look }) => look !== "dim");
  assert.ok(lit.length >= 2 && line.touched);
  assert.ok([...press(line, "z0").zh, ...press(line, "z0").en].every(({ look }) => look === ""));
  assert.equal(isNew("sentence"), true);
  opened("sentence");
  assert.deepEqual([isNew("sentence"), isNew("map")], [false, false]);
});

test("the sentence ticket shows no colour it does not explain, and keeps the last word and its full stop together", () => {
  const read = (file) => readFileSync(new URL(`../../miniprogram/pages/today/${file}`, import.meta.url), "utf8");
  // Colours stand for parts of the sentence, and only where the part is written on the block.
  assert.doesNotMatch(read("plays.wxml") + read("plays.wxss"), /tone-/);
  for (const side of ["zh", "en"]) assert.match(read("plays.wxml"), new RegExp(`class="bit">.*<text wx:if="{{index === games\\.line\\.${side}\\.length - 1}}" class="end">{{games\\.line\\.${side}End}}</text></view>`));
});

test("the warm-up opens its line above the choices, and the mark stands by the line that was heard", () => {
  const page = readFileSync(new URL("../../miniprogram/pages/starter/index.wxml", import.meta.url), "utf8");
  const at = (text) => { const found = page.indexOf(text); assert.ok(found >= 0, text); return found; };
  assert.ok(at('id="ask"') < at('id="line"') && at('id="line"') < at('wx:for="{{item.options}}"'));
  assert.match(page, /class="told heard">\s*<view class="stamp">.*<\/view><\/view>\s*<view class="info"><view class="en phrase">{{item\.phrase}}<\/view>/);
});
