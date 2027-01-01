// The three parts of a day, once finished, stay finished: ten extra words afterwards are extra.
const key = (owner) => "lq.day." + (owner || "guest");
const isDone = (owner, day) => wx.getStorageSync(key(owner)) === day;
function markDone(owner, day) {
  try {
    if (!isDone(owner, day)) wx.setStorageSync(key(owner), day);
  } catch (error) {
    // The record itself still says what was finished.
  }
}

/** "Enough for today", wherever it was said. The day then ends the same way. */
const RESTED = "lq.rested";
const isRested = (day) => wx.getStorageSync(RESTED) === day;
function rest(day) {
  try {
    if (day) wx.setStorageSync(RESTED, day);
    else wx.removeStorageSync(RESTED);
  } catch (error) {
    // The page says goodnight all the same.
  }
}

/** Words answered wrong at their first try today, and whether they were put right since. */
const missKey = (owner) => "lq.vocab.missed." + (owner || "guest");
function missedToday(owner, day) {
  const saved = wx.getStorageSync(missKey(owner));
  return saved && saved.day === day && Array.isArray(saved.list) ? saved.list.filter((item) => item && Number.isInteger(item.rank)) : [];
}
function noteMiss(owner, day, rank, ok, practice = false) {
  const list = missedToday(owner, day);
  const known = list.find((item) => item.rank === rank);
  // Extra practice only changes how a word of the list stands. It adds none.
  if (!known && (ok || practice)) return;
  try {
    // How it stands now, and whether it was right in between.
    wx.setStorageSync(missKey(owner), { day, list: known ? list.map((item) => (item === known ? { rank, ok, ...(known.was || known.ok || ok ? { was: true } : {}) } : item)) : [...list, { rank, ok: false }].slice(-300) });
  } catch (error) {
    // The review plan already knows the word. Only this list is shorter.
  }
}

/** How many words were asked where today. The record itself only knows how many in all. */
const sourceKey = (owner) => "lq.vocab.sources." + (owner || "guest");
function wordSources(owner, day) {
  const saved = wx.getStorageSync(sourceKey(owner));
  const count = (value) => (Number.isInteger(value) && value > 0 ? value : 0);
  return saved && saved.day === day ? { cards: count(saved.cards), rush: count(saved.rush), short: count(saved.short) } : { cards: 0, rush: 0, short: 0 };
}
/** Which words those were, and how the first answer of the day went: { rank: ["rush", true] }. */
function wordPlaces(owner, day) {
  const saved = wx.getStorageSync(sourceKey(owner));
  return saved && saved.day === day && saved.words && typeof saved.words === "object" ? saved.words : {};
}
function noteSource(owner, day, source, rank, ok) {
  const counts = wordSources(owner, day);
  const words = wordPlaces(owner, day);
  try {
    wx.setStorageSync(sourceKey(owner), { day, ...counts, [source]: counts[source] + 1,
      // The first answer stays. A second one on the same day is practice.
      words: rank && !words[rank] ? { ...words, [rank]: [source, Boolean(ok)] } : words });
  } catch (error) {
    // Only the line that says where they came from would be short.
  }
}

/** The group of words being practised, as it stands. Kept on this phone for the day. */
const groupKey = (owner) => "lq.vocab.group." + (owner || "guest");
function readGroup(owner, day) {
  const saved = wx.getStorageSync(groupKey(owner));
  return saved && saved.day === day && Array.isArray(saved.queue) && saved.index > 0 && saved.tally ? saved : null;
}
function keepGroup(owner, group) {
  try {
    if (group) wx.setStorageSync(groupKey(owner), group);
    else wx.removeStorageSync(groupKey(owner));
  } catch (error) {
    // The answers are in the record. Only the place in this group would be lost.
  }
}
const needsAudio = ({ kind }) => kind === "sound" || kind === "build";
/** Reviews put off because they have to be heard. They are still due today. */
const heldSounds = (owner, day) => {
  const group = readGroup(owner, day);
  return group && group.held ? group.queue.slice(group.index).filter((item) => needsAudio(item) && !item.retry).length : 0;
};
/** The vocabulary page opens with what is due, not with where the group was left. */
const REVIEW = "lq.openReview";
const askReview = () => wx.setStorageSync(REVIEW, true);
function takeReview() {
  const wanted = Boolean(wx.getStorageSync(REVIEW));
  if (wanted) wx.removeStorageSync(REVIEW);
  return wanted;
}
/** Words missed in this group still wait to be tried again. */
const isCorrecting = (owner, day) => {
  const group = readGroup(owner, day);
  return Boolean(group && group.queue.slice(group.index).some(({ retry }) => retry));
};
module.exports = { isRested, rest, isDone, markDone, missedToday, noteMiss, noteSource, wordSources, wordPlaces, readGroup, keepGroup, isCorrecting, needsAudio, heldSounds, askReview, takeReview };
