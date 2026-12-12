import { stopPracticeAudio } from "../practice/audio";
import { selectEnglishVoice } from "../speech/voices";

export interface PlayItem {
  url: string;
  text: string;
}
type Notify = (message: string) => void;

let token = 0;
let audio: HTMLAudioElement | null = null;
let cancelPending: (() => void) | null = null;
let warned = false;

export function stopListening(): void {
  token += 1;
  cancelPending?.();
  cancelPending = null;
  if (audio) {
    audio.onended = audio.onerror = null;
    audio.pause();
  }
  window.speechSynthesis?.cancel();
}

function speakFallback(
  text: string,
  rate: number,
  mine: number,
): Promise<boolean> {
  return new Promise((resolve) => {
    const synthesis = window.speechSynthesis;
    if (!synthesis || typeof SpeechSynthesisUtterance === "undefined")
      return resolve(false);
    let voice: SpeechSynthesisVoice | null = null;
    try {
      voice = selectEnglishVoice(synthesis.getVoices());
    } catch {
      voice = null;
    }
    if (!voice) return resolve(false);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.9 * rate;
    const finish = (ok: boolean) => {
      utterance.onend = utterance.onerror = null;
      if (mine === token) cancelPending = null;
      resolve(ok && mine === token);
    };
    cancelPending = () => finish(false);
    utterance.onend = () => finish(true);
    utterance.onerror = () => finish(false);
    try {
      synthesis.speak(utterance);
    } catch {
      finish(false);
    }
  });
}

function playOne(item: PlayItem, rate: number, mine: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof Audio === "undefined") return resolve(false);
    const element = audio ?? new Audio();
    audio = element;
    let settled = false;
    const timer = setTimeout(() => finish(false), 20_000);
    const finish = (ok: boolean) => {
      // A delayed play() rejection must not remove the next clip's end handler.
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      element.onended = element.onerror = null;
      cancelPending = null;
      resolve(ok && mine === token);
    };
    cancelPending = () => finish(false);
    element.onended = () => finish(true);
    element.onerror = () => finish(false);
    element.src = item.url;
    element.playbackRate = rate;
    // Keep the voice natural when slowed down or sped up.
    (
      element as HTMLAudioElement & { preservesPitch?: boolean }
    ).preservesPitch = true;
    try {
      element.play()?.catch(() => finish(false));
    } catch {
      finish(false);
    }
  });
}

/**
 * Plays lines in order at the given speed. Resolves true only when every line finished.
 * A missing file (offline) falls back to the device voice once per line.
 */
export async function playLines(
  items: readonly PlayItem[],
  options: {
    rate?: number;
    notify?: Notify;
    onLine?: (index: number) => void;
  } = {},
): Promise<boolean> {
  stopPracticeAudio();
  stopListening();
  const mine = token;
  const rate = options.rate ?? 1;
  for (let index = 0; index < items.length; index++) {
    if (mine !== token) return false;
    options.onLine?.(index);
    let ok = await playOne(items[index], rate, mine);
    if (!ok && mine === token) {
      audio?.pause();
      ok = await speakFallback(items[index].text, rate, mine);
      if (ok && !warned) {
        warned = true;
        options.notify?.("录音暂时无法加载，本句使用了设备朗读。");
      }
    }
    if (!ok) {
      if (mine === token) {
        options.onLine?.(-1);
        options.notify?.(
          "音频和设备朗读均不可用，请检查网络或设备声音设置后重试。",
        );
      }
      return false;
    }
  }
  if (mine === token) options.onLine?.(-1);
  return mine === token;
}
