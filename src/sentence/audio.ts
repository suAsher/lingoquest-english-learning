import manifest from "./audio-manifest.json" with { type: "json" };

const files: Record<string, string> = manifest;
/** The recording of a prepared sentence or a practice answer. Empty for any other English. */
export const sentenceAudioUrl = (text: string) =>
  files[text] ? `/media/sentence/${files[text]}.m4a` : "";
