import { stopPracticeAudio } from "../practice/audio";
import { selectEnglishVoice } from "../speech/voices";

export interface PlayItem {
  url: string;
  text: string;
}
type Notify = (message: string) => void;

let token = 0;
let audio: HTMLAudioElement | null = null;
let warned = false;

export function stopListening(): void {
  token += 1;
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
    utterance.onend = () => resolve(mine === token);
    utterance.onerror = () => resolve(false);
    synthesis.speak(utterance);
  });
}

function playOne(item: PlayItem, rate: number, mine: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof Audio === "undefined") return resolve(false);
    const element = audio ?? new Audio();
    audio = element;
    const timer = setTimeout(() => finish(false), 20_000);
    const finish = (ok: boolean) => {
      clearTimeout(timer);
      element.onended = element.onerror = null;
      resolve(ok && mine === token);
    };
    element.onended = () => finish(true);
    element.onerror = () => finish(false);
    element.src = item.url;
    element.playbackRate = rate;
    // Keep the voice natural when slowed down or sped up.
    (
      element as HTMLAudioElement & { preservesPitch?: boolean }
    ).preservesPitch = true;
    element.play()?.catch(() => finish(false));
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
      if (!warned) {
        warned = true;
        options.notify?.(
          "录音暂时加载不了，已改用设备朗读；联网后会恢复原声。",
        );
      }
      ok = await speakFallback(items[index].text, rate, mine);
    }
    if (!ok) {
      if (mine === token) options.onLine?.(-1);
      return false;
    }
  }
  if (mine === token) options.onLine?.(-1);
  return mine === token;
}
