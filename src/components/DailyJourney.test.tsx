import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import DailyJourney from "./DailyJourney";
import { createInitialProgress } from "../learning/engine";
import { createInitialGames } from "../games/defaults";
import { learningUnits } from "../path";
import { speak } from "./ui";

const { readJourney } = vi.hoisted(() => ({ readJourney: vi.fn() }));
vi.mock("../learning/daily-journey", () => ({ getDailyJourney: readJourney }));
vi.mock("./ui", () => ({ speak: vi.fn() }));

const unit = learningUnits[0];
const originalMediaDevices = Object.getOwnPropertyDescriptor(
  navigator,
  "mediaDevices",
);
const plan = {
  day: "2026-10-28",
  unitId: unit.id,
  task: { kind: "course" as const, id: unit.course.id },
  learningDone: false,
};
const tasks = [
  {
    id: "game-one",
    title: "先找回熟悉的词句",
    description: "玩一小关，给记忆热身。",
    estimate: "约 3 分钟",
    done: false,
    action: "game" as const,
    mode: "match" as const,
  },
  {
    id: "learn",
    title: "推进一小节",
    description: "读一段讲解或完成一轮回应。",
    estimate: "约 6 分钟",
    done: false,
    action: "learn" as const,
  },
  {
    id: "game-two",
    title: "换种玩法再用一次",
    description: "用另一种方式练习。",
    estimate: "约 3 分钟",
    done: false,
    action: "game" as const,
    mode: "build" as const,
  },
  {
    id: "speak",
    title: "用自己的信息说一遍",
    description: "可以停顿，也可以重来。",
    estimate: "约 2 分钟",
    done: false,
    action: "speak" as const,
  },
];
const journey = () => ({
  plan,
  unit,
  minutes: 15,
  tasks,
  completedTasks: 0,
  totalTasks: 4,
  complete: false,
  dueCount: 3,
});
const progress = () => ({
  ...createInitialProgress(),
  games: createInitialGames(),
});
function props() {
  return {
    progress: progress(),
    notify: vi.fn(),
    onStartGame: vi.fn(),
    onCourse: vi.fn(),
    onScenario: vi.fn(),
    onSpeakConfirmed: vi.fn().mockResolvedValue(true),
    onMinutes: vi.fn().mockResolvedValue(true),
    onReview: vi.fn(),
    onPath: vi.fn(),
    onWatch: vi.fn(),
  };
}

beforeEach(() => {
  readJourney.mockReturnValue(journey());
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  if (originalMediaDevices)
    Object.defineProperty(navigator, "mediaDevices", originalMediaDevices);
  else Reflect.deleteProperty(navigator, "mediaDevices");
});

