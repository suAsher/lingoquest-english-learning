import { selectEnglishVoice } from "../speech/voices";
import manifest from "./audio-manifest.json";
import conversations from "../conversation/audio-manifest.json";

type Notify = (message: string) => void;
interface Playback {
  cancelled: boolean;
  audio: HTMLAudioElement | null;
  utterance: SpeechSynthesisUtterance | null;
  cancelLine: (() => void) | null;
}
const normalized = (text: string) =>
  text.normalize("NFKC").replace(/\s+/g, " ").trim();
const sources = new Map(
  [...conversations.entries, ...manifest.entries].map((entry) => [
    normalized(entry.text),
    entry.url,
  ]),
);
let active: Playback | null = null;

/** Lazily loaded features (e.g. the reader) add their narration without growing this bundle. */
export function registerNarration(
  entries: readonly { text: string; url: string }[],
): void {
  for (const entry of entries)
    if (
      /^\/media\/[a-z]+\/[a-f0-9]{24}\.m4a$/.test(entry.url) ||
      /^\/media\/vocab\/[wsp]\/\d{1,4}\.m4a$/.test(entry.url)
    )
      sources.set(normalized(entry.text), entry.url);
}

function releaseMedia(audio: HTMLAudioElement | null) {
  if (!audio) return;
  audio.onended = null;
  audio.onerror = null;
  audio.onplaying = null;
  audio.pause();
}

/** Stops both narration sources and resolves a running sequence as cancelled. */
export function stopPracticeAudio(): void {
  const previous = active;
  active = null;
  if (previous) {
    previous.cancelled = true;
    previous.cancelLine?.();
    releaseMedia(previous.audio);
    if (previous.audio) {
      previous.audio.removeAttribute("src");
      previous.audio.load();
    }
    if (previous.utterance) {
      previous.utterance.onend = null;
      previous.utterance.onerror = null;
    }
  }
  window.speechSynthesis?.cancel();
}

function playLine(
  context: Playback,
  text: string,
  notify: Notify,
  slow: boolean,
): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    let fallingBack = false;
    let timer: ReturnType<typeof setTimeout>;
    const valid = () => !settled && !context.cancelled && active === context;
    const finish = (success: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      releaseMedia(context.audio);
      if (context.utterance) {
        context.utterance.onend = null;
        context.utterance.onerror = null;
      }
      context.cancelLine = null;
      resolve(success);
    };
    context.cancelLine = () => finish(false);
    const fallback = () => {
      if (!valid() || fallingBack) return;
      fallingBack = true;
      clearTimeout(timer);
      releaseMedia(context.audio);
      if (
        !window.speechSynthesis ||
        typeof SpeechSynthesisUtterance === "undefined"
      ) {
        notify("声音暂时无法播放，可以展开字幕继续阅读和练习。");
        finish(false);
        return;
      }
      let voice: SpeechSynthesisVoice | null;
      try {
        voice = selectEnglishVoice(window.speechSynthesis.getVoices());
      } catch {
        notify("无法读取设备英语音色，请检查系统语音设置。");
        finish(false);
        return;
      }
      if (!voice) {
        notify(
          "未找到可用的英语朗读音色，请安装英语声音后重试，也可展开字幕继续阅读。",
        );
        finish(false);
        return;
      }
      notify("示范音频暂时不可用，已改用设备朗读；听不到时可展开字幕继续。");
      const utterance = new SpeechSynthesisUtterance(text);
      context.utterance = utterance;
      utterance.lang = voice.lang;
      utterance.rate = slow ? 0.65 : 0.85;
      utterance.voice = voice;
      utterance.onend = () => {
        if (valid()) finish(true);
      };
      utterance.onerror = () => {
        if (!valid()) return;
        notify("朗读未能播放，请检查声音设置，或展开字幕继续阅读。");
        finish(false);
      };
      timer = setTimeout(() => {
        if (!valid()) return;
        notify("设备朗读未能完成，可以展开字幕继续阅读。");
        finish(false);
        window.speechSynthesis?.cancel();
      }, 60000);
      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        notify("设备朗读暂时不可用，可以展开字幕继续阅读。");
        finish(false);
      }
    };
    const url = sources.get(normalized(text));
    if (!url || typeof Audio === "undefined") {
      fallback();
      return;
    }
    try {
      // Reuse the activated element across dialogue lines on mobile browsers.
      const audio = context.audio ?? new Audio(url);
      context.audio = audio;
      audio.src = url;
      audio.preload = "auto";
      audio.playbackRate = slow ? 0.8 : 1;
      audio.onended = () => {
        if (valid()) finish(true);
      };
      audio.onerror = fallback;
      audio.onplaying = () => {
        if (!valid()) return;
        clearTimeout(timer);
        timer = setTimeout(fallback, 60000);
      };
      timer = setTimeout(fallback, 15000);
      const request = audio.play();
      request?.catch(fallback);
    } catch {
      fallback();
    }
  });
}

/** Returns true only once every line ended; cancellation or failure returns false. */
export async function playPracticeSequence(
  lines: readonly string[],
  notify: Notify,
  slow = false,
): Promise<boolean> {
  stopPracticeAudio();
  const context: Playback = {
    cancelled: false,
    audio: null,
    utterance: null,
    cancelLine: null,
  };
  active = context;
  try {
    for (const line of lines) {
      if (context.cancelled || active !== context) return false;
      if (!normalized(line)) continue;
      if (!(await playLine(context, normalized(line), notify, slow)))
        return false;
    }
    return !context.cancelled;
  } finally {
    if (active === context) {
      releaseMedia(context.audio);
      active = null;
    }
  }
}

export function playPracticeAudio(
  text: string,
  notify: Notify,
  slow = false,
): void {
  void playPracticeSequence([text], notify, slow);
}
