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

it("keeps the in-dialog retry usable after persistence fails and then recovers", async () => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  render(<App />);
  const basics = screen.queryByText("单句练习与12个基础单元", { exact: true });
  if (basics && !basics.closest("details")?.open) fireEvent.click(basics);
  fireEvent.click(screen.getByRole("button", { name: "先练 2 分钟" }));
  const dialog = await screen.findByRole("dialog", { name: "生活口语练习" });
  const original = Storage.prototype.setItem;
  const failure = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(function (this: Storage, key, value) {
      if (key === STORAGE_KEY) throw new Error("quota");
      original.call(this, key, value);
    });
  fireEvent.click(within(dialog).getByRole("button", { name: "我说清楚了" }));
  await screen.findByText("这一步还没保存。输入仍保留在这里，请重试后再退出。");
  expect(dialog.hasAttribute("inert")).toBe(false);
  failure.mockRestore();
  fireEvent.click(
    within(dialog).getByRole("button", { name: "重试保存这一步" }),
  );
  await vi.waitFor(() =>
    expect(
      screen.queryByText("这一步还没保存。输入仍保留在这里，请重试后再退出。"),
    ).toBeNull(),
  );
  await within(dialog).findByRole("region", { name: "回应反馈" });
  const attempts = JSON.parse(localStorage.getItem(STORAGE_KEY)!).practice
    .attempts;
  expect(attempts).toHaveLength(1);
  expect(attempts[0].modality).toBe("speak");
});
