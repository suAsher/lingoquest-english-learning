// Tapping a word: what it means in this sentence, its sound, and keeping it. The same in an
// episode and in a text, so a word saved in either comes back with the sentence it was met in.
const core = require("./core");
const content = require("./content");
const audio = require("./audio");
const progress = require("./progress");

/** The words of a sentence, each with the place it has among all of them. */
function wordsIn(text, from = 0) {
  return text.split(/([A-Za-z0-9\u00C0-\u024F]+(?:['’][A-Za-z0-9\u00C0-\u024F]+)*)/).map((part, i) => ({
    text: part, i, word: i % 2 === 1, at: from + (i - 1) / 2,
  }));
}

/** What is saved: the phrase of this line, and separately the single word inside it. */
function stars(vocab, word, phrase, loose, single) {
  const inPhrase = Boolean(word && phrase && !loose && /\s/.test(phrase.term));
  return {
    inPhrase,
    starred: Boolean(word && core.isSavedAs(vocab, word.rank, phrase)),
    wordStarred: inPhrase && Boolean(single) && core.isSavedAs(vocab, single.word.rank, single.as),
  };
}

/** `where`: the episode or text, its glossary, and the sentence with its number. */
async function look(page, { id, line, en, zh, glossary, text }, { token, at }) {
  // The meaning used in this line comes first, "look into" before "look".
  const meanings = core.lineMeanings(id, en, glossary);
  const phrase = meanings.get(Number(at)) || null;
  const selection = { token: phrase ? phrase.term : token, line };
  page.selection = selection;
  page.met = { id, line, text };
  page.setData({ selection: { ...selection, definition: "正在查词…" } });
  try {
    const find = await content.wordFinder();
    const target = core.savable(en, meanings, Number(at), find);
    // Next to the phrase, the very word that was tapped can be kept.
    const word = target && target.word;
    // "Don't" is explained as a whole. The entry of "do" would only be another word.
    const short = Boolean(phrase && !phrase.base && /^\S*['’]\S*$/.test(phrase.term));
    const loose = Boolean(target && target.loose) || short;
    // Inside a phrase one word is heard, explained and kept: the one tapped, or for "I'd" the main one.
    const tapped = phrase && !/['’]/.test(token) ? core.savable(en, new Map(), Number(at), find) : null;
    const single = !phrase || loose ? null : tapped && !tapped.loose ? tapped : word ? { word, as: null, loose: false } : null;
    const spoken = single ? single.word : word;
    if (page.selection !== selection || page.unloaded) return;
    const card = core.wordCard(en, Number(at), phrase, loose ? null : spoken);
    const inPhrase = Boolean(phrase && /\s/.test(phrase.term));
    const definition = phrase ? phrase.zh : word && !loose ? word.zh : "词表未收录，可以对照整句中文理解。";
    page.setData({ selection: { ...selection, definition, word, spoken, loose, single, singleText: single ? (single.as ? single.as.term : single.word.word) : "", as: target && target.as, name: !target,
      card, soundName: card.root ? "原形 " + card.root : inPhrase && spoken ? "单词 " + spoken.word : "",
      // Next to a phrase, what its word means by itself. "Bookings" is no "book" to read.
      wordZh: inPhrase && spoken && !loose ? spoken.zh : "",
      // The sense of this line first, the usual one after it.
      usual: phrase && word && !loose && phrase.term.toLowerCase() === word.word.toLowerCase() && phrase.zh !== word.zh ? word.zh : "",
      // The sentence in Chinese can hold the answer to a question, so it waits for a tap.
      common: !phrase, zh, open: false, ...stars(page.vocab, word, target && target.as, loose, single) } });
  } catch (error) {
    if (page.selection === selection && !page.unloaded)
      page.setData({ selection: { ...selection, definition: phrase ? phrase.zh : "词表加载失败，请联网后重试。" } });
  }
}

/** The whole sentence in Chinese, once it is asked for. */
function sentence(page) {
  if (page.data.selection) page.setData({ "selection.open": true });
}

function close(page) {
  page.selection = null;
  page.setData({ selection: null });
}

const say = ({ spoken, word }) => audio.play(core.wordAudioUrl((spoken || word).rank));

/** Keeps the word or the phrase, or takes it out again. It comes back tomorrow with its sentence. */
function star(page, event) {
  const { as, loose, single, word: main } = page.data.selection;
  const { id, line, text } = page.met;
  const plain = Boolean(event && event.currentTarget.dataset.plain);
  const word = plain ? single && single.word : main;
  if (!word) return;
  const meaning = (plain ? single.as : as) || null;
  const before = page.vocab;
  const saved = core.isSavedAs(before, word.rank, meaning);
  const day = text ? progress.today() : undefined;
  const at = `${id}:${line}`;
  page.vocab = saved ? core.removeFromBook(before, word.rank, meaning) : core.saveToBook(before, word.rank, meaning, day, at);
  if (page.vocab === before) return wx.showToast({ title: "生词本已满，请先整理", icon: "none" });
  const ops = [{ t: "book", rank: word.rank, value: !saved, as: meaning, ...(saved ? {} : { at, ...(day ? { day } : {}) }) }];
  // A line of an episode waits among its questions.
  if (!saved && !text) ops.push({ t: "listen", event: {
    type: "review", kind: "word", id, index: word.rank, line, due: core.addDays(progress.today(), 1),
    label: meaning ? meaning.term : word.word, ...(plain && !meaning ? { plain: true } : {}),
  } });
  progress.record(page.store, ops);
  page.setData({ selection: { ...page.data.selection, ...stars(page.vocab, main, as, loose, single) } });
  return progress.retry(page.store);
}

module.exports = { wordsIn, look, sentence, close, say, star };
