/** The mark beside an answer. The first try decides it, and later practice never turns it into a hole. */
module.exports = (entry, ok, help = "看过翻译后答对") => {
  const first = entry && entry.first;
  // The latest try speaks first: with the answer just on the screen, being right is no more than that.
  const now = entry && (entry.last || entry.first);
  const aids = (now && now.aids) || [];
  if (ok && entry && entry.last && aids.includes("hint")) return { seal: "redo", text: "按提示改对" };
  // A new day, but the last try was only hours ago and had shown the answer.
  if (ok && now && now.near && !aids.length) return { seal: "redo", text: "答对了，离上次不到 6 小时" };
  if (ok && now && (now.soon || aids.includes("answer"))) return { seal: "redo", text: "看过答案后答对" };
  if (ok && entry && entry.last && aids.includes("translation")) return { seal: "redo", text: "看过翻译后答对" };
  // Without a judged first try there are only words, no mark.
  if (!first || first.again || first.ok === null) return { text: ok ? "答对了" : "没答对" };
  const alone = !(first.aids && first.aids.length);
  if (!first.ok) return ok ? { seal: "redo", text: "后来答对" } : { seal: "miss", text: "没答对" };
  const text = alone ? "自己答对" : help;
  return { seal: alone ? "own" : "help", text: ok ? text : "第一次" + text + "，这次没答对" };
};
