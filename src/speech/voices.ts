/** Device voice lists include musical/effect voices labelled as English on macOS. */
const noveltyVoice =
  /(?:^|[\s._(/-])(?:albert|bahh|bad[\s._-]*news|good[\s._-]*news|bells|boing|bubbles|cellos|deranged|hysterical|jester|(?:pipe[\s._-]*)?organ|superstar|trinoids|whisper|wobble|zarvox|fred|ralph|junior|kathy|princess)(?=$|[\s._)/-])/i;
const metadata = (voice: SpeechSynthesisVoice) =>
  `${voice.name ?? ""} ${voice.voiceURI ?? ""}`.normalize("NFKC");
const named = (value: string, name: string) =>
  new RegExp(`(?:^|[\\s._(/-])(?:${name})(?=$|[\\s._)/-])`, "i").test(value);

function priority(voice: SpeechSynthesisVoice): number {
  const value = metadata(voice);
  if (named(value, "samantha")) return 0;
  if (named(value, "alex")) return 10;
  if (named(value, "ava|allison|evan|joelle|nathan|zoe")) return 20;
  if (/microsoft/i.test(value) && /natural/i.test(value)) return 30;
  if (named(value, "daniel")) return 40;
  if (/google.*english/i.test(value)) return 50;
  if (/microsoft/i.test(value)) return 60;
  if (named(value, "karen|moira|tessa|serena")) return 70;
  return voice.default ? 80 : 90;
}

/** Returns a new, deterministic list; never mutates the browser's voice list. */
export function getEnglishVoices(
  voices: readonly SpeechSynthesisVoice[],
): SpeechSynthesisVoice[] {
  return voices
    .filter(
      (voice) =>
        /^en(?:-|_|$)/i.test(voice.lang) && !noveltyVoice.test(metadata(voice)),
    )
    .sort(
      (a, b) =>
        priority(a) - priority(b) ||
        Number(Boolean(b.localService)) - Number(Boolean(a.localService)) ||
        (a.name ?? "").localeCompare(b.name ?? "") ||
        (a.voiceURI ?? "").localeCompare(b.voiceURI ?? ""),
    );
}

/** A removed or unsafe preference falls back to a safe voice, never the engine default. */
export function selectEnglishVoice(
  voices: readonly SpeechSynthesisVoice[],
  preferredVoiceURI?: string,
): SpeechSynthesisVoice | null {
  const candidates = getEnglishVoices(voices);
  return (
    (preferredVoiceURI &&
      candidates.find((voice) => voice.voiceURI === preferredVoiceURI)) ||
    candidates[0] ||
    null
  );
}
