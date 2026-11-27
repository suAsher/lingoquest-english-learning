import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ShortFeed from "./ShortFeed";
import { clips, experiencePhrases } from "../experience/content";
import { createInitialProgress } from "../learning/engine";
import type { Progress } from "../learning/types";

vi.mock("../learning/content-registry", async () => {
  const original = await import("../experience/content");
  return {
    allClips: original.clips,
    allExperiencePhrases: original.experiencePhrases,
  };
});
vi.mock("../learning/graded-curriculum", () => ({
  getStageForCourse: (id: string) => ({
    id:
      id === "smalltalk"
        ? "sentences"
        : id === "questions"
          ? "connected"
          : "foundation",
  }),
}));
beforeEach(() => {
  localStorage.clear();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
function setup(progress = createInitialProgress()) {
  const props = {
    progress,
    onCollect: vi.fn().mockResolvedValue(true),
    onAnswer: vi.fn(),
    onScenario: vi.fn(),
    onCourse: vi.fn(),
    onSpeak: vi.fn(),
    onReview: vi.fn(),
    notify: vi.fn(),
    onWatched: vi.fn(),
    onClipChange: vi.fn(),
  };
  return { ...render(<ShortFeed {...props} />), props };
}
describe("continuous finite shorts", () => {
  it("opens the course linked to the currently filtered short", () => {
    const { props } = setup();
    fireEvent.click(
      within(screen.getByRole("group", { name: "短片学习阶段" })).getByRole(
        "button",
        { name: "句子进阶" },
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "学习对应课程" }));
    expect(props.onCourse).toHaveBeenCalledWith(clips[1].courseId);
  });
  it("filters by learning stage without remounting the player or changing the sound choice", () => {
    const { props } = setup();
    const video = document.querySelector("video")!;
    fireEvent.click(screen.getByRole("button", { name: "关闭短片声音" }));
    const filter = within(screen.getByRole("group", { name: "短片学习阶段" }));
    fireEvent.click(filter.getByRole("button", { name: "句子进阶" }));
    expect(document.querySelector("video")).toBe(video);
    expect(video.getAttribute("src")).toBe(clips[1].videoSrc);
    expect(video.muted).toBe(true);
    expect(document.querySelectorAll(".feed-snap-item")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "下一条短片" }));
    expect(video.getAttribute("src")).toBe(clips[3].videoSrc);
    fireEvent.click(filter.getByRole("button", { name: "连贯沟通" }));
    expect(video.getAttribute("src")).toBe(clips[2].videoSrc);
    expect(
      (document.querySelector(".feed-playback-layer") as HTMLElement).style.top,
    ).toBe("0%");
    expect(props.onWatched).not.toHaveBeenCalled();
    expect(props.onAnswer).not.toHaveBeenCalled();
    fireEvent.click(filter.getByRole("button", { name: "全部阶段" }));
    expect(document.querySelectorAll(".feed-snap-item")).toHaveLength(
      clips.length,
    );
    expect(video.getAttribute("src")).toBe(clips[0].videoSrc);
    expect(video.muted).toBe(true);
  });

  it("offers a return to all stages when a stage and topic combination is empty", () => {
    setup();
    fireEvent.click(
      within(screen.getByRole("group", { name: "短片学习阶段" })).getByRole(
        "button",
        { name: "连贯沟通" },
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "生活日常" }));
    expect(document.querySelector("video")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "去发现一句" }));
    expect(document.querySelector("video")!.getAttribute("src")).toBe(
      clips[0].videoSrc,
    );
  });
  it("observes only the activation threshold so smooth navigation does not reactivate the outgoing clip", () => {
    const observers: IntersectionObserverInit[] = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(
          _callback: IntersectionObserverCallback,
          options: IntersectionObserverInit,
        ) {
          observers.push(options);
        }
        observe() {}
        disconnect() {}
      },
    );
    setup();
    expect(observers[0].threshold).toEqual([0.6]);
  });
  it.each(["focus", "pointerDown"] as const)(
    "pauses the short and continuous playback when practice receives %s",
    (interaction) => {
      const { props } = setup();
      const video = document.querySelector("video")!;
      const answer = screen.getByRole("button", {
        name: clips[0].challenge.answer,
      });
      vi.mocked(HTMLMediaElement.prototype.pause).mockClear();
      fireEvent[interaction](answer);
      expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
      expect(screen.getByRole("button", { name: "连续播放已关" })).toBeTruthy();
      expect(props.notify).toHaveBeenCalledWith(
        "已暂停短片和连续播放，可以安心完成练习。",
      );
      fireEvent.click(answer);
      fireEvent.ended(video);
      expect(video.getAttribute("src")).toBe(clips[0].videoSrc);
      expect(answer.getAttribute("aria-pressed")).toBe("true");
    },
  );
  it("keeps exactly one video element while navigating and still connects the correct expression", () => {
    setup();
    const video = document.querySelector("video")!;
    expect(document.querySelectorAll("video")).toHaveLength(1);
    expect(document.querySelectorAll(".feed-snap-item")).toHaveLength(
      clips.length,
    );
    expect(video.muted).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "下一条短片" }));
    expect(document.querySelector("video")).toBe(video);
    expect(video.getAttribute("src")).toBe(clips[1].videoSrc);
    expect(document.querySelector(".clip-expression")!.textContent).toContain(
      experiencePhrases.find((p) => p.id === clips[1].phraseId)!.english,
    );
  });
  it("remembers a deliberate sound choice after reopening without requiring local storage", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "关闭短片声音" }));
    expect(document.querySelector("video")!.muted).toBe(true);
    cleanup();
    setup();
    expect(document.querySelector("video")!.muted).toBe(true);
    expect(screen.getByText("声音已关")).toBeTruthy();
  });
  it("records a finished viewing without a learning reward and advances continuously", async () => {
    const { props } = setup();
    fireEvent.ended(document.querySelector("video")!);
    expect(props.onWatched).toHaveBeenCalledExactlyOnceWith(clips[0].id);
    expect(props.onAnswer).not.toHaveBeenCalled();
    expect(document.querySelector("video")!.getAttribute("src")).toBe(
      clips[1].videoSrc,
    );
    expect(screen.getByText(/已看 1 条/)).toBeTruthy();
  });
  it("keeps the current round stable when persisted watched progress changes", () => {
    const { props, rerender } = setup();
    fireEvent.click(screen.getByRole("button", { name: "连续播放已开" }));
    fireEvent.ended(document.querySelector("video")!);
    const updated: Progress = {
      ...props.progress,
      experience: { ...props.progress.experience, watchedClipIds: ["coffee"] },
    };
    rerender(<ShortFeed {...props} progress={updated} />);
    expect(document.querySelector("video")!.getAttribute("src")).toBe(
      clips[0].videoSrc,
    );
    fireEvent.click(screen.getByRole("button", { name: "下一条短片" }));
    expect(document.querySelector("video")!.getAttribute("src")).toBe(
      clips[1].videoSrc,
    );
  });
  it("labels a new round as review when the finite library has all been watched", () => {
    const progress = createInitialProgress();
    setup({
      ...progress,
      experience: {
        ...progress.experience,
        watchedClipIds: clips.map((clip) => clip.id),
      },
    });
    for (let index = 1; index < clips.length; index++)
      fireEvent.click(screen.getByRole("button", { name: "下一条短片" }));
    fireEvent.click(screen.getByRole("button", { name: "开始复习轮" }));
    expect(screen.getByText("复习轮 2")).toBeTruthy();
    expect(document.querySelector("video")!.getAttribute("src")).toBe(
      clips[1].videoSrc,
    );
    expect(document.querySelectorAll(".feed-snap-item")).toHaveLength(
      clips.length,
    );
  });
  it("continues with the selected sound if saving its preference fails", () => {
    const { props } = setup();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    fireEvent.click(screen.getByRole("button", { name: "关闭短片声音" }));
    expect(document.querySelector("video")!.muted).toBe(true);
    expect(props.notify).toHaveBeenCalledWith(
      "声音设置暂时没有保存，本次仍按你的选择播放。",
    );
  });
  it("does not report or advance a suspended video", () => {
    const { props, rerender } = setup();
    rerender(<ShortFeed {...props} suspended />);
    fireEvent.ended(document.querySelector("video")!);
    expect(props.onWatched).not.toHaveBeenCalled();
    expect(document.querySelector("video")!.getAttribute("src")).toBe(
      clips[0].videoSrc,
    );
  });
  it("keeps the current item visible when a restored backup shrinks the saved filter", () => {
    const p = createInitialProgress();
    const original = {
      ...p,
      experience: {
        ...p.experience,
        savedPhraseIds: clips.slice(0, 3).map((clip) => clip.phraseId),
      },
    };
    const { props, rerender } = setup(original);
    fireEvent.click(screen.getByRole("button", { name: "我的收藏" }));
    fireEvent.click(screen.getByRole("button", { name: "下一条短片" }));
    fireEvent.click(screen.getByRole("button", { name: "下一条短片" }));
    rerender(
      <ShortFeed
        {...props}
        progress={{
          ...original,
          experience: {
            ...original.experience,
            savedPhraseIds: [clips[0].phraseId],
          },
        }}
      />,
    );
    expect(document.querySelector("video")!.getAttribute("src")).toBe(
      clips[0].videoSrc,
    );
    expect(
      (document.querySelector(".feed-playback-layer") as HTMLElement).style.top,
    ).toBe("0%");
  });
  it("observes replacement saved clips even when an imported collection has the same length", () => {
    const observed: Element[][] = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        nodes: Element[] = [];
        constructor() {
          observed.push(this.nodes);
        }
        observe(node: Element) {
          this.nodes.push(node);
        }
        disconnect() {}
      },
    );
    const p = createInitialProgress();
    const original = {
      ...p,
      experience: {
        ...p.experience,
        savedPhraseIds: clips.slice(0, 2).map((clip) => clip.phraseId),
      },
    };
    const { props, rerender } = setup(original);
    fireEvent.click(screen.getByRole("button", { name: "我的收藏" }));
    rerender(
      <ShortFeed
        {...props}
        progress={{
          ...original,
          experience: {
            ...original.experience,
            savedPhraseIds: clips.slice(2, 4).map((clip) => clip.phraseId),
          },
        }}
      />,
    );
    expect(
      observed
        .at(-1)!
        .map((node) => node.querySelector("img")?.getAttribute("src")),
    ).toEqual(clips.slice(2, 4).map((clip) => clip.posterSrc));
  });
  it("continues playing when a watched callback cannot save", () => {
    const { props, rerender } = setup();
    props.onWatched.mockImplementation(() => {
      throw new Error("quota");
    });
    rerender(<ShortFeed {...props} />);
    fireEvent.ended(document.querySelector("video")!);
    expect(props.notify).toHaveBeenCalledWith(
      "看过记录暂时没有保存，可以继续播放。",
    );
    expect(document.querySelector("video")!.getAttribute("src")).toBe(
      clips[1].videoSrc,
    );
  });
  it("shows review immediately when reopening an entirely watched library", () => {
    const p = createInitialProgress();
    setup({
      ...p,
      experience: {
        ...p.experience,
        watchedClipIds: clips.map((clip) => clip.id),
      },
    });
    expect(screen.getByText("复习轮 1")).toBeTruthy();
  });
  it("labels a watched topic as review even if other topics still have unseen clips", () => {
    const p = createInitialProgress();
    setup({
      ...p,
      experience: {
        ...p.experience,
        watchedClipIds: clips
          .filter((clip) => clip.topic === "travel")
          .map((clip) => clip.id),
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "出门旅行" }));
    expect(screen.getByText("复习轮 1")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "下一条短片" }));
    fireEvent.click(screen.getByRole("button", { name: "开始复习轮" }));
    expect(screen.getByText("复习轮 2")).toBeTruthy();
  });
  it("offers a way back from an empty saved filter and connects speaking and review", () => {
    const { props } = setup();
    fireEvent.click(screen.getByRole("button", { name: "我的收藏" }));
    expect(document.querySelector("video")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "去发现一句" }));
    fireEvent.click(screen.getByRole("button", { name: "跟读这句" }));
    expect(props.onSpeak).toHaveBeenCalledWith(
      experiencePhrases.find((p) => p.id === clips[0].phraseId),
    );
    fireEvent.click(screen.getByRole("button", { name: "打开记忆背包" }));
    expect(props.onReview).toHaveBeenCalled();
  });
  it("collects the current phrase and submits its challenge", async () => {
    const { props } = setup();
    props.onAnswer.mockResolvedValue({
      correct: true,
      complete: true,
      awardedXP: 10,
      feedback: "练习完成",
    });
    fireEvent.click(screen.getByRole("button", { name: "收藏这句表达" }));
    await waitFor(() =>
      expect(props.onCollect).toHaveBeenCalledWith(
        clips[0].phraseId,
        clips[0].id,
      ),
    );
    fireEvent.click(
      screen.getByRole("button", { name: clips[0].challenge.answer }),
    );
    fireEvent.click(screen.getByRole("button", { name: "检查我的理解" }));
    await screen.findByText("练习完成");
    expect(props.onAnswer).toHaveBeenCalledWith(
      `clip:${clips[0].id}`,
      clips[0].challenge.answer,
    );
  });
  it("connects a completed challenge to the matching scenario", () => {
    const p = createInitialProgress();
    const { props } = setup({
      ...p,
      experience: {
        ...p.experience,
        sessions: {
          [`clip:${clips[0].id}`]: {
            index: 1,
            answers: [clips[0].challenge.answer],
            mistakes: 0,
          },
        },
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "进入相关情景" }));
    expect(props.onScenario).toHaveBeenCalledWith(clips[0].scenarioId);
  });
  it("supports keyboard navigation without treating button keys as feed gestures", () => {
    setup();
    const region = screen.getByRole("region", { name: "英语短片内容流" });
    fireEvent.keyDown(region, { key: "ArrowDown" });
    expect(document.querySelector("video")!.getAttribute("src")).toBe(
      clips[1].videoSrc,
    );
    fireEvent.keyDown(screen.getByRole("button", { name: "下一条短片" }), {
      key: "ArrowDown",
    });
    expect(document.querySelector("video")!.getAttribute("src")).toBe(
      clips[1].videoSrc,
    );
    fireEvent.keyDown(region, { key: "PageUp" });
    expect(document.querySelector("video")!.getAttribute("src")).toBe(
      clips[0].videoSrc,
    );
    fireEvent.keyDown(region, { key: "PageDown" });
    fireEvent.click(screen.getByRole("button", { name: "上一条短片" }));
    expect(document.querySelector("video")!.getAttribute("src")).toBe(
      clips[0].videoSrc,
    );
  });
  it("debounces saving a changed cursor and does not save merely opening the feed", () => {
    vi.useFakeTimers();
    const { props } = setup();
    expect(props.onClipChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "下一条短片" }));
    act(() => vi.advanceTimersByTime(350));
    expect(props.onClipChange).toHaveBeenCalledExactlyOnceWith(clips[1].id);
    vi.useRealTimers();
  });
});
