import { describe, expect, it } from "vitest";
import { listenCatalog } from "./catalog";
import { checkArgument, discussionFor } from "./discuss";
import { loadStory } from "./stories";

describe("discussion follow-ups", () => {
  it("covers every episode of the discussion course and points at its evidence", async () => {
    const story = await loadStory("ideas");
    for (const episode of story.episodes) {
      const item = discussionFor(`ideas-${episode.n}`)!;
      expect(episode.lines[item.challenge.line], episode.titleEn).toBeTruthy();
      // The speaker named in the question must be the one who says the evidence.
      const speaker = episode.lines[item.challenge.line].who;
      expect(item.challenge.en.toLowerCase()).toContain(speaker);
      for (const prompt of [item.challenge, ...item.followUps]) {
        expect(prompt.en).toMatch(/[.?]$/);
        expect(prompt.zh).toMatch(/[\u4e00-\u9fff]/);
      }
    }
    const others = listenCatalog.filter((entry) => entry.id !== "ideas");
    expect(others.every((entry) => !discussionFor(`${entry.id}-1`))).toBe(true);
  });
  it("asks for the next missing part and never claims to judge the idea", () => {
    const found = (text: string) =>
      checkArgument(text).parts.map((part) => part.found);
    expect(found("Nurses.")).toEqual([false, false, false]);
    expect(checkArgument("Nurses.").message).toMatch(/看法/);
    expect(found("I think nurses can't work from home.")).toEqual([
      true,
      false,
      false,
    ]);
    const reason =
      "I don’t think everyone can work from home, because nurses need to touch patients.";
    expect(checkArgument(reason).message).toMatch(/例子.*只找提示词/);
    const full = `${reason} For example, my cousin works in a hospital and she can't do her job online.`;
    expect(found(full)).toEqual([true, true, true]);
    expect(checkArgument(full).message).toMatch(/支持你的理由/);
  });
});
