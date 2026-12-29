// 一份像样的学习记录，用产品自己的函数生成，只给开发者工具里的副本用。
import { createRequire } from "node:module";
const core = createRequire(import.meta.url)("../../miniprogram/lib/core.js");
const today = core.localDate();
const ago = (n) => core.addDays(today, -n);
const at = (n, hour = 12) => new Date(Date.parse(`${ago(n)}T${String(hour).padStart(2, "0")}:00:00+08:00`)).toISOString();

/** halfway：下一集已经打开、听到一半 */
export function seed(halfway = true) {
  let vocab = core.createVocabState();
  vocab = { ...vocab, startRank: 1000 };
  // Every due word is answered on its day, as a steady learner would; a few of today's are left.
  for (let day = 26, rank = 1000; day > 0; day -= 1) {
    for (const due of core.dueRanks(vocab, ago(day))) vocab = core.answer(vocab, due, due % 9 !== 0 || day % 2 === 0, ago(day));
    if (day % 2 === 0) for (let i = 0; i < 5; i += 1, rank += 1) { vocab = core.introduce(vocab, rank, ago(day)); vocab = core.answer(vocab, rank, rank % 7 !== 0, ago(day)); }
  }
  for (const rank of [1240, 1241, 1242]) vocab = core.markKnown(vocab, rank, ago(6));
  let listen, evidence;
  const events = (event) => { listen = core.applyListenEvent(listen, event); };
  const note = (id, slot, ok, day, extra = {}) => { evidence = core.applyEvidence(evidence, { type: "answer", id, slot, ok, ...extra }, at(day)); };
  for (const [id, day, ok] of [["work-1", 12, [true, true]], ["work-2", 9, [true, false]], ["work-3", 5, [false, true]]]) {
    events({ type: "blind", id, day: ago(day), plays: 1, answered: 2, correct: ok.filter(Boolean).length, wrong: ok.flatMap((v, i) => (v ? [] : [i])) });
    ok.forEach((v, i) => note(id, core.evidenceSlot("blind", i), v, day));
    events({ type: "done", id, day: ago(day) });
  }
  note("work-2", core.evidenceSlot("blind", 1), true, 4, { again: true });
  listen = core.applyListenEvent(listen, { type: "review", id: "work-3", kind: "blind", index: 0, label: "Mark 请 Lin 做什么工作？", due: today, day: ago(4) });
  if (halfway) listen = core.applyListenEvent(listen, { type: "open", id: "career-1" });
  let reader;
  const passage = core.readerPassages[0];
  const read = (event, day) => { reader = core.applyReaderEvent(reader, { id: passage.id, ...event }, at(day)); };
  read({ type: "open" }, 8);
  read({ type: "questions", answered: passage.questions.length, correct: 1, choices: passage.questions.map((q, i) => (i ? (q.answer + 1) % q.options.length : q.answer)) }, 8);
  read({ type: "quiet" }, 8);
  passage.questions.forEach((q, i) => note(passage.id, core.evidenceSlot("reader", i), !i, 8));
  const record = { ...core.createInitialProgress(), vocab, listen, reader, evidence };
  return core.serializeProgress(record);
}
/** 听到一半：下一集停在第 6 句，第一题已经选了。 */
export const draft = (id = "career-1") => ({ [`blind.guest.${id}`]: { picks: [], line: 5, plays: 0, seed: 7, early: [] } });
export { core, today, ago };
if (process.argv[1]?.endsWith("mp-seed.mjs")) { const text = seed(); core.parseProgress(text); const v = core.studyToday(core.parseProgress(text), today, 10); console.log(text.length, JSON.stringify({ ...v.vocab, listened: v.listened, reviews: v.reviews.length, m: v.readingTasks.mistakes })); }
