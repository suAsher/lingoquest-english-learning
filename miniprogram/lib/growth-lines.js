// The sentence behind "句型 · 第 5 题", so that looking back is also a look at the English itself.
const core = require("./core");
const content = require("./content");

/** By key: { zh, en }. Questions without a sentence of their own are left out. */
module.exports = async function lines(items) {
  const found = {};
  for (const item of items) {
    if (!item.review) continue;
    try {
      const { storyId, n } = core.parseEpisodeId(item.review.id);
      const story = await content.loadStory(storyId);
      const line = core.itemLine(item, story.episodes.find((episode) => episode.n === n));
      if (line) found[item.key] = line;
    } catch (error) {
      // The place still says which question it was.
    }
  }
  return found;
};
