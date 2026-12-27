import { beforeEach, afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import App from "./App";
import { STORAGE_KEY } from "./learning/storage";

// Someone who has already said who they are; Welcome has its own test.
beforeEach(() => localStorage.setItem("lingoquest.role", "any"));
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

it("keeps the foundational practice accessible and resumes the same saved step", async () => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  render(<App />);
  const basics = screen.queryByText("单句练习与12个基础单元", { exact: true });
  if (basics && !basics.closest("details")?.open) fireEvent.click(basics);
  const navigation = within(screen.getByRole("navigation", { name: "主导航" }));
  expect(
    navigation.getAllByRole("button").map((button) => button.textContent),
  ).toEqual([
    expect.stringContaining("今天"),
    expect.stringContaining("词汇"),
    expect.stringContaining("听力"),
    expect.stringContaining("朗读"),
    expect.stringContaining("我的"),
  ]);
  expect(screen.queryByRole("button", { name: "开始海港灯塔" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "开始今天的练习" }));
  expect(
    await screen.findByRole("dialog", { name: "生活口语练习" }),
  ).toBeTruthy();
  const before = JSON.parse(localStorage.getItem(STORAGE_KEY)!).practice;
  fireEvent.click(screen.getByRole("button", { name: "保存并退出练习" }));
  cleanup();
  render(<App />);
  const resumedBasics = screen.queryByText("单句练习与12个基础单元", {
    exact: true,
  });
  if (resumedBasics && !resumedBasics.closest("details")?.open)
    fireEvent.click(resumedBasics);
  fireEvent.click(screen.getByRole("button", { name: "继续今天的练习" }));
  expect(
    await screen.findByRole("dialog", { name: "生活口语练习" }),
  ).toBeTruthy();
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).practice).toEqual(
    before,
  );
});

it("keeps legacy games reachable from Mine without making them the daily lesson", async () => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  render(<App />);
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
      "button",
      { name: /^我的/ },
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "课程与游戏" }));
  fireEvent.click(screen.getByRole("button", { name: "开始海港灯塔" }));
  expect(await screen.findByRole("dialog", { name: "海港灯塔" })).toBeTruthy();
});
