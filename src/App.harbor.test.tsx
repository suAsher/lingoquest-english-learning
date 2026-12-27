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
it("opens the real harbor chapter from the retained games entry and preserves it on exit", async () => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  render(<App />);
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
      "button",
      { name: /^我的/ },
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "课程与游戏" }));
  fireEvent.click(screen.getByRole("button", { name: /开始海港灯塔/ }));
  expect(await screen.findByRole("dialog", { name: "海港灯塔" })).toBeTruthy();
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).harbor.run.phase).toBe(
    "briefing",
  );
  fireEvent.click(screen.getByRole("button", { name: "保存并退出海港灯塔" }));
  expect(screen.queryByRole("dialog", { name: "海港灯塔" })).toBeNull();
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).harbor.run.phase).toBe(
    "briefing",
  );
});
