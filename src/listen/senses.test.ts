import { describe, expect, it } from "vitest";
import { tokenize } from "../reader/text";
import { loadLookup } from "../vocab/lookup";
import { listenCatalog } from "./catalog";
import { lineMeanings, savedMeaning, savedWord, unusedSenses } from "./senses";
import { loadStory } from "./stories";

const stories = await Promise.all(
  listenCatalog.map((story) => loadStory(story.id)),
);
const find = await loadLookup();
const lines = stories.flatMap((story) =>
  story.episodes.flatMap((episode) =>
    episode.lines.map((line) => ({
      id: `${story.id}-${episode.n}`,
      en: line.en,
      glossary: episode.glossary,
    })),
  ),
);

/** Taps a word in the published line that contains `text`. */
function tap(text: string, word: string) {
  const line = lines.find((item) => item.en.includes(text))!;
  const meanings = lineMeanings(line.id, line.en, line.glossary);
  const from = line.en.indexOf(text);
  const at = tokenize(line.en).findIndex(
    (token) => token.start >= from && token.text === word,
  );
  return {
    meaning: meanings.get(at),
    saved: savedWord(line.en, meanings, at, find),
    line,
    meanings,
  };
}

describe("meanings in a dialogue line", () => {
  it("fits the words from the retest report", () => {
    expect(tap("Would you be willing", "willing").meaning?.zh).toBe("愿意的");
    expect(tap("provided we get", "provided").meaning?.zh).toBe("只要；前提是");
    expect(tap("still hit March", "hit").meaning?.zh).toContain("赶上三月");
    expect(tap("so straight with me", "straight").meaning?.zh).toContain(
      "坦率",
    );
    expect(tap("cutting corners", "corners").meaning?.term).toBe("cut corners");
  });
  it("tells apart uses of the same word", () => {
    expect(tap("I left it at your", "left").meaning?.zh).toBe("留下；落下");
    expect(tap("I have two left", "left").meaning?.zh).toBe("剩下的");
    expect(tap("then turn left", "left").meaning).toBeUndefined();
    expect(tap("Found it! Someone", "Found").saved?.word).toBe("find");
    expect(tap("in the same building", "building").meaning?.zh).toContain(
      "大楼",
    );
  });
  it("saves one phrase once, whichever of its words is tapped", () => {
    const held = tap("held everything up", "held");
    const up = tap("held everything up", "up");
    expect(held.meaning?.zh).toBe("拖延，耽误");
    expect(up.meaning).toBe(held.meaning);
    expect(held.saved?.word).toBe("hold");
    expect(up.saved?.word).toBe("hold");
  });
  it("offers no dictionary word where none fits", () => {
    expect(tap("Would you be willing", "willing").saved).toBeNull();
    expect(tap("everything", "everything").saved?.word).toBe("everything");
  });
  it("explains words saved before the phrase was kept", () => {
    const { line, meanings } = tap("held everything up", "held");
    for (const word of ["hold", "up"])
      expect(
        savedMeaning(
          line.en,
          meanings,
          { index: find(word)!.rank, label: word },
          find,
        )?.term,
      ).toBe("hold up");
    expect(
      savedMeaning(
        line.en,
        meanings,
        { index: find("payment")!.rank, label: "payment" },
        find,
      ),
    ).toBeNull();
  });
  it("has no use that the published dialogues never say", () => {
    expect(unusedSenses(lines)).toEqual([]);
  });
});
