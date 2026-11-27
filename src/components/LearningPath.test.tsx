import { createInitialAdventure } from "../adventure/defaults";
import { createInitialDefense } from "../defense/defaults";
import { createInitialGames } from "../games/defaults";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Progress } from "../learning/types";
import type { LearningUnit } from "../path/types";
import LearningPath from "./LearningPath";
import { speak } from "./ui";

const { units } = vi.hoisted(() => {
  const make = (day: number, id: string, title: string) => ({
    id,
    day,
    title,
    theme: "生活日常",
    goal: `能完成${title}`,
    minutes: 12,
    words: Array.from({ length: 6 }, (_, i) => ({
      id: `path-${id}-${i}`,
      english: i < 4 ? `word${day}${i}` : `Useful expression ${day}${i}.`,
      meaning: `意思${i}`,
      phonetic: "/wɜːd/",
      example: `Example ${day}${i}.`,
      translation: `例句${i}`,
    })),
    course: {
      id: `path-${id}`,
      title: `小课${day}`,
      subtitle: "读懂再使用",
      emoji: "🌱",
      minutes: 5,
      phraseIds: [],
      slides: Array.from({ length: 3 }, (_, i) => ({
        title: `讲解${day}-${i}`,
        body: `说明${day}-${i}`,
        en: `Reading ${day}-${i}.`,
        zh: `课文${day}-${i}`,
        tip: "试着使用",
      })),
      checks: [],
    },
    scenario: {
      id: `path-${id}`,
      title: `剧情${day}`,
      subtitle: "把话接下去",
      location: "小镇",
      emoji: "💬",
      minutes: 5,
      phraseIds: [],
      steps: [],
    },
    speaking: {
      prompt: `请介绍${title}`,
      modelAnswer: `This is my example ${day}.`,
      translation: `示例${day}`,
      checklist: ["我说出了完整句子", "我补充了一个细节", "我尝试回应对方"],
      seconds: 45,
    },
  });
  return {
    units: [
      make(1, "introductions", "认识自己"),
      make(2, "preferences", "表达喜好"),
      make(15, "present-actions", "平时与此刻"),
      make(21, "life-experiences", "讲一次新体验"),
    ],
  };
});
vi.mock("../path", () => ({ learningUnits: units }));
vi.mock("../learning/graded-curriculum", async () => {
  const { curriculumStages } = await import("../curriculum/stages");
  const getStageForUnit = (unit: LearningUnit | string) => {
    const item =
      typeof unit === "string"
        ? units.find((value) => value.id === unit)!
        : unit;
    return curriculumStages.find(
      (stage) => item.day >= stage.fromDay && item.day <= stage.toDay,
    )!;
  };
  const getStageStats = (progress: Progress, stageId: string) => {
    const stage = curriculumStages.find((item) => item.id === stageId)!;
    const members = units.filter(
      (unit) => getStageForUnit(unit).id === stageId,
    );
    const done = (unit: (typeof units)[number]) =>
      ["course", "scenario"].filter((kind) =>
        progress.experience.completedActivities.includes(
          `${kind}:${unit.course.id}` as never,
        ),
      ).length;
    const completedUnits = members.filter((unit) => done(unit) === 2).length;
    const checkpointDone = progress.experience.completedActivities.includes(
      `course:${stage.checkpointId}`,
    );
    return {
      totalUnits: members.length,
      completedUnits,
      completedTasks: members.reduce((n, unit) => n + done(unit), 0),
      totalTasks: members.length * 2,
      checkpointDone,
      completed: completedUnits === members.length && checkpointDone,
    };
  };
  return {
    getStageForUnit,
    getStageStats,
    getUnitFocus: () => ["本单元的句型重点"],
    getRecommendedTask: (progress: Progress) => {
      for (const stage of curriculumStages) {
        for (const unit of units.filter(
          (unit) => getStageForUnit(unit).id === stage.id,
        )) {
          for (const kind of ["course", "scenario"] as const) {
            if (
              !progress.experience.completedActivities.includes(
                `${kind}:${unit.course.id}`,
              )
            )
              return {
                kind,
                id: unit.course.id,
                unitId: unit.id,
                stageId: stage.id,
                label: `第 ${unit.day} 单元 · ${unit.title}`,
              };
          }
        }
        if (!getStageStats(progress, stage.id).checkpointDone)
          return {
            kind: "course",
            id: stage.checkpointId,
            stageId: stage.id,
            label: `${stage.title} · 换场景自测`,
          };
      }
      return undefined;
    },
  };
});
vi.mock("../learning/learning-path", () => ({
  getUnitStatus: (progress: Progress, unit: LearningUnit) => {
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
  getNextUnit: (progress: Progress) =>
    units.find(
      (unit) =>
        !progress.experience.completedActivities.includes(
          `course:${unit.course.id}`,
        ) ||
        !progress.experience.completedActivities.includes(
          `scenario:${unit.scenario.id}`,
        ),
    ),
  getPathStats: (progress: Progress) => {
    const completedTasks = units.reduce(
      (n, unit) =>
        n +
        Number(
          progress.experience.completedActivities.includes(
            `course:${unit.course.id}`,
          ),
        ) +
        Number(
          progress.experience.completedActivities.includes(
            `scenario:${unit.scenario.id}`,
          ),
        ),
      0,
    );
    return {
      completedUnits: units.filter(
        (unit) =>
          progress.experience.completedActivities.includes(
            `course:${unit.course.id}`,
          ) &&
          progress.experience.completedActivities.includes(
            `scenario:${unit.scenario.id}`,
          ),
      ).length,
      totalUnits: units.length,
      completedTasks,
      totalTasks: units.length * 2,
    };
  },
}));
vi.mock("./SpeakingRecorder", () => ({
  default: ({
    prompt,
    filename,
    suspended,
  }: {
    prompt: string;
    filename: string;
    suspended?: boolean;
  }) => (
    <div
      data-testid="recorder"
      data-file={filename}
      data-suspended={String(Boolean(suspended))}
    >
      {prompt}
    </div>
  ),
}));
vi.mock("./ui", () => ({ speak: vi.fn() }));

const fresh = (): Progress => ({
  version: 12,
  adventure: createInitialAdventure(),
  defense: createInitialDefense(),
  games: createInitialGames(),
  name: "小树",
  dailyGoal: 30,
  xp: 0,
  completedLessons: [],
  history: {},
  reviews: {},
  completions: {},
  reviewLog: {},
  experience: {
    savedPhraseIds: [],
    completedActivities: [],
    activityLog: {},
    sessions: {},
    lastClipId: null,
    watchedClipIds: [],
  },
});
const setup = (
  progress = fresh(),
  suspended = false,
  initialUnitId?: string,
) => {
  const props = {
    progress,
    onCourse: vi.fn(),
    onScenario: vi.fn(),
    onReview: vi.fn(),
    notify: vi.fn(),
    suspended,
    initialUnitId,
  };
  return { ...render(<LearningPath {...props} />), props };
};
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("foundation learning path", () => {
  it("starts the next unchecked task directly from the overview", () => {
    const first = setup();
    fireEvent.click(screen.getByRole("button", { name: "开始推荐练习" }));
    expect(first.props.onCourse).toHaveBeenCalledWith("path-introductions");
    cleanup();
    const p = fresh();
    const second = setup({
      ...p,
      experience: {
        ...p.experience,
        completedActivities: ["course:path-introductions"],
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "开始推荐练习" }));
    expect(second.props.onScenario).toHaveBeenCalledWith("path-introductions");
  });

  it("offers the first unfinished unit and real checked task counts", () => {
    const progress = fresh();
    progress.experience.completedActivities = [
      "course:path-introductions",
      "scenario:path-introductions",
    ];
    setup(progress);
    expect(
      screen
        .getByRole("button", { name: "第2单元：表达喜好" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.getByText("1 / 4 单元")).toBeTruthy();
    expect(screen.getByText("2 / 8 项练习已检查")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "表达喜好" })).toBeTruthy();
  });
  it("allows choosing another unit and launches its actual activities without mutating progress", () => {
    const progress = fresh(),
      before = JSON.stringify(progress);
    const { props } = setup(progress);
    fireEvent.click(screen.getByRole("button", { name: "第2单元：表达喜好" }));
    fireEvent.click(screen.getByRole("button", { name: "学习词句与听读" }));
    fireEvent.click(screen.getByRole("button", { name: "练习本单元对话" }));
    expect(props.onCourse).toHaveBeenCalledExactlyOnceWith("path-preferences");
    expect(props.onScenario).toHaveBeenCalledExactlyOnceWith(
      "path-preferences",
    );
    expect(JSON.stringify(progress)).toBe(before);
    expect(screen.getByTestId("recorder").getAttribute("data-file")).toContain(
      "preferences",
    );
  });
  it("shows completion from checked activity receipts rather than a self-check", () => {
    const progress = fresh();
    progress.experience.completedActivities = ["course:path-introductions"];
    setup(progress);
    expect(screen.getByText("词句与听读已完成")).toBeTruthy();
    expect(screen.queryByText("本单元已完成")).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: "我说出了完整句子" }));
    expect(screen.queryByText("本单元已完成")).toBeNull();
    expect(progress.experience.completedActivities).toEqual([
      "course:path-introductions",
    ]);
  });
  it("reveals the model only on request and resets temporary notes for another unit", () => {
    setup();
    expect(screen.queryByText("This is my example 1.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "查看表达示例" }));
    expect(screen.getByText("This is my example 1.")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: "我说出了完整句子" }));
    fireEvent.click(screen.getByRole("button", { name: "第2单元：表达喜好" }));
    expect(screen.queryByText("This is my example 2.")).toBeNull();
    expect(
      (
        screen.getByRole("checkbox", {
          name: "我说出了完整句子",
        }) as HTMLInputElement
      ).checked,
    ).toBe(false);
  });
  it("keeps future exam training honest and review reachable", () => {
    const { props } = setup();
    fireEvent.click(screen.getByRole("button", { name: "去记忆背包复习" }));
    expect(props.onReview).toHaveBeenCalledOnce();
    expect(screen.getByText(/四六级.*听力.*阅读.*写作.*翻译/)).toBeTruthy();
    expect(screen.getByText(/雅思.*听.*说.*读.*写/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /开始.*模考/ })).toBeNull();
    expect(screen.getByText(/不代表.*考试分数/)).toBeTruthy();
  });
  it("allows revisiting completed units and forwards recorder suspension", () => {
    const progress = fresh();
    progress.experience.completedActivities = [
      "course:path-introductions",
      "scenario:path-introductions",
      "course:path-preferences",
      "scenario:path-preferences",
      "course:path-present-actions",
      "scenario:path-present-actions",
      "course:path-life-experiences",
      "scenario:path-life-experiences",
    ];
    setup(progress, true);
    expect(
      screen.getByText("全部单元已走过，可以挑一个情景再练一次。"),
    ).toBeTruthy();
    expect(screen.getByTestId("recorder").getAttribute("data-suspended")).toBe(
      "true",
    );
    expect(
      screen
        .getByRole("button", { name: "第1单元：认识自己" })
        .hasAttribute("disabled"),
    ).toBe(false);
  });
  it("lets a learner hear vocabulary and a revealed model without marking a unit complete", () => {
    const { props } = setup();
    fireEvent.click(screen.getByRole("button", { name: "朗读 word10" }));
    expect(speak).toHaveBeenLastCalledWith("word10", props.notify);
    fireEvent.click(screen.getByRole("button", { name: "查看表达示例" }));
    fireEvent.click(screen.getByRole("button", { name: "听一遍示例" }));
    expect(speak).toHaveBeenLastCalledWith(
      "This is my example 1.",
      props.notify,
    );
    fireEvent.click(screen.getByRole("button", { name: "收起表达示例" }));
    expect(screen.queryByText("This is my example 1.")).toBeNull();
    const checkbox = screen.getByRole("checkbox", {
      name: "我说出了完整句子",
    }) as HTMLInputElement;
    fireEvent.click(checkbox);
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(false);
    expect(props.progress.experience.completedActivities).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: /推荐继续/ }));
    expect(
      screen
        .getByRole("button", { name: "第1单元：认识自己" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("exposes higher stages without a hard lock and opens the selected real unit", () => {
    const { props } = setup();
    fireEvent.click(screen.getByRole("button", { name: "学习阶段：句子进阶" }));
    expect(
      screen
        .getByRole("button", { name: "第15单元：平时与此刻" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      screen.queryByRole("button", { name: "第1单元：认识自己" }),
    ).toBeNull();
    expect(screen.getByText("本单元的句型重点")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "学习词句与听读" }));
    expect(props.onCourse).toHaveBeenCalledWith("path-present-actions");
    fireEvent.click(screen.getByRole("button", { name: "学习阶段：连贯沟通" }));
    expect(
      screen
        .getByRole("button", { name: "第21单元：讲一次新体验" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });
  it("accepts a map deep link and offers the stage checkpoint as a real course", () => {
    const { props } = setup(fresh(), false, "life-experiences");
    expect(
      screen
        .getByRole("button", { name: "第21单元：讲一次新体验" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "开始连贯沟通自测" }));
    expect(props.onCourse).toHaveBeenCalledWith("checkpoint-connected");
    expect(screen.getByText(/单元练习与阶段自测分别记录/)).toBeTruthy();
  });
  it("recommends the stage check before the next stage and can revisit its finished check", () => {
    const p = fresh();
    p.experience.completedActivities = [
      "course:path-introductions",
      "scenario:path-introductions",
      "course:path-preferences",
      "scenario:path-preferences",
    ];
    const { props } = setup(p);
    fireEvent.click(screen.getByRole("button", { name: "开始推荐练习" }));
    expect(props.onCourse).toHaveBeenCalledWith("checkpoint-foundation");
    cleanup();
    setup({
      ...p,
      experience: {
        ...p.experience,
        completedActivities: [
          ...p.experience.completedActivities,
          "course:checkpoint-foundation",
        ],
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "学习阶段：入门开口" }));
    expect(
      screen.getByRole("button", { name: "重做入门开口自测" }),
    ).toBeTruthy();
  });
});
