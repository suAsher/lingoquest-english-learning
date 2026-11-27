import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  playPracticeAudio,
  playPracticeSequence,
  stopPracticeAudio,
} from "./audio";
import {
  playConversationAudio,
  stopConversationAudio,
} from "../conversation/audio";
vi.mock("../conversation/audio-manifest.json", () => ({
  default: {
    entries: [
      { text: "Can we meet at three?", url: "/media/conversation/meet.m4a" },
    ],
  },
}));

vi.mock("./audio-manifest.json", () => ({
  default: {
    entries: [
      { text: "Hello.", url: "/media/practice/hello.m4a", voice: "Daniel" },
      {
        text: "Thank you.",
        url: "/media/practice/thanks.m4a",
        voice: "Samantha",
      },
    ],
  },
}));

class MockAudio {
  static instances: MockAudio[] = [];
  src: string;
  preload = "";
  playbackRate = 1;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onloadedmetadata: (() => void) | null = null;
  onplaying: (() => void) | null = null;
  play = vi.fn(() => Promise.resolve());
  pause = vi.fn();
  load = vi.fn();
  removeAttribute = vi.fn();
  constructor(src: string) {
    this.src = src;
    MockAudio.instances.push(this);
  }
}
class MockUtterance {
  lang = "";
  rate = 1;
  voice: unknown;
  onend: (() => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  constructor(public text: string) {}
}
const spoken: MockUtterance[] = [];
const cancel = vi.fn();
const notify = vi.fn();
const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

beforeEach(() => {
  vi.useFakeTimers();
  MockAudio.instances = [];
  spoken.length = 0;
  vi.stubGlobal("Audio", MockAudio);
  vi.stubGlobal("SpeechSynthesisUtterance", MockUtterance);
  vi.stubGlobal("speechSynthesis", {
    cancel,
    getVoices: () => [
      { lang: "en-US", name: "Samantha", voiceURI: "Samantha" },
    ],
    speak: (u: MockUtterance) => spoken.push(u),
  });
  vi.clearAllMocks();
});
afterEach(() => {
  stopPracticeAudio();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("offline practice audio", () => {
  it("plays conversation audio through the same cancellable player", async () => {
    const older = playPracticeSequence(["Hello."], notify);
    playConversationAudio("Can we meet at three?", notify);
    await expect(older).resolves.toBe(false);
    expect(MockAudio.instances.at(-1)?.src).toBe(
      "/media/conversation/meet.m4a",
    );
    expect(spoken).toHaveLength(0);
    stopConversationAudio();
    expect(MockAudio.instances.at(-1)?.pause).toHaveBeenCalled();
  });
  it("plays the bundled phrase with optional slower playback", () => {
    playPracticeAudio(" Hello. ", notify, true);
    expect(MockAudio.instances).toHaveLength(1);
    expect(MockAudio.instances[0].src).toBe("/media/practice/hello.m4a");
    expect(MockAudio.instances[0].playbackRate).toBe(0.8);
    expect(spoken).toHaveLength(0);
  });

  it("plays each line only after the previous line ends", async () => {
    const done = playPracticeSequence(["Hello.", "Thank you."], notify);
    expect(MockAudio.instances).toHaveLength(1);
    MockAudio.instances[0].onended?.();
    await flush();
    expect(MockAudio.instances).toHaveLength(1);
    expect(MockAudio.instances[0].src).toBe("/media/practice/thanks.m4a");
    expect(MockAudio.instances[0].play).toHaveBeenCalledTimes(2);
    MockAudio.instances[0].onended?.();
    await expect(done).resolves.toBe(true);
  });

  it("cancels a sequence without starting its remaining lines", async () => {
    const done = playPracticeSequence(["Hello.", "Thank you."], notify);
    const lateEnd = MockAudio.instances[0].onended;
    stopPracticeAudio();
    lateEnd?.();
    await expect(done).resolves.toBe(false);
    expect(MockAudio.instances).toHaveLength(1);
    expect(MockAudio.instances[0].pause).toHaveBeenCalled();
  });

  it("replaces older playback and ignores its late media errors", async () => {
    const first = playPracticeSequence(["Hello."], notify);
    const staleError = MockAudio.instances[0].onerror;
    playPracticeAudio("Thank you.", notify);
    staleError?.();
    await expect(first).resolves.toBe(false);
    expect(MockAudio.instances[0].pause).toHaveBeenCalled();
    expect(spoken).toHaveLength(0);
    expect(notify).not.toHaveBeenCalled();
  });

  it("falls back to device speech when local media cannot play, once", async () => {
    const done = playPracticeSequence(["Hello."], notify);
    const fail = MockAudio.instances[0].onerror;
    fail?.();
    fail?.();
    expect(spoken).toHaveLength(1);
    expect(spoken[0].text).toBe("Hello.");
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("设备朗读"));
    spoken[0].onend?.();
    await expect(done).resolves.toBe(true);
  });

  it("reports unsupported speech and resolves without blocking reading", async () => {
    vi.stubGlobal("speechSynthesis", undefined);
    const done = playPracticeSequence(["A new expression."], notify);
    await expect(done).resolves.toBe(false);
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("阅读"));
  });

  it("ends a stalled media request with the fallback rather than waiting forever", async () => {
    const done = playPracticeSequence(["Hello."], notify);
    await vi.advanceTimersByTimeAsync(15000);
    expect(spoken).toHaveLength(1);
    stopPracticeAudio();
    await expect(done).resolves.toBe(false);
  });

  it("a speech error resolves false and cannot advance the sequence", async () => {
    const done = playPracticeSequence(["Unbundled line.", "Hello."], notify);
    spoken[0].onerror?.({ error: "voice-unavailable" });
    await expect(done).resolves.toBe(false);
    expect(MockAudio.instances).toHaveLength(0);
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("声音设置"));
  });

  it("empty sequences finish without requesting media", async () => {
    await expect(playPracticeSequence([], notify)).resolves.toBe(true);
    await expect(playPracticeSequence(["   "], notify)).resolves.toBe(true);
    expect(MockAudio.instances).toHaveLength(0);
  });

  it("handles a rejected play promise and a hanging device voice", async () => {
    class RejectedAudio extends MockAudio {
      constructor(src: string) {
        super(src);
        this.play = vi.fn(() => Promise.reject(new Error("blocked")));
      }
    }
    vi.stubGlobal("Audio", RejectedAudio);
    const done = playPracticeSequence(["Hello."], notify);
    await flush();
    expect(spoken).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(60000);
    await expect(done).resolves.toBe(false);
    expect(cancel).toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("未能完成"));
  });

