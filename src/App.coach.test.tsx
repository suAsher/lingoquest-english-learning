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
import { getCoachTask } from "./coach/content";

// Someone who has already said who they are; Welcome has its own test.
beforeEach(() => localStorage.setItem("lingoquest.role", "any"));
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});
const setup = () => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  return render(<App />);
};
it("completes a persisted two-minute daily expression and stops the daily queue", async () => {
  setup();
  const home = screen.getByRole("region", { name: "我的每日练习" });
  fireEvent.click(within(home).getByRole("button", { name: "2 分钟" }));
  await vi.waitFor(() =>
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).coach.minutes).toBe(
      2,
    ),
  );
  fireEvent.click(within(home).getByRole("button", { name: "开始今天的表达" }));
  const dialog = await screen.findByRole("dialog", { name: "表达复习" });
  fireEvent.click(within(dialog).getByRole("button", { name: "安静打字" }));
  const input = await within(dialog).findByRole("textbox", {
    name: "我的英语回应",
  });
  const state = JSON.parse(localStorage.getItem(STORAGE_KEY)!).coach;
  fireEvent.change(input, {
    target: { value: getCoachTask(state.active.taskId)!.accepted[0] },
  });
  await vi.waitFor(() =>
    expect(
      JSON.parse(localStorage.getItem(STORAGE_KEY)!).coach.active.draft,
    ).toBeTruthy(),
  );
  fireEvent.click(within(dialog).getByRole("button", { name: "提交回应" }));
  fireEvent.click(
    await within(dialog).findByRole("button", { name: "完成这次练习" }),
  );
  fireEvent.click(
    await within(dialog).findByRole("button", { name: "完成，回到今天" }),
  );
  expect(await within(home).findByText("今天的安排完成了。")).toBeTruthy();
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
  expect(saved.coach.evidence.at(-1)).toMatchObject({
    source: "text",
    modality: "write",
  });
  expect(saved.xp).toBe(0);
  cleanup();
  setup();
  expect(screen.getByText("今天的安排完成了。")).toBeTruthy();
});
it("makes the expression library available from the home page", () => {
  setup();
  // Since 0.20 the review page is reached from "今天 → 更多练习".
  fireEvent.click(screen.getByRole("button", { name: /^表达复习/ }));
  expect(screen.getByRole("region", { name: "我的表达库" })).toBeTruthy();
});
it("keeps a failed expression draft editable and retries before advancing", async () => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: "开始今天的表达" }));
  const dialog = await screen.findByRole("dialog", { name: "表达复习" });
  fireEvent.click(within(dialog).getByRole("button", { name: "安静打字" }));
  const input = await within(dialog).findByRole("textbox", {
    name: "我的英语回应",
  });
  const original = Storage.prototype.setItem;
  const fail = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(function (this: Storage, key, value) {
      if (key === STORAGE_KEY) throw new Error("quota");
      original.call(this, key, value);
    });
  fireEvent.change(input, {
    target: { value: "Could I have some water, please?" },
  });
  const retry = await within(dialog).findByRole("button", { name: /重试保存/ });
  expect(dialog.hasAttribute("inert")).toBe(false);
  expect((input as HTMLTextAreaElement).value).toBe(
    "Could I have some water, please?",
  );
  fail.mockRestore();
  fireEvent.click(retry);
  await vi.waitFor(() =>
    expect(
      JSON.parse(localStorage.getItem(STORAGE_KEY)!).coach.active.draft,
    ).toBe("Could I have some water, please?"),
  );
});
