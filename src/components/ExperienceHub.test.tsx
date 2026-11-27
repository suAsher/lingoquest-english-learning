import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import ExperienceHub from "./ExperienceHub";
import { createInitialProgress } from "../learning/engine";
import { learningUnits } from "../path";
import type { Progress } from "../learning/types";
import { curriculumStages } from "../curriculum/stages";
import type { GameMode, StartGameOptions } from "../games/types";

vi.mock("./ArcadeHub", () => ({
  default: ({
    onStart,
    onDaily,
  }: {
    onStart: (mode: GameMode, options?: StartGameOptions) => void;
    onDaily: () => void;
  }) => (
    <section aria-label="小游戏测试场景">
      <button
        onClick={() =>
          onStart("match", { unitId: "introductions", restart: true })
        }
      >
        开始词句寻宝测试
      </button>
      <button onClick={onDaily}>使用小游戏每日路线</button>
    </section>
  ),
}));

beforeEach(() => {
  window.history.replaceState({}, "", "/");
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
function renderHub(
  progress: Progress = createInitialProgress(),
  daily = false,
  options: { withoutPath?: boolean } = {},
) {
  const onScenario = vi.fn(),
    onCourse = vi.fn(),
    onPath = vi.fn(),
    onLegacy = vi.fn(),
    onReview = vi.fn(),
    onCollect = vi.fn().mockResolvedValue(true),
    onDaily = vi.fn(),
    onStartGame = vi.fn();
  render(
    <ExperienceHub
      progress={progress}
      notify={vi.fn()}
      onScenario={onScenario}
      onCourse={onCourse}
      onCollect={onCollect}
      onAnswer={vi.fn()}
      onSpeak={vi.fn()}
      onLegacy={onLegacy}
      onPath={options.withoutPath ? undefined : onPath}
      onReview={onReview}
      {...(daily ? { onDaily, onStartGame } : {})}
    />,
  );
  const more = screen.queryByText("更多练习");
  if (more) fireEvent.click(more);
  return {
    onScenario,
    onCourse,
    onCollect,
    onPath,
    onLegacy,
    onReview,
    onDaily,
    onStartGame,
  };
}

describe("everyday English discovery", () => {
  it("opens a daily product home and offers five modes with an explicit video choice", () => {
    renderHub();
    expect(screen.getAllByRole("tab")).toHaveLength(5);
    expect(
      screen.getByRole("tab", { name: /^今日/ }).getAttribute("aria-selected"),
    ).toBe("true");
    expect(document.querySelector("video")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /随心刷/ }));
    const pauses = vi.mocked(HTMLMediaElement.prototype.pause).mock.calls
      .length;
    fireEvent.click(screen.getByRole("tab", { name: /游戏城/ }));
    expect(
      screen.getByText("小游戏暂时无法打开，可以先继续分级学习。"),
    ).toBeTruthy();
    expect(document.querySelector("video")).toBeNull();
    expect(
      vi.mocked(HTMLMediaElement.prototype.pause).mock.calls.length,
    ).toBeGreaterThan(pauses);
    expect(
      screen.queryByRole("button", { name: "打开今日学习路线" }),
    ).toBeNull();
  });

  it("connects the game hub to real start and daily callbacks", () => {
    const { onStartGame, onDaily } = renderHub(createInitialProgress(), true);
    fireEvent.click(screen.getByRole("tab", { name: /游戏城/ }));
    fireEvent.click(screen.getByRole("button", { name: "开始词句寻宝测试" }));
    expect(onStartGame).toHaveBeenCalledWith("match", {
      unitId: "introductions",
      restart: true,
    });
    fireEvent.click(screen.getByRole("button", { name: "使用小游戏每日路线" }));
    expect(onDaily).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("tab", { name: /随心刷/ }));
    expect(screen.queryByRole("region", { name: "小游戏测试场景" })).toBeNull();
    expect(document.querySelector("video")).not.toBeNull();
  });

  it("opens the daily route without replacing the graded learning entry", () => {
    const { onDaily, onPath } = renderHub(createInitialProgress(), true);
    fireEvent.click(screen.getByRole("button", { name: "打开今日学习路线" }));
    expect(onDaily).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "打开分级学习主线" }));
    expect(onPath).toHaveBeenCalledOnce();
  });
  it("keeps the daily route usable when a host does not expose a path callback", () => {
    const { onDaily } = renderHub(createInitialProgress(), true, {
      withoutPath: true,
    });
    expect(
      screen.queryByRole("button", { name: "打开分级学习主线" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "打开今日学习路线" }));
    expect(onDaily).toHaveBeenCalledOnce();
  });
  it("does not show navigation controls without a working destination", () => {
    renderHub(createInitialProgress(), false, { withoutPath: true });
    expect(
      screen.queryByRole("button", { name: "打开分级学习主线" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /游戏城/ }));
    expect(
      screen.getByText("小游戏暂时无法打开，可以先继续分级学习。"),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "继续分级学习" })).toBeNull();
  });
  it("recommends a scenario after its matching course is completed", () => {
    const initial = createInitialProgress();
    const unit = learningUnits[0];
    const { onScenario } = renderHub({
      ...initial,
      experience: {
        ...initial.experience,
        completedActivities: [`course:${unit.course.id}`],
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "开始推荐任务" }));
    expect(onScenario).toHaveBeenCalledWith(unit.scenario.id);
  });

  it("keeps review and optional warmup available after the complete graded path", () => {
    const initial = createInitialProgress();
    const { onLegacy, onReview, onCourse, onScenario } = renderHub({
      ...initial,
      experience: {
        ...initial.experience,
        completedActivities: [
          ...learningUnits.flatMap((unit) => [
            `course:${unit.course.id}` as const,
            `scenario:${unit.scenario.id}` as const,
          ]),
          ...curriculumStages.map(
            (stage) => `course:${stage.checkpointId}` as const,
          ),
        ],
      },
    });
    expect(screen.queryByRole("button", { name: "开始推荐任务" })).toBeNull();
    expect(
      screen.getByText("全部主线任务已完成，可以换个场景再练一次。"),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: /六站起步热身 开始今日冒险/ }),
    );
    expect(onLegacy).toHaveBeenCalledOnce();
    fireEvent.click(
      screen.getByRole("button", { name: /今天学的，记得再见一面/ }),
    );
    expect(onReview).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("tab", { name: /轻课堂/ }));
    const course = screen.getByRole("button", {
      name: `开始微课：${learningUnits[0].course.title}`,
    });
    expect(course.textContent).toContain("已完成，重温一下");
    fireEvent.click(course);
    expect(onCourse).toHaveBeenCalledWith(learningUnits[0].course.id);
    fireEvent.click(screen.getByRole("tab", { name: /剧情闯关/ }));
    const scenario = screen.getByRole("button", {
      name: `进入情景：${learningUnits[0].scenario.title}`,
    });
    expect(scenario.textContent).toContain("再玩一次");
    fireEvent.click(scenario);
    expect(onScenario).toHaveBeenCalledWith(learningUnits[0].scenario.id);
  });
  it("provides stage discovery and direct stage self-checks alongside the full course library", () => {
    const { onCourse, onPath } = renderHub();
    fireEvent.click(screen.getByRole("button", { name: "打开分级学习主线" }));
    expect(onPath).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("tab", { name: /轻课堂/ }));
    expect(
      screen.getByText("从课文理解、语法对比走到复述和换场景练习。"),
    ).toBeTruthy();
    const filters = within(screen.getByRole("group", { name: "课程学习阶段" }));
    fireEvent.click(filters.getByRole("button", { name: "入门开口" }));
    expect(
      screen.getByRole("button", {
        name: `开始微课：${learningUnits[0].course.title}`,
      }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "阶段自测：入门开口" }));
    expect(onCourse).toHaveBeenCalledWith("checkpoint-foundation");
  });
  it("exposes a registered path course and scenario from the main discovery modes", () => {
    const unit = learningUnits[0];
    const { onCourse, onScenario } = renderHub();
    fireEvent.click(screen.getByRole("tab", { name: /轻课堂/ }));
    fireEvent.click(
      screen.getByRole("button", { name: `开始微课：${unit.course.title}` }),
    );
    expect(onCourse).toHaveBeenCalledWith(unit.course.id);
    fireEvent.click(screen.getByRole("tab", { name: /剧情闯关/ }));
    fireEvent.click(
      screen.getByRole("button", { name: `进入情景：${unit.scenario.title}` }),
    );
    expect(onScenario).toHaveBeenCalledWith(unit.scenario.id);
  });

  it("resumes a saved path session that is outside the original four microcourses", () => {
    const unit = learningUnits[0];
    const initial = createInitialProgress();
    const { onCourse } = renderHub({
      ...initial,
      experience: {
        ...initial.experience,
        sessions: {
          [`course:${unit.course.id}`]: {
            index: 0,
            answers: [],
            mistakes: 0,
            slide: 1,
          },
        },
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "继续学习" }));
    expect(onCourse).toHaveBeenCalledWith(unit.course.id);
    fireEvent.click(screen.getByRole("tab", { name: /轻课堂/ }));
    const course = screen.getByRole("button", {
      name: `开始微课：${unit.course.title}`,
    });
    expect(course.textContent).toContain("接着上次学");
  });
  it("resumes a saved conversation through the actual scenario callback", () => {
    const unit = learningUnits[0];
    const initial = createInitialProgress();
    const { onScenario } = renderHub({
      ...initial,
      experience: {
        ...initial.experience,
        sessions: {
          [`scenario:${unit.scenario.id}`]: {
            index: 1,
            answers: [
              unit.scenario.steps[0].options.find((option) => option.correct)!
                .text,
            ],
            mistakes: 0,
          },
        },
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "继续学习" }));
    expect(onScenario).toHaveBeenCalledWith(unit.scenario.id);
  });
  it("keeps the original discovery modes available beside the arcade", () => {
    window.history.replaceState({}, "", "/?view=feed");
    renderHub();
    expect(
      screen.getByRole("heading", { name: "把喜欢的日常，过成英语现场。" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("tab", { name: /随心刷/ }).getAttribute("aria-selected"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("tab", { name: /剧情闯关/ }));
    expect(
      screen.getAllByRole("button", { name: /进入情景/ }).length,
    ).toBeGreaterThan(1);
    fireEvent.click(screen.getByRole("tab", { name: /轻课堂/ }));
    expect(
      screen.getAllByRole("button", { name: /开始微课/ }).length,
    ).toBeGreaterThan(1);
  });

  it("collects an expression rather than treating a view as mastery", () => {
    const { onCollect } = renderHub();
    fireEvent.click(screen.getByRole("tab", { name: /随心刷/ }));
    fireEvent.click(screen.getAllByRole("button", { name: "收藏这句表达" })[0]);
    expect(onCollect).toHaveBeenCalled();
    expect(screen.getByText("看过不等于会说，试着用一句。")).toBeTruthy();
  });

  it("replaces the expression and challenge when switching clips", () => {
    renderHub();
    fireEvent.click(screen.getByRole("tab", { name: /随心刷/ }));
    for (let i = 0; i < 4; i++)
      fireEvent.click(screen.getByRole("button", { name: "下一条短片" }));
    expect(document.querySelectorAll(".clip-expression").length).toBe(1);
    expect(document.querySelectorAll(".quick-challenge").length).toBe(1);
  });
});
