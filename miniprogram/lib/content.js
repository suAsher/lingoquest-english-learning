const config = require("../config");
const lesson = require("./lessons");

let words = null;
async function loadWords() {
  if (words) return words;
  const tuples = lesson("words");
  words = tuples.map(([word, ipa, zh, example, form, exampleZh, def], index) => ({
    rank: index + 1,
    word,
    ipa,
    zh,
    example,
    form,
    exampleZh,
    def: def || "",
  }));
  return words;
}

// Resolve inflections using the same rank list as the web vocabulary lookup.
let find = null;
async function wordFinder() {
  if (find) return find;
  const list = await loadWords();
  const forms = lesson("forms");
  const byWord = new Map(list.map((item) => [item.word.toLowerCase(), item]));
  find = (token) => {
    const key = token.toLowerCase().replace(/’/g, "'");
    const base = key.split("'")[0];
    const rank = forms[key] || forms[base];
    return byWord.get(key) || list[rank - 1] || byWord.get(base) || null;
  };
  return find;
}

const loadStory = async (id) => lesson("data/" + id);
const mediaUrl = (path) => config.apiBase + path;

module.exports = { loadWords, wordFinder, loadStory, mediaUrl };
