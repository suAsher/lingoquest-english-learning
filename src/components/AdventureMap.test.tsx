import { createInitialAdventure } from "../adventure/defaults";
import { createInitialDefense } from "../defense/defaults";
import { createInitialGames } from "../games/defaults";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import type { Progress } from "../learning/types";
import AdventureMap from "./AdventureMap";

const { units, lessons } = vi.hoisted(() => ({
  units: [
    {
      id: "first",
      day: 1,
      title: "介绍自己",
      goal: "说清身份",
      minutes: 12,
      course: { id: "path-first" },
      scenario: { id: "path-first" },
    },
    {
      id: "present-actions",
      day: 15,
      title: "平时与此刻",
      goal: "区分现在与习惯",
      minutes: 18,
      course: { id: "path-present-actions" },
      scenario: { id: "path-present-actions" },
    },
    {
      id: "connected-opinions",
      day: 26,
      title: "把观点连起来",
      goal: "给出理由和结论",
      minutes: 22,
      course: { id: "path-connected-opinions" },
      scenario: { id: "path-connected-opinions" },
    },
  ],
  lessons: [
    {
      id: "hello",
      title: "你好，世界",
      location: "微风岛",
      subtitle: "第一声问候",
      minutes: 4,
      emoji: "👋",
    },
    {
      id: "food",
      title: "点一份午餐",
      location: "咖啡馆",
      subtitle: "说出需要",
      minutes: 4,
      emoji: "🍵",
    },
  ],
}));
vi.mock("../path", () => ({ learningUnits: units }));
vi.mock("../learning/curriculum", () => ({ lessons }));
vi.mock("../learning/engine", () => ({
  isLessonUnlocked: (progress: Progress, id: string) =>
    id === "hello" || progress.completedLessons.includes("hello"),
}));
vi.mock("../learning/learning-path", () => ({
  getUnitStatus: (progress: Progress, unit: (typeof units)[number]) => {
    const courseDone = progress.experience.completedActivities.includes(
      `course:${unit.course.id}`,
    );
    const scenarioDone = progress.experience.completedActivities.includes(
      `scenario:${unit.scenario.id}`,
    );
    return {
      courseDone,
      scenarioDone,
      completed: courseDone && scenarioDone,
      started: courseDone || scenarioDone,
    };
  },
}));
vi.mock("../learning/graded-curriculum", async () => {
  const { curriculumStages } = await import("../curriculum/stages");
  return {
    getStageForUnit: (unit: (typeof units)[number]) =>
      curriculumStages.find(
        (stage) => unit.day >= stage.fromDay && unit.day <= stage.toDay,
      ),
    getUnitFocus: (unit: (typeof units)[number]) => [unit.goal],
    getStageStats: (progress: Progress, stageId: string) => {
      const stage = curriculumStages.find((stage) => stage.id === stageId)!;
      const selected = units.filter(
        (unit) => unit.day >= stage.fromDay && unit.day <= stage.toDay,
      );
      const completedUnits = selected.filter(
        (unit) =>
          progress.experience.completedActivities.includes(
            `course:${unit.course.id}`,
          ) &&
          progress.experience.completedActivities.includes(
            `scenario:${unit.scenario.id}`,
          ),
      ).length;
      const checkpointDone = progress.experience.completedActivities.includes(
        `course:${stage.checkpointId}`,
      );
      return {
        completedUnits,
        totalUnits: selected.length,
        checkpointDone,
        completed: completedUnits === selected.length && checkpointDone,
      };
    },
  };
});
const fresh = () =>
  ({
    version: 9,
    adventure: createInitialAdventure(),
    defense: createInitialDefense(),
    games: createInitialGames(),
    name: "小树",
    completedLessons: [],
    experience: { completedActivities: [] },
  }) as unknown as Progress;
const setup = (progress = fresh(), actions = true) => {
  const props = {
    progress,
    startLesson: vi.fn(),
    navigate: vi.fn(),
    notify: vi.fn(),
    onSelectUnit: actions ? vi.fn() : undefined,
    onCourse: actions ? vi.fn() : undefined,
  };
  return { ...render(<AdventureMap {...props} />), props };
};
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("complete graded learning map", () => {
  it("shows all stages and opens advanced units instead of ending at the old six stops", () => {
    const { props } = setup();
    fireEvent.click(
      screen.getByRole("button", { name: "第15单元：平时与此刻" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "第26单元：把观点连起来" }),
    );
    expect(props.onSelectUnit).toHaveBeenNthCalledWith(1, "present-actions");
    expect(props.onSelectUnit).toHaveBeenNthCalledWith(2, "connected-opinions");
    expect(screen.getByRole("heading", { name: "连贯沟通" })).toBeTruthy();
    expect(screen.queryByText(/本版包含以上六站/)).toBeNull();
  });
  it("opens a real stage check while keeping practice and check completion distinct", () => {
    const p = fresh();
    p.experience.completedActivities = [
      "course:path-first",
      "scenario:path-first",
    ];
    const { props } = setup(p);
    const stage = screen.getByRole("region", { name: "入门开口学习阶段" });
    expect(within(stage).getByText("1 / 1 单元练习完成")).toBeTruthy();
    expect(within(stage).getByText(/阶段自测待完成/)).toBeTruthy();
    fireEvent.click(
      within(stage).getByRole("button", { name: "开始入门开口自测" }),
    );
    expect(props.onCourse).toHaveBeenCalledWith("checkpoint-foundation");
  });
  it("preserves original lesson unlocks and rewards in an explicit warmup area", () => {
    const p = fresh();
    p.completedLessons = ["hello"];
    const { props } = setup(p);
    fireEvent.click(screen.getByText("起步热身 · 原六站练习"));
    const warmup = screen.getByRole("group", { name: "原有基础热身课程" });
    const button = within(warmup).getByRole("button", { name: /点一份午餐/ });
    expect((button as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(button);
    expect(props.startLesson).toHaveBeenCalledWith(lessons[1]);
    expect(p.completedLessons).toEqual(["hello"]);
  });
  it("keeps a locked warmup locked and can revisit complete units and checks", () => {
    const p = fresh();
    p.experience.completedActivities = [
      "course:path-first",
      "scenario:path-first",
      "course:checkpoint-foundation",
    ];
    const { props } = setup(p);
    fireEvent.click(screen.getByText("起步热身 · 原六站练习"));
    expect(
      (screen.getByRole("button", { name: /点一份午餐/ }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "第1单元：介绍自己" }));
    fireEvent.click(screen.getByRole("button", { name: "重做入门开口自测" }));
    expect(props.onSelectUnit).toHaveBeenCalledWith("first");
    expect(props.onCourse).toHaveBeenCalledWith("checkpoint-foundation");
  });
  it("falls back to the path entry if an older embedding has not supplied deep-link callbacks", () => {
    const { props } = setup(fresh(), false);
    fireEvent.click(
      screen.getByRole("button", { name: "第15单元：平时与此刻" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "开始句子进阶自测" }));
    expect(props.navigate).toHaveBeenCalledTimes(2);
    expect(props.navigate).toHaveBeenCalledWith("path");
  });
});
