import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import useScriptPlayback from "./useScriptPlayback";

class Utterance {
  text: string;
  lang = "";
  rate = 1;
  voice: SpeechSynthesisVoice | null = null;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}
let spoken: Utterance[];
let voices: SpeechSynthesisVoice[];
const events = new EventTarget();
const cancel = vi.fn();
beforeEach(() => {
  vi.useFakeTimers();
  spoken = [];
  voices = [{ lang: "en-US" } as SpeechSynthesisVoice];
  cancel.mockClear();
  vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
  vi.stubGlobal("speechSynthesis", {
    cancel,
    getVoices: () => voices,
    speak: vi.fn((u: Utterance) => spoken.push(u)),
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it("plays an assessment retry word without replacing the saved sentence queue", () => {
  const { result } = renderHook(() =>
    useScriptPlayback({ sentences: ["Hello team.", "We help customers."] }),
  );
  act(() => result.current.play(1, "sentence"));
  const staleEnd = spoken[0].onend;
  act(() => result.current.playText("customers", true));
  expect(spoken[1].text).toBe("customers");
  expect(spoken[1].rate).toBe(0.65);
  act(() => {
    staleEnd?.();
    spoken[1].onend?.();
    vi.runOnlyPendingTimers();
  });
  expect(spoken).toHaveLength(2);
  act(() => result.current.play(1, "sentence"));
  expect(spoken[2].text).toBe("We help customers.");
});
it("queues sentences once, highlights the active sentence and uses a slower English voice", () => {
  const { result } = renderHook(() =>
    useScriptPlayback({ sentences: ["Hello.", "Good morning."] }),
  );
  act(() => result.current.play(0, "all", true));
  expect(spoken[0].rate).toBeLessThan(0.9);
  expect(spoken[0].voice?.lang).toBe("en-US");
  expect(result.current.currentIndex).toBe(0);
  const end = spoken[0].onend;
  act(() => {
    end?.();
    end?.();
    vi.advanceTimersByTime(500);
  });
  expect(spoken.map((u) => u.text)).toEqual(["Hello.", "Good morning."]);
  expect(result.current.currentIndex).toBe(1);
  act(() => spoken[1].onend?.());
  expect(result.current.playing).toBe(false);
});
it("prefers a normal English voice over a Mac novelty voice and respects a safe selected voice", () => {
  voices = [
    { name: "Albert", lang: "en-US", voiceURI: "Albert" },
    { name: "Samantha", lang: "en-US", voiceURI: "Samantha" },
    { name: "Daniel", lang: "en-GB", voiceURI: "Daniel" },
  ] as SpeechSynthesisVoice[];
  const { result, rerender } = renderHook(
    ({ preferredVoiceURI }) =>
      useScriptPlayback({ sentences: ["Hello."], preferredVoiceURI }),
    { initialProps: { preferredVoiceURI: "" } },
  );
  act(() => result.current.play(0, "sentence"));
  expect(spoken[0].voice?.name).toBe("Samantha");
  expect(result.current.voiceName).toBe("Samantha");
  const stale = spoken[0].onend;
  rerender({ preferredVoiceURI: "Daniel" });
  expect(result.current.playing).toBe(false);
  act(() => {
    stale?.();
    vi.runOnlyPendingTimers();
  });
  expect(spoken).toHaveLength(1);
  act(() => result.current.play(0, "sentence"));
  expect(spoken[1].voice?.name).toBe("Daniel");
});
it("does not speak when the only English voice is a Mac novelty voice", () => {
  voices = [
    { name: "Bahh", lang: "en-US", voiceURI: "Bahh" },
  ] as SpeechSynthesisVoice[];
  const { result } = renderHook(() =>
    useScriptPlayback({ sentences: ["Hello."] }),
  );
  act(() => {
    result.current.play(0, "sentence");
    vi.advanceTimersByTime(2100);
  });
  expect(spoken).toHaveLength(0);
  expect(result.current.error).toContain("英语");
});
it("loops only the selected sentence and stop rejects old callbacks", () => {
  const { result } = renderHook(() =>
    useScriptPlayback({ sentences: ["Hello.", "Good morning."] }),
  );
  act(() => result.current.play(1, "loop"));
  act(() => {
    spoken[0].onend?.();
    vi.advanceTimersByTime(500);
  });
  expect(spoken.map((u) => u.text)).toEqual(["Good morning.", "Good morning."]);
  const stale = spoken[1].onend;
  act(() => {
    result.current.stop();
    stale?.();
    vi.runOnlyPendingTimers();
  });
  expect(spoken).toHaveLength(2);
  expect(result.current.currentIndex).toBeNull();
});
it("single sentence playback ends and unavailable voices fail honestly", () => {
  const { result } = renderHook(() =>
    useScriptPlayback({ sentences: ["Hello.", "Good morning."] }),
  );
  act(() => result.current.play(0, "sentence"));
  act(() => spoken[0].onend?.());
  expect(result.current.playing).toBe(false);
  voices = [{ lang: "zh-CN" } as SpeechSynthesisVoice];
  act(() => {
    result.current.play(0, "all");
    vi.advanceTimersByTime(2100);
  });
  expect(result.current.error).toContain("英语");
  expect(spoken).toHaveLength(1);
});
it("waits for voices to load and cancels a pending voice wait on stop", () => {
  voices = [];
  const { result } = renderHook(() =>
    useScriptPlayback({ sentences: ["Hello."] }),
  );
  act(() => result.current.play(0, "all"));
  expect(spoken).toHaveLength(0);
  act(() => {
    voices = [{ lang: "en-GB" } as SpeechSynthesisVoice];
    events.dispatchEvent(new Event("voiceschanged"));
  });
  expect(spoken[0].voice?.lang).toBe("en-GB");
  act(() => {
    voices = [];
    result.current.play(0, "all");
    result.current.stop();
    voices = [{ lang: "en-US" } as SpeechSynthesisVoice];
    events.dispatchEvent(new Event("voiceschanged"));
    vi.runOnlyPendingTimers();
  });
  expect(spoken).toHaveLength(1);
});
it("stops on changed text, suspension, pagehide, update and unmount", () => {
  const { result, rerender, unmount } = renderHook(
    (p: { sentences: string[]; suspended: boolean }) => useScriptPlayback(p),
    { initialProps: { sentences: ["Hello."], suspended: false } },
  );
  act(() => result.current.play(0, "all"));
  rerender({ sentences: ["Another sentence."], suspended: false });
  expect(result.current.playing).toBe(false);
  act(() => result.current.play(0, "all"));
  rerender({ sentences: ["Another sentence."], suspended: true });
  expect(result.current.playing).toBe(false);
  act(() => result.current.play(0, "all"));
  expect(spoken).toHaveLength(2);
  rerender({ sentences: ["Another sentence."], suspended: false });
  for (const event of ["pagehide", "lingoquest:prepare-update"]) {
    act(() => {
      result.current.play(0, "all");
      window.dispatchEvent(new Event(event));
    });
    expect(result.current.playing).toBe(false);
  }
  act(() => result.current.play(0, "all"));
  unmount();
  expect(cancel).toHaveBeenCalled();
});
it("reports missing API, invalid index, speech errors and stalled synthesis", () => {
  const { result } = renderHook(() =>
    useScriptPlayback({ sentences: ["Hello."] }),
  );
  act(() => result.current.play(-1, "all"));
  expect(spoken).toHaveLength(0);
  act(() => result.current.play(0, "all"));
  act(() => spoken[0].onerror?.({ error: "synthesis-failed" }));
  expect(result.current.error).toContain("朗读");
  act(() => {
    result.current.play(0, "all");
    vi.advanceTimersByTime(120_001);
  });
  expect(result.current.playing).toBe(false);
  expect(result.current.error).toContain("朗读");
  vi.stubGlobal("speechSynthesis", undefined);
  act(() => result.current.play(0, "all"));
  expect(result.current.error).toContain("支持");
});
it("chunks an unpunctuated long sentence while preserving its training index", () => {
  const sentence = Array.from({ length: 250 }, (_, i) => `word${i}`).join(" ");
  const { result } = renderHook(() =>
    useScriptPlayback({ sentences: [sentence, "Last sentence."] }),
  );
  act(() => result.current.play(0, "sentence"));
  expect(spoken[0].text.length).toBeLessThanOrEqual(300);
  for (let i = 0; i < 20 && result.current.playing; i++) {
    expect(result.current.currentIndex).toBe(0);
    act(() => {
      spoken.at(-1)?.onend?.();
      vi.advanceTimersByTime(500);
    });
  }
  expect(result.current.playing).toBe(false);
  expect(spoken.length).toBeGreaterThan(1);
  expect(spoken.map((u) => u.text).join(" ")).toBe(sentence);
});
it("handles unavailable engines and a hidden tab without leaving queued speech", () => {
  const { result } = renderHook(() =>
    useScriptPlayback({ sentences: ["Hello."] }),
  );
  act(() => result.current.play(0, "all"));
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  expect(result.current.playing).toBe(false);
  hidden.mockRestore();
  const engine = window.speechSynthesis;
  vi.spyOn(engine, "speak").mockImplementationOnce(() => {
    throw new Error("unavailable");
  });
  act(() => result.current.play(0, "all"));
  expect(result.current.error).toContain("无法开始");
  vi.spyOn(engine, "getVoices").mockImplementationOnce(() => {
    throw new Error("unavailable");
  });
  act(() => result.current.play(0, "all"));
  expect(result.current.error).toContain("音色");
});

const ordinaryVoices = () =>
  [
    { name: "Samantha", voiceURI: "sam", lang: "en-US", localService: true },
    { name: "Daniel", voiceURI: "dan", lang: "en-GB", localService: true },
    { name: "Karen", voiceURI: "kar", lang: "en-AU", localService: true },
    { name: "Moira", voiceURI: "moi", lang: "en-IE", localService: true },
  ] as SpeechSynthesisVoice[];

it.each([
  "voice-unavailable",
  "language-unavailable",
  "synthesis-failed",
  "synthesis-unavailable",
  "network",
])(
  "recovers a %s startup failure using a different local English voice without skipping text",
  (code) => {
    voices = ordinaryVoices();
    const { result } = renderHook(() =>
      useScriptPlayback({ sentences: ["Hello.", "Good morning."] }),
    );
    act(() => result.current.play(0, "all", true));
    const staleEnd = spoken[0].onend;
    const staleError = spoken[0].onerror;
    act(() => {
      spoken[0].onerror?.({ error: code });
      staleEnd?.();
      staleError?.({ error: code });
    });
    expect(result.current.playing).toBe(true);
    expect(spoken).toHaveLength(1);
    act(() => vi.advanceTimersByTime(300));
    expect(spoken).toHaveLength(2);
    expect(spoken[1].text).toBe("Hello.");
    expect(spoken[1].voice?.name).toBe("Daniel");
    expect(spoken[1].rate).toBe(0.65);
    expect(result.current.notice).toContain("Daniel");
    expect(result.current.error).toBe("");
    act(() => {
      spoken[1].onstart?.();
      spoken[1].onend?.();
      staleEnd?.();
      staleError?.({ error: code });
      vi.advanceTimersByTime(300);
    });
    expect(spoken.map((item) => item.text)).toEqual([
      "Hello.",
      "Hello.",
      "Good morning.",
    ]);
    expect(spoken[2].voice?.name).toBe("Daniel");
    expect(result.current.currentIndex).toBe(1);
    act(() => spoken[2].onend?.());
    expect(result.current.playing).toBe(false);
  },
);

it("bounds recovery to three distinct voices across an entire playback", () => {
  voices = ordinaryVoices();
  const { result } = renderHook(() =>
    useScriptPlayback({ sentences: ["Hello."] }),
  );
  act(() => result.current.play(0, "loop"));
  for (let i = 0; i < 3; i++) {
    act(() => {
      spoken.at(-1)?.onerror?.({ error: "voice-unavailable" });
      vi.advanceTimersByTime(300);
    });
  }
  expect(spoken.map((item) => item.voice?.name)).toEqual([
    "Samantha",
    "Daniel",
    "Karen",
  ]);
  expect(result.current.playing).toBe(false);
  expect(result.current.error).toContain("voice-unavailable");
  expect(result.current.notice).toBe("");
  act(() => vi.advanceTimersByTime(120_000));
  expect(spoken).toHaveLength(3);
});

it("refreshes candidates and never falls back to network, novelty, or non-English voices", () => {
  voices = ordinaryVoices();
  const { result } = renderHook(() =>
    useScriptPlayback({ sentences: ["Hello."] }),
  );
  act(() => result.current.play(0, "sentence"));
  voices = [
    { name: "Bahh", voiceURI: "bahh", lang: "en-US", localService: true },
    { name: "Alex", voiceURI: "alex", lang: "en-US", localService: false },
    { name: "Tingting", voiceURI: "zh", lang: "zh-CN", localService: true },
    ordinaryVoices()[2],
  ] as SpeechSynthesisVoice[];
  act(() => {
    spoken[0].onerror?.({ error: "synthesis-failed" });
    vi.advanceTimersByTime(300);
  });
  expect(spoken[1].voice?.name).toBe("Karen");
  voices = voices.slice(0, 3);
  act(() => {
    spoken[1].onerror?.({ error: "synthesis-failed" });
    vi.advanceTimersByTime(300);
  });
  expect(spoken).toHaveLength(2);
  expect(result.current.error).toContain("synthesis-failed");
});

it.each(["voice-unavailable", "synthesis-failed", "network"])(
  "does not repeat a partially spoken sentence after %s",
  (code) => {
    voices = ordinaryVoices();
    const { result } = renderHook(() =>
      useScriptPlayback({ sentences: ["Hello.", "Another."] }),
    );
    act(() => result.current.play(0, "all"));
    act(() => {
      spoken[0].onstart?.();
      spoken[0].onerror?.({ error: code });
      vi.advanceTimersByTime(60_000);
    });
    expect(spoken).toHaveLength(1);
    expect(result.current.playing).toBe(false);
    expect(result.current.error).toContain(code);
  },
);

it.each([
  ["not-allowed", "允许"],
  ["audio-busy", "占用"],
  ["audio-hardware", "输出"],
  ["text-too-long", "过长"],
  ["invalid-argument", "参数"],
])("explains %s without retrying another voice", (code, message) => {
  voices = ordinaryVoices();
  const { result } = renderHook(() =>
    useScriptPlayback({ sentences: ["Hello."] }),
  );
  act(() => result.current.play(0, "sentence"));
  act(() => {
    spoken[0].onerror?.({ error: code });
    vi.advanceTimersByTime(60_000);
  });
  expect(spoken).toHaveLength(1);
  expect(result.current.error).toContain(message);
  expect(result.current.error).toContain(code);
  expect(result.current.playing).toBe(false);
});

it("sanitizes unknown browser errors rather than echoing untrusted event contents", () => {
  voices = ordinaryVoices();
  const { result } = renderHook(() =>
    useScriptPlayback({ sentences: ["Hello."] }),
  );
  act(() => result.current.play(0, "sentence"));
  act(() =>
    spoken[0].onerror?.({ error: "private-script-or-untrusted-content" }),
  );
  expect(result.current.error).toContain("unknown");
  expect(result.current.error).not.toContain("private-script");
  expect(result.current.playing).toBe(false);
});

it.each(["canceled", "interrupted"])(
  "treats %s as a stopped playback, without retry or device failure",
  (code) => {
    voices = ordinaryVoices();
    const { result } = renderHook(() =>
      useScriptPlayback({ sentences: ["Hello."] }),
    );
    act(() => result.current.play(0, "loop"));
    act(() => {
      spoken[0].onerror?.({ error: code });
      vi.advanceTimersByTime(60_000);
    });
    expect(spoken).toHaveLength(1);
    expect(result.current.playing).toBe(false);
    expect(result.current.error).toBe("");
    expect(result.current.notice).toContain("停止");
  },
);

it.each(["stop", "unmount", "suspend", "replace", "hide"])(
  "cancels pending recovery on %s and rejects late callbacks",
  (action) => {
    voices = ordinaryVoices();
    const { result, rerender, unmount } = renderHook(
      ({ suspended }) =>
        useScriptPlayback({ sentences: ["Hello."], suspended }),
      { initialProps: { suspended: false } },
    );
    act(() => result.current.play(0, "sentence"));
    const oldError = spoken[0].onerror;
    const oldEnd = spoken[0].onend;
    act(() => spoken[0].onerror?.({ error: "voice-unavailable" }));
    if (action === "stop") act(() => result.current.stop());
    if (action === "unmount") unmount();
    if (action === "suspend") rerender({ suspended: true });
    if (action === "replace") act(() => result.current.play(0, "sentence"));
    if (action === "hide")
      act(() => window.dispatchEvent(new Event("pagehide")));
    act(() => {
      oldError?.({ error: "voice-unavailable" });
      oldEnd?.();
      vi.advanceTimersByTime(1000);
    });
    expect(spoken).toHaveLength(action === "replace" ? 2 : 1);
  },
);

it("resumes a paused browser engine in the initial click and clears notices on the next play", () => {
  voices = ordinaryVoices();
  const resume = vi.fn();
  Object.assign(window.speechSynthesis, { paused: true, resume });
  const { result } = renderHook(() =>
    useScriptPlayback({ sentences: ["Hello."] }),
  );
  act(() => result.current.play(0, "sentence"));
  expect(resume).toHaveBeenCalledOnce();
  expect(spoken).toHaveLength(1);
  act(() => {
    spoken[0].onerror?.({ error: "synthesis-failed" });
    vi.advanceTimersByTime(300);
    spoken[1].onend?.();
  });
  expect(result.current.notice).toContain("Daniel");
  act(() => result.current.play(0, "sentence"));
  expect(result.current.notice).toBe("");
});

it("clears the in-progress fallback notice on an explicit stop", () => {
  voices = ordinaryVoices();
  const { result } = renderHook(() =>
    useScriptPlayback({ sentences: ["Hello."] }),
  );
  act(() => result.current.play(0, "sentence"));
  act(() => spoken[0].onerror?.({ error: "voice-unavailable" }));
  expect(result.current.notice).toContain("正在尝试");
  act(() => result.current.stop());
  expect(result.current.notice).toBe("");
  act(() => vi.advanceTimersByTime(1000));
  expect(spoken).toHaveLength(1);
});

it("retries only the failed chunk of a long sentence then continues looping the selected sentence", () => {
  voices = ordinaryVoices();
  const sentence = Array.from({ length: 80 }, () => "hello").join(" ");
  const { result } = renderHook(() =>
    useScriptPlayback({ sentences: ["Before.", sentence, "After."] }),
  );
  act(() => result.current.play(1, "loop"));
  act(() => {
    spoken[0].onstart?.();
    spoken[0].onend?.();
    vi.advanceTimersByTime(100);
  });
  expect(spoken).toHaveLength(2);
  const failedChunk = spoken[1].text;
  act(() => {
    spoken[1].onerror?.({ error: "synthesis-failed" });
    vi.advanceTimersByTime(200);
  });
  expect(spoken[2].text).toBe(failedChunk);
  expect(result.current.currentIndex).toBe(1);
  act(() => {
    spoken[2].onstart?.();
    spoken[2].onend?.();
    vi.advanceTimersByTime(450);
  });
  expect(spoken).toHaveLength(4);
  expect(spoken[3].text).toBe(spoken[0].text);
  expect(spoken[3].voice?.name).toBe("Daniel");
  expect(result.current.currentIndex).toBe(1);
});

it("stops with the original native error if refreshing fallback voices fails", () => {
  voices = ordinaryVoices();
  const { result } = renderHook(() =>
    useScriptPlayback({ sentences: ["Hello."] }),
  );
  act(() => result.current.play(0, "sentence"));
  vi.spyOn(window.speechSynthesis, "getVoices").mockImplementationOnce(() => {
    throw new Error("engine unavailable");
  });
  act(() => spoken[0].onerror?.({ error: "synthesis-failed" }));
  expect(result.current.playing).toBe(false);
  expect(result.current.error).toContain("synthesis-failed");
  expect(result.current.notice).toBe("");
});

it("rejects a captured stale start event when the next voice is waiting to start", () => {
  voices = ordinaryVoices();
  const { result } = renderHook(() =>
    useScriptPlayback({ sentences: ["Hello."] }),
  );
  act(() => result.current.play(0, "sentence"));
  const staleStart = spoken[0].onstart;
  act(() => {
    spoken[0].onerror?.({ error: "voice-unavailable" });
    staleStart?.();
    vi.advanceTimersByTime(200);
    spoken[1].onerror?.({ error: "voice-unavailable" });
    staleStart?.();
    vi.advanceTimersByTime(200);
  });
  expect(spoken).toHaveLength(3);
  expect(spoken[2].voice?.name).toBe("Karen");
});
