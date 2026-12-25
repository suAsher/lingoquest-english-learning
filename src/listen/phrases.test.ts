import { describe, expect, it } from "vitest";
import { tokenize } from "../reader/text";
import { listenCatalog } from "./catalog";
import { phraseTokens } from "./phrases";
import { loadStory } from "./stories";

const stories = await Promise.all(
  listenCatalog.map((story) => loadStory(story.id)),
);

/** The term shown when a learner taps `word` in `line`. */
const tap = (line: string, word: string, terms: string[]) =>
  phraseTokens(
    line,
    terms.map((term) => ({ term, zh: term })),
  ).get(tokenize(line).findIndex((token) => token.text === word))?.term;

describe("phraseTokens", () => {
  it("opens the phrase from any of its words in the kick-off meeting", () => {
    const kickOff = stories.find((story) => story.id === "career")!.episodes[0];
    const shown = (word: string) => {
      const line = kickOff.lines.find((item) =>
        tokenize(item.en).some((token) => token.text === word),
      )!;
      const at = tokenize(line.en).findIndex((token) => token.text === word);
      return phraseTokens(line.en, kickOff.glossary).get(at)?.zh;
    };
    expect(shown("held")).toBe("拖延，耽误");
    expect(shown("look")).toBe("调查，研究");
  });
  it("keeps the plain word when the phrase is not used", () => {
    const terms = ["hold up", "look into", "put on (an event)"];
    expect(tap("Please hold my bag.", "hold", terms)).toBeUndefined();
    expect(tap("Look at this picture.", "Look", terms)).toBeUndefined();
    expect(tap("We'd put your shop's name on it.", "put", terms)).toBe(
      undefined,
    );
    expect(tap("Last time it held everything up.", "everything", terms)).toBe(
      undefined,
    );
  });
  it("accepts inflected, separated and possessive forms", () => {
    expect(tap("We've rolled it back.", "back", ["roll back"])).toBe(
      "roll back",
    );
    expect(tap("I'll copy your team on it.", "copy", ["copy someone on"])).toBe(
      "copy someone on",
    );
    expect(
      tap("You made a real difference.", "made", ["make a difference"]),
    ).toBe("make a difference");
    expect(
      tap("Can I sign up for it?", "sign", ["sign up", "sign up for"]),
    ).toBe("sign up for");
  });
  it("reaches the published glossary, apart from words the dialogue never says", () => {
    const missing = stories.flatMap((story) =>
      story.episodes.flatMap((episode) => {
        const shown = new Set(
          episode.lines.flatMap((line) => [
            ...phraseTokens(line.en, episode.glossary).values(),
          ]),
        );
        return episode.glossary
          .filter((entry) => !shown.has(entry))
          .map((entry) => `${story.id}-${episode.n} ${entry.term}`);
      }),
    );
    expect(missing.sort()).toEqual([
      "career-1 kick-off meeting",
      "career-2 hit a deadline",
      "career-3 time zone",
      "career-4 feedback",
      "career-8 performance review",
      "community-4 donation",
      "community-8 What's in it for me?",
      "health-9 follow-up",
    ]);
  });
});
