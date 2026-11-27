import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ClipPlayer from "./ClipPlayer";
import { clips } from "../experience/content";

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
function props() {
  return {
    clip: clips[0],
    active: true,
    muted: false,
    speed: 1,
    captions: "both" as const,
    onMute: vi.fn(),
    onCaption: vi.fn(),
    onSpeed: vi.fn(),
    notify: vi.fn(),
    onEnded: vi.fn(),
  };
}
describe("one persistent short video player", () => {
  it("requests sound by default and reuses the video element for another clip", () => {
    const p = props();
    const { rerender } = render(<ClipPlayer {...p} />);
    const video = document.querySelector("video")!;
    expect(video.muted).toBe(false);
    rerender(<ClipPlayer {...p} clip={clips[1]} />);
    expect(document.querySelector("video")).toBe(video);
    expect(video.getAttribute("src")).toBe(clips[1].videoSrc);
  });
  it("falls back to real silence when autoplay is blocked, then opens sound within the click", async () => {
    const play = vi.mocked(HTMLMediaElement.prototype.play);
    play.mockRejectedValueOnce(
      new DOMException("gesture required", "NotAllowedError"),
    );
    const p = props();
    render(<ClipPlayer {...p} />);
    const video = document.querySelector("video")!;
    await screen.findByRole("button", { name: "点击开启声音" });
    expect(video.muted).toBe(true);
    expect(screen.queryByText("声音已开")).toBeNull();
    let soundDuringCall: boolean | undefined;
    play.mockImplementationOnce(function (this: HTMLMediaElement) {
      soundDuringCall = !this.muted;
      return Promise.resolve();
    });
    fireEvent.click(screen.getByRole("button", { name: "点击开启声音" }));
    expect(soundDuringCall).toBe(true);
    await waitFor(() => expect(screen.getByText("声音已开")).toBeTruthy());
  });
  it("does not mistake a decode error for a need to enable sound", async () => {
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(
      new DOMException("broken media", "NotSupportedError"),
    );
    render(<ClipPlayer {...props()} />);
    await screen.findByText("短片暂时没能加载");
    expect(screen.queryByRole("button", { name: "点击开启声音" })).toBeNull();
  });
  it("reports one completed viewing and does not report a media failure as completed", () => {
    const p = props();
    render(<ClipPlayer {...p} />);
    const video = document.querySelector("video")!;
    fireEvent.ended(video);
    expect(p.onEnded).toHaveBeenCalledTimes(1);
    fireEvent.error(video);
    fireEvent.ended(video);
    expect(p.onEnded).toHaveBeenCalledTimes(1);
  });
  it("pauses when hidden and when the parent suspends playback without resuming on visibility alone", () => {
    const p = props();
    const { rerender } = render(<ClipPlayer {...p} />);
    const pause = vi.mocked(HTMLMediaElement.prototype.pause),
      play = vi.mocked(HTMLMediaElement.prototype.play);
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    fireEvent(document, new Event("visibilitychange"));
    expect(pause).toHaveBeenCalled();
    const calls = play.mock.calls.length;
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    fireEvent(document, new Event("visibilitychange"));
    expect(play).toHaveBeenCalledTimes(calls);
    rerender(<ClipPlayer {...p} active={false} />);
    expect(pause).toHaveBeenCalled();
  });
  it("shows the right scene, supports transcript, speed, replay and explicit pause", async () => {
    const p = props();
    const { rerender } = render(<ClipPlayer {...p} />);
    const video = document.querySelector("video")!;
    video.currentTime = 8;
    fireEvent.timeUpdate(video);
    expect(screen.getByText(clips[0].scenes[1].en)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "查看完整原句" }));
    expect(screen.getByRole("button", { name: "关闭短片原句" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "关闭短片原句" }));
    expect(screen.queryByRole("button", { name: "关闭短片原句" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "切换短片字幕" }));
    expect(p.onCaption).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "切换短片速度" }));
    expect(p.onSpeed).toHaveBeenCalled();
    rerender(<ClipPlayer {...p} speed={0.75} captions="off" />);
    expect(video.playbackRate).toBe(0.75);
    expect(document.querySelector(".caption-en")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "重播短片" }));
    expect(video.currentTime).toBe(0);
    Object.defineProperty(video, "paused", {
      configurable: true,
      value: false,
    });
    fireEvent.play(video);
    fireEvent.click(screen.getByRole("button", { name: "暂停短片" }));
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
    Object.defineProperty(video, "paused", { configurable: true, value: true });
    fireEvent.pause(video);
    fireEvent.click(screen.getByRole("button", { name: "播放短片" }));
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
    fireEvent(window, new Event("pagehide"));
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
  });
  it("allows retrying failed media or using a readable device fallback", () => {
    const p = props();
    render(<ClipPlayer {...p} />);
    fireEvent.error(document.querySelector("video")!);
    fireEvent.click(screen.getByRole("button", { name: "听设备朗读" }));
    expect(p.notify).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "重新加载" }));
    expect(HTMLMediaElement.prototype.load).toHaveBeenCalled();
    expect(screen.queryByText("短片暂时没能加载")).toBeNull();
  });
  it("opens an intentionally muted player in the user gesture and tells its parent", () => {
    const p = props();
    render(<ClipPlayer {...p} muted />);
    const video = document.querySelector("video")!;
    fireEvent.click(screen.getByRole("button", { name: "打开短片声音" }));
    expect(video.muted).toBe(false);
    expect(p.onMute).toHaveBeenCalled();
  });
  it("ignores a late ended event from the previous source", () => {
    const p = props();
    const { rerender } = render(<ClipPlayer {...p} />);
    const video = document.querySelector("video")!;
    Object.defineProperty(video, "currentSrc", {
      configurable: true,
      value: `https://example.com${clips[0].videoSrc}`,
    });
    rerender(<ClipPlayer {...p} clip={clips[1]} />);
    fireEvent.ended(video);
    expect(p.onEnded).not.toHaveBeenCalled();
  });
  it("keeps the selected slow speed when a new source loads", () => {
    const p = props();
    const { rerender } = render(<ClipPlayer {...p} speed={0.75} />);
    const video = document.querySelector("video")!;
    expect(video.defaultPlaybackRate).toBe(0.75);
    rerender(<ClipPlayer {...p} clip={clips[1]} speed={0.75} />);
    video.playbackRate = 1;
    fireEvent.loadedMetadata(video);
    expect(video.playbackRate).toBe(0.75);
  });
  it("cancels pending autoplay when practice requests a pause without blocking explicit playback", async () => {
    let rejectPlayback: (error: DOMException) => void = () => {};
    const play = vi.mocked(HTMLMediaElement.prototype.play);
    play.mockImplementationOnce(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectPlayback = reject;
        }),
    );
    const p = props();
    const { rerender } = render(<ClipPlayer {...p} pauseRequest={0} />);
    rerender(<ClipPlayer {...p} pauseRequest={1} />);
    rejectPlayback(new DOMException("gesture required", "NotAllowedError"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(play).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("点击开启声音")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "播放短片" }));
    expect(play).toHaveBeenCalledTimes(2);
  });
});
