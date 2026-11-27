import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RecordingLibrary from "./RecordingLibrary";
import * as storage from "./storage";

vi.mock("./storage", () => ({
  listRecordings: vi.fn(),
  getRecordingUsage: vi.fn(),
  getRecording: vi.fn(),
  deleteRecording: vi.fn(),
}));
const summary = {
  id: "12345678-1234-4123-8123-123456789abc",
  profileId: "default",
  taskId: "introduction",
  title: "介绍自己",
  prompt: "My name is Lin.",
  createdAt: "2026-10-30T08:00:00.000Z",
  mime: "audio/webm",
  bytes: 5,
};
beforeEach(() => {
  vi.mocked(storage.listRecordings).mockResolvedValue([summary]);
  vi.mocked(storage.getRecordingUsage).mockResolvedValue({
    profileBytes: 5,
    totalBytes: 5,
    limitBytes: 25 * 1024 * 1024,
    count: 1,
  });
  vi.mocked(storage.getRecording).mockResolvedValue({
    ...summary,
    blob: new Blob(["voice"], { type: "audio/webm" }),
  });
  vi.mocked(storage.deleteRecording).mockResolvedValue();
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = vi.fn(() => "blob:stored-voice");
      static revokeObjectURL = vi.fn();
    },
  );
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("recording library", () => {
  it("pauses other samples, hidden-page playback and updates, and handles an unsupported audio format", async () => {
    vi.mocked(storage.listRecordings).mockResolvedValue([
      summary,
      { ...summary, id: "22345678-1234-4123-8123-123456789abc" },
    ]);
    render(<RecordingLibrary profileId="default" notify={vi.fn()} />);
    await screen.findAllByText("My name is Lin.");
    for (const button of screen.getAllByRole("button", { name: "回听录音" })) {
      fireEvent.click(button);
    }
    await waitFor(() =>
      expect(screen.getAllByLabelText("回听介绍自己录音")).toHaveLength(2),
    );
    const audio = screen.getAllByLabelText("回听介绍自己录音")[0];
    fireEvent.play(audio);
    const pause = vi.mocked(HTMLMediaElement.prototype.pause);
    expect(pause).toHaveBeenCalled();
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    const count = pause.mock.calls.length;
    fireEvent.play(audio);
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    act(() => window.dispatchEvent(new Event("pagehide")));
    act(() => window.dispatchEvent(new Event("lingoquest:prepare-update")));
    expect(pause.mock.calls.length).toBeGreaterThan(count);
    hidden.mockRestore();
    fireEvent.error(audio);
    expect(screen.getByRole("alert").textContent).toContain("音频格式");
  });
  it("refreshes saved recordings and lets a deletion confirmation be cancelled", async () => {
    render(<RecordingLibrary profileId="default" notify={vi.fn()} />);
    await screen.findByText("My name is Lin.");
    fireEvent.click(screen.getByRole("button", { name: "删除录音" }));
    fireEvent.click(screen.getByRole("button", { name: "取消删除" }));
    expect(screen.queryByRole("button", { name: "确认删除录音" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "刷新录音库" }));
    await waitFor(() =>
      expect(storage.listRecordings).toHaveBeenCalledTimes(2),
    );
    act(() => window.dispatchEvent(new Event("lingoquest:recordings-changed")));
    await waitFor(() =>
      expect(storage.listRecordings).toHaveBeenCalledTimes(3),
    );
  });
  it("shows missing audio and failed downloads without leaving a download link behind", async () => {
    vi.mocked(storage.getRecording).mockResolvedValueOnce(null);
    render(<RecordingLibrary profileId="default" notify={vi.fn()} />);
    await screen.findByText("My name is Lin.");
    fireEvent.click(screen.getByRole("button", { name: "回听录音" }));
    await screen.findByText(/已不存在/);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {
      throw new Error("下载被阻止");
    });
    fireEvent.click(screen.getByRole("button", { name: "下载录音" }));
    await screen.findByText("下载被阻止");
    expect(document.querySelector("a[download]")).toBeNull();
  });
  it("loads profile-scoped samples, lazily opens audio and releases it on leaving", async () => {
    const view = render(
      <RecordingLibrary profileId="default" notify={vi.fn()} />,
    );
    await screen.findByText("My name is Lin.");
    expect(storage.listRecordings).toHaveBeenCalledWith("default");
    expect(storage.getRecording).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "回听录音" }));
    await screen.findByLabelText("回听介绍自己录音");
    expect(storage.getRecording).toHaveBeenCalledWith("default", summary.id);
    view.unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:stored-voice");
  });
  it("requires confirming a deletion and retains the row on storage failure", async () => {
    vi.mocked(storage.deleteRecording).mockRejectedValueOnce(
      new Error("无法删除"),
    );
    render(<RecordingLibrary profileId="default" notify={vi.fn()} />);
    await screen.findByText("My name is Lin.");
    fireEvent.click(screen.getByRole("button", { name: "删除录音" }));
    expect(storage.deleteRecording).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "确认删除录音" }));
    await screen.findByText("无法删除");
    expect(screen.getByText("My name is Lin.")).toBeTruthy();
    vi.mocked(storage.listRecordings).mockResolvedValue([]);
    fireEvent.click(screen.getByRole("button", { name: "确认删除录音" }));
    await screen.findByText(/还没有保存录音/);
  });
  it("exports audio and stops playback when suspended", async () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const notify = vi.fn();
    const view = render(
      <RecordingLibrary profileId="default" notify={notify} />,
    );
    await screen.findByText("My name is Lin.");
    fireEvent.click(screen.getByRole("button", { name: "回听录音" }));
    await screen.findByLabelText("回听介绍自己录音");
    fireEvent.click(screen.getByRole("button", { name: "下载录音" }));
    await waitFor(() => expect(click).toHaveBeenCalledOnce());
    expect((click.mock.instances[0] as HTMLAnchorElement).download).toContain(
      ".webm",
    );
    view.rerender(
      <RecordingLibrary profileId="default" notify={notify} suspended />,
    );
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
  });
  it("does not expose a previous profile's late result and shows read errors", async () => {
    let resolve!: (rows: storage.RecordingSummary[]) => void;
    vi.mocked(storage.listRecordings).mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const view = render(
      <RecordingLibrary profileId="default" notify={vi.fn()} />,
    );
    vi.mocked(storage.listRecordings).mockRejectedValueOnce(
      new Error("录音库不可用，可先下载"),
    );
    view.rerender(
      <RecordingLibrary
        profileId="12345678-1234-4123-8123-123456789abc"
        notify={vi.fn()}
      />,
    );
    await screen.findByRole("alert");
    await act(async () => resolve([summary]));
    expect(screen.queryByText("My name is Lin.")).toBeNull();
    expect(screen.getByRole("button", { name: "刷新录音库" })).toBeTruthy();
  });
});
