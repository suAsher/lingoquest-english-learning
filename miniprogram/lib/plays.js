/**
 * The ways to practise on 今天, each shown as a small piece of itself. Only what fits on the front of
 * a ticket is here. The sentences are those of the lessons and the dialogues (tests compare them).
 */
const core = require("./core");
const { leadPhoto } = require("./cast");

/** How each dialogue begins. */
const TALKS = [
  ["cafe", "把一杯饮料点清楚", "Welcome to Green Cafe. Would you like coffee or tea?"],
  ["directions", "问清楚怎样到达", "We're at the town square. Where would you like to go?"],
  ["appointment", "约个方便的时间", "Let's study English together. Would Monday or Tuesday work for you?"],
  ["shopping", "买到合适的衣服", "Are you looking for a blue shirt or a green one? What size do you need?"],
  ["hotel", "顺利入住酒店", "Welcome to Lake Hotel. Do you have a booking, or would you like a room for tonight?"],
  ["restaurant", "把这顿饭安排好", "Welcome to Park Kitchen. How many people are in your group, and would you like to sit inside or outside?"],
  ["transport", "坐上合适的车", "This is the ticket desk for Oxford. Do you need a new ticket, or have you missed your train?"],
  ["help", "把求助说清楚", "Welcome to the station help desk. Have you lost a bag or a phone?"],
  ["social", "把初次见面聊下去", "Hi, I'm Jamie. Welcome to the neighbourhood picnic! Do you enjoy reading or walking?"],
  ["work", "把工作安排沟通清楚", "Could you prepare the team notes? We need the main points. What would you like to check first?"],
  ["story", "分享一次小经历", "What did you do last Saturday? Did you go to the park or the art museum?"],
  ["weekend", "一起商量周末计划", "Let's make a plan for Saturday. Which sounds better: a picnic or a museum visit?"],
];

/**
 * One sentence for each day of the week. A word and the one it goes with carry the same number;
 * 0 stands alone. `tip` is what one sees after touching it.
 */
const LINES = [
  ["busy", [["你", 1, "subject"], ["今天", 2, "adverbial"], ["忙", 3, "verb"], ["吗", 0, "helper"]], [["Are", 0, "verb"], ["you", 1, "subject"], ["busy", 3, "state"], ["today", 2, "adverbial"]], "？", "?", "“今天”到了英语的最后，“吗”变成了开头的 Are。"],
  ["bought", [["我", 1, "subject"], ["昨天", 2, "adverbial"], ["买了", 3, "verb"], ["一本", 4, "modifier"], ["书", 5, "object"]], [["I", 1, "subject"], ["bought", 3, "verb"], ["a", 4, "modifier"], ["book", 5, "object"], ["yesterday", 2, "adverbial"]], "。", ".", "“昨天”走到了最后，“买了”两个字只用一个 bought。"],
  ["table", [["桌子上", 1, "subject"], ["有", 2, "verb"], ["一本", 3, "modifier"], ["书", 4, "object"]], [["There", 2, "subject"], ["is", 2, "verb"], ["a", 3, "modifier"], ["book", 4, "subject"], ["on the table", 1, "adverbial"]], "。", ".", "“有”要用 There is 两个词，“桌子上”到了最后。"],
  ["taller", [["我", 1, "modifier"], ["弟弟", 2, "subject"], ["比", 3, "helper"], ["我", 4, "object"], ["高", 5, "verb"]], [["My", 1, "modifier"], ["younger brother", 2, "subject"], ["is", 0, "verb"], ["taller", 5, "state"], ["than", 3, "helper"], ["me", 4, "object"]], "。", ".", "中文先说“比我”再说“高”，英语先说 taller。"],
  ["no-sugar", [["我", 1, "subject"], ["想要", 2, "verb"], ["一杯", 3, "modifier"], ["不加糖", 4, "modifier"], ["的", 0, "helper"], ["咖啡", 5, "object"]], [["I", 1, "subject"], ["would like", 2, "verb"], ["a", 3, "modifier"], ["coffee", 5, "object"], ["without sugar", 4, "modifier"]], "。", ".", "“不加糖”在中文里站在咖啡前面，英语放到后面。"],
  ["delayed", [["飞机", 1, "subject"], ["晚点了", 2, "verb"], ["两个小时", 3, "complement"]], [["The", 0, "modifier"], ["flight", 1, "subject"], ["was", 2, "helper"], ["delayed", 2, "verb"], ["by two hours", 3, "adverbial"]], "。", ".", "飞机是“被耽误”的，所以用 was delayed，晚多久用 by。"],
  ["eat-together", [["我们", 1, "subject"], ["一起", 2, "adverbial"], ["去", 3, "verb"], ["吃饭", 4, "verb"], ["吧", 1, "helper"]], [["Let's", 1, "verb"], ["go", 3, "verb"], ["and", 0, "helper"], ["eat", 4, "verb"], ["together", 2, "adverbial"]], "。", ".", "“我们……吧”合起来就是一个 Let's。"],
];

