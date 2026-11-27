export const PRONUNCIATION_SAMPLE_RATE = 16000;
export const MAX_PRONUNCIATION_SECONDS = 30;
export const MAX_RECORDING_BYTES = 2 * 1024 * 1024;

type AudioWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
  webkitOfflineAudioContext?: typeof OfflineAudioContext;
};
const constructors = () => ({
  Decoder: window.AudioContext ?? (window as AudioWindow).webkitAudioContext,
  Renderer:
    window.OfflineAudioContext ??
    (window as AudioWindow).webkitOfflineAudioContext,
});
export const supportsPronunciationAudio = () => {
  const { Decoder, Renderer } = constructors();
  return typeof Decoder === "function" && typeof Renderer === "function";
};
function checkAbort(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("已取消录音处理", "AbortError");
}

/** Canonical PCM16 WAV. No trimming: the provider must hear the whole captured clip. */
export function encodePcmWav(samples: Float32Array): ArrayBuffer {
  if (
    samples.length < 1600 ||
    samples.length > PRONUNCIATION_SAMPLE_RATE * MAX_PRONUNCIATION_SECONDS
  )
    throw new Error("录音需要在 0.1 到 30 秒之间，请缩短句子后重新跟读。");
  let energy = 0;
  for (const sample of samples) {
    if (!Number.isFinite(sample)) throw new Error("录音数据无效，请重新跟读。");
    energy += sample * sample;
  }
  if (Math.sqrt(energy / samples.length) < 0.0001)
    throw new Error("没有收到足够的声音，请靠近麦克风重新跟读。");
  const data = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(data);
  const label = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++)
      view.setUint8(offset + i, value.charCodeAt(i));
  };
  label(0, "RIFF");
  view.setUint32(4, data.byteLength - 8, true);
  label(8, "WAVE");
  label(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, PRONUNCIATION_SAMPLE_RATE, true);
  view.setUint32(28, PRONUNCIATION_SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  label(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((value, index) => {
    const sample = Math.max(-1, Math.min(1, value));
    view.setInt16(
      44 + index * 2,
      Math.round(sample * (sample < 0 ? 32768 : 32767)),
      true,
    );
  });
  return data;
}

function base64(data: ArrayBuffer) {
  const bytes = new Uint8Array(data);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 16384)
    binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(binary);
}

function waitForAudio<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const aborted = () =>
      reject(new DOMException("已取消录音处理", "AbortError"));
    if (signal.aborted) aborted();
    else signal.addEventListener("abort", aborted, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", aborted);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", aborted);
        reject(error);
      },
    );
  });
}

/** Browser-generated compressed capture is decoded/resampled locally; no network here. */
export async function recordingToWavBase64(
  blob: Blob,
  signal?: AbortSignal,
): Promise<string> {
  checkAbort(signal);
  if (!blob.size || blob.size > MAX_RECORDING_BYTES)
    throw new Error("录音为空或过大，请缩短句子后重试。");
  const { Decoder, Renderer } = constructors();
  if (!Decoder || !Renderer)
    throw new Error(
      "这个浏览器暂不支持跟读音频处理，请使用新版 Chrome、Edge 或 Safari。",
    );
  let context: AudioContext | undefined;
  let source: AudioBufferSourceNode | undefined;
  let released = false,
    timedOut = false;
  const controller = new AbortController();
  const abort = () => controller.abort();
  const release = () => {
    if (released) return;
    released = true;
    try {
      source?.stop();
      source?.disconnect();
    } catch {
      /* The offline source may already have ended. */
    }
    // Never await an engine cleanup promise: a broken decoder must not hold the UI open.
    try {
      void context?.close().catch(() => {});
    } catch {
      /* Best-effort native cleanup. */
    }
  };
  signal?.addEventListener("abort", abort, { once: true });
  controller.signal.addEventListener("abort", release, { once: true });
  const deadline = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 15000);
  try {
    context = new Decoder();
    const bytes = await waitForAudio(blob.arrayBuffer(), controller.signal);
    checkAbort(controller.signal);
    const decoded = await waitForAudio(
      context.decodeAudioData(bytes),
      controller.signal,
    );
    checkAbort(controller.signal);
    if (
      !Number.isFinite(decoded.duration) ||
      decoded.duration < 0.1 ||
      decoded.duration > MAX_PRONUNCIATION_SECONDS
    )
      throw new Error("录音需要在 0.1 到 30 秒之间，请缩短句子后重新跟读。");
    const renderer = new Renderer(
      1,
      Math.round(decoded.duration * PRONUNCIATION_SAMPLE_RATE),
      PRONUNCIATION_SAMPLE_RATE,
    );
    source = renderer.createBufferSource();
    source.buffer = decoded;
    source.connect(renderer.destination);
    source.start();
    const rendered = await waitForAudio(
      renderer.startRendering(),
      controller.signal,
    );
    checkAbort(controller.signal);
    return base64(encodePcmWav(rendered.getChannelData(0)));
  } catch (error) {
    if (timedOut) throw new Error("录音处理超时，请重新跟读。");
    if (signal?.aborted) throw new DOMException("已取消录音处理", "AbortError");
    if (
      error instanceof Error &&
      /^(录音需要|录音数据无效|没有收到足够的声音)/.test(error.message)
    )
      throw error;
    throw new Error("无法转换这次录音，请重新跟读或换用新版浏览器。");
  } finally {
    clearTimeout(deadline);
    signal?.removeEventListener("abort", abort);
    controller.signal.removeEventListener("abort", release);
    release();
  }
}
