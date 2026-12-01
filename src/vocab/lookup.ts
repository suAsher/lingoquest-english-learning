import type { VocabWord } from "./types";
import { loadWords } from "./words";

let cache: Promise<(text: string) => VocabWord | null> | null = null;

/**
 * Resolve a word as it appears in a sentence ("meetings", "went") to its entry in the
 * core list. Inflected forms come from the NGSL teaching list (CC BY-SA 4.0).
 */
export function loadLookup(): Promise<(text: string) => VocabWord | null> {
  cache ??= Promise.all([loadWords(), import("./data/forms.json")]).then(
    ([words, module]) => {
      const forms = module.default as Record<string, number>;
      const byWord = new Map(
        words.map((word) => [word.word.toLowerCase(), word]),
      );
      return (text: string) => {
        const key = text.toLowerCase().replace(/’/g, "'");
        const direct = byWord.get(key);
        if (direct) return direct;
        const rank = forms[key] ?? forms[key.split("'")[0]];
        if (rank) return words[rank - 1];
        return byWord.get(key.split("'")[0]) ?? null;
      };
    },
  );
  return cache;
}
