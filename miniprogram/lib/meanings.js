const core = require("./core");
const content = require("./content");
const progress = require("./progress");

/**
 * Words saved from an episode before their meaning in that line was described get it now, in
 * the book and in the waiting sentence. Returns the changed record, or null.
 */
module.exports = async function settle(store, { vocab, listen }) {
  const find = await content.wordFinder();
  let record = { vocab, listen };
  let changed = false;
  for (const id of Object.keys((listen && listen.episodes) || {})) {
    const reviews = core.episodeReviews(id, listen.episodes[id]).filter(({ kind }) => kind === "word");
    if (!reviews.length) continue;
    const { storyId, n } = core.parseEpisodeId(id);
    const episode = (await content.loadStory(storyId)).episodes.find((item) => item.n === n);
    const merges = core.phraseMerges(id, episode, reviews, find, record.vocab);
    if (!merges.length || !progress.record(store, [{ t: "phrases", id, merges }])) continue;
    record = core.applyPhraseMerges(record, id, merges);
    changed = true;
  }
  return changed ? record : null;
};
