import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { usePronunciationCapture } from "./usePronunciationCapture";

const audio = vi.hoisted(() => ({
  encode: vi.fn(),
  supported: vi.fn(() => true),
}));
vi.mock("./audio", () => ({
  MAX_RECORDING_BYTES: 2 * 1024 * 1024,
  recordingToWavBase64: audio.encode,
  supportsPronunciationAudio: audio.supported,
}));
class Recorder {
  static items: Recorder[] = [];
  static isTypeSupported = vi.fn((mime: string) => mime.includes("webm"));
  state = "inactive";
  mimeType = "audio/webm";
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(_stream: MediaStream, options?: MediaRecorderOptions) {
    Recorder.items.push(this);
    this.mimeType = options?.mimeType || "audio/mp4";
  }
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({
      data: new Blob(["voice"], { type: this.mimeType }),
    });
    this.onstop?.();
  }
}
const stopTrack = vi.fn();
const stream = {
  getTracks: () => [{ stop: stopTrack }],
} as unknown as MediaStream;
const getUserMedia = vi.fn(async () => stream);
const captured = vi.fn(),
  before = vi.fn(),
  active = vi.fn();
const devices = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
const setup = () =>
  renderHook(
    ({ sessionKey, suspended }) =>
      usePronunciationCapture({
        sessionKey,
        suspended,
        onCaptured: captured,
        onBeforeStart: before,
        onActiveChange: active,
      }),
    { initialProps: { sessionKey: "word:hello", suspended: false } },
  );
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  Recorder.items = [];
  getUserMedia.mockResolvedValue(stream);
  audio.encode.mockResolvedValue("wav-base64");
  audio.supported.mockReturnValue(true);
  Recorder.isTypeSupported.mockImplementation((mime) => mime.includes("webm"));
  vi.stubGlobal("MediaRecorder", Recorder);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  if (devices) Object.defineProperty(navigator, "mediaDevices", devices);
  else Reflect.deleteProperty(navigator, "mediaDevices");
});
it("submits exactly once on explicit finish and releases tracks before conversion", async () => {
  const { result } = setup();
  await act(async () => {
    await result.current.start();
  });
  expect(result.current.phase).toBe("recording");
  expect(before).toHaveBeenCalledTimes(1);
  expect(captured).not.toHaveBeenCalled();
  const late = Recorder.items[0].onstop;
  await act(async () => {
    result.current.finish();
    result.current.finish();
  });
  expect(captured).toHaveBeenCalledExactlyOnceWith("wav-base64");
  expect(stopTrack).toHaveBeenCalled();
  expect(result.current.phase).toBe("idle");
  act(() => late?.());
  expect(captured).toHaveBeenCalledTimes(1);
  expect(active.mock.calls.map((call) => call[0])).toEqual([true, false]);
});
it("finishes within thirty seconds and updates elapsed time", async () => {
  const { result } = setup();
  await act(async () => {
    await result.current.start();
  });
  await act(async () => {
    vi.advanceTimersByTime(2000);
  });
  expect(result.current.elapsed).toBe(2);
  await act(async () => {
    vi.advanceTimersByTime(28000);
  });
  expect(captured).toHaveBeenCalledTimes(1);
  expect(result.current.phase).toBe("idle");
});
it.each(["cancel", "hide", "pagehide", "update", "key", "suspend", "unmount"])(
  "%s discards recording and late stop without submitting",
  async (kind) => {
    const { result, rerender, unmount } = setup();
    await act(async () => {
      await result.current.start();
    });
    const late = Recorder.items[0].onstop;
    act(() => {
      if (kind === "cancel") result.current.cancel();
      if (kind === "hide") {
        vi.spyOn(document, "hidden", "get").mockReturnValue(true);
        document.dispatchEvent(new Event("visibilitychange"));
      }
      if (kind === "pagehide") window.dispatchEvent(new Event("pagehide"));
      if (kind === "update")
        window.dispatchEvent(new Event("lingoquest:prepare-update"));
      if (kind === "key")
        rerender({ sessionKey: "word:world", suspended: false });
      if (kind === "suspend")
        rerender({ sessionKey: "word:hello", suspended: true });
      if (kind === "unmount") unmount();
      late?.();
      vi.runOnlyPendingTimers();
    });
    expect(captured).not.toHaveBeenCalled();
    expect(audio.encode).not.toHaveBeenCalled();
    expect(stopTrack).toHaveBeenCalled();
  },
);
it("ignores late microphone grants after cancel and prevents duplicate starts", async () => {
  let grant!: (stream: MediaStream) => void;
  getUserMedia.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        grant = resolve;
      }),
  );
  const { result } = setup();
  act(() => {
    void result.current.start();
    void result.current.start();
  });
  expect(getUserMedia).toHaveBeenCalledTimes(1);
  expect(result.current.phase).toBe("requesting");
  act(() => result.current.cancel());
  await act(async () => grant(stream));
  expect(Recorder.items).toHaveLength(0);
  expect(stopTrack).toHaveBeenCalled();
  expect(captured).not.toHaveBeenCalled();
});
it("aborts in-flight conversion and never submits old target audio", async () => {
  let resolve!: (data: string) => void;
  audio.encode.mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  const { result, rerender } = setup();
  await act(async () => {
    await result.current.start();
  });
  act(() => result.current.finish());
  expect(result.current.phase).toBe("processing");
  const signal = audio.encode.mock.calls[0][1] as AbortSignal;
  rerender({ sessionKey: "word:world", suspended: false });
  expect(signal.aborted).toBe(true);
  await act(async () => resolve("old"));
  expect(captured).not.toHaveBeenCalled();
  expect(result.current.phase).toBe("idle");
});
it("handles permission failures and unsupported browsers without requesting audio", async () => {
  getUserMedia.mockRejectedValueOnce(
    new DOMException("denied", "NotAllowedError"),
  );
  const { result } = setup();
  await act(async () => {
    await result.current.start();
  });
  expect(result.current.error).toContain("权限");
  expect(result.current.phase).toBe("idle");
  audio.supported.mockReturnValue(false);
  const other = setup();
  expect(other.result.current.supported).toBe(false);
  await act(async () => {
    await other.result.current.start();
  });
  expect(getUserMedia).toHaveBeenCalledTimes(1);
});
it("rejects oversized capture and recorder errors without upload", async () => {
  const { result } = setup();
  await act(async () => {
    await result.current.start();
  });
  act(() =>
    Recorder.items[0].ondataavailable?.({
      data: new Blob([new Uint8Array(2097153)]),
    }),
  );
  expect(result.current.error).toContain("录音");
  expect(captured).not.toHaveBeenCalled();
  await act(async () => {
    await result.current.start();
  });
  act(() => Recorder.items[1].onerror?.());
  expect(result.current.phase).toBe("idle");
  expect(stopTrack).toHaveBeenCalled();
});
it("handles conversion and callback rejection without unhandled promises", async () => {
  const { result } = setup();
  audio.encode.mockRejectedValueOnce(new Error("没有清晰声音"));
  await act(async () => {
    await result.current.start();
  });
  await act(async () => result.current.finish());
  expect(result.current.error).toContain("声音");
  expect(captured).not.toHaveBeenCalled();
  captured.mockRejectedValueOnce(new Error("private remote error"));
  await act(async () => {
    await result.current.start();
  });
  await act(async () => result.current.finish());
  expect(result.current.error).not.toContain("private");
  expect(result.current.phase).toBe("idle");
});
it("supports browser-default MIME when no preferred type is supported and exposes stable controls", async () => {
  Recorder.isTypeSupported.mockReturnValue(false);
  const { result, rerender } = setup();
  const controls = [
    result.current.start,
    result.current.finish,
    result.current.cancel,
  ];
  rerender({ sessionKey: "word:hello", suspended: false });
  expect([
    result.current.start,
    result.current.finish,
    result.current.cancel,
  ]).toEqual(controls);
  await act(async () => {
    await result.current.start();
  });
  await act(async () => result.current.finish());
  expect(captured).toHaveBeenCalledTimes(1);
});
it("rejects an unexpected recorder stop and an empty explicitly-finished clip", async () => {
  const { result } = setup();
  await act(async () => {
    await result.current.start();
  });
  act(() => Recorder.items[0].onstop?.());
  expect(result.current.error).toContain("意外结束");
  expect(captured).not.toHaveBeenCalled();
  await act(async () => {
    await result.current.start();
  });
  const recorder = Recorder.items[1];
  vi.spyOn(recorder, "stop").mockImplementation(() => {
    recorder.state = "inactive";
    recorder.onstop?.();
  });
  act(() => result.current.finish());
  expect(result.current.error).toContain("没有收到录音");
  expect(captured).not.toHaveBeenCalled();
});
it.each([
  ["NotFoundError", "没有找到"],
  ["NotReadableError", "占用"],
  ["UnexpectedError", "无法开始"],
])("reports %s safely and releases active state", async (name, message) => {
  getUserMedia.mockRejectedValueOnce(
    new DOMException("secret native error", name),
  );
  const { result } = setup();
  await act(async () => {
    await result.current.start();
  });
  expect(result.current.error).toContain(message);
  expect(result.current.error).not.toContain("secret");
  expect(result.current.phase).toBe("idle");
});
it("releases the microphone when recorder start or finish throws", async () => {
  vi.spyOn(Recorder.prototype, "start").mockImplementationOnce(() => {
    throw new Error("native");
  });
  const { result } = setup();
  await act(async () => {
    await result.current.start();
  });
  expect(result.current.phase).toBe("idle");
  expect(stopTrack).toHaveBeenCalled();
  await act(async () => {
    await result.current.start();
  });
  vi.spyOn(Recorder.items[1], "stop").mockImplementation(() => {
    throw new Error("native");
  });
  act(() => result.current.finish());
  expect(result.current.phase).toBe("idle");
  expect(result.current.error).toContain("未能完成");
});
it("does not replace a newer state with a late rejected submission", async () => {
  let reject!: (error: Error) => void;
  captured.mockImplementationOnce(
    () =>
      new Promise((_resolve, fail) => {
        reject = fail;
      }),
  );
  const { result, rerender } = setup();
  await act(async () => {
    await result.current.start();
  });
  await act(async () => result.current.finish());
  expect(result.current.phase).toBe("processing");
  rerender({ sessionKey: "new-target", suspended: false });
  await act(async () => reject(new Error("old submission")));
  expect(result.current.error).toBe("");
  expect(result.current.phase).toBe("idle");
});
it("does not acquire the microphone when the pre-start hook cancels", async () => {
  const { result } = setup();
  before.mockImplementationOnce(() => result.current.cancel());
  await act(async () => {
    await result.current.start();
  });
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(result.current.phase).toBe("idle");
});
it("releases a recorder that never dispatches onstop and ignores its eventual late event", async () => {
  const { result } = setup();
  await act(async () => {
    await result.current.start();
  });
  const recorder = Recorder.items[0],
    lateStop = recorder.onstop;
  vi.spyOn(recorder, "stop").mockImplementation(() => {
    recorder.state = "inactive";
  });
  act(() => result.current.finish());
  expect(result.current.phase).toBe("processing");
  act(() => vi.advanceTimersByTime(5001));
  expect(result.current.phase).toBe("idle");
  expect(result.current.error).toContain("超时");
  act(() => lateStop?.());
  expect(captured).not.toHaveBeenCalled();
  expect(stopTrack).toHaveBeenCalled();
});
