import type { VocabTuple, VocabWord } from "./types";

let cache: Promise<VocabWord[]> | null = null;

/** The word list is a separate chunk: only the vocabulary pages pay for it. */
export function loadWords(): Promise<VocabWord[]> {
  cache ??= import("./data/words.json").then((module) =>
    (module.default as unknown as VocabTuple[]).map(
      ([word, ipa, zh, example, form, exampleZh, def], index) => ({
        rank: index + 1,
        word,
        ipa,
        zh,
        example,
        form,
        exampleZh,
        def: def ?? "",
      }),
    ),
  );
  return cache;
}
