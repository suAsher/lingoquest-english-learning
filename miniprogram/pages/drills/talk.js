const core = require("../../lib/core");
const audio = require("../../lib/audio");
const progress = require("../../lib/progress");
const { report } = require("../../lib/report");
const haptic = require("../../lib/haptic");
const { sentenceBoard } = require("../vocab/board");
const room = require("../../lib/room");
const level = require("../../lib/level");
const { talkScenes, talkVariants, talkStart, talkTurn, talkCheck, talkTwist, twistOf, talkTyped, talkAudio, wordingsOf, ruleOf } = require("./talk-content");

const KEY = "lq.talk.";
const TYPE = "lq.talk.type";
const MISHEARD = "对方没听清";
const HOW = { alone: "独立拼对", typed: "自己写对", judged: "自己判断说清楚了", fixed: "修改后说对", shown: "看了示范" };
/**
 * How a dialogue went and what came of it. Only what was changed or shown is practised again, so a
 * sentence the learner judged fine is never counted as practised.
 */
function outcome({ alone, rounds, judged, redo }, left) {
  const parts = [`独立完成 ${alone}/${rounds} 句`];
  // Older results kept no more than the two numbers.
  if (redo === undefined) return parts.concat(left ? `还有 ${left} 句要重练` : alone < rounds ? "没有要重练的句子了" : []).join("，");
  if (judged) parts.push(`自己判断通过 ${judged} 句`);
  if (redo > left) parts.push(`重练通过 ${redo - left} 句`);
  if (left) parts.push(`还有 ${left} 句要重练`);
  return parts.join("，");
}
/** Said alone or judged fine by the learner: done. Changed or shown first: once more another day. */
const AGAIN = ["fixed", "shown"];
const ICON = { alone: "own", typed: "own", fixed: "redo", shown: "help" };

/** What one glyph says of each scene, like a face in a list of conversations. */
const FACES = { cafe: "咖", directions: "路", appointment: "约", shopping: "衣", hotel: "宿", restaurant: "餐", transport: "车", help: "帮", social: "聊", work: "工", story: "事", weekend: "末" };
const opening = (id) => {
  const { nodeId, slots } = talkStart(id, talkVariants[0]);
  return talkTurn(id, talkVariants[0], nodeId, slots).partner;
};

/**
 * The learner's own order of the tiles, written out. Two sentences stay two, whichever comes
 * first. The recording may say it another way.
 */
function written(built, line) {
  const sentences = line.split(/(?<=[.!?])\s+(?=[A-Z])/);
  const part = sentences.flatMap((text, at) => core.sentenceTokens(text).map(() => at));
  const starts = new Set(sentences.map((_, at) => part.indexOf(at)));
  const groups = [];
  for (const token of built) {
    const at = part[token.id] || 0;
    if (!groups.length || groups[groups.length - 1].at !== at) groups.push({ at, words: [] });
    groups[groups.length - 1].words.push(token);
  }
  return groups.map(({ at, words }) => words.map(({ text, id }, i) => {
    const name = /^I\b/.test(text) || (!starts.has(id) && /^[A-Z]/.test(text));
    return i === 0 ? text[0].toUpperCase() + text.slice(1) : starts.has(id) && !name ? text[0].toLowerCase() + text.slice(1) : text;
  }).join(" ") + (/[.?!]$/.exec(sentences[at]) || ["."])[0]).join(" ");
}

/**
 * The learner's turn in a written dialogue: choose what to say, build the sentence, and hear the
 * answer to exactly that. Results stay on this phone; only the practice day joins the record.
 */
/** Kept before the words were kept with it: the one wording that the reply was not to repeat. */
function unheardOf({ line, label }, rule) {
  if (!rule || !/换个说法）$/.test(label || "")) return null;
  const [left, ...more] = wordingsOf(line).filter((text) => !rule.accepted.includes(text));
  return left && !more.length ? { text: left, line: left } : null;
}

