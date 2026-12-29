const core = require("./core");

const draftKey = (owner, id) => "lq.blind." + (owner || "guest") + "." + id;

const EMPTY = { picks: [], line: -1, plays: 0, seed: 0, early: [] };

const goalKey = (owner) => "lq.goal." + (owner || "guest");

/** The series a new learner chose, "skip" when they passed, or "" before the question. */
function readGoal(owner) {
  const goal = wx.getStorageSync(goalKey(owner));
  return goal === "skip" || core.listenCatalog.some((story) => story.id === goal) ? goal : "";
}

/**
 * The unfinished first listen of one episode, kept on this phone only: choices, the sentence to
 * continue from, complete listens and the option order. Up to 0.28.8 it was the choices alone.
 */
function readDraft(key) {
  let saved;
  try {
    saved = wx.getStorageSync(key);
  } catch {
    return EMPTY;
  }
  if (Array.isArray(saved)) return { ...EMPTY, picks: saved };
  if (!saved || !Array.isArray(saved.picks)) return EMPTY;
  const count = (value, fallback) => (Number.isInteger(value) && value >= 0 ? value : fallback);
  return {
    picks: saved.picks,
    line: count(saved.line, -1),
    plays: count(saved.plays, 0),
    seed: count(saved.seed, 0),
    early: Array.isArray(saved.early) ? saved.early : [],
  };
}

function hasDraft(key) {
  const { picks, line, plays } = readDraft(key);
  // The catalogue validates two questions with three choices each.
  return line > 0 || plays > 0 || picks.some((x, i) => i < 2 && [0, 1, 2].includes(x));
}

function listenAction(owner, id, entry) {
  if (core.canFinishEpisode(entry)) return "继续看原文";
  const key = draftKey(owner, id);
  if (!hasDraft(key)) return "开始听";
  const { line, plays } = readDraft(key);
  return plays && line < 0 ? "继续答题" : "继续听";
}

// Saving a warm-up word also creates an episode. Prefer real work over
// a newer bookmark, but keep the usual storyline when nothing can resume.
function nextListenId(owner, listen) {
  const open = Object.entries(listen?.episodes || {})
    .filter(([, e]) => !e.done && !e.skipped)
    .sort((a, b) => b[1].lastAt.localeCompare(a[1].lastAt));
  if (!open.length) {
    const goal = Object.keys(listen?.episodes || {}).length ? "" : readGoal(owner);
    return goal && goal !== "skip" ? core.episodeId(goal, 1) : core.nextEpisodeId(listen);
  }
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

function listenCard(owner, listen, id = nextListenId(owner, listen)) {
  if (!id) return null;
  const { storyId, n } = core.parseEpisodeId(id);
  const story = core.listenCatalog.find((item) => item.id === storyId);
  const episode = story?.episodes.find((item) => item.n === n);
  if (!episode) return null;
  const action = listenAction(owner, id, listen?.episodes[id]);
  return {
    id, action, started: action !== "开始听",
    story: story.titleZh, title: `第 ${n} 集 · ${episode.titleZh}`,
    storyId, n, name: episode.titleZh, nameEn: episode.titleEn, lines: episode.lines,
    // Where the first listen stopped, or -1.
    line: readDraft(draftKey(owner, id)).line,
  };
}

/** One pinhole for every sentence heard. An episode heard in full waits for its answers. */
function pinsOf({ line, lines, action }) {
  const heard = line > 0 ? line : action === "开始听" ? 0 : lines;
  return Array.from({ length: lines }, (_, i) => (i < heard ? "on" : i === heard ? "cur" : ""));
}

/** A word can wait with more than one meaning, so its label is part of the address. */
const reviewUrl = ({ id, kind, index, label, plain }) =>
  `/pages/episode/index?id=${id}&review=${kind}&index=${index}` +
  (kind === "word" ? `&label=${encodeURIComponent(label)}${plain ? "&plain=1" : ""}` : "");

/** Opens a question from the growth page. Practising it again does not need a waiting review. */
function practiceUrl(review, listen) {
  const { id, kind, index, variant } = review;
  const waiting = core.episodeReviews(id, listen && listen.episodes[id])
    .find((item) => item.kind === kind && item.index === index && (kind !== "word" || item.label === review.label));
  return waiting ? reviewUrl(waiting)
    : `/pages/episode/index?id=${id}&review=${kind}&index=${index}&practice=1${variant ? "&variant=" + variant : ""}`;
}

module.exports = { reviewUrl, practiceUrl, goalKey, readGoal, draftKey, readDraft, listenAction, nextListenId, listenCard, pinsOf };
