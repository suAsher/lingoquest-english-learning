import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { speak } from "./ui";
class Utterance {
  voice: SpeechSynthesisVoice | null = null;
  lang = "";
  rate = 1;
  onerror: ((event: { error: string }) => void) | null = null;
  constructor(public text: string) {}
}
let spoken: Utterance[];
let voices: SpeechSynthesisVoice[];
const notify = vi.fn();
beforeEach(() => {
  spoken = [];
  voices = [
    { name: "Albert", lang: "en-US", voiceURI: "Albert" },
    { name: "Samantha", lang: "en-US", voiceURI: "Samantha" },
  ] as SpeechSynthesisVoice[];
  vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
  vi.stubGlobal("speechSynthesis", {
    cancel: vi.fn(),
    getVoices: () => voices,
    speak: (u: Utterance) => spoken.push(u),
  });
  notify.mockClear();
});
afterEach(() => vi.unstubAllGlobals());
it("legacy narration also selects a normal English voice", () => {
  speak("Good morning.", notify);
  expect(spoken[0].voice?.name).toBe("Samantha");
});
it("never delegates novelty-only or empty lists to the engine default", () => {
  for (const list of [[voices[0]], []]) {
    voices = list;
    speak("Good morning.", notify);
  }
  expect(spoken).toHaveLength(0);
  expect(notify).toHaveBeenCalledWith(expect.stringContaining("英语"));
});
it("uses the chosen locale and slow speed, while ignoring cancellation errors", () => {
  voices = [
    { name: "Daniel", lang: "en-GB", voiceURI: "Daniel" },
  ] as SpeechSynthesisVoice[];
  speak("Good morning.", notify, true);
  expect(spoken[0].lang).toBe("en-GB");
  expect(spoken[0].rate).toBeLessThan(0.85);
  spoken[0].onerror?.({ error: "interrupted" });
  spoken[0].onerror?.({ error: "canceled" });
  expect(notify).not.toHaveBeenCalled();
  spoken[0].onerror?.({ error: "synthesis-failed" });
  expect(notify).toHaveBeenCalledWith(expect.stringContaining("朗读未能播放"));
});
it("reports absent or failing engines instead of throwing", () => {
  vi.spyOn(window.speechSynthesis, "getVoices").mockImplementationOnce(() => {
    throw new Error("engine");
  });
  speak("Hello.", notify);
  expect(notify).toHaveBeenCalledWith(expect.stringContaining("暂时不可用"));
  vi.spyOn(window.speechSynthesis, "speak").mockImplementationOnce(() => {
    throw new Error("engine");
  });
  speak("Hello.", notify);
  expect(spoken).toHaveLength(0);
  vi.stubGlobal("SpeechSynthesisUtterance", undefined);
  speak("Hello.", notify);
  expect(notify).toHaveBeenCalledWith(expect.stringContaining("不支持朗读"));
  vi.stubGlobal("speechSynthesis", undefined);
  speak("Hello.", notify);
});