Page({
  data: { scenes: [], scene: null, turn: null, choice: null, board: null, right: false, wrong: false, shown: false, rounds: 0, alone: 0, log: [], over: false, results: null, waiting: 0, drill: null, typing: false, twist: "", text: "", doubt: false, keys: 0 },
  onLoad({ id, fresh, drill } = {}) {
    room.watch(this);
    this.store = progress.open();
    this.setData({ typing: wx.getStorageSync(TYPE) === true });
    this.list();
    const open = this.waitingDialogue();
    if (drill) this.practise();
    else if (id && open && open.id === id && !fresh) this.goOn();
    else if (id) this.enter(id);
  },
  onShow() {
    // Something was done on the page that this list opened.
    if (level.returned(this) && !this.data.scene) this.list();
  },
  /** From the list: a page of its own, so the way back leads to the list. */
  visit(event) {
    const { id, how } = event.currentTarget.dataset;
    const saved = this.waitingDialogue();
    const [query, inPlace] = how === "drill" ? ["drill=1", () => this.practise()]
      : how === "on" ? ["id=" + saved.id, () => this.goOn()]
      : how === "over" ? [`id=${saved.id}&fresh=1`, () => this.startOver()]
      : [`id=${id}&fresh=1`, () => this.enter(id)];
    level.down(this, "/pages/drills/talk?" + query, inPlace);
  },
  onUnload() {
    this.keep();
    this.unloaded = true;
    audio.stop();
  },
  onHide() {
    this.keep();
    audio.stop();
  },
  /** Where an unfinished dialogue stands: at the start of the turn on the screen. */
  keep() {
    const { scene, over, drill } = this.data;
    const key = KEY + "open." + (this.store.id || "guest");
    if (drill && !over) return this.keepDrill();
    if (!scene || !scene.id || drill || !this.point) return;
    try {
      if (!over) return this.point.rounds ? wx.setStorageSync(key, { ...this.point, id: scene.id, day: progress.today() }) : undefined;
      const saved = wx.getStorageSync(key);
      if (saved && saved.id === scene.id) wx.removeStorageSync(key);
    } catch (error) {
      // The dialogue starts again next time.
    }
  },
  /** Sentences done so far in this round count, and the one being written stays. */
  keepDrill() {
    const done = this.said.filter((item) => !AGAIN.includes(item.how)).map((item) => item.line);
    const { text, right, typing } = this.data;
    const again = this.again().filter((item) => !done.includes(item.line));
    this.save({ again, draft: typing && !right && text.trim() ? { line: this.line, text: text.slice(0, 200), missed: this.missed, compared: this.compared } : null });
  },
  /** What was being written for this sentence when the round was left. */
  draft(line) {
    const { draft } = this.done();
    return this.data.typing && draft && draft.line === line ? draft : null;
  },
  /** Called at each new turn, before anything is chosen. */
  mark() {
    const { rounds, alone, log, twist } = this.data;
    this.point = { variant: this.variant, kind: this.kind, fallback: this.fallback, after: this.after, node: this.node, slots: this.slots, said: [...this.said], about: this.about, source: this.source, rounds, alone, log, twist };
  },
  waitingDialogue() {
    const saved = wx.getStorageSync(KEY + "open." + (this.store.id || "guest"));
    const scene = saved && talkScenes.find((item) => item.id === saved.id);
    return scene && core.addDays(saved.day, 14) >= progress.today() ? { ...saved, scene } : null;
  },
  goOn() {
    const saved = this.waitingDialogue();
    if (!saved) return this.list();
    for (const name of ["variant", "kind", "fallback", "after", "node", "slots", "source"]) this[name] = saved[name];
    this.said = saved.said;
    this.about = saved.about || saved.source.intent;
    this.setData({ open: null, scene: saved.scene, rounds: saved.rounds, alone: saved.alone, log: saved.log, twist: saved.twist, over: false, results: null, drill: null, choice: null, board: null, right: false, wrong: false, shown: false, message: "",
      turn: { partner: saved.source.partner, intent: saved.source.intent, choices: saved.source.choices.map(({ id, labelZh }) => ({ id, label: labelZh })) } });
    this.mark();
    this.follow();
    this.hear();
  },
  done() {
    const saved = wx.getStorageSync(KEY + (this.store.id || "guest"));
    return saved && typeof saved === "object" ? saved : {};
  },
  save(change) {
    try {
      wx.setStorageSync(KEY + (this.store.id || "guest"), { ...this.done(), ...change });
    } catch (error) {
      // The dialogue is finished either way; only the notes on this page are missing.
    }
  },
  /** Sentences not built alone, kept on this phone until they are. */
  again() {
    const { again } = this.done();
    return Array.isArray(again) ? again : [];
  },
  list() {
    const done = this.done();
    const open = this.waitingDialogue();
    const again = this.again();
    this.setData({
      open: open ? { title: open.scene.title, rounds: open.rounds } : null,
      scene: null, over: false, drill: null, turn: null, board: null, results: null, waiting: this.again().length,
      scenes: talkScenes.map(({ id, title, goal }) => ({
        id, title, goal, face: FACES[id], line: opening(id), fresh: !done[id],
        // One hole for each sentence of the last time, punched where it was said alone.
        pins: done[id] && done[id].last && done[id].last.rounds ? Array.from({ length: Math.min(12, done[id].last.rounds) }, (_, i) => i < done[id].last.alone) : [],
        note: done[id] ? "上次" + outcome(done[id].last || done[id], again.filter(({ scene }) => scene === done[id].title).length) : "",
      })),
    });
  },
  open(event) {
    this.enter(event.currentTarget.dataset.id);
  },
  enter(id) {
    const scene = talkScenes.find((item) => item.id === id);
    if (!scene) return;
    const saved = this.done()[id];
    // Coming back brings other conditions, so the same answers do not simply repeat.
    this.variant = talkVariants[(saved ? saved.times : 0) % talkVariants.length];
    this.said = [];
    // The first visit goes to plan. After that each one brings something unexpected, once.
    this.kind = twistOf(saved ? saved.times : 0);
    this.fallback = saved ? saved.times : 0;
    this.after = null;
    this.setData({ scene, rounds: 0, alone: 0, log: [], over: false, results: null, drill: null });
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    const { nodeId, slots } = talkStart(id, this.variant);
    this.turn(nodeId, slots);
  },
  turn(node, slots) {
    this.node = node;
    this.slots = slots;
    this.present(talkTurn(this.data.scene.id, this.variant, node, slots), "");
  },
  present(turn, twist) {
    this.setData({
      twist,
      turn: { partner: turn.partner, intent: turn.intent, choices: turn.choices.map(({ id, labelZh }) => ({ id, label: labelZh })) },
      choice: null, board: null, right: false, wrong: false, shown: false,
      log: [...this.data.log, { id: this.data.log.length, me: false, text: turn.partner, twist }],
    });
    this.source = turn;
    // Not heard, it is still about the same thing.
    if (twist !== MISHEARD) this.about = turn.intent;
    this.mark();
    this.follow();
    this.hear();
    // Saying the same thing again leaves nothing to choose.
    if (turn.choices.length === 1 && twist) this.choose({ currentTarget: { dataset: { id: turn.choices[0].id } } });
  },
  /** Once per visit, after a reply where it fits. Not hearing fits everywhere but the last turn. */
  surprise(slots) {
    if (!this.kind || this.data.twist) return null;
    const { choices } = this.source;
    const moment = { scene: this.data.scene.id, variant: this.variant, node: this.node, slots, chosen: this.picked, others: choices.filter((item) => item !== this.picked) };
    const twist = talkTwist(this.kind, moment, this.line, this.fallback) ||
      // Two turns on and still no place for it: this scene has none, so it is a matter of hearing.
      (this.kind !== "again" && this.data.rounds >= 3 ? talkTwist("again", moment, this.line, this.fallback) : null);
    if (twist) this.kind = null;
    return twist;
  },
  hear() {
    const path = talkAudio(this.data.turn.partner);
    if (path) audio.play(path);
  },
  choose(event) {
    if (this.data.choice) return;
    const choice = this.source.choices.find((item) => item.id === event.currentTarget.dataset.id);
    if (!choice) return;
    const accepted = this.data.twist === MISHEARD ? this.another(choice.accepted) : choice.accepted;
    this.picked = accepted === choice.accepted ? choice : { ...choice, accepted };
    // Another accepted wording next time.
    this.line = accepted[Date.now() % accepted.length];
    this.seed = 1 + (Date.now() % 9973);
    this.missed = false;
    this.compared = false;
    this.typed = "";
    this.setData({ sample: this.line, choice: { label: choice.labelZh }, board: sentenceBoard(this.line, this.seed), text: "", doubt: false, message: "" });
    this.follow();
  },
  /** Asked to say it another way: what was just said is no suggestion. */
  another(accepted) {
    const before = this.lastSaid();
    if (!before) return accepted;
    const own = core.answerKey(before.text);
    const rest = accepted.filter((text) => core.answerKey(text) !== own);
    if (rest.length) return rest;
    // The learner already said the other wording, so the one of the recording is the new one.
    return core.answerKey(before.line) !== own ? [before.line] : accepted;
  },
  /** What the other person did not hear: the words, and the sentence of the recording they were. */
  before() {
    return this.data.twist === MISHEARD ? this.lastSaid() : (this.data.drill && this.unheard) || null;
  },
  lastSaid() {
    const last = this.said[this.said.length - 1];
    return last ? { text: last.mine || last.line, line: last.line } : null;
  },
  other() {
    this.setData({ choice: null, board: null, wrong: false, shown: false, text: "", doubt: false });
  },
  switchTyping() {
    const typing = !this.data.typing;
    wx.setStorageSync(TYPE, typing);
    this.setData({ typing, wrong: false, doubt: false, message: "" });
    if (this.data.choice) this.follow();
  },
  input(event) {
    this.setData({ text: event.detail.value, wrong: false, doubt: false });
  },
  /** Typed: the facts are checked, and any other wording is the learner's own call. */
  send() {
    const { text, right } = this.data;
    if (right || !text.trim()) return;
    // Asked to say it another way: the very same words are not another way.
    const before = this.before();
    if (before && core.answerKey(text) === core.answerKey(before.text))
      return this.setData({ wrong: true, doubt: false, message: "对方没听清，刚才就是这样说的。换个说法，再说一遍。" });
    // Practised again, a sentence is judged by the very rule it had in its dialogue.
    const rule = this.rule();
    // Said once more, any wording of this reply will do, the one shown a moment ago included.
    const accepted = this.data.twist === MISHEARD ? this.another([...new Set([...this.picked.accepted, ...wordingsOf(this.line)])]) : this.picked.accepted;
    const { outcome, message } = talkTyped(accepted, rule ? rule.others : [], text, rule ? rule.context : undefined);
    if (outcome === "right") {
      if (this.compared) this.missed = true;
      this.typed = "typed";
      this.setData({ message });
      return this.accept();
    }
    if (outcome === "fix") this.missed = true;
    // The wording to compare with is shown right away. Changing the sentence after that is a correction.
    if (outcome === "self") this.compared = true;
    this.setData({ wrong: outcome === "fix", doubt: outcome === "self", message });
    this.follow();
  },
  rule() {
    if (this.data.drill) return this.kept;
    if (!this.source || !this.picked) return null;
    return {
      accepted: this.picked.accepted,
      others: this.source.choices.filter((item) => item !== this.picked).flatMap((item) => item.accepted),
      context: { scene: this.data.scene.id, slots: { ...this.slots, ...this.picked.updates }, updates: this.picked.updates || {}, partner: this.source.partner },
    };
  },
  understood() {
    this.typed = "judged";
    this.setData({ message: `对照一下参考说法：${this.line}` });
    this.accept();
  },
  toggleToken(event) {
    if (this.data.right || event.currentTarget.dataset.used) return;
    haptic.tap();
    const id = Number(event.currentTarget.dataset.id);
    const ids = this.data.board.built.map((token) => token.id);
    this.setData({ wrong: false, board: sentenceBoard(this.line, this.seed, ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]) });
  },
  say() {
    const { board, right } = this.data;
    if (right || board.bank.length) return;
    const check = talkCheck(this.picked.accepted, this.line, board.built.map((token) => token.text).join(" "));
    if (!check.right) {
      this.missed = true;
      return this.setData({ wrong: true, message: check.message });
    }
    // Another natural order is kept as it was built.
    this.own = check.message ? written(board.built, this.line) : "";
    this.setData({ message: check.message });
    this.accept();
  },
  /** Seeing the sentence is fine. It just does not count as built alone. */
  show() {
    this.missed = true;
    this.own = "";
    this.setData({ shown: true, message: "" });
    this.accept();
  },
  accept() {
    haptic.done();
    const { log, rounds, alone, shown, drill } = this.data;
    const how = shown ? "shown" : this.missed ? "fixed" : this.typed || "alone";
    // A sentence that once needed help can be said well later, but it is never punched as a first try.
    const later = ICON[how] === "own" && (drill || [...this.again(), ...this.said.filter((item) => ICON[item.how] !== "own")].some((item) => item.line === this.line));
    const icon = later ? "redo" : ICON[how] || "";
    const tag = later ? "这次" + HOW[how] : HOW[how];
    const own = this.typed ? this.data.text.trim() : this.own || this.line;
    const before = this.before();
    this.own = "";
    this.said.push({ line: this.line, mine: own === this.line ? "" : own, label: this.data.choice.label, partner: this.data.turn ? this.data.turn.partner : "", about: this.about, rule: this.rule(), ...(before ? { before } : {}), how, icon, tag });
    this.setData({
      right: true, wrong: false, keys: 0, rounds: rounds + 1, doubt: false, alone: alone + Number(!this.missed && this.typed !== "judged"),
      log: [...log, { id: log.length, me: true, text: own, icon, tag }],
    });
    this.follow();
    const path = talkAudio(this.line);
    if (path) audio.play(path);
  },
  next() {
    if (!this.data.right) return;
    audio.stop();
    if (this.data.drill) return this.drillNext();
    const slots = { ...this.slots, ...this.picked.updates };
    if (this.after) {
      // The facts may have changed, and the dialogue goes on from where it was going.
      const { next } = this.after;
      this.after = null;
      return this.turn(next, slots);
    }
    if (this.picked.next) {
      const twist = this.surprise(slots);
      if (!twist) return this.turn(this.picked.next, slots);
      this.after = { next: this.picked.next };
      this.slots = slots;
      return this.present(twist, { again: MISHEARD, wrong: "对方听错了", change: "情况变了" }[twist.kind]);
    }
    const { scene, rounds, alone } = this.data;
    const before = this.done()[scene.id] || {};
    const count = (...how) => this.said.filter((item) => how.includes(item.how)).length;
    const last = { day: progress.today(), alone, rounds, judged: count("judged"), redo: count(...AGAIN) };
    // The first and the latest result, for the comparison on Today.
    this.settle({ [scene.id]: { rounds, alone, times: (before.times || 0) + 1, title: scene.title, first: before.first || last, last } });
    progress.record(this.store, [{ t: "talk", day: progress.today() }]);
    progress.retry(this.store);
    this.setData({ over: true, turn: null });
    this.keep();
    // The list of sentences replaces the dialogue, so it starts at the top.
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  /** What was said and how, and which sentences come back. */
  settle(change) {
    const count = (how) => this.said.filter((item) => item.how === how).length;
    const open = this.said.filter((item) => AGAIN.includes(item.how));
    const lines = new Set(this.said.map((item) => item.line));
    const { drill, scene } = this.data;
    const before = this.again();
    const from = (line) => (drill ? (before.find((item) => item.line === line) || {}).scene : scene.title);
    const again = [...open.map(({ line, label, partner, about, rule, before }) => ({ line, label, partner, about, rule, ...(before ? { before } : {}), scene: from(line) })), ...before.filter((item) => !lines.has(item.line))];
    // Only these come back when the learner goes on from here.
    this.round = again.filter(({ line }) => open.some((item) => item.line === line));
    this.save({ ...change, again: again.slice(0, 30), draft: null });
    // The sentences came from these dialogues. Their own results stay, next to what was put right.
    const scenes = drill ? [...new Set(this.said.map(({ line }) => from(line)).filter(Boolean))].flatMap((title) => {
      const entry = Object.values(this.done()).find((item) => item.title === title);
      if (!entry || !entry.last) return [];
      const left = again.filter((item) => item.scene === title).length;
      return [{ title, text: "那一局" + outcome(entry.last, left), over: !left }];
    }) : [];
    this.setData({
      waiting: Math.min(again.length, 30),
      results: {
        scenes,
        alone: count("alone") + count("typed"), judged: count("judged"), fixed: count("fixed"), shown: count("shown"), open: open.length,
        lines: this.said.map(({ rule, before, ...item }, id) => ({ id, ...item })),
        ready: !this.data.typing && !open.length && !this.data.drill,
      },
    });
  },
  /** Only the sentences that were not built alone: those of this round, or all that wait. */
  practise(event) {
    const round = event && event.currentTarget.dataset.round;
    this.queue = round ? [...(this.round || [])] : this.again();
    if (!this.queue.length) return;
    this.said = [];
    this.setData({ scene: { title: round ? "重练这一局的句子" : "重练所有没独立完成的句子" }, rounds: 0, alone: 0, log: [], over: false, results: null });
    this.drillNext();
  },
  drillNext() {
    const item = this.queue.shift();
    if (!item) {
      this.settle({});
      return this.setData({ over: true, turn: null, choice: null, board: null });
    }
    // Judged as in the dialogue, with every wording that passes there.
    this.kept = item.rule || ruleOf(item.partner, item.line);
    this.unheard = item.before || unheardOf(item, this.kept);
    const all = [...new Set([...(this.kept ? this.kept.accepted : []), ...wordingsOf(item.line)])];
    const same = this.unheard && core.answerKey(this.unheard.text);
    // Asked to say it another way, the words that were not heard are still no other way.
    this.picked = { accepted: same ? all.filter((text) => core.answerKey(text) !== same) : all };
    this.line = item.line;
    // Kept before the situation was kept with it, the rule still knows what it was about.
    this.about = item.about || (ruleOf(item.partner, item.line) || {}).about || "";
    this.seed = 1 + (Date.now() % 9973);
    // Changed after a hint it stays changed after a hint, also when the page was left in between.
    const draft = this.draft(item.line);
    this.missed = Boolean(draft && draft.missed);
    this.compared = Boolean(draft && draft.compared);
    this.typed = "";
    this.setData({
      drill: { left: this.queue.length + 1, from: item.scene || "", about: this.about, unheard: this.unheard ? this.unheard.text : "" }, turn: item.partner ? { partner: item.partner } : null,
      log: item.partner ? [{ id: 0, me: false, text: item.partner }] : [],
      sample: this.line, choice: { label: item.label }, board: sentenceBoard(this.line, this.seed), right: false, wrong: false, shown: false, message: "", text: draft ? draft.text : "", doubt: false, twist: "",
    });
    if (item.partner) this.hear();
  },
  /** The latest line stays in sight, above the bar and above the keyboard. */
  follow() {
    wx.pageScrollTo({ scrollTop: 99999, duration: 300 });
  },
  /** The bar changed its height. */
  settled() {
    if (this.data.scene && !this.data.over) this.follow();
  },
  keyboard(event) {
    this.setData({ keys: event.detail.height });
    this.follow();
  },
  hearLine(event) {
    const path = talkAudio(event.currentTarget.dataset.line);
    if (path) audio.play(path);
  },
  replay() {
    this.enter(this.data.scene.id);
  },
  /** Every sentence was built alone, so the next step is to write them. */
  replayTyping() {
    if (!this.data.typing) this.switchTyping();
    this.replay();
  },
  /** The same scene from its first line. */
  startOver() {
    const saved = this.waitingDialogue();
    if (saved) this.enter(saved.id);
  },
  back() {
    this.keep();
    audio.stop();
    if (level.out(null)) return;
    this.list();
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  report() {
    report(`接话闯关 · ${this.data.scene.title} · ${this.data.turn ? this.data.turn.partner : this.line}`);
  },
});
