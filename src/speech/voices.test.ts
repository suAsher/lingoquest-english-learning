import { describe, expect, it } from "vitest";
import { getEnglishVoices, selectEnglishVoice } from "./voices";
const voice = (name: string, lang = "en-US", extra = {}) =>
  ({
    name,
    lang,
    voiceURI: `com.apple.voice.${name}`,
    localService: true,
    default: false,
    ...extra,
  }) as SpeechSynthesisVoice;
describe("English narration voices", () => {
  it("selects normal narration from novelty-first and actual Aaron-first Mac lists", () => {
    const samantha = voice("Samantha");
    for (const first of ["Albert", "Aaron"])
      expect(
        selectEnglishVoice([
          voice(first),
          voice("Bahh"),
          voice("Daniel", "en-GB"),
          samantha,
        ]),
      ).toBe(samantha);
  });
  it("rejects novelty and robotic voices even with enhanced names or localized labels", () => {
    const names = [
      "Albert",
      "Bahh",
      "Bad News",
      "GoodNews",
      "Bells",
      "Boing",
      "Bubbles",
      "Cellos",
      "Deranged",
      "Hysterical",
      "Jester",
      "Pipe Organ",
      "Superstar",
      "Trinoids",
      "Whisper",
      "Wobble",
      "Zarvox",
      "Fred",
      "Ralph",
      "Junior",
      "Kathy",
      "Princess",
    ];
    expect(
      getEnglishVoices(names.map((n) => voice(`${n} (Enhanced)`))),
    ).toEqual([]);
    expect(
      selectEnglishVoice([
        voice("本地音色", "en-US", {
          voiceURI: "com.apple.speech.synthesis.voice.BadNews",
        }),
      ]),
    ).toBeNull();
  });
  it("never falls back to non-English or unspecified system voice", () => {
    expect(selectEnglishVoice([])).toBeNull();
    expect(
      selectEnglishVoice([
        voice("Tingting", "zh-CN"),
        voice("English", "fr-FR"),
      ]),
    ).toBeNull();
  });
  it("honors an available safe preference and replaces stale or unsafe ones", () => {
    const sam = voice("Samantha"),
      dan = voice("Daniel", "en-GB"),
      bad = voice("Albert");
    expect(selectEnglishVoice([bad, sam, dan], dan.voiceURI)).toBe(dan);
    expect(selectEnglishVoice([bad, sam, dan], bad.voiceURI)).toBe(sam);
    expect(selectEnglishVoice([sam, dan], "removed")).toBe(sam);
  });
  it("supports English locale variants, safe unknown voices and other platforms without mutation", () => {
    const unknown = voice("English narrator", "EN_us"),
      google = voice("Google US English", "en-US", { localService: false }),
      microsoft = voice(
        "Microsoft Jenny Online (Natural) - English (United States)",
        "en-US",
        { localService: false },
      );
    const input = Object.freeze([unknown, google, microsoft]);
    const result = getEnglishVoices(input);
    expect(result).toContain(unknown);
    expect(result[0]).not.toBe(unknown);
    expect(input).toEqual([unknown, google, microsoft]);
    expect(getEnglishVoices(input)).toEqual(result);
    expect(selectEnglishVoice([unknown])).toBe(unknown);
  });
});
it("ranks known natural narration voices and respects a safe system default", () => {
  const unknown = voice("Unknown"),
    preferred = voice("System English", "en-US", { default: true });
  for (const name of [
    "Alex",
    "Ava",
    "Allison",
    "Daniel",
    "Google US English",
    "Microsoft David - English",
    "Karen",
  ]) {
    const normal = voice(name);
    expect(selectEnglishVoice([unknown, preferred, normal])).toBe(normal);
  }
  expect(selectEnglishVoice([unknown, preferred])).toBe(preferred);
  const local = voice("Samantha", "en-US", {
    voiceURI: "local",
    localService: true,
  });
  const remote = voice("Samantha", "en-US", {
    voiceURI: "cloud",
    localService: false,
  });
  expect(selectEnglishVoice([remote, local])).toBe(local);
  expect(
    selectEnglishVoice([{ lang: "en-US" } as SpeechSynthesisVoice]),
  ).toBeTruthy();
  expect(
    selectEnglishVoice([
      voice("Localized", "en-GB", {
        voiceURI: "com.apple.voice.en-GB.PipeOrgan.premium",
      }),
    ]),
  ).toBeNull();
});
it("ties between installed voices have deterministic order and keep distinct URIs selectable", () => {
  const first = voice("Custom English", "en-US", { voiceURI: "custom-a" });
  const second = voice("Custom English", "en-US", { voiceURI: "custom-b" });
  const third = voice("Other English", "en-GB", { voiceURI: "other" });
  expect(getEnglishVoices([third, second, first])).toEqual([
    first,
    second,
    third,
  ]);
  expect(getEnglishVoices([first, second, third])).toEqual([
    first,
    second,
    third,
  ]);
  expect(selectEnglishVoice([first, second], second.voiceURI)).toBe(second);
});
