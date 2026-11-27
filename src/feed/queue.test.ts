import { afterEach, describe, expect, it, vi } from "vitest";
afterEach(() => vi.restoreAllMocks());
import { clips } from "../experience/content";
import { buildFeedRound } from "./queue";
import { loadFeedMuted, saveFeedMuted, FEED_SOUND_KEY } from "./preferences";

describe("finite feed rounds", () => {
  it("keeps a fresh first round in source order and does not mutate it", () => {
    expect(buildFeedRound(clips, [], 0)).toEqual(clips);
    expect(clips[0].id).toBe("coffee");
  });
  it("puts unseen material before revisits in the next round", () => {
    const round = buildFeedRound(clips, ["coffee", "plans"], 1);
    expect(
      round.slice(0, 4).every((clip) => !["coffee", "plans"].includes(clip.id)),
    ).toBe(true);
    expect(new Set(round.map((clip) => clip.id)).size).toBe(clips.length);
  });
  it("returns another complete finite review round when everything was watched", () => {
    const round = buildFeedRound(
      clips,
      clips.map((c) => c.id),
      2,
    );
    expect(round).toHaveLength(clips.length);
    expect(new Set(round.map((c) => c.id))).toEqual(
      new Set(clips.map((c) => c.id)),
    );
  });
});
describe("sound choice", () => {
  it("defaults to sound wanted and remembers an explicit mute", () => {
    localStorage.clear();
    expect(loadFeedMuted()).toBe(false);
    saveFeedMuted(true);
    expect(loadFeedMuted()).toBe(true);
    saveFeedMuted(false);
    expect(loadFeedMuted()).toBe(false);
    expect(localStorage.getItem(FEED_SOUND_KEY)).toBe("on");
  });
});

it("degrades safely if reading or writing sound preferences is denied", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("denied");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("denied");
  });
  expect(loadFeedMuted()).toBe(false);
  expect(saveFeedMuted(true)).toBe(false);
});
it("handles an empty finite library", () => {
  expect(buildFeedRound([], [], 1)).toEqual([]);
});