describe("an honest daily learning route", () => {
  it("opens the real expedition and actual living encounter from daily task cards", async () => {
    readJourney.mockReturnValue({
      ...journey(),
      tasks: [
        { ...tasks[0], title: "守过一波远征", action: "defense" },
        {
          ...tasks[2],
          id: "encounter",
          title: "说完两轮生活对话",
          action: "encounter",
        },
      ],
      totalTasks: 2,
    });
    const callbacks = { ...props(), onDefense: vi.fn(), onEncounter: vi.fn() };
    render(<DailyJourney {...callbacks} />);
    fireEvent.click(screen.getByRole("button", { name: "开始：守过一波远征" }));
    await waitFor(() => expect(callbacks.onDefense).toHaveBeenCalledOnce());
    fireEvent.click(
      screen.getByRole("button", { name: "开始：说完两轮生活对话" }),
    );
    await waitFor(() => expect(callbacks.onEncounter).toHaveBeenCalledOnce());
    expect(callbacks.onCourse).not.toHaveBeenCalled();
  });
  it("shows suggested minutes and real task counts without inventing elapsed time", () => {
    render(<DailyJourney {...props()} />);
    expect(screen.getByRole("region", { name: "今日学习路线" })).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "15 分钟" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      screen
        .getByRole("progressbar", { name: "今日路线完成任务" })
        .getAttribute("aria-valuenow"),
    ).toBe("0");
    expect(document.querySelectorAll(".daily-task")).toHaveLength(4);
    expect(screen.getByText(/建议时长/)).toBeTruthy();
    expect(screen.queryByText("已学习 15 分钟")).toBeNull();
  });

  it("saves a minutes choice and renders only the selector's corresponding tasks", async () => {
    const callbacks = props();
    const { rerender } = render(<DailyJourney {...callbacks} />);
    fireEvent.click(screen.getByRole("button", { name: "3 分钟" }));
    await waitFor(() => expect(callbacks.onMinutes).toHaveBeenCalledWith(3));
    readJourney.mockReturnValue({
      ...journey(),
      minutes: 3,
      tasks: [tasks[0]],
      totalTasks: 1,
    });
    rerender(<DailyJourney {...callbacks} />);
    expect(document.querySelectorAll(".daily-task")).toHaveLength(1);
    expect(
      screen
        .getByRole("button", { name: "3 分钟" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.getByText(/开口可选/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "3 分钟" }));
    expect(callbacks.onMinutes).toHaveBeenCalledTimes(1);
  });

  it("keeps the current plan selected when the minutes change cannot be saved", async () => {
    const callbacks = props();
    callbacks.onMinutes.mockResolvedValue(false);
    render(<DailyJourney {...callbacks} />);
    fireEvent.click(screen.getByRole("button", { name: "10 分钟" }));
    await screen.findByRole("alert");
    expect(
      screen
        .getByRole("button", { name: "15 分钟" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(callbacks.notify).toHaveBeenCalled();
  });

  it("opens a game for this unit and the frozen course task without checking it off", async () => {
    const callbacks = props();
    render(<DailyJourney {...callbacks} />);
    fireEvent.click(
      screen.getByRole("button", { name: "开始：先找回熟悉的词句" }),
    );
    await waitFor(() =>
      expect(callbacks.onStartGame).toHaveBeenCalledWith("match", {
        unitId: unit.id,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "学习一小节" }));
    await waitFor(() =>
      expect(callbacks.onCourse).toHaveBeenCalledWith(unit.course.id),
    );
    expect(
      screen
        .getByRole("progressbar", { name: "今日路线完成任务" })
        .getAttribute("aria-valuenow"),
    ).toBe("0");
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("opens a frozen scenario instead of silently replacing it with a new recommendation", async () => {
    readJourney.mockReturnValue({
      ...journey(),
      plan: { ...plan, task: { kind: "scenario", id: unit.scenario.id } },
    });
    const callbacks = props();
    render(<DailyJourney {...callbacks} />);
    fireEvent.click(screen.getByRole("button", { name: "学习一小节" }));
    await waitFor(() =>
      expect(callbacks.onScenario).toHaveBeenCalledWith(unit.scenario.id),
    );
    expect(callbacks.onCourse).not.toHaveBeenCalled();
  });

  it("handles failed task launch and does not pretend to finish the route", async () => {
    const callbacks = props();
    callbacks.onStartGame.mockRejectedValue(new Error("closed"));
    render(<DailyJourney {...callbacks} />);
    fireEvent.click(
      screen.getByRole("button", { name: "开始：先找回熟悉的词句" }),
    );
    await screen.findByRole("alert");
    expect(screen.queryByText("今天这一小步已完成。")).toBeNull();
  });

  it("allows explicit spoken self-check without a microphone and never starts it automatically", async () => {
    const getUserMedia = vi.fn();
    vi.stubGlobal("MediaRecorder", undefined);
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia },
    });
    const callbacks = props();
    render(<DailyJourney {...callbacks} />);
    expect(screen.getByText(/此设备暂不支持录音/)).toBeTruthy();
    expect(getUserMedia).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "去开口" }));
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "把今天的一句，说成自己的。" }),
    );
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(callbacks.onSpeakConfirmed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "我已说过并自查" }));
    await waitFor(() =>
      expect(callbacks.onSpeakConfirmed).toHaveBeenCalledOnce(),
    );
    expect(screen.getByText(/这是自主确认/)).toBeTruthy();
    expect(screen.queryByText("今天这一小步已完成。")).toBeNull();
  });

  it("prevents duplicate spoken confirmation while saving and preserves a failed confirmation", async () => {
    let finish: (value: boolean) => void = () => {};
    const callbacks = props();
    callbacks.onSpeakConfirmed.mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          finish = resolve;
        }),
    );
    render(<DailyJourney {...callbacks} />);
    fireEvent.click(screen.getByRole("button", { name: "我已说过并自查" }));
    expect(
      screen
        .getByRole("button", { name: "正在保存自查…" })
        .hasAttribute("disabled"),
    ).toBe(true);
    finish(false);
    await screen.findByRole("alert");
    expect(
      screen
        .getByRole("button", { name: "我已说过并自查" })
        .hasAttribute("disabled"),
    ).toBe(false);
    expect(callbacks.onSpeakConfirmed).toHaveBeenCalledOnce();
  });

  it("shows an endpoint only for real completed state and keeps free choice available", () => {
    readJourney.mockReturnValue({
      ...journey(),
      tasks: tasks.map((task) => ({ ...task, done: true })),
      completedTasks: 4,
      complete: true,
    });
    const callbacks = props();
    callbacks.progress = {
      ...callbacks.progress,
      games: { ...callbacks.progress.games, spokenDays: [plan.day] },
    };
    render(<DailyJourney {...callbacks} />);
    expect(screen.getByText("今天这一小步已完成。")).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "今天已自行确认开口" })
        .hasAttribute("disabled"),
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "自由刷一会儿" }));
    fireEvent.click(screen.getByRole("button", { name: "回到分级主线" }));
    fireEvent.click(screen.getByRole("button", { name: "打开到期复习" }));
    expect(callbacks.onWatch).toHaveBeenCalledOnce();
    expect(callbacks.onPath).toHaveBeenCalledOnce();
    expect(callbacks.onReview).toHaveBeenCalledOnce();
  });

  it("suspends recorder and task controls while another learning dialog is open", () => {
    const cancel = vi.fn();
    vi.stubGlobal("speechSynthesis", { cancel });
    render(<DailyJourney {...props()} suspended />);
    expect(
      screen.getByRole("button", { name: "3 分钟" }).hasAttribute("disabled"),
    ).toBe(true);
    expect(
      screen
        .getByRole("button", { name: "学习一小节" })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(
      screen
        .getByRole("button", { name: "我已说过并自查" })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(cancel).toHaveBeenCalled();
  });

  it("plays a reference only by choice and does not count listening as self-expression", () => {
    const callbacks = props();
    render(<DailyJourney {...callbacks} />);
    fireEvent.click(screen.getByText("需要一点提示？看表达示例"));
    fireEvent.click(screen.getByRole("button", { name: "听表达示例" }));
    expect(speak).toHaveBeenCalledWith(
      unit.speaking.modelAnswer,
      callbacks.notify,
    );
    expect(callbacks.onSpeakConfirmed).not.toHaveBeenCalled();
  });

  it("offers the main route safely if a daily plan cannot be read", () => {
    readJourney.mockReturnValue({ ...journey(), plan: null, unit: undefined });
    const callbacks = props();
    render(<DailyJourney {...callbacks} />);
    expect(screen.getByText("今日路线暂时无法读取。")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "回到分级主线" }));
    expect(callbacks.onPath).toHaveBeenCalledOnce();
  });
});
