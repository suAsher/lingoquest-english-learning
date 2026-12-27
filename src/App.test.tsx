import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import App from "./App";
function openSettings() {
  const summary = screen.getByText("历史学习与设置", { exact: true });
  if (!summary.closest("details")?.open) fireEvent.click(summary);
}
import { lessons } from "./learning/curriculum";
import { STORAGE_KEY } from "./learning/storage";
import { learningUnits } from "./path";

describe("learner experience", () => {
  beforeEach(() => {
    localStorage.clear();
    // Someone who has already said who they are; Welcome has its own test.
    localStorage.setItem("lingoquest.role", "any");
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("starts with honest zero progress and opens the first lesson", () => {
    render(<App />);
    expect(
      screen.getByRole("heading", { name: "今天，练点用得上的。" }),
    ).toBeTruthy();
    fireEvent.click(
      within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
        "button",
        { name: /^我的/ },
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "课程与游戏" }));
    fireEvent.click(screen.getByText("更多练习"));
    fireEvent.click(screen.getByRole("button", { name: /开始今日冒险/ }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "检查答案" }).hasAttribute("disabled"),
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "退出练习" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("navigates to review and explains how to collect new words", () => {
    render(<App />);
    fireEvent.click(
      within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
        "button",
        {
          name: /^我的/,
        },
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "记忆背包" }));
    expect(screen.getByText("把学过的，变成自己的。")).toBeTruthy();
    expect(
      screen.getByText("背包还是空的，先去认识几个新朋友吧。"),
    ).toBeTruthy();
  });

  it("opens the exact curriculum unit selected on the main map", () => {
    render(<App />);
    fireEvent.click(
      within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
        "button",
        {
          name: /^我的/,
        },
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "冒险地图" }));
    const unit = learningUnits[1];
    fireEvent.click(
      screen.getByRole("button", {
        name: `第${unit.day}单元：${unit.title}`,
      }),
    );
    expect(document.querySelector("#selected-unit-title")?.textContent).toBe(
      unit.title,
    );
    fireEvent.click(screen.getByRole("button", { name: "学习词句与听读" }));
    expect(screen.getByRole("dialog").textContent).toContain(unit.course.title);
  });

  it("marks a daily learning step only after moving forward in the actual lesson", async () => {
    render(<App />);
    fireEvent.click(
      within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
        "button",
        { name: /^我的/ },
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "课程与游戏" }));
    fireEvent.click(screen.getByText("更多练习"));
    fireEvent.click(screen.getByRole("button", { name: "打开今日学习路线" }));
    const daily = await screen.findByRole("region", { name: "今日学习路线" });
    expect(
      JSON.parse(localStorage.getItem(STORAGE_KEY)!).games.dailyPlan
        .learningDone,
    ).toBe(false);
    fireEvent.click(within(daily).getByRole("button", { name: "学习一小节" }));
    expect(
      JSON.parse(localStorage.getItem(STORAGE_KEY)!).games.dailyPlan
        .learningDone,
    ).toBe(false);
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "继续学一点",
      }),
    );
    await waitFor(() =>
      expect(
        JSON.parse(localStorage.getItem(STORAGE_KEY)!).games.dailyPlan
          .learningDone,
      ).toBe(true),
    );
  });

  it("saves a changed daily learning goal", () => {
    render(<App />);
    fireEvent.click(
      within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
        "button",
        { name: /^我的/ },
      ),
    );
    openSettings();
    fireEvent.click(screen.getByRole("button", { name: /60 XP/ }));
    expect(
      screen
        .getByRole("button", { name: /60 XP/ })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    cleanup();
    render(<App />);
    fireEvent.click(
      within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
        "button",
        { name: /^我的/ },
      ),
    );
    expect(
      screen
        .getByRole("button", { name: /60 XP/ })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("keeps an unsaved completed lesson when storage becomes available again", async () => {
    const failure = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("quota");
      });
    render(<App />);
    fireEvent.click(
      within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
        "button",
        { name: /^我的/ },
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "课程与游戏" }));
    fireEvent.click(screen.getByText("更多练习"));
    fireEvent.click(screen.getByRole("button", { name: /开始今日冒险/ }));
    for (const [index, exercise] of lessons[0].exercises.entries()) {
      const dialog = within(screen.getByRole("dialog"));
      if (exercise.type === "build") {
        const bank = screen
          .getByRole("dialog")
          .querySelector(".word-bank")! as HTMLElement;
        exercise.options.forEach((token) =>
          fireEvent.click(within(bank).getByRole("button", { name: token })),
        );
      } else {
        fireEvent.click(
          dialog.getByRole("button", {
            name: new RegExp(
              exercise.answer.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
            ),
          }),
        );
      }
      fireEvent.click(dialog.getByRole("button", { name: "检查答案" }));
      fireEvent.click(
        dialog.getByRole("button", {
          name: index === 3 ? "完成冒险" : "继续",
        }),
      );
    }
    await waitFor(() =>
      expect(screen.getByText("+30", { exact: true })).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole("button", { name: /收好回忆/ }));
    failure.mockRestore();
    fireEvent.click(
      within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
        "button",
        { name: /^我的/ },
      ),
    );
    openSettings();
    fireEvent.click(screen.getByRole("button", { name: /60 XP/ }));
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).xp).toBe(30),
    );
    expect(
      JSON.parse(localStorage.getItem(STORAGE_KEY)!).completedLessons,
    ).toEqual(["hello"]);
  });
});
