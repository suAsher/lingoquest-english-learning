const core = require("./core");

const draftKey = (owner, id) => "lq.blind." + (owner || "guest") + "." + id;

// A word saved from warm-up also creates an episode entry. Only an answer
// or a submitted listen gives the learner something to resume.
function listenAction(owner, id, entry) {
  if (core.canFinishEpisode(entry)) return "继续看原文";
  const draft = wx.getStorageSync(draftKey(owner, id));
  return Array.isArray(draft) && draft.some((x) => Number.isInteger(x) && x >= 0)
    ? "继续听"
    : "开始听";
}

module.exports = { draftKey, listenAction };
