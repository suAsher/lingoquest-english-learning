const core = require("../../lib/core");
const haptic = require("../../lib/haptic");

const { sentenceBoard, fit, twoByTwo } = require("./board");

const methods = {
  placementStatus() {
    this.draftKey = core.placementDraftKey(this.store.id);
    this.draft = core.loadDraftAnswers(wx.getStorageSync(this.draftKey));
    const previous = this.vocab.placements.length > 0;
    const label = this.draft && core.draftAnswered(this.draft)
      ? core.placementLabel(this.draft) : previous ? "重新定级" : "定级测试 · 可先做文字题";
    this.setData({
      placement: null, placementLabel: label, placementTotal: core.placementTotal,
      placementTextTotal: core.placementTextTotal, draftError: "",
    });
  },
  openPlacement() {
    this.stopClip();
    this.setData({ audioFailed: false, heard: false, settings: false });
    this.bar();
    if (!this.draft) {
      this.setData({ placement: { phase: "intro" } });
      return;
    }
    this.sample = core.samplePlacement(this.draft.seed);
    this.showPlacement();
  },
  beginPlacement(event) {
    const text = event && event.currentTarget.dataset.order === "text";
    this.draft = core.loadDraftAnswers({
      seed: Date.now() % 1000000, sound: [], sight: [], listening: [], sentences: [],
      ...(text ? { order: "text" } : {}),
    });
    this.openPlacement();
  },
  // Listening that could not be played is untested. It is asked when sound is possible.
  continueListening() {
    if (!this.draft || !core.readingOnly(this.draft)) return;
    this.draft = core.loadDraftAnswers({ ...this.draft, audio: true });
    if (this.saveDraft()) this.showPlacement();
  },
  // No sound right now: leave listening for later, also in a test begun some time ago.
  readFirst() {
    const draft = this.draft && core.switchToText(this.draft);
    if (!draft) return;
    this.draft = draft;
    this.saveDraft();
    this.showPlacement();
  },
  saveDraft() {
    try {
      wx.setStorageSync(this.draftKey, this.draft);
      this.setData({ draftError: "" });
      return true;
    } catch (error) {
      this.setData({ draftError: "本机空间不足，当前定级进度尚未保存。清理空间后可重试。" });
      return false;
    }
  },
  pausePlacement() {
    if (this.draft && !this.saveDraft()) return;
    this.stopClip();
    this.setData({ audioFailed: false, heard: false });
    this.placementStatus();
    this.leave();
  },
  showPlacement() {
    this.stopClip();
    const draft = this.draft;
    const { phase, index, seed } = draft;
    const reading = core.readingOnly(draft);
    const card = {
      phase, reading, canSwitch: !draft.order,
      number: (reading ? core.placementTextAnswered(draft) : core.draftAnswered(draft)) + 1,
      total: reading ? core.placementTextTotal : core.placementTotal,
      listeningLeft: core.placementTotal - core.placementTextTotal - draft.sound.length - draft.listening.length,
    };
    if (phase === "result") {
      // A few words heard before switching say nothing about listening yet.
      card.result = core.scorePlacement({ ...draft, ...(reading ? { sound: [], listening: [] } : {}), sample: this.sample, at: new Date().toISOString() });
      const band = core.vocabBands.find((item) => item.from === card.result.startRank);
      card.band = band.id + " " + band.title;
    } else if (phase === "sentences") {
      const sentence = core.placementSentences[index];
      card.prompt = sentence.zh;
      card.board = sentenceBoard(sentence.answer, seed + sentence.id, draft.built);
    } else if (phase === "listening") {
      const line = core.placementListening[index];
      card.audio = `/media/vocab/p/${line.id}.m4a`;
      card.prompt = line.questionZh;
      card.options = line.options.map((text, id) => ({ id, text }));
      card.skip = "没听懂";
    } else {
      const rank = this.sample[phase][index];
      const meaning = (id) => this.words[id - 1].zh;
      const ranks = core.shuffled([rank, ...core.distractors(rank, seed, meaning, meaning)], seed + rank);
      card.options = ranks.map((id) => ({ id, text: meaning(id) }));
      card.skip = phase === "sound" ? "没听出来" : "不认识";
      if (phase === "sound") card.audio = core.wordAudioUrl(rank);
      else {
        card.prompt = this.words[rank - 1].word;
        card.size = fit(card.prompt);
      }
      card.grid = twoByTwo(card.options);
    }
    const { placement: last } = this.data;
    this.setData({ placement: card, audioFailed: false, heard: false });
    // Moving a word inside one sentence is not a new question.
    if (!last || last.number !== card.number || last.phase !== phase) this.changed();
    if (card.audio) this.replayPlacement();
  },
  replayPlacement() {
    const { placement } = this.data;
    if (placement && placement.audio) this.playClip(placement.audio, true);
  },
  pickPlacement(event) {
    const { placement, heard } = this.data;
    if (!placement || (placement.audio && !heard) || this.early(event)) return;
    haptic.tap();
    const { phase, index } = this.draft;
    const value = Number(event.currentTarget.dataset.id);
    let correct;
    if (phase === "sentences") correct = value !== -1 && this.data.placement.board.correct;
    else if (value === -1) correct = null;
    else if (phase === "listening") correct = value === core.placementListening[index].answer;
    else correct = value === this.sample[phase][index];
    this.draft = core.loadDraftAnswers({
      ...this.draft, [phase]: [...this.draft[phase], correct], built: [],
    });
    this.saveDraft();
    this.showPlacement();
  },
  async applyPlacement() {
    const { result } = this.data.placement;
    if (!result || this.applying) return;
    this.applying = true;
    try {
      const queued = this.pendingPlacement &&
        this.pendingPlacement.store === this.store && this.pendingPlacement.seed === this.draft.seed;
      if (queued || !this.record({ t: "placement", result })) {
        // Failed writes remain in the sync queue. Retry that write and keep the draft intact.
        this.pendingPlacement = { store: this.store, seed: this.draft.seed };
        if (!await this.flush()) return;
      }
      haptic.done();
      this.pendingPlacement = null;
      if (core.readingOnly(this.draft)) wx.setStorageSync(this.draftKey, { ...this.draft, audio: true });
      else wx.removeStorageSync(this.draftKey);
      await this.flush();
      await this.start();
    } finally {
      this.applying = false;
    }
  },
  toggleToken(event) {
    if (event.currentTarget.dataset.used || (this.data.answered && !this.data.placement)) return;
    const id = Number(event.currentTarget.dataset.id);
    const board = (this.data.placement || this.data.current).board;
    if (!board || ![...board.bank, ...board.built].some((token) => token.id === id)) return;
    const ids = board.built.map((token) => token.id);
    const built = ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
    if (this.data.placement) {
      this.draft = { ...this.draft, built };
      this.saveDraft();
      this.showPlacement();
    } else {
      const current = this.data.current;
      current.board = sentenceBoard(current.word.example, this.seed + this.data.index, built);
      this.setData({ current });
    }
  },
};

module.exports = { methods };
