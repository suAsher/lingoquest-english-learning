// One saved word or phrase: the sentence it was met in, a review at once, and a sentence with it.
const core = require("../../lib/core");
const judge = require("./judge");
const audio = require("../../lib/audio");
const content = require("../../lib/content");
const progress = require("../../lib/progress");
const study = require("../../lib/study-page");
const kept = require("../../lib/kept");
const haptic = require("../../lib/haptic");
const { wordsIn } = require("../../lib/lookup");

const monthDay = (day) => `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;
const whenText = (due, today) => (due <= today ? "今天复习" : due === core.addDays(today, 1) ? "明天复习" : `${monthDay(due)}复习`);

/** An episode line or a sentence of a text, by "work-5:3". */
async function sentenceAt(at) {
  const cut = at.lastIndexOf(":");
  const id = at.slice(0, cut);
  const line = Number(at.slice(cut + 1));
  const passage = core.findPassage(id);
  if (passage) {
    const sentence = passage.sentences[line];
    const sound = sentence && core.readerAudio.entries.find(({ text }) => text === sentence.en);
    return sentence ? {
      id, line, en: sentence.en, zh: sentence.zh, glossary: passage.glossary, place: `短文《${passage.titleZh}》`,
      audio: sound ? sound.url : "", url: `/pages/reader/index?id=${id}&line=${line}`, text: true,
    } : null;
  }
  try {
    const { storyId, n } = core.parseEpisodeId(id);
    const episode = (await content.loadStory(storyId)).episodes.find((item) => item.n === n);
    const said = episode.lines[line];
    return said ? {
      id, line, en: said.en, zh: said.zh, glossary: episode.glossary, place: `剧集《${episode.titleZh}》`,
      audio: core.lineAudioUrl(storyId, n, line), url: `/pages/episode/index?id=${id}`,
    } : null;
  } catch (error) {
    return null;
  }
}

/** Which words of the sentence are the saved one. */
function marked(where, rank, as, find, strict = false) {
  const meanings = core.lineMeanings(where.id, where.en, where.glossary);
  const hit = ({ word, at, text }) => word && (as
    ? (meanings.get(at) || {}).term === as.term || text.toLowerCase() === as.term
    // Looked for in a line it was not saved from, "working on this" is no example of "on".
    : (find(text) || {}).rank === rank && !(strict && meanings.has(at)));
  return wordsIn(where.en).map((part) => ({ ...part, hit: Boolean(hit(part)) }));
}

/** Saved before the place was kept: a line of an episode already heard that has it. */
async function search(listen, rank, as, find) {
  for (const [id, entry] of Object.entries((listen && listen.episodes) || {})) {
    if (!entry.blind && !entry.done) continue;
    const { storyId, n } = core.parseEpisodeId(id);
    const { lines } = (await content.loadStory(storyId)).episodes.find((item) => item.n === n);
    for (let line = 0; line < lines.length; line++) {
      const where = await sentenceAt(`${id}:${line}`);
      if (marked(where, rank, as, find, true).some(({ hit }) => hit)) return { ...where, place: `听过的${where.place}里也有` };
    }
  }
  return null;
}

Page({
  ...study,
  data: { loading: true, error: "", mode: "view", playing: false, text: "", result: null, keep: "" },
  async onLoad({ rank, term, review } = {}) {
    try {
      await this.initStudy();
      this.rank = Number(rank);
      this.vocab = this.record.vocab || core.createVocabState();
      const label = term ? decodeURIComponent(term) : "";
      this.as = label ? core.savedMeanings(this.vocab, this.rank).find((item) => item && item.term === label) || null : null;
      if (!core.isSavedAs(this.vocab, this.rank, this.as) || (label && !this.as)) throw new Error("这个词已经不在生词本里了。");
      const [words, find] = await Promise.all([content.loadWords(), content.wordFinder()]);
      const word = words[this.rank - 1];
      this.term = this.as ? this.as.term : word.word;
      this.key = core.savedKey(this.rank, this.as);
      const from = (this.vocab.bookFrom || {})[this.key];
      this.waiting = core.listenReviews(this.record.listen, "9999-12-31").find((item) => item.kind === "word" && item.index === this.rank &&
        (this.as ? item.label === this.as.term && !item.plain : item.plain || item.label === word.word));
      const at = from ? from.at : this.waiting && this.waiting.line !== undefined ? `${this.waiting.id}:${this.waiting.line}` : "";
      const where = (at && await sentenceAt(at)) || await search(this.record.listen, this.rank, this.as, find) ||
        // A plain word from the word cards has the sentence of its card.
        (this.as ? null : { id: "", line: 0, en: word.example, zh: word.exampleZh, glossary: [], place: "词卡里的例句", audio: core.exampleAudioUrl(this.rank), url: "" });
      if (this.unloaded) return;
      this.where = where;
      const loose = Boolean(this.as) && !this.as.term.split(/\s+/).some((part) => (find(part) || {}).rank === this.rank);
      const parts = where ? marked(where, this.rank, this.as, find) : [];
      const spot = (parts.find(({ hit }) => hit) || {}).at;
      const met = spot === undefined || this.as ? null : core.lineMeanings(where.id, where.en, where.glossary).get(spot) || null;
      const here = met && !/\s/.test(met.term) ? met : null;
      const phrase = Boolean(this.as) && /\s/.test(this.as.term);
      // How the word sounds in this very sentence: "close to" ends in an "s".
      const card = loose || phrase || spot === undefined ? null : core.wordCard(where.en, spot, this.as || here, word);
      const zh = this.as ? this.as.zh : here ? here.zh : word.zh;
      this.setData({
        loading: false, term: this.term, zh, loose,
        sound: card ? card.speaks : !loose, ipa: card ? card.ipa : this.as ? "" : word.ipa, pos: card ? card.pos : "",
        base: loose ? "" : phrase ? word.word : card ? card.root : "",
        usual: !loose && !phrase && zh !== word.zh && (!card || card.root || this.term === word.word) ? `${card && card.root ? card.root + "：" : ""}${word.zh}` : "",
        sentence: where && { parts, zh: where.zh, place: where.place, url: where.url, audio: where.audio },
        due: this.dueText(), mode: review === "1" && where ? "recall" : "view",
      });
    } catch (error) {
      if (!this.unloaded) this.setData({ loading: false, error: error.message });
    }
  },
  /** The day it comes back, whichever list it waits in. */
  dueDay() {
    const from = (this.vocab.bookFrom || {})[this.key];
    return this.waiting ? this.waiting.due : from && from.due ? from.due : !this.as && this.vocab.bookDue ? this.vocab.bookDue[this.rank] : "";
  },
  dueText() {
    const due = this.dueDay();
    return due ? whenText(due, progress.today()) : "";
  },
  hush() {
    audio.stop();
    if (this.data.playing) this.setData({ playing: false });
  },
  onHide() {
    this.hush();
  },
  onUnload() {
    this.unloaded = true;
    study.onUnload.call(this);
  },
  hear() {
    if (this.data.playing) return this.hush();
    this.setData({ playing: true, error: "" });
    audio.play(this.where.audio, (ok) => {
      if (!this.unloaded) this.setData({ playing: false, error: ok ? "" : "播放失败，请检查网络后重试。" });
    });
  },
  say() {
    this.hush();
    audio.play(core.wordAudioUrl(this.rank));
  },
  /** Back in the episode or the text, at this sentence where the page can show it. */
  place() {
    this.hush();
    wx.navigateTo({ url: this.where.url });
  },
  recall() {
    haptic.tap();
    this.setData({ mode: "recall", done: "" });
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    if (this.where.audio) this.hear();
  },
  reveal() {
    this.setData({ mode: "shown" });
  },
  /** The learner says whether it came back. Early practice does not move the day it is due. */
  judge(event) {
    const ok = event.currentTarget.dataset.ok === "1";
    const today = progress.today();
    const due = this.dueDay();
    haptic.done();
    this.hush();
    const tomorrow = core.addDays(today, 1);
    if (this.waiting) {
      const { id, kind, index, label, line, plain } = this.waiting;
      const task = { id, kind, index, label, ...(plain ? { plain } : {}) };
      this.saveStudy([{ t: "listen", event: ok ? { type: "reviewed", ...task, day: today } : { type: "review", ...task, line, day: today, due: tomorrow } }]);
      if (!ok) this.waiting = { ...this.waiting, due: tomorrow };
      else if (due <= today) this.waiting = undefined;
    } else if ((this.vocab.bookFrom || {})[this.key]) {
      this.vocab = core.reviewSaved(this.vocab, this.key, ok, today);
      this.saveStudy([{ t: "saved", key: this.key, ok, day: today }]);
    }
    const left = this.dueText();
    this.setData({
      mode: "view", due: left,
      done: ok ? (left ? `想起来了。${left}，到时再看看有没有真的记住。` : "想起来了，这次复习完成。") : left ? `没关系，${left}。` : "没关系，看看原句，过一会儿再试。",
    });
  },
  input(event) {
    this.setData({ text: event.detail.value, result: null, keep: "" });
  },
  check() {
    const text = this.data.text.trim();
    if (!/[A-Za-z]/.test(text)) return;
    const result = judge.checkUse(this.term, text, this.where ? this.where.en : "");
    haptic.tap();
    this.entry = result.ok ? { title: `用 ${this.term} 造句`, prompt: `用 ${this.term}（${this.data.zh}）写一句自己的话`, answer: text, sample: this.where ? this.where.en : this.term } : null;
    this.setData({ result, keep: result.ok ? kept.offer(this.entry) : "" });
  },
  async keepAnswer() {
    const { entry } = this;
    try {
      const keep = await kept.keep(entry);
      if (this.entry === entry) this.setData({ keep, error: "" });
    } catch (error) {
      if (this.entry === entry) this.setData({ error: error.message });
    }
  },
  back() {
    wx.navigateBack();
  },
});