/** What came lately. It says so until it is opened once. */
const LATEST = ["sentence"];
const SEEN = "lq.plays.seen";
const seen = () => {
  const saved = wx.getStorageSync(SEEN);
  return Array.isArray(saved) ? saved : [];
};
const isNew = (id) => LATEST.includes(id) && !seen().includes(id);
function opened(id) {
  if (!isNew(id)) return;
  try {
    wx.setStorageSync(SEEN, [...seen(), id]);
  } catch (error) {
    // It is called new once more.
  }
}

const object = (value) => (value && typeof value === "object" ? value : {});
const dayNumber = (day) => Math.round(new Date(day + "T12:00:00").getTime() / 86400000);

/** The dialogue left in the middle, else one that was never done, another one each day. */
function talkOf(owner, day) {
  const done = object(wx.getStorageSync("lq.talk." + owner));
  const left = object(wx.getStorageSync("lq.talk.open." + owner));
  const met = TALKS.filter(([id]) => done[id]).length;
  const waiting = left.id && core.addDays(left.day, 14) >= day && TALKS.find(([id]) => id === left.id);
  const open = TALKS.filter(([id]) => !done[id]);
  const list = open.length ? open : TALKS;
  const [id, title, line] = waiting || list[dayNumber(day) % list.length];
  return {
    id, title, line, on: Boolean(waiting), total: TALKS.length,
    note: waiting ? `上次说到第 ${left.rounds + 1} 句` : met ? `聊过 ${met} / ${TALKS.length} 个场景` : `${TALKS.length} 个场景`,
  };
}

const lineOf = (day) => {
  const [id, zh, en, zhEnd, enEnd, tip] = LINES[dayNumber(day) % LINES.length];
  const blocks = (list, side) => list.map(([text, mate, tone], i) => ({ id: side + i, text, mate, tone, look: "" }));
  return { id, zh: blocks(zh, "z"), en: blocks(en, "e"), zhEnd, enEnd, tip, touched: false };
};

/** One block is touched: it and those it goes with stay, the others step back. Touched again, all return. */
function touch(line, id) {
  const all = [...line.zh, ...line.en];
  const block = all.find((item) => item.id === id);
  const same = block.look === "on";
  const look = (item) => ({ ...item, look: same ? "" : item === block ? "on" : block.mate && item.mate === block.mate ? "mate" : "dim" });
  return { ...line, zh: line.zh.map(look), en: line.en.map(look), touched: line.touched || !same };
}

/** `here`: the story whose next episode is up. */
function plays(record, owner, day, here = "") {
  const name = owner || "guest";
  const best = object(wx.getStorageSync("lq.rush.best." + name));
  const map = core.mapReport(record);
  const route = core.routeReport(record);
  return {
    talk: talkOf(name, day),
    line: { ...lineOf(day), fresh: isNew("sentence") },
    rush: { seconds: core.RUSH_SECONDS, note: best.right ? `最好答对 ${best.right} 个` : "只出你学过的词" },
    places: map.places.map(({ id, title, heard, left }) => ({ id, title, here: id === here, been: heard > 0, full: left === 0, photo: leadPhoto(id) })),
    visited: map.places.filter(({ heard }) => heard).length,
    route: { stops: core.routeSteps.map((_, i) => (i < route.done ? "on" : i === route.done ? "cur" : "")), done: route.done, total: core.routeSteps.length, now: route.finished ? "七站都到了" : route.current ? route.current.step.title : "第一天" },
  };
}
module.exports = { plays, touch, opened, isNew, TALKS, LINES };
