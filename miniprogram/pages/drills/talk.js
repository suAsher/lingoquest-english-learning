const audio = require("../../lib/audio");
const progress = require("../../lib/progress");
const { report } = require("../../lib/report");
const { sentenceBoard } = require("../vocab/board");
const { talkScenes, talkVariants, talkStart, talkTurn, talkCheck, talkAudio } = require("./talk-content");

const KEY = "lq.talk.";

/**
 * The learner's turn in a written dialogue: choose what to say, build the sentence, and hear the
 * answer to exactly that. Results stay on this phone; only the practice day joins the record.
 */
Page({
  data: { scenes: [], scene: null, turn: null, choice: null, board: null, right: false, wrong: false, shown: false, rounds: 0, alone: 0, log: [], over: false, results: null, waiting: 0, drill: null },
  onLoad({ id } = {}) {
    this.store = progress.open();
    this.list();
    if (id) this.enter(id);
  },
  onUnload() {
    audio.stop();
  },
  onHide() {
    audio.stop();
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
    this.setData({
      scene: null, over: false, drill: null, turn: null, board: null, results: null, waiting: this.again().length,
      scenes: talkScenes.map(({ id, title, goal }) => ({
        id, title, goal,
        note: done[id] ? `上次 ${done[id].alone}/${done[id].rounds} 句自己拼对` : "",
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
    this.setData({ scene, rounds: 0, alone: 0, log: [], over: false, results: null, drill: null });
    const { nodeId, slots } = talkStart(id, this.variant);
    this.turn(nodeId, slots);
  },
  turn(node, slots) {
    const turn = talkTurn(this.data.scene.id, this.variant, node, slots);
    this.node = node;
    this.slots = slots;
    this.setData({
      turn: { partner: turn.partner, intent: turn.intent, choices: turn.choices.map(({ id, labelZh }) => ({ id, label: labelZh })) },
      choice: null, board: null, right: false, wrong: false, shown: false,
      log: [...this.data.log, { id: this.data.log.length, me: false, text: turn.partner }],
    });
    this.source = turn;
    this.hear();
  },
  hear() {
    const path = talkAudio(this.data.turn.partner);
    if (path) audio.play(path);
  },
  choose(event) {
    if (this.data.choice) return;
    const choice = this.source.choices.find((item) => item.id === event.currentTarget.dataset.id);
    if (!choice) return;
    this.picked = choice;
    // Another accepted wording next time.
    this.line = choice.accepted[Date.now() % choice.accepted.length];
    this.seed = 1 + (Date.now() % 9973);
    this.missed = false;
    this.setData({ choice: { label: choice.labelZh }, board: sentenceBoard(this.line, this.seed) });
  },
  other() {
    this.setData({ choice: null, board: null, wrong: false, shown: false });
  },
  toggleToken(event) {
    if (this.data.right || event.currentTarget.dataset.used) return;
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
    this.setData({ message: check.message });
    this.accept();
  },
  /** Seeing the sentence is fine. It just does not count as built alone. */
  show() {
    this.missed = true;
    this.setData({ shown: true, message: "" });
    this.accept();
  },
  accept() {
    const { log, rounds, alone, shown } = this.data;
    this.said.push({
      line: this.line, label: this.data.choice.label, partner: this.data.turn ? this.data.turn.partner : "",
      how: shown ? "shown" : this.missed ? "fixed" : "alone",
    });
    this.setData({
      right: true, wrong: false, rounds: rounds + 1, alone: alone + Number(!this.missed),
      log: [...log, { id: log.length, me: true, text: this.line }],
    });
    const path = talkAudio(this.line);
    if (path) audio.play(path);
  },
  next() {
    if (!this.data.right) return;
    audio.stop();
    if (this.data.drill) return this.drillNext();
    if (this.picked.next) return this.turn(this.picked.next, { ...this.slots, ...this.picked.updates });
    const { scene, rounds, alone } = this.data;
    const { times = 0 } = this.done()[scene.id] || {};
    this.settle({ [scene.id]: { rounds, alone, times: times + 1 } });
    progress.record(this.store, [{ t: "talk", day: progress.today() }]);
    progress.retry(this.store);
    this.setData({ over: true, turn: null });
    // The list of sentences replaces the dialogue, so it starts at the top.
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  /** What was said and how, and which sentences come back. */
  settle(change) {
    const count = (how) => this.said.filter((item) => item.how === how).length;
    const open = this.said.filter((item) => item.how !== "alone");
    const lines = new Set(this.said.map((item) => item.line));
    const again = [...open.map(({ line, label, partner }) => ({ line, label, partner })), ...this.again().filter((item) => !lines.has(item.line))];
    this.save({ ...change, again: again.slice(0, 30) });
    this.setData({
      waiting: Math.min(again.length, 30),
      results: {
        alone: count("alone"), fixed: count("fixed"), shown: count("shown"), open: open.length,
        lines: this.said.map((item, id) => ({ id, line: item.line, label: item.label, how: item.how, tag: { alone: "独立拼对", fixed: "修改后拼对", shown: "看了示范" }[item.how] })),
      },
    });
  },
  /** Only the sentences that were not built alone, without the rest of the dialogue. */
  practise() {
    this.queue = this.again();
    if (!this.queue.length) return;
    this.said = [];
    this.setData({ scene: { title: "再练没独立完成的句子" }, rounds: 0, alone: 0, log: [], over: false, results: null });
    this.drillNext();
  },
  drillNext() {
    const item = this.queue.shift();
    if (!item) {
      this.settle({});
      return this.setData({ over: true, turn: null, choice: null, board: null });
    }
    this.picked = { accepted: [item.line] };
    this.line = item.line;
    this.seed = 1 + (Date.now() % 9973);
    this.missed = false;
    this.setData({
      drill: { left: this.queue.length + 1 }, turn: item.partner ? { partner: item.partner } : null,
      log: item.partner ? [{ id: 0, me: false, text: item.partner }] : [],
      choice: { label: item.label }, board: sentenceBoard(this.line, this.seed), right: false, wrong: false, shown: false, message: "",
    });
    if (item.partner) this.hear();
  },
  hearLine(event) {
    const path = talkAudio(event.currentTarget.dataset.line);
    if (path) audio.play(path);
  },
  replay() {
    this.enter(this.data.scene.id);
  },
  back() {
    audio.stop();
    this.list();
  },
  report() {
    report(`接话闯关 · ${this.data.scene.title} · ${this.data.turn ? this.data.turn.partner : this.line}`);
  },
});
