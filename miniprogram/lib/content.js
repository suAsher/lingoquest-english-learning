const config = require("../config");

/** Downloads a content file once and keeps it on the phone; content changes only with releases. */
function fetchJson(path, key) {
  const stored = wx.getStorageSync(key);
  if (stored && stored.version === config.version) return Promise.resolve(stored.data);
  return new Promise((resolve, reject) => {
    wx.request({
      url: config.apiBase + path,
      timeout: 30000,
      success(res) {
        if (res.statusCode !== 200 || !res.data) return reject(new Error("内容下载失败，请稍后重试"));
        try {
          wx.setStorageSync(key, { version: config.version, data: res.data });
        } catch (error) {
          /* Storage full: still usable for this visit. */
        }
        resolve(res.data);
      },
      fail(result) {
        const reason = (result && result.errMsg) || "";
        if (/domain list/.test(reason) && config.env !== "release" && !wx.getStorageSync("lq.debugAsked")) {
          wx.setStorageSync("lq.debugAsked", true);
          wx.setEnableDebug({ enableDebug: true });
        }
        reject(new Error(`网络连接失败，请检查网络后重试${reason ? `（${reason}）` : ""}`));
      },
    });
  });
}

let words = null;
async function loadWords() {
  if (words) return words;
  const tuples = await fetchJson("/content/vocab/words.json", "lq.words");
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
let lookup = null;
async function lookupWord(text) {
  if (!lookup) {
    const [list, forms] = await Promise.all([
      loadWords(), fetchJson("/content/vocab/forms.json", "lq.forms").catch(() => null),
    ]);
    const byWord = new Map(list.map((item) => [item.word.toLowerCase(), item]));
    const find = (token) => {
      const key = token.toLowerCase().replace(/’/g, "'");
      const base = key.split("'")[0];
      const rank = forms && (forms[key] || forms[base]);
      return byWord.get(key) || list[rank - 1] || byWord.get(base) || null;
    };
    if (!forms) return find(text);
    lookup = find;
  }
  return lookup(text);
}

const loadStory = (id) => fetchJson(`/content/listen/${id}.json`, `lq.story.${id}`);
const loadExtras = (id) => fetchJson(`/content/listen/extras/${id}.json`, `lq.extras.${id}`);
const mediaUrl = (path) => config.apiBase + path;

module.exports = { loadWords, lookupWord, loadStory, loadExtras, mediaUrl };
