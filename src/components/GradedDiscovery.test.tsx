import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import ExperienceHub from "./ExperienceHub";
import ShortFeed from "./ShortFeed";
import { createInitialProgress } from "../learning/engine";
import { allClips } from "../learning/content-registry";
import { learningUnits } from "../path";
import { getStageForCourse } from "../learning/graded-curriculum";

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function callbacks() {
  return {
    notify: vi.fn(),
    onScenario: vi.fn(),
    onCourse: vi.fn(),
    onPath: vi.fn(),
    onCollect: vi.fn().mockResolvedValue(true),
    onAnswer: vi.fn(),
    onSpeak: vi.fn(),
    onLegacy: vi.fn(),
    onReview: vi.fn(),
    onWatched: vi.fn(),
    onClipChange: vi.fn(),
  };
}

describe("registered graded discovery", () => {
  it("opens real connected-communication courses and scenarios through the primary modes", () => {
    const unit = learningUnits.find((item) => item.day === 21);
    expect(
      unit,
      "The connected stage must contain actual course content",
    ).toBeDefined();
    const props = callbacks();
    render(<ExperienceHub {...props} progress={createInitialProgress()} />);
    fireEvent.click(screen.getByText("更多练习"));
    fireEvent.click(screen.getByRole("tab", { name: /轻课堂/ }));
    fireEvent.click(
      within(screen.getByRole("group", { name: "课程学习阶段" })).getByRole(
        "button",
        { name: "连贯沟通" },
      ),
    );
    expect(document.querySelectorAll(".microcourse-card")).toHaveLength(6);
    expect(
      screen.queryByRole("button", {
        name: `开始微课：${learningUnits[0].course.title}`,
      }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: `开始微课：${unit!.course.title}` }),
    );
    expect(props.onCourse).toHaveBeenCalledWith(unit!.course.id);
    fireEvent.click(screen.getByRole("tab", { name: /剧情闯关/ }));
    expect(document.querySelectorAll(".scenario-cover")).toHaveLength(6);
    fireEvent.click(
      screen.getByRole("button", { name: `进入情景：${unit!.scenario.title}` }),
    );
    expect(props.onScenario).toHaveBeenCalledWith(unit!.scenario.id);
  });

  it("resumes a new-stage scenario and recommends the real next learning task", () => {
    const unit = learningUnits.find((item) => item.day === 15);
    expect(unit).toBeDefined();
    const p = createInitialProgress();
    const props = callbacks();
    render(
      <ExperienceHub
        {...props}
        progress={{
          ...p,
          experience: {
            ...p.experience,
            sessions: {
              [`scenario:${unit!.scenario.id}`]: {
                index: 1,
                answers: [
                  unit!.scenario.steps[0].options.find(
                    (option) => option.correct,
                  )!.text,
                ],
                mistakes: 0,
              },
            },
          },
        }}
      />,
    );
    fireEvent.click(screen.getByText("更多练习"));
    fireEvent.click(screen.getByRole("button", { name: "继续学习" }));
    expect(props.onScenario).toHaveBeenCalledWith(unit!.scenario.id);
    fireEvent.click(screen.getByRole("button", { name: "开始推荐任务" }));
    expect(props.onCourse).toHaveBeenCalledWith(learningUnits[0].course.id);
    fireEvent.click(screen.getByRole("tab", { name: /剧情闯关/ }));
    expect(
      screen.getByRole("button", { name: `进入情景：${unit!.scenario.title}` })
        .textContent,
    ).toContain("接着上次聊");
  });

  it("filters real connected shorts and links the currently visible clip to its course", () => {
    const connected = allClips.filter(
      (clip) => getStageForCourse(clip.courseId).id === "connected",
    );
    expect(
      connected,
      "Every connected unit must have its three authored clips",
    ).toHaveLength(18);
    const props = callbacks();
    render(<ShortFeed {...props} progress={createInitialProgress()} />);
    const video = document.querySelector("video")!;
    fireEvent.click(
      within(screen.getByRole("group", { name: "短片学习阶段" })).getByRole(
        "button",
        { name: "连贯沟通" },
      ),
    );
    expect(document.querySelector("video")).toBe(video);
    expect(document.querySelectorAll(".feed-snap-item")).toHaveLength(18);
    expect(video.getAttribute("src")).toBe(connected[0].videoSrc);
    fireEvent.click(screen.getByRole("button", { name: "下一条短片" }));
    fireEvent.click(screen.getByRole("button", { name: "学习对应课程" }));
    expect(props.onCourse).toHaveBeenCalledWith(connected[1].courseId);
    expect(props.onWatched).not.toHaveBeenCalled();
  });
});
