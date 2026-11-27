import type { Page } from "@playwright/test";

/** Only the capture device is stubbed; the WAV bytes, IndexedDB, reload, playback and export are real. */
export async function syntheticMicrophone(page: Page) {
  await page.addInitScript(() => {
    const bytes = new Uint8Array(8044),
      view = new DataView(bytes.buffer);
    const tag = (offset: number, value: string) => {
      for (let i = 0; i < value.length; i++)
        bytes[offset + i] = value.charCodeAt(i);
    };
    tag(0, "RIFF");
    view.setUint32(4, 8036, true);
    tag(8, "WAVE");
    tag(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, 8000, true);
    view.setUint32(28, 8000, true);
    view.setUint16(32, 1, true);
    view.setUint16(34, 8, true);
    tag(36, "data");
    view.setUint32(40, 8000, true);
    bytes.fill(128, 44);
    class Capture {
      static isTypeSupported() {
        return false;
      }
      state = "inactive";
      mimeType = "audio/wav";
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({
          data: new Blob([bytes], { type: "audio/wav" }),
        });
        this.onstop?.();
      }
    }
    Object.defineProperty(window, "MediaRecorder", {
      configurable: true,
      value: Capture,
    });
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }),
      },
    });
  });
}
