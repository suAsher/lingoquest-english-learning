/**
 * Ninety seconds with words already met. Words due today come first and their first answer
 * counts as today's review; the rest is extra practice and changes no schedule.
 */
import { distractors, dueRanks, shuffled } from "../vocab/engine";
import type { VocabState, VocabWord } from "../vocab/types";

export const RUSH_SECONDS = 90;
/** Fewer words than this would repeat at once. */
export const RUSH_MIN = 8;
/** The most questions in one round. */
export const RUSH_ROUND = 60;

export type RushKind = "sight" | "recall" | "sound";
export interface RushTask {
  rank: number;
  kind: RushKind;
  /** Answering it is today's review of this word. */
  due: boolean;
  /** Where the right answer stands. Never the same place three times running. */
  place: number;
}
const PLACES = [0, 1, 2, 3];
const KINDS: RushKind[] = ["sight", "recall", "sound"];

export function rushWords(state: VocabState | undefined, today: string) {
  if (!state) return { due: [], more: [] };
  const due = dueRanks(state, today);
  const waiting = new Set(due);
  const more = Object.entries(state.cards)
    // Words only claimed as known are left for their own check.
    .filter(([rank, card]) => !card.pending && !waiting.has(Number(rank)))
    .sort((a, b) => a[1].s - b[1].s || Number(b[0]) - Number(a[0]))
    .map(([rank]) => Number(rank));
  return { due, more };
}

export function rushRound(
  state: VocabState | undefined,
  today: string,
  seed: number,
  quiet: boolean,
): RushTask[] {
  const { due, more } = rushWords(state, today);
  const kinds: RushKind[] = quiet
    ? ["sight", "recall"]
    : ["sight", "sound", "recall"];
  const ranks = [
    ...shuffled(due.slice(0, RUSH_ROUND), seed),
    ...shuffled(more.slice(0, RUSH_ROUND), seed + 7),
  ];
  if (ranks.length < RUSH_MIN) return [];
  const waiting = new Set(due);
  const places: number[] = [];
  return ranks.slice(0, RUSH_ROUND).map((rank, index) => {
    const [a, b] = places.slice(-2);
    const [place] = shuffled(
      a === b ? PLACES.filter((item) => item !== a) : PLACES,
      seed * 61 + index,
    );
    places.push(place);
    return {
      rank,
      kind: kinds[(index + seed) % kinds.length],
      due: waiting.has(rank),
      place,
    };
  });
}

/** The words just missed, in another order. None of them counts as a review again. */
export const rushAgain = (
  ranks: readonly number[],
  seed: number,
  quiet: boolean,
): RushTask[] =>
  shuffled(ranks, seed).map((rank, index) => ({
    rank,
    kind: (quiet ? KINDS.slice(0, 2) : KINDS)[
      (index + seed) % (quiet ? 2 : KINDS.length)
    ],
    due: false,
    place: shuffled(PLACES, seed * 61 + index)[0],
  }));

export function rushOptions(
  task: RushTask,
  words: readonly VocabWord[],
  seed: number,
) {
  const meaning = (rank: number) => words[rank - 1].zh;
  const key = (rank: number) =>
    task.kind === "recall" ? words[rank - 1].word : meaning(rank);
  const ranks = shuffled(
    distractors(task.rank, seed, key, meaning),
    seed + task.rank,
  );
  ranks.splice(task.place, 0, task.rank);
  return ranks.map((rank) => ({ rank, text: key(rank) }));
}

export interface RushScore {
  right: number;
  wrong: number[];
  run: number;
  best: number;
}
export const rushStart = (): RushScore => ({
  right: 0,
  wrong: [],
  run: 0,
  best: 0,
});
export function rushAnswer(
  score: RushScore,
  rank: number,
  ok: boolean,
): RushScore {
  const run = ok ? score.run + 1 : 0;
  return {
    right: score.right + Number(ok),
    wrong:
      ok || score.wrong.includes(rank) ? score.wrong : [...score.wrong, rank],
    run,
    best: Math.max(score.best, run),
  };
}
