import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useScriptVoices } from "./useScriptVoices";

const key = "lingoquest-script-voice-uri";
const samantha = {
  name: "Samantha",
  voiceURI: "Samantha",
  lang: "en-US",
} as SpeechSynthesisVoice;
const daniel = {
  name: "Daniel",
  voiceURI: "Daniel",
  lang: "en-GB",
} as SpeechSynthesisVoice;
const albert = {
  name: "Albert",
  voiceURI: "Albert",
  lang: "en-US",
} as SpeechSynthesisVoice;
let voices: SpeechSynthesisVoice[];
let events: EventTarget;
beforeEach(() => {
  localStorage.clear();
  voices = [albert, samantha, daniel];
  events = new EventTarget();
  vi.stubGlobal("speechSynthesis", {
    getVoices: () => voices,
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it("lists normal voices, chooses automatically and persists only a selected voice URI", () => {
  const { result, unmount } = renderHook(() => useScriptVoices());
  expect(result.current.voices.map((v) => v.name)).toEqual([
    "Samantha",
    "Daniel",
  ]);
  expect(result.current.selectedVoice?.name).toBe("Samantha");
  act(() => result.current.chooseVoice("Daniel"));
  expect(result.current.selectedVoice?.name).toBe("Daniel");
  expect(localStorage.getItem(key)).toBe("Daniel");
  expect(localStorage.length).toBe(1);
  unmount();
  const next = renderHook(() => useScriptVoices());
  expect(next.result.current.preferredVoiceURI).toBe("Daniel");
  act(() => next.result.current.chooseVoice(""));
  expect(next.result.current.selectedVoice?.name).toBe("Samantha");
  expect(localStorage.getItem(key)).toBeNull();
});
it("waits for asynchronous voices and safely falls back when a saved voice disappears", () => {
  localStorage.setItem(key, "Daniel");
  voices = [];
  const { result, unmount } = renderHook(() => useScriptVoices());
  expect(result.current.selectedVoice).toBeNull();
  act(() => {
    voices = [samantha, daniel];
    events.dispatchEvent(new Event("voiceschanged"));
  });
  expect(result.current.selectedVoice?.name).toBe("Daniel");
  act(() => {
    voices = [samantha];
    events.dispatchEvent(new Event("voiceschanged"));
  });
  expect(result.current.selectedVoice?.name).toBe("Samantha");
  expect(result.current.unavailablePreference).toBe(true);
  unmount();
  act(() => events.dispatchEvent(new Event("voiceschanged")));
});
it("ignores unsafe persisted and submitted voices and reports denied storage without breaking playback preference", () => {
  localStorage.setItem(key, "Albert");
  const { result } = renderHook(() => useScriptVoices());
  expect(result.current.selectedVoice?.name).toBe("Samantha");
  act(() => result.current.chooseVoice("Albert"));
  expect(result.current.selectedVoice?.name).toBe("Samantha");
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  act(() => result.current.chooseVoice("Daniel"));
  expect(result.current.selectedVoice?.name).toBe("Daniel");
  expect(result.current.notice).toContain("本次");
});
it("handles unavailable synthesis, voice enumeration errors and denied storage reads", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(window.speechSynthesis, "getVoices").mockImplementation(() => {
    throw new Error("engine");
  });
  const { result, unmount } = renderHook(() => useScriptVoices());
  expect(result.current.selectedVoice).toBeNull();
  expect(result.current.notice).toContain("音色");
  unmount();
  vi.stubGlobal("speechSynthesis", undefined);
  const next = renderHook(() => useScriptVoices());
  expect(next.result.current.voices).toEqual([]);
});