  it("allows playback to continue beyond loading timeout once playback begins", async () => {
    const done = playPracticeSequence(["Hello."], notify);
    MockAudio.instances[0].onplaying?.();
    await vi.advanceTimersByTimeAsync(16000);
    expect(spoken).toHaveLength(0);
    MockAudio.instances[0].onended?.();
    await expect(done).resolves.toBe(true);
  });

  it("handles device speech throwing synchronously", async () => {
    vi.stubGlobal("speechSynthesis", {
      cancel,
      getVoices: () => [{ lang: "en-GB", name: "English" }],
      speak: () => {
        throw new Error("unavailable");
      },
    });
    await expect(
      playPracticeSequence(["Unbundled."], notify, true),
    ).resolves.toBe(false);
    expect(notify).toHaveBeenCalledWith(
      expect.stringContaining("设备朗读暂时不可用"),
    );
  });
});

it("uses a normal English voice when fallback starts on a Mac novelty-first list", () => {
  const novelty = { lang: "en-US", name: "Albert", voiceURI: "Albert" };
  const narrator = { lang: "en-US", name: "Samantha", voiceURI: "Samantha" };
  vi.spyOn(window.speechSynthesis, "getVoices").mockReturnValue([
    novelty,
    narrator,
  ] as SpeechSynthesisVoice[]);
  playPracticeAudio("Unbundled narration.", notify);
  expect(spoken[0].voice).toBe(narrator);
});
it("does not fall back to an implicit default when only novelty voices exist", async () => {
  vi.spyOn(window.speechSynthesis, "getVoices").mockReturnValue([
    { lang: "en-US", name: "Bahh", voiceURI: "Bahh" },
  ] as SpeechSynthesisVoice[]);
  await expect(
    playPracticeSequence(["Unbundled narration."], notify),
  ).resolves.toBe(false);
  expect(spoken).toHaveLength(0);
  expect(notify).toHaveBeenCalledWith(expect.stringContaining("英语"));
});
it("reports voice-list failures without a hanging fallback or uncaught error", async () => {
  vi.spyOn(window.speechSynthesis, "getVoices").mockImplementationOnce(() => {
    throw new Error("engine");
  });
  await expect(playPracticeSequence(["Unbundled."], notify)).resolves.toBe(
    false,
  );
  expect(spoken).toHaveLength(0);
  expect(notify).toHaveBeenCalledWith(
    expect.stringContaining("无法读取设备英语音色"),
  );
});
