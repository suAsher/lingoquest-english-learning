import {
  playPracticeSequence,
  registerNarration,
  stopPracticeAudio,
} from "../practice/audio";
import { exampleAudioUrl, wordAudioUrl } from "./engine";
import type { VocabWord } from "./types";

type Notify = (message: string) => void;

/** Falls back to the device voice when the file is missing or the learner is offline. */
export function playWord(word: VocabWord, notify: Notify, slow = false) {
  registerNarration([{ text: word.word, url: wordAudioUrl(word.rank) }]);
  void playPracticeSequence([word.word], notify, slow);
}

export function playExample(word: VocabWord, notify: Notify, slow = false) {
  registerNarration([{ text: word.example, url: exampleAudioUrl(word.rank) }]);
  void playPracticeSequence([word.example], notify, slow);
}

export function playPlacementLine(
  id: number,
  text: string,
  notify: Notify,
  slow = false,
) {
  registerNarration([{ text, url: `/media/vocab/p/${id}.m4a` }]);
  void playPracticeSequence([text], notify, slow);
}

export { stopPracticeAudio as stopVocabAudio };
