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
      fail() {
        reject(new Error("网络连接失败，请检查网络后重试"));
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

const loadStory = (id) => fetchJson(`/content/listen/${id}.json`, `lq.story.${id}`);
const mediaUrl = (path) => config.apiBase + path;

module.exports = { loadWords, loadStory, mediaUrl };
