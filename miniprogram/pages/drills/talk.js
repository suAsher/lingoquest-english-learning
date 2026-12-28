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
  data: { scenes: [], scene: null, turn: null, choice: null, board: null, right: false, wrong: false, shown: false, rounds: 0, alone: 0, log: [], over: false },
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
  list() {
    const done = this.done();
    this.setData({
      scene: null, over: false,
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
    this.setData({ scene, rounds: 0, alone: 0, log: [], over: false });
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
    const { log, rounds, alone } = this.data;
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
    if (this.picked.next) return this.turn(this.picked.next, { ...this.slots, ...this.picked.updates });
    const { scene, rounds, alone } = this.data;
    const done = this.done();
    try {
      wx.setStorageSync(KEY + (this.store.id || "guest"), { ...done, [scene.id]: { rounds, alone, times: ((done[scene.id] && done[scene.id].times) || 0) + 1 } });
    } catch (error) {
      // The dialogue is finished either way; only the note in the list is missing.
    }
    progress.record(this.store, [{ t: "talk", day: progress.today() }]);
    progress.retry(this.store);
    this.setData({ over: true, turn: null });
  },
  again() {
    this.enter(this.data.scene.id);
  },
  back() {
    audio.stop();
    this.list();
  },
  report() {
    report(`接话闯关 · ${this.data.scene.title} · ${this.data.turn.partner}`);
  },
});
