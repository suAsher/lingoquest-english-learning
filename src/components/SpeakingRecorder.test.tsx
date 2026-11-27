import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SpeakingRecorder, { recordingFilename } from "./SpeakingRecorder";

class FakeRecorder {
  static instances: FakeRecorder[] = [];
  static isTypeSupported = vi.fn((mime: string) =>
    mime.startsWith("audio/webm"),
  );
  state: RecordingState = "inactive";
  mimeType: string;
  options?: MediaRecorderOptions;
  ondataavailable: ((event: BlobEvent) => void) | null = null;
  onstop: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  start = vi.fn(() => {
    this.state = "recording";
  });
  stop = vi.fn(() => {
    this.state = "inactive";
    this.emit(new Blob(["recorded voice"], { type: this.mimeType }));
    this.onstop?.(new Event("stop"));
  });
  constructor(_stream: MediaStream, options?: MediaRecorderOptions) {
    this.options = options;
    this.mimeType = options?.mimeType ?? "audio/mp4";
    FakeRecorder.instances.push(this);
  }
  emit(data: Blob) {
    this.ondataavailable?.({ data } as BlobEvent);
  }
}
const props = {
  prompt: "Introduce yourself.",
  filename: "introductions",
  maxSeconds: 30,
};
const originalDevices = Object.getOwnPropertyDescriptor(
  navigator,
  "mediaDevices",
);
const originalCreate = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
const originalRevoke = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");
const createURL = vi.fn();
const revokeURL = vi.fn();
let tracks: Array<{ stop: ReturnType<typeof vi.fn> }>;
let getUserMedia: ReturnType<typeof vi.fn>;
function stream() {
  const track = { stop: vi.fn() };
  tracks.push(track);
  return { getTracks: () => [track] } as unknown as MediaStream;
}
async function start() {
  fireEvent.click(screen.getByRole("button", { name: "开始录音" }));
  await screen.findByRole("button", { name: "停止录音" });
  return FakeRecorder.instances.at(-1)!;
}
beforeEach(() => {
  tracks = [];
  FakeRecorder.instances = [];
  FakeRecorder.isTypeSupported
    .mockReset()
    .mockImplementation((mime) => mime.startsWith("audio/webm"));
  getUserMedia = vi.fn().mockImplementation(async () => stream());
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  });
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  createURL
    .mockReset()
    .mockImplementation(() => `blob:recording-${createURL.mock.calls.length}`);
  revokeURL.mockReset();
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: createURL,
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: revokeURL,
  });
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  if (originalDevices)
    Object.defineProperty(navigator, "mediaDevices", originalDevices);
  else Reflect.deleteProperty(navigator, "mediaDevices");
  if (originalCreate)
    Object.defineProperty(URL, "createObjectURL", originalCreate);
  else Reflect.deleteProperty(URL, "createObjectURL");
  if (originalRevoke)
    Object.defineProperty(URL, "revokeObjectURL", originalRevoke);
  else Reflect.deleteProperty(URL, "revokeObjectURL");
});

