import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  encodePcmWav,
  recordingToWavBase64,
  supportsPronunciationAudio,
} from "./audio";

const wave = (length = 1600) =>
  Float32Array.from({ length }, (_, i) => Math.sin(i / 8) * 0.2);
const decoded = (duration = 0.1) => ({
  duration,
  length: Math.round(duration * 48000),
  sampleRate: 48000,
  numberOfChannels: 2,
});
let source: ReturnType<typeof decoded>;
let samples: Float32Array;
const close = vi.fn(async () => {});
const connect = vi.fn(),
  start = vi.fn();
const decode = vi.fn(async () => source);
let offlineArgs: number[];
class Decoder {
  decodeAudioData = decode;
  close = close;
}
class Renderer {
  destination = {};
  constructor(...args: number[]) {
    offlineArgs = args;
  }
  createBufferSource() {
    return { buffer: null, connect, start };
  }
  async startRendering() {
    return { getChannelData: () => samples };
  }
}
const blob = () =>
  ({ size: 100, arrayBuffer: async () => new ArrayBuffer(100) }) as Blob;
beforeEach(() => {
  vi.clearAllMocks();
  source = decoded();
  samples = wave();
  decode.mockImplementation(async () => source);
  vi.stubGlobal("AudioContext", Decoder);
  vi.stubGlobal("OfflineAudioContext", Renderer);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it("encodes a canonical bounded PCM16 little-endian WAV without trimming samples", () => {
  const data = encodePcmWav(wave());
  const view = new DataView(data);
  const text = (start: number, count: number) =>
    String.fromCharCode(...new Uint8Array(data, start, count));
  expect(text(0, 4)).toBe("RIFF");
  expect(text(8, 4)).toBe("WAVE");
  expect(text(12, 4)).toBe("fmt ");
  expect(text(36, 4)).toBe("data");
  expect(view.getUint32(4, true)).toBe(data.byteLength - 8);
  expect(view.getUint16(20, true)).toBe(1);
  expect(view.getUint16(22, true)).toBe(1);
  expect(view.getUint32(24, true)).toBe(16000);
  expect(view.getUint32(28, true)).toBe(32000);
  expect(view.getUint16(32, true)).toBe(2);
  expect(view.getUint16(34, true)).toBe(16);
  expect(view.getUint32(40, true)).toBe(3200);
  expect(view.getInt16(44 + 2, true)).toBe(Math.round(wave()[1] * 32767));
});
it("clips floating samples safely and rejects nonfinite values", () => {
  const values = wave();
  values[0] = -2;
  values[1] = 2;
  const view = new DataView(encodePcmWav(values));
  expect(view.getInt16(44, true)).toBe(-32768);
  expect(view.getInt16(46, true)).toBe(32767);
  values[10] = NaN;
  expect(() => encodePcmWav(values)).toThrow(/录音/);
});
it.each([0, 20, 480001])("rejects invalid sample length %i", (length) => {
  expect(() => encodePcmWav(wave(length))).toThrow(/录音|30/);
});
it("rejects silence rather than assigning a pronunciation grade", () => {
  expect(() => encodePcmWav(new Float32Array(1600))).toThrow(/声音|安静|静音/);
});
it("decodes locally and uses an offline mono 16k renderer, then closes the context", async () => {
  const output = await recordingToWavBase64(blob());
  expect(offlineArgs).toEqual([1, 1600, 16000]);
  expect(connect).toHaveBeenCalledTimes(1);
  expect(start).toHaveBeenCalledTimes(1);
  expect(atob(output).slice(0, 4)).toBe("RIFF");
  expect(close).toHaveBeenCalledTimes(1);
});
it.each([0, NaN, 30.01])(
  "rejects decoded duration %s without truncating",
  async (duration) => {
    source = decoded(duration);
    await expect(recordingToWavBase64(blob())).rejects.toThrow(/录音|30/);
    expect(close).toHaveBeenCalledTimes(1);
    expect(start).not.toHaveBeenCalled();
  },
);
it("rejects oversized or empty input before audio decoding", async () => {
  for (const size of [0, 2 * 1024 * 1024 + 1])
    await expect(recordingToWavBase64({ size } as Blob)).rejects.toThrow(
      /录音/,
    );
  expect(decode).not.toHaveBeenCalled();
});
it("aborts before input and after asynchronous decode without rendering", async () => {
  const first = new AbortController();
  first.abort();
  await expect(
    recordingToWavBase64(blob(), first.signal),
  ).rejects.toMatchObject({ name: "AbortError" });
  const controller = new AbortController();
  decode.mockImplementationOnce(async () => {
    controller.abort();
    return source;
  });
  await expect(
    recordingToWavBase64(blob(), controller.signal),
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(start).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalledTimes(1);
});
it("reports unsupported browsers and decode errors without exposing native messages", async () => {
  decode.mockRejectedValueOnce(new Error("private native detail"));
  await expect(recordingToWavBase64(blob())).rejects.toThrow(/转换|读取/);
  expect(close).toHaveBeenCalledTimes(1);
  vi.stubGlobal("OfflineAudioContext", undefined);
  expect(supportsPronunciationAudio()).toBe(false);
  await expect(recordingToWavBase64(blob())).rejects.toThrow(/浏览器/);
});
it("closes and rejects promptly when cancellation interrupts a hung decoder", async () => {
  decode.mockImplementationOnce(() => new Promise(() => {}));
  const controller = new AbortController();
  const promise = recordingToWavBase64(blob(), controller.signal);
  const rejection = expect(promise).rejects.toMatchObject({
    name: "AbortError",
  });
  await Promise.resolve();
  await Promise.resolve();
  controller.abort();
  expect(close).toHaveBeenCalledTimes(1);
  await rejection;
});
it("handles abort coinciding with native rejection without leaking a rejected promise", async () => {
  const controller = new AbortController();
  decode.mockImplementationOnce(async () => {
    controller.abort();
    throw new Error("native decode rejection");
  });
  await expect(
    recordingToWavBase64(blob(), controller.signal),
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(close).toHaveBeenCalledTimes(1);
});
it.each(["decode", "render"])(
  "bounds a hung %s operation to fifteen seconds",
  async (stage) => {
    vi.useFakeTimers();
    if (stage === "decode")
      decode.mockImplementationOnce(() => new Promise(() => {}));
    else
      vi.spyOn(Renderer.prototype, "startRendering").mockImplementationOnce(
        () => new Promise(() => {}),
      );
    let message = "";
    const promise = recordingToWavBase64(blob()).catch((error: Error) => {
      message = error.message;
    });
    await vi.advanceTimersByTimeAsync(15001);
    expect(close).toHaveBeenCalledTimes(1);
    expect(message).toContain("超时");
    await promise;
  },
);
