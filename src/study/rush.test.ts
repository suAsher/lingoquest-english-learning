import { describe, expect, it } from "vitest";
import { answer, createVocabState, introduce, shuffled } from "../vocab/engine";
import { loadWords } from "../vocab/words";
import { rushOptions, rushRound } from "./rush";

const words = await loadWords();
const before = "2026-12-26";
const state = Array.from({ length: 60 }, (_, i) => i + 1).reduce(
  (vocab, rank) => answer(introduce(vocab, rank, before), rank, true, before),
  createVocabState(),
);
const even = (counts: number[], share: number) => {
  const total = counts.reduce((sum, n) => sum + n, 0);
  for (const count of counts)
    expect(Math.abs(count / total - 1 / counts.length)).toBeLessThan(share);
};

describe("where the right answer stands", () => {
  it("cannot be guessed in the ninety seconds", () => {
    const counts = [0, 0, 0, 0];
    for (let seed = 1; seed < 99_000; seed += 1117) {
      const places = rushRound(state, "2026-12-28", seed, false).map(
        (task, index) => {
          const options = rushOptions(task, words, seed + index);
          expect(new Set(options.map(({ rank }) => rank)).size).toBe(4);
          return options.findIndex(({ rank }) => rank === task.rank);
        },
      );
      places.forEach((place, i) => {
        counts[place] += 1;
        expect(place === places[i - 1] && place === places[i - 2]).toBe(false);
      });
    }
    even(counts, 0.04);
  });
  it("is spread evenly for small and neighbouring seeds too", () => {
    for (const size of [3, 4]) {
      const counts = Array.from({ length: size }, () => 0);
      const list = counts.map((_, i) => i);
      for (let seed = 1; seed <= 3000; seed++)
        counts[shuffled(list, seed).indexOf(0)] += 1;
      even(counts, 0.04);
    }
  });
});
