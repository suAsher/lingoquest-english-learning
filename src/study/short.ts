/**
 * Three minutes, two small steps and no sound: one word that is due (or one new sentence to
 * understand), then one sentence of the learner's own with a pattern not practised yet. The
 * answers go into the usual records. Today's three parts keep their own rules.
 */
import type { Progress } from "../learning/types";
import { isEpisodeId, listenCatalog, episodeId } from "../listen/catalog";
import type { ListenStory } from "../listen/types";
import {
  createVocabState,
  distractors,
  dueRanks,
  needsContext,
  shuffled,
} from "../vocab/engine";
import type { VocabWord } from "../vocab/types";

export const SHORT_TITLE = "只练 3 分钟";
const PATTERNS = 3;

/** Kept on the device for the day, so that a pause does not start over. It holds no text. */
export interface ShortSet {
  day: string;
  /** The due word, or null when a sentence takes its place. */
  word: number | null;
  /** Episode and pattern of the sentence to write. */
  id: string;
  pattern: number;
  /** The step to do next. 3 means finished. */
  step: 1 | 2 | 3;
}

/** The place of a pattern's "say it with other words" question among the pattern drills. */
export const patternIndex = (pattern: number) => pattern * PATTERNS + 1;
const practised = (progress: Progress, id: string, pattern: number) =>
  progress.evidence?.items[id]?.[`p${patternIndex(pattern)}`];

/** A pattern not written before: first from episodes already heard, then from the next one. */
function pickPattern(
  progress: Progress,
  nextId: string | null,
): { id: string; pattern: number } {
  const episodes = progress.listen?.episodes ?? {};
  const heard = Object.entries(episodes)
    .filter(([, entry]) => entry.blind)
    .sort((a, b) => b[1].lastAt.localeCompare(a[1].lastAt))
    .map(([id]) => id);
  const all = listenCatalog.flatMap((story) =>
    story.episodes.map((item) => episodeId(story.id, item.n)),
  );
  const from = Math.max(0, nextId ? all.indexOf(nextId) : 0);
  const order = [
    ...new Set([...heard, ...all.slice(from), ...all.slice(0, from)]),
  ].flatMap((id) =>
    Array.from({ length: PATTERNS }, (_, pattern) => ({ id, pattern })),
  );
  return (
    order.find(
      ({ id, pattern }) =>
        // Drills finished before single questions were recorded also count as practised.
        !episodes[id]?.pattern && !practised(progress, id, pattern)?.first,
    ) ??
    [...order].sort((a, b) => {
      const at = ({ id, pattern }: { id: string; pattern: number }) => {
        const entry = practised(progress, id, pattern);
        return (entry?.last ?? entry?.first)?.at ?? "";
      };
      return at(a).localeCompare(at(b));
    })[0]
  );
}

export function planShort(
  progress: Progress,
  today: string,
  nextId: string | null,
): ShortSet {
  const [word] = dueRanks(progress.vocab ?? createVocabState(), today);
  return {
    day: today,
    word: word ?? null,
    ...pickPattern(progress, nextId),
    step: 1,
  };
}

/** The set saved earlier today. Anything damaged or from another day is simply not there. */
export function savedShort(raw: unknown, today: string): ShortSet | null {
  let value = raw;
  if (typeof raw === "string")
    try {
      value = JSON.parse(raw);
    } catch {
      return null;
    }
  const set = value as ShortSet | null;
  return set &&
    typeof set === "object" &&
    set.day === today &&
    (set.word === null || Number.isInteger(set.word)) &&
    isEpisodeId(set.id) &&
    [0, 1, 2].includes(set.pattern) &&
    [1, 2, 3].includes(set.step)
    ? {
        day: set.day,
        word: set.word,
        id: set.id,
        pattern: set.pattern,
        step: set.step,
      }
    : null;
}

/** Goes on with today's open set, or makes a new one. */
export function openShort(
  progress: Progress,
  today: string,
  nextId: string | null,
  saved: ShortSet | null,
): ShortSet {
  if (saved?.step === 2) return saved;
  // The word may have been reviewed on the vocabulary page in the meantime.
  if (
    saved?.step === 1 &&
    (saved.word === null ||
      dueRanks(progress.vocab ?? createVocabState(), today).includes(
        saved.word,
      ))
  )
    return saved;
  return planShort(progress, today, nextId);
}

/** One line for the entry on Today. */
export function shortNote(
  progress: Progress,
  today: string,
  saved: ShortSet | null,
): string {
  if (saved?.step === 3) return "今天的短练已完成，可以再来一组";
  if (saved?.step === 2) return "第一步做完了，还差写 1 句话";
  return dueRanks(progress.vocab ?? createVocabState(), today).length
    ? "复习 1 个词，写 1 句话，不用出声"
    : "看懂 1 句话，写 1 句话，不用出声";
}

export interface ShortChoice {
  prompt: string;
  /** What is asked about, with a gap or a marked word. */
  text: { text: string; hit?: boolean }[];
  options: { id: number; text: string }[];
  answer: number;
}

const split = (word: VocabWord) =>
  word.example.split(new RegExp(`\\b(${word.form})\\b`));

/** The due word as a question that needs no sound, whatever form its stage would use. */
export function wordChoice(
  rank: number,
  stage: number,
  words: readonly VocabWord[],
  seed: number,
): ShortChoice {
  const word = words[rank - 1];
  const gap = stage >= 2;
  const context = !gap && needsContext(word.word);
  const key = (item: number) =>
    !gap
      ? words[item - 1].zh
      : item === rank
        ? word.form.toLowerCase()
        : words[item - 1].word.toLowerCase();
  const ranks = shuffled(
    [rank, ...distractors(rank, seed, key, (item) => words[item - 1].zh)],
    seed + rank,
  );
  return {
    prompt: gap
      ? "选词填空"
      : context
        ? "这个词在句子里是什么意思？"
        : "这个词是什么意思？",
    text: gap
      ? split(word).map((text) =>
          text === word.form ? { text: "_____", hit: true } : { text },
        )
      : context
        ? split(word).map((text) => ({ text, hit: text === word.form }))
        : [{ text: word.word, hit: true }],
    options: ranks.map((item) => ({ id: item, text: key(item) })),
    answer: rank,
  };
}

/** Without a due word: understand the example that the next step builds on. */
export function sentenceChoice(
  story: Pick<ListenStory, "episodes">,
  n: number,
  pattern: number,
  seed: number,
): ShortChoice {
  const { patterns } = story.episodes.find((item) => item.n === n)!;
  return {
    prompt: "这句话是什么意思？",
    text: [{ text: patterns[pattern].examples[0].en }],
    options: shuffled(
      patterns.map((item, id) => ({ id, text: item.examples[0].zh })),
      seed,
    ),
    answer: pattern,
  };
}
