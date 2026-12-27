import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
function openSettings() {
  const summary = screen.getByText("历史学习与设置", { exact: true });
  if (!summary.closest("details")?.open) fireEvent.click(summary);
}
import { createInitialProgress, completeLesson } from "./learning/engine";
import {
  createProfile,
  rememberProfile,
  PROFILE_SESSION_KEY,
} from "./learning/profiles";
import { STORAGE_KEY, getProfileStorageKey } from "./learning/storage";

beforeEach(() => {
  localStorage.clear();
  // Someone who has already said who they are; Welcome has its own test.
  localStorage.setItem("lingoquest.role", "any");
  sessionStorage.clear();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const manage = () =>
  fireEvent.click(screen.getByRole("button", { name: "切换学习档案" }));

describe("local learner journeys", () => {
  it("keeps the original learner and creates a separate zero-progress space", async () => {
    const original = {
      ...completeLesson(createInitialProgress(), "hello", 4, 4),
      name: "老朋友",
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(original));
    render(<App />);
    expect(sessionStorage.getItem(PROFILE_SESSION_KEY)).toBe("default");
    manage();
    fireEvent.change(screen.getByLabelText("新档案的称呼"), {
      target: { value: "小月" },
    });
    fireEvent.click(screen.getByRole("button", { name: /创建并开始/ }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "本机学习档案" })).toBeNull(),
    );
    expect(screen.getByRole("button", { name: "切换学习档案" }).title).toBe(
      "当前档案：小月",
    );
    expect(
      JSON.parse(
        localStorage.getItem(
          getProfileStorageKey(sessionStorage.getItem(PROFILE_SESSION_KEY)!),
        )!,
      ).xp,
    ).toBe(0);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual(original);
    manage();
    fireEvent.click(screen.getByRole("button", { name: "切换到老朋友" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "本机学习档案" })).toBeNull(),
    );
    expect(
      String(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{"xp":0}').xp),
    ).toBe("30");
  });
  it("keeps a selected learner after remount without rewriting the original save", async () => {
    const id = await createProfile("小河");
    rememberProfile(id);
    render(<App />);
    expect(screen.getByRole("button", { name: "切换学习档案" }).title).toBe(
      "当前档案：小河",
    );
    cleanup();
    render(<App />);
    expect(screen.getByRole("button", { name: "切换学习档案" }).title).toBe(
      "当前档案：小河",
    );
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
  it("refuses a learner switch while progress is only saved in memory", async () => {
    const other = await createProfile("小海");
    render(<App />);
    fireEvent.click(
      within(screen.getByRole("navigation")).getByRole("button", {
        name: /^我的/,
      }),
    );
    const fail = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("quota");
      });
    openSettings();
    fireEvent.click(screen.getByRole("button", { name: /60 XP/ }));
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("alert")
          .some((node) => node.classList.contains("save-error")),
      ).toBe(true),
    );
    fireEvent.click(screen.getAllByRole("button", { name: "切换学习档案" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "切换到小海" }));
    await waitFor(() =>
      expect(
        screen.getByText(
          "当前还有未保存的学习记录。请先重试保存；若仍失败，请确认备份已下载后重新打开应用。",
        ),
      ).toBeTruthy(),
    );
    expect(screen.getByRole("dialog", { name: "本机学习档案" })).toBeTruthy();
    expect(
      JSON.parse(localStorage.getItem(getProfileStorageKey(other))!).dailyGoal,
    ).toBe(30);
    fail.mockRestore();
    fireEvent.click(screen.getByRole("button", { name: "关闭档案管理" }));
    fireEvent.click(screen.getByRole("button", { name: "重试保存" }));
    await waitFor(() =>
      expect(
        screen
          .queryAllByRole("alert")
          .some((node) => node.classList.contains("save-error")),
      ).toBe(false),
    );
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).dailyGoal).toBe(60);
  });
  it("keeps an import preview until its replacement is durably saved", async () => {
    const original = { ...createInitialProgress(), name: "原来的我" };
    const incoming = {
      ...completeLesson(createInitialProgress(), "hello", 4, 4),
      name: "备份里的我",
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(original));
    render(<App />);
    fireEvent.click(
      within(screen.getByRole("navigation")).getByRole("button", {
        name: /^我的/,
      }),
    );
    openSettings();
    fireEvent.change(screen.getByLabelText("选择学习备份文件"), {
      target: {
        files: [{ size: 100, text: async () => JSON.stringify(incoming) }],
      },
    });
    await screen.findByRole("button", { name: "替换当前档案" });
    const fail = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("quota");
      });
    fireEvent.click(screen.getByRole("button", { name: "替换当前档案" }));
    await screen.findByText(
      "当前档案暂时未能替换。请检查保存提示，确认后重试或取消导入。",
    );
    expect(screen.getByRole("button", { name: "替换当前档案" })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual(original);
    expect(
      String(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{"xp":0}').xp),
    ).toBe("0");
    expect(
      screen.queryByText("学习备份已导入当前档案，其他档案没有改变。"),
    ).toBeNull();
    fail.mockRestore();
    fireEvent.click(screen.getByRole("button", { name: "替换当前档案" }));
    await screen.findByText("学习备份已导入当前档案，其他档案没有改变。");
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual(incoming);
  });
  it("does not later save a cancelled import after storage failure", async () => {
    const original = { ...createInitialProgress(), name: "保留的我" };
    const incoming = {
      ...completeLesson(createInitialProgress(), "hello", 4, 4),
      name: "取消的备份",
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(original));
    render(<App />);
    fireEvent.click(
      within(screen.getByRole("navigation")).getByRole("button", {
        name: /^我的/,
      }),
    );
    openSettings();
    fireEvent.change(screen.getByLabelText("选择学习备份文件"), {
      target: {
        files: [{ size: 100, text: async () => JSON.stringify(incoming) }],
      },
    });
    await screen.findByRole("button", { name: "替换当前档案" });
    const fail = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("quota");
      });
    fireEvent.click(screen.getByRole("button", { name: "替换当前档案" }));
    await screen.findByText(
      "当前档案暂时未能替换。请检查保存提示，确认后重试或取消导入。",
    );
    fireEvent.click(screen.getByRole("button", { name: "取消导入" }));
    fail.mockRestore();
    openSettings();
    fireEvent.click(screen.getByRole("button", { name: /60 XP/ }));
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({
        ...original,
        dailyGoal: 60,
      }),
    );
  });
});
