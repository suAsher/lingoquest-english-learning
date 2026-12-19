const core = require("./core");

const draftKey = (owner, id) => "lq.blind." + (owner || "guest") + "." + id;

function hasDraft(key) {
  try {
    const draft = wx.getStorageSync(key);
    // The catalogue validates two questions with three choices each.
    return Array.isArray(draft) && draft.some((x, i) => i < 2 && [0, 1, 2].includes(x));
  } catch {
    return false;
  }
}

function listenAction(owner, id, entry) {
  if (core.canFinishEpisode(entry)) return "继续看原文";
  return hasDraft(draftKey(owner, id)) ? "继续听" : "开始听";
}

// Saving a warm-up word also creates an episode. Prefer real work over
// a newer bookmark, but keep the usual storyline when nothing can resume.
function nextListenId(owner, listen) {
  const open = Object.entries(listen?.episodes || {})
    .filter(([, e]) => !e.done && !e.skipped)
    .sort((a, b) => b[1].lastAt.localeCompare(a[1].lastAt));
  if (!open.length) return core.nextEpisodeId(listen);
  if (open.length === 1 || core.canFinishEpisode(open[0][1])) return open[0][0];
  let keys;
  try {
    if (wx.getStorageInfoSync) keys = new Set(wx.getStorageInfoSync().keys);
  } catch {
    // Without the index, check just this owner's unfinished episodes.
  }
  for (const [id, entry] of open) {
    if (core.canFinishEpisode(entry)) return id;
    const key = draftKey(owner, id);
    if ((!keys || keys.has(key)) && hasDraft(key)) return id;
  }
  return open[0][0];
}

function listenCard(owner, listen) {
  const id = nextListenId(owner, listen);
  if (!id) return null;
  const { storyId, n } = core.parseEpisodeId(id);
  const story = core.listenCatalog.find((item) => item.id === storyId);
  const episode = story?.episodes.find((item) => item.n === n);
  if (!episode) return null;
  const action = listenAction(owner, id, listen?.episodes[id]);
  return {
    id, action, started: action !== "开始听",
    story: story.titleZh, title: `第 ${n} 集 · ${episode.titleZh}`,
  };
}

module.exports = { draftKey, listenAction, nextListenId, listenCard };
