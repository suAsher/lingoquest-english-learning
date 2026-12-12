import { afterEach, expect, it, vi } from "vitest";
import { playLines, stopListening } from "./player";

vi.mock("../practice/audio", () => ({ stopPracticeAudio: vi.fn() }));
const item = { url: "/test.m4a", text: "Hello" };

afterEach(() => {
  stopListening();
  vi.unstubAllGlobals();
});

it("cancels an interrupted listen immediately and keeps the new clip playable after a late error", async () => {
  let reject: (reason: Error) => void = () => {};
  const pending = new Promise<void>((_, fail) => {
    reject = fail;
  });
  let clip!: MockAudio;
  class MockAudio {
    constructor() {
      clip = this;
    }
    play = vi.fn().mockReturnValueOnce(pending).mockResolvedValue(undefined);
    pause = vi.fn();
    onended: (() => void) | null = null;
  }
  vi.stubGlobal("Audio", MockAudio);
  const first = playLines([item]);
  const second = playLines([item]);
  expect(await first).toBe(false);
  reject(new Error("cancelled"));
  await Promise.resolve();
  expect(clip.onended).toBeTypeOf("function");
  clip.onended!();
  expect(await second).toBe(true);
});

it("reports a failure instead of claiming a fallback voice played", async () => {
  vi.stubGlobal("Audio", undefined);
  vi.stubGlobal("speechSynthesis", undefined);
  const notify = vi.fn();
  expect(await playLines([item], { notify })).toBe(false);
  expect(notify).toHaveBeenCalledWith(expect.stringContaining("均不可用"));
});