describe("local speaking recording", () => {
  it("supports a ten-minute script without changing short exercise limits", async () => {
    const { rerender } = render(
      <SpeakingRecorder {...props} maxSeconds={600} />,
    );
    expect(screen.getByText(/单次最多 600 秒/)).toBeTruthy();
    const recorder = await start();
    expect(recorder.options?.audioBitsPerSecond).toBe(64000);
    fireEvent.click(screen.getByRole("button", { name: "停止录音" }));
    rerender(<SpeakingRecorder {...props} maxSeconds={45} />);
    expect(screen.getByText(/单次最多 45 秒/)).toBeTruthy();
    rerender(<SpeakingRecorder {...props} maxSeconds={9999} />);
    expect(screen.getByText(/单次最多 600 秒/)).toBeTruthy();
  });
  it("reports capture activity and distinguishes saved audio from a requested download", async () => {
    const onCaptureChange = vi.fn(),
      onPreserved = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const view = render(
      <SpeakingRecorder
        {...props}
        onCaptureChange={onCaptureChange}
        onPreserved={onPreserved}
        onSave={async () => true}
      />,
    );
    await start();
    expect(onCaptureChange).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole("button", { name: "停止录音" }));
    expect(onCaptureChange).toHaveBeenLastCalledWith(false);
    fireEvent.click(screen.getByRole("button", { name: "下载这次录音" }));
    expect(onPreserved).toHaveBeenLastCalledWith("download-requested");
    fireEvent.click(screen.getByRole("button", { name: "保存到本机录音库" }));
    await waitFor(() => expect(onPreserved).toHaveBeenLastCalledWith("saved"));
    await start();
    view.unmount();
    expect(onCaptureChange).toHaveBeenLastCalledWith(false);
  });
  it("stops the demonstration once on a recording click before requesting the microphone", async () => {
    const onBeforeRecord = vi.fn();
    render(<SpeakingRecorder {...props} onBeforeRecord={onBeforeRecord} />);
    expect(onBeforeRecord).not.toHaveBeenCalled();
    await start();
    expect(onBeforeRecord).toHaveBeenCalledTimes(1);
    expect(onBeforeRecord.mock.invocationCallOrder[0]).toBeLessThan(
      getUserMedia.mock.invocationCallOrder[0],
    );
    fireEvent.click(screen.getByRole("button", { name: "开始录音" }));
    expect(onBeforeRecord).toHaveBeenCalledTimes(1);
  });
  it("shows a retryable error without acquiring a stream if stopping the demonstration fails", async () => {
    const onBeforeRecord = vi.fn().mockImplementationOnce(() => {
      throw new Error("playback stop failed");
    });
    render(<SpeakingRecorder {...props} onBeforeRecord={onBeforeRecord} />);
    fireEvent.click(screen.getByRole("button", { name: "开始录音" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "示范音频",
    );
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(FakeRecorder.instances).toHaveLength(0);
    await start();
    expect(getUserMedia).toHaveBeenCalledOnce();
  });
  it("saves only on an explicit click, blocks duplicates and reports readiness without scoring", async () => {
    let resolve!: (saved: boolean) => void;
    const onSave = vi.fn(
      (_blob: Blob, _mime: string) =>
        new Promise<boolean>((done) => {
          resolve = done;
        }),
    );
    const onReadyChange = vi.fn();
    render(
      <SpeakingRecorder
        {...props}
        onSave={onSave}
        onReadyChange={onReadyChange}
      />,
    );
    await start();
    fireEvent.click(screen.getByRole("button", { name: "停止录音" }));
    expect(onReadyChange).toHaveBeenLastCalledWith(true);
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "保存到本机录音库" }));
    fireEvent.click(screen.getByRole("button", { name: "正在保存录音…" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toBeInstanceOf(Blob);
    await act(async () => resolve(true));
    expect(screen.getByText(/已保存到本机录音库/)).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "已保存这次录音" })
        .hasAttribute("disabled"),
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "删除这次录音" }));
    expect(onReadyChange).toHaveBeenLastCalledWith(false);
  });
  it("retains a downloadable preview when local saving fails", async () => {
    const onSave = vi
      .fn()
      .mockRejectedValue(new Error("录音库容量已满，请先导出或删除一些录音。"));
    render(<SpeakingRecorder {...props} onSave={onSave} />);
    await start();
    fireEvent.click(screen.getByRole("button", { name: "停止录音" }));
    fireEvent.click(screen.getByRole("button", { name: "保存到本机录音库" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "容量已满",
    );
    expect(screen.getByRole("button", { name: "下载这次录音" })).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "保存到本机录音库" })
        .hasAttribute("disabled"),
    ).toBe(false);
  });
  it("keeps a refused save retryable and does not attach an old save receipt to a new task", async () => {
    let resolve!: (saved: boolean) => void;
    const onSave = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockImplementationOnce(
        () =>
          new Promise<boolean>((done) => {
            resolve = done;
          }),
      );
    const view = render(<SpeakingRecorder {...props} onSave={onSave} />);
    await start();
    fireEvent.click(screen.getByRole("button", { name: "停止录音" }));
    fireEvent.click(screen.getByRole("button", { name: "保存到本机录音库" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "尚未保存",
    );
    fireEvent.click(screen.getByRole("button", { name: "保存到本机录音库" }));
    expect(
      screen
        .getByRole("button", { name: "删除这次录音" })
        .hasAttribute("disabled"),
    ).toBe(true);
    view.rerender(
      <SpeakingRecorder
        {...props}
        prompt="Order a tea."
        filename="order"
        onSave={onSave}
      />,
    );
    await act(async () => resolve(true));
    expect(screen.queryByText(/已保存到本机录音库/)).toBeNull();
    expect(screen.queryByLabelText("回听这次录音")).toBeNull();
  });
  it("only asks for audio on a click and produces a local playback without saving progress", async () => {
    const writer = vi.spyOn(Storage.prototype, "setItem");
    render(<SpeakingRecorder {...props} />);
    expect(getUserMedia).not.toHaveBeenCalled();
    await start();
    expect(getUserMedia).toHaveBeenCalledExactlyOnceWith({ audio: true });
    fireEvent.click(screen.getByRole("button", { name: "停止录音" }));
    await screen.findByRole("button", { name: "下载这次录音" });
    expect(screen.getByLabelText("回听这次录音").getAttribute("src")).toBe(
      "blob:recording-1",
    );
    expect(tracks[0].stop).toHaveBeenCalled();
    expect(writer).not.toHaveBeenCalled();
    expect(screen.getByText(/备份文件不包含录音/)).toBeTruthy();
  });
  it("keeps practice available when permission is denied", async () => {
    getUserMedia.mockRejectedValue(
      new DOMException("denied", "NotAllowedError"),
    );
    render(<SpeakingRecorder {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "开始录音" }));
    expect((await screen.findByRole("alert")).textContent).toContain("权限");
    expect(
      screen.getByRole("button", { name: "开始录音" }).hasAttribute("disabled"),
    ).toBe(false);
    expect(FakeRecorder.instances).toHaveLength(0);
  });
  it("does not pretend to record on unsupported devices", () => {
    vi.stubGlobal("MediaRecorder", undefined);
    render(<SpeakingRecorder {...props} />);
    expect(screen.getByText(/暂不支持录音/)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "开始录音" }).hasAttribute("disabled"),
    ).toBe(true);
    expect(getUserMedia).not.toHaveBeenCalled();
  });
  it("blocks duplicate permission requests and safely cancels a late permission result", async () => {
    let resolve!: (value: MediaStream) => void;
    getUserMedia.mockReturnValue(
      new Promise<MediaStream>((done) => {
        resolve = done;
      }),
    );
    render(<SpeakingRecorder {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "开始录音" }));
    fireEvent.click(screen.getByRole("button", { name: "开始录音" }));
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "取消等待" }));
    const late = stream();
    await act(async () => resolve(late));
    expect(tracks[0].stop).toHaveBeenCalled();
    expect(FakeRecorder.instances).toHaveLength(0);
  });
  it("releases a permission result arriving after unmount", async () => {
    let resolve!: (value: MediaStream) => void;
    getUserMedia.mockReturnValue(
      new Promise<MediaStream>((done) => {
        resolve = done;
      }),
    );
    const view = render(<SpeakingRecorder {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "开始录音" }));
    view.unmount();
    await act(async () => resolve(stream()));
    expect(tracks[0].stop).toHaveBeenCalled();
    expect(createURL).not.toHaveBeenCalled();
  });
  it("stops capture and playback when suspended or the page is hidden", async () => {
    const view = render(<SpeakingRecorder {...props} />);
    const first = await start();
    view.rerender(<SpeakingRecorder {...props} suspended />);
    expect(first.stop).toHaveBeenCalledTimes(1);
    expect(tracks[0].stop).toHaveBeenCalled();
    view.rerender(<SpeakingRecorder {...props} suspended={false} />);
    await start();
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(tracks[1].stop).toHaveBeenCalled();
    hidden.mockRestore();
  });
  it("stops capture before an explicit app update while retaining a downloadable clip", async () => {
    render(<SpeakingRecorder {...props} />);
    const recorder = await start();
    act(() => window.dispatchEvent(new Event("lingoquest:prepare-update")));
    expect(recorder.stop).toHaveBeenCalledOnce();
    expect(tracks[0].stop).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "下载这次录音" })).toBeTruthy();
  });
  it("discards recordings and permissions when the unit changes", async () => {
    const view = render(<SpeakingRecorder {...props} />);
    const recorder = await start();
    view.rerender(
      <SpeakingRecorder
        {...props}
        prompt="Describe yesterday."
        filename="experiences"
      />,
    );
    expect(recorder.stop).toHaveBeenCalled();
    expect(tracks[0].stop).toHaveBeenCalled();
    expect(screen.queryByLabelText("回听这次录音")).toBeNull();
    expect(createURL).not.toHaveBeenCalled();
  });
  it("releases the previous playback URL when recording again or deleting", async () => {
    render(<SpeakingRecorder {...props} />);
    await start();
    fireEvent.click(screen.getByRole("button", { name: "停止录音" }));
    await start();
    expect(revokeURL).toHaveBeenCalledWith("blob:recording-1");
    fireEvent.click(screen.getByRole("button", { name: "停止录音" }));
    fireEvent.click(screen.getByRole("button", { name: "删除这次录音" }));
    expect(revokeURL).toHaveBeenCalledWith("blob:recording-2");
    expect(screen.queryByLabelText("回听这次录音")).toBeNull();
  });
  it("stops automatically at the clamped duration limit", async () => {
    vi.useFakeTimers();
    render(<SpeakingRecorder {...props} maxSeconds={1} />);
    fireEvent.click(screen.getByRole("button", { name: "开始录音" }));
    await act(async () => {});
    await act(async () => vi.advanceTimersByTime(15_000));
    expect(FakeRecorder.instances[0].stop).toHaveBeenCalledTimes(1);
    expect(tracks[0].stop).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "下载这次录音" })).toBeTruthy();
  });
  it("rejects oversized audio and releases the microphone", async () => {
    render(<SpeakingRecorder {...props} />);
    const recorder = await start();
    act(() => recorder.emit({ size: 8 * 1024 * 1024 + 1 } as Blob));
    expect(screen.getByRole("alert").textContent).toContain("8 MB");
    expect(tracks[0].stop).toHaveBeenCalled();
    expect(screen.queryByLabelText("回听这次录音")).toBeNull();
  });
  it("downloads a safe filename with the actual recording format", async () => {
    FakeRecorder.isTypeSupported.mockReturnValue(false);
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    render(<SpeakingRecorder {...props} filename="../../my recording" />);
    await start();
    fireEvent.click(screen.getByRole("button", { name: "停止录音" }));
    fireEvent.click(screen.getByRole("button", { name: "下载这次录音" }));
    const anchor = click.mock.instances[0] as HTMLAnchorElement;
    expect(anchor.download).toBe("LingoQuest-my-recording.m4a");
    expect(anchor.href).toBe("blob:recording-1");
    expect(recordingFilename("CON/../test", "audio/webm;codecs=opus")).toBe(
      "LingoQuest-CON-test.webm",
    );
  });
  it("cleans recording resources on errors and unmount without retaining audio", async () => {
    const view = render(<SpeakingRecorder {...props} />);
    const recorder = await start();
    act(() => recorder.onerror?.(new Event("error")));
    expect(tracks[0].stop).toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeTruthy();
    await start();
    fireEvent.click(screen.getByRole("button", { name: "停止录音" }));
    view.unmount();
    expect(revokeURL).toHaveBeenCalledWith("blob:recording-1");
  });
  it.each([
    ["NotFoundError", "没有找到可用麦克风"],
    ["NotReadableError", "其他应用"],
    ["SecurityError", "权限"],
    ["UnknownError", "暂时无法开始"],
  ])(
    "explains the device failure %s without starting capture",
    async (name, description) => {
      getUserMedia.mockRejectedValue({ name });
      render(<SpeakingRecorder {...props} />);
      fireEvent.click(screen.getByRole("button", { name: "开始录音" }));
      expect((await screen.findByRole("alert")).textContent).toContain(
        description,
      );
    },
  );
  it("reports no usable audio instead of pretending an empty recording is ready", async () => {
    render(<SpeakingRecorder {...props} />);
    const recorder = await start();
    recorder.stop.mockImplementation(() => {
      recorder.state = "inactive";
      recorder.onstop?.(new Event("stop"));
    });
    fireEvent.click(screen.getByRole("button", { name: "停止录音" }));
    expect(screen.getByRole("alert").textContent).toContain("没有收到");
    expect(createURL).not.toHaveBeenCalled();
  });
  it("releases tracks even if the recorder cannot stop normally", async () => {
    render(<SpeakingRecorder {...props} />);
    const recorder = await start();
    recorder.stop.mockImplementation(() => {
      throw new Error("device disconnected");
    });
    fireEvent.click(screen.getByRole("button", { name: "停止录音" }));
    expect(tracks[0].stop).toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("未能整理");
  });
  it("keeps the previous preview when opening the microphone for a retake fails", async () => {
    render(<SpeakingRecorder {...props} />);
    await start();
    fireEvent.click(screen.getByRole("button", { name: "停止录音" }));
    getUserMedia.mockRejectedValue({ name: "NotAllowedError" });
    fireEvent.click(screen.getByRole("button", { name: "开始录音" }));
    await screen.findByRole("alert");
    expect(screen.getByLabelText("回听这次录音").getAttribute("src")).toBe(
      "blob:recording-1",
    );
    expect(revokeURL).not.toHaveBeenCalled();
  });
  it("releases active tracks on pagehide and on unmount", async () => {
    const view = render(<SpeakingRecorder {...props} />);
    await start();
    act(() => window.dispatchEvent(new Event("pagehide")));
    expect(tracks[0].stop).toHaveBeenCalled();
    await start();
    view.unmount();
    expect(tracks[1].stop).toHaveBeenCalled();
  });
  it("shows a readable fallback if preview creation or playback fails", async () => {
    render(<SpeakingRecorder {...props} />);
    await start();
    createURL.mockImplementationOnce(() => {
      throw new Error("unavailable");
    });
    fireEvent.click(screen.getByRole("button", { name: "停止录音" }));
    expect(screen.getByRole("alert").textContent).toContain("无法回听");
    await start();
    fireEvent.click(screen.getByRole("button", { name: "停止录音" }));
    fireEvent.error(screen.getByLabelText("回听这次录音"));
    expect(screen.getByRole("alert").textContent).toContain("该格式");
  });
  it("blocks recording while suspended and handles unavailable media APIs", () => {
    const view = render(
      <SpeakingRecorder {...props} maxSeconds={Number.NaN} suspended />,
    );
    expect(
      screen.getByRole("button", { name: "开始录音" }).hasAttribute("disabled"),
    ).toBe(true);
    expect(screen.getByRole("status").textContent).toContain("60 秒");
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: undefined,
    });
    view.rerender(<SpeakingRecorder {...props} maxSeconds={999} />);
    expect(screen.getByRole("status").textContent).toContain("600 秒");
    expect(screen.getByText(/暂不支持录音/)).toBeTruthy();
  });
  it("uses an mp4 format when webm is unavailable and safely names other audio containers", async () => {
    FakeRecorder.isTypeSupported.mockImplementation(
      (type) => type === "audio/mp4",
    );
    render(<SpeakingRecorder {...props} />);
    const recorder = await start();
    expect(recorder.mimeType).toBe("audio/mp4");
    for (const [mime, extension] of [
      ["video/mp4", "mp4"],
      ["audio/ogg", "ogg"],
      ["audio/wav", "wav"],
      ["audio/mpeg", "mp3"],
      ["audio/aac", "aac"],
      ["application/octet-stream", "bin"],
    ])
      expect(recordingFilename("...", mime)).toBe(
        `LingoQuest-speaking.${extension}`,
      );
  });
  it("cleans up a failed download link while retaining the preview", async () => {
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {
      throw new Error("blocked");
    });
    render(<SpeakingRecorder {...props} />);
    await start();
    fireEvent.click(screen.getByRole("button", { name: "停止录音" }));
    fireEvent.click(screen.getByRole("button", { name: "下载这次录音" }));
    expect(screen.getByRole("alert").textContent).toContain("无法下载");
    expect(document.querySelector("a[download]")).toBeNull();
    expect(screen.getByLabelText("回听这次录音")).toBeTruthy();
  });
  it("discards all recorder callbacks after a failed start", async () => {
    class BrokenRecorder extends FakeRecorder {
      override start = vi.fn(() => {
        this.state = "recording";
        throw new Error("failed to start");
      });
    }
    vi.stubGlobal("MediaRecorder", BrokenRecorder);
    render(<SpeakingRecorder {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "开始录音" }));
    await screen.findByRole("alert");
    const recorder = FakeRecorder.instances[0];
    act(() => {
      recorder.emit(new Blob(["late"], { type: "audio/webm" }));
      recorder.onstop?.(new Event("stop"));
    });
    expect(tracks[0].stop).toHaveBeenCalled();
    expect(createURL).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("回听这次录音")).toBeNull();
  });
});
