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
    read: saved.read === true,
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
  return plays && line < 0 ? "继续答题" : line < 0 ? "先听一遍" : "继续听";
}

/** How far an episode is that was begun and not handed in, or "" when there is nothing yet. */
function draftText(owner, id) {
  const { storyId, n } = core.parseEpisodeId(id);
  const story = core.listenCatalog.find((item) => item.id === storyId);
  const episode = story && story.episodes.find((item) => item.n === n);
  const { line, plays, picks } = readDraft(draftKey(owner, id));
  const chosen = picks.filter((x, i) => i < 2 && [0, 1, 2].includes(x)).length;
  if (plays > 0) return chosen === 2 ? "听完了，答案选好了，还没提交" : chosen ? `听完了，还有 ${2 - chosen} 题没答` : "听完了，还没答题";
  if (line > 0) return `听到第 ${line + 1} 句，共 ${episode ? episode.lines : 0} 句`;
  return chosen ? "选了答案，还没开始听" : "";
}

/** Where the followed series goes on. What was opened on the way elsewhere does not lead away from it. */
function nextListenId(owner, listen) {
  let keys;
  try {
    if (wx.getStorageInfoSync) keys = new Set(wx.getStorageInfoSync().keys);
  } catch {
    // Without the index, check just this owner's unfinished episodes.
  }
  const begun = (id) => {
    const key = draftKey(owner, id);
    return (!keys || keys.has(key)) && hasDraft(key);
  };
  if (!core.courseOf(listen)) {
    // Nothing heard yet: what was begun, then the purpose chosen at the start.
    const [half] = Object.entries(listen?.episodes || {}).filter(([id, e]) => !e.done && !e.skipped && begun(id))
      .sort((a, b) => b[1].lastAt.localeCompare(a[1].lastAt));
    if (half) return half[0];
    const goal = Object.keys(listen?.episodes || {}).length ? "" : readGoal(owner);
    if (goal && goal !== "skip") return core.episodeId(goal, 1);
  }
  return core.nextEpisodeId(listen, begun);
}

/** A first listen left half done in another series. It stays one tap away. */
function pausedCard(owner, listen, except) {
  const [found] = Object.entries(listen?.episodes || {})
    .filter(([id, entry]) => !entry.done && !entry.skipped && !except.includes(id) && (core.canFinishEpisode(entry) || hasDraft(draftKey(owner, id))))
    .sort((a, b) => b[1].lastAt.localeCompare(a[1].lastAt));
  return found ? listenCard(owner, listen, found[0]) : null;
}

function listenCard(owner, listen, id = nextListenId(owner, listen)) {
  if (!id) return null;
  const { storyId, n } = core.parseEpisodeId(id);
  const story = core.listenCatalog.find((item) => item.id === storyId);
  const episode = story?.episodes.find((item) => item.n === n);
  if (!episode) return null;
  const entry = listen?.episodes[id];
  const action = listenAction(owner, id, entry);
  const { line, plays, picks } = readDraft(draftKey(owner, id));
  return {
    id, action, started: action !== "开始听",
    // Answers chosen before any sound are answers, not listening.
    heard: core.canFinishEpisode(entry) || plays > 0 ? episode.lines : Math.max(0, line),
    chosen: picks.filter((x, i) => i < 2 && [0, 1, 2].includes(x)).length,
    story: story.titleZh, title: `第 ${n} 集 · ${episode.titleZh}`,
    storyId, n, name: episode.titleZh, nameEn: episode.titleEn, lines: episode.lines,
    // Where the first listen stopped, or -1.
    line,
  };
}

/** One pinhole for every sentence heard. An episode heard in full waits for its answers. */
function pinsOf({ heard, lines }) {
  return Array.from({ length: lines }, (_, i) => (i < heard ? "on" : i === heard ? "cur" : ""));
}

/** A word can wait with more than one meaning, so its label is part of the address. */
const reviewUrl = ({ id, kind, index, label, plain }) =>
  `/pages/episode/index?id=${id}&review=${kind}&index=${index}` +
  (kind === "word" ? `&label=${encodeURIComponent(label)}${plain ? "&plain=1" : ""}` : "");

/** A phrase saved in a text comes back on its own page. */
const savedUrl = ({ rank, term }) => `/pages/saved/index?rank=${rank}&term=${encodeURIComponent(term)}&review=1`;

/** What else is due today after this one, so that a round of reviews needs one way in. */
function nextReview(listen, today, done) {
  const rest = core.listenReviews(listen, today).filter((item) => !(item.id === done.id && item.kind === done.kind && item.index === done.index && (item.kind !== "word" || item.label === done.label)));
  return rest.length ? { left: rest.length, url: reviewUrl(rest[0]) } : null;
}

/** Opens a question from the growth page. Practising it again does not need a waiting review. */
function practiceUrl(review, listen) {
  const { id, kind, index, variant } = review;
  const waiting = core.episodeReviews(id, listen && listen.episodes[id])
    .find((item) => item.kind === kind && item.index === index && (kind !== "word" || item.label === review.label));
  return waiting ? reviewUrl(waiting)
    : `/pages/episode/index?id=${id}&review=${kind}&index=${index}&practice=1${variant ? "&variant=" + variant : ""}`;
}

module.exports = { draftText, nextReview, reviewUrl, savedUrl, practiceUrl, goalKey, readGoal, draftKey, readDraft, listenAction, nextListenId, listenCard, pausedCard, pinsOf };
