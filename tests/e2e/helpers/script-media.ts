import type { Page } from "@playwright/test";

/** Deterministic API boundary simulation; never presented as real speech quality. */
export async function installScriptSpeech(
  page: Page,
  options: { voiceErrors?: Record<string, string> } = {},
) {
  await page.addInitScript(({ voiceErrors = {} }) => {
    type Utterance = {
      text: string;
      rate: number;
      voice?: { name: string; voiceURI: string } | null;
      onstart?: () => void;
      onend?: () => void;
      onerror?: (e: { error: string }) => void;
    };
    type Recognition = {
      onresult?: (e: unknown) => void;
      onend?: () => void;
      onerror?: (e: { error: string }) => void;
    };
    const state = {
      spoken: [] as {
        text: string;
        rate: number;
        voiceName: string | null;
        voiceURI: string | null;
      }[],
      cancellations: 0,
      current: null as Utterance | null,
      recognition: null as Recognition | null,
      ended: 0,
      capturedEnd: null as (() => void) | null,
      failedEnd: null as (() => void) | null,
      failedError: null as ((e: { error: string }) => void) | null,
      captureSpeechEnd() {
        this.capturedEnd = this.current?.onend ?? null;
      },
      finishCapturedSpeech() {
        this.capturedEnd?.();
      },
      replayFailedEvents() {
        this.failedEnd?.();
        this.failedError?.({ error: "synthesis-failed" });
      },
      failSpeech(error: string) {
        const item = this.current;
        this.current = null;
        item?.onerror?.({ error });
      },
      finishSpeech() {
        const item = this.current;
        this.current = null;
        item?.onend?.();
      },
      recognize(text: string) {
        const result = Object.assign([{ transcript: text, confidence: 0.9 }], {
          isFinal: true,
        });
        this.recognition?.onresult?.({ resultIndex: 0, results: [result] });
      },
      finishRecognition() {
        this.recognition?.onend?.();
      },
    };
    Object.defineProperty(window, "__scriptSpeech", { value: state });
    class FakeUtterance {
      lang = "en-US";
      rate = 1;
      voice = null;
      onstart = null;
      onend = null;
      onerror = null;
      constructor(public text = "") {}
    }
    const synthesis = {
      // Deliberately place Mac novelty voices before ordinary narration voices.
      getVoices: () => [
        {
          name: "Albert",
          lang: "en-US",
          default: true,
          localService: true,
          voiceURI: "test-albert",
        },
        {
          name: "Aaron",
          lang: "en-US",
          default: false,
          localService: true,
          voiceURI: "test-aaron",
        },
        {
          name: "Bahh",
          lang: "en-US",
          default: false,
          localService: true,
          voiceURI: "test-bahh",
        },
        {
          name: "Samantha",
          lang: "en-US",
          default: false,
          localService: true,
          voiceURI: "test-samantha",
        },
        {
          name: "Daniel",
          lang: "en-GB",
          default: false,
          localService: true,
          voiceURI: "test-daniel",
        },
      ],
      speak(item: Utterance) {
        state.current = item;
        state.spoken.push({
          text: item.text,
          rate: item.rate,
          voiceName: item.voice?.name ?? null,
          voiceURI: item.voice?.voiceURI ?? null,
        });
        const error = voiceErrors[item.voice?.voiceURI ?? ""];
        if (error) {
          state.failedEnd = item.onend ?? null;
          state.failedError = item.onerror ?? null;
          queueMicrotask(() => {
            if (state.current !== item) return;
            state.current = null;
            item.onerror?.({ error });
          });
          return;
        }
        item.onstart?.();
      },
      cancel() {
        state.cancellations++;
        state.current = null;
      },
      pause() {},
      resume() {},
      addEventListener() {},
      removeEventListener() {},
      get speaking() {
        return Boolean(state.current);
      },
      get pending() {
        return false;
      },
    };
    class FakeRecognition {
      lang = "en-US";
      continuous = true;
      interimResults = true;
      onresult = null;
      onend = null;
      onerror = null;
      onstart: (() => void) | null = null;
      start() {
        state.recognition = this;
        this.onstart?.();
      }
      stop() {
        state.ended++;
        (this.onend as (() => void) | null)?.();
      }
      abort() {
        state.ended++;
        (this.onend as (() => void) | null)?.();
      }
    }
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      value: FakeUtterance,
      configurable: true,
    });
    Object.defineProperty(window, "speechSynthesis", {
      value: synthesis,
      configurable: true,
    });
    Object.defineProperty(window, "SpeechRecognition", {
      value: FakeRecognition,
      configurable: true,
    });
  }, options);
}

export async function speechState(page: Page) {
  return page.evaluate(() => {
    const state = (
      window as unknown as {
        __scriptSpeech: {
          spoken: {
            text: string;
            rate: number;
            voiceName: string | null;
            voiceURI: string | null;
          }[];
          cancellations: number;
          ended: number;
        };
      }
    ).__scriptSpeech;
    return {
      spoken: state.spoken,
      cancellations: state.cancellations,
      ended: state.ended,
    };
  });
}
