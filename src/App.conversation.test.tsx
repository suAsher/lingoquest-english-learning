import { beforeEach, afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import App from "./App";
import { conversationScenarios } from "./conversation/content";
import { STORAGE_KEY } from "./learning/storage";
import { getCurrentConversationTurn } from "./conversation/engine";
// Someone who has already said who they are; Welcome has its own test.
beforeEach(() => localStorage.setItem("lingoquest.role", "any"));
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

it("starts and resumes a real conversation from Today while keeping the old practice entry", async () => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  render(<App />);
  expect(screen.getByText("单句练习与12个基础单元")).toBeTruthy();
  fireEvent.click(screen.getByText("自由选择生活场景（12个）"));
  fireEvent.click(
    screen.getByRole("button", {
      name: `开始对话：${conversationScenarios[0].title}`,
    }),
  );
  const dialog = await screen.findByRole("dialog", { name: "连续生活对话" });
  expect(dialog).toBeTruthy();
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!).conversation;
  expect(saved.active.scenarioId).toBe("cafe");
  cleanup();
  render(<App />);
  fireEvent.click(screen.getByText("自由选择生活场景（12个）"));
  fireEvent.click(screen.getByRole("button", { name: "继续这段对话" }));
  expect(
    await screen.findByRole("dialog", { name: "连续生活对话" }),
  ).toBeTruthy();
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).conversation).toEqual(
    saved,
  );
});

it("shows the first-week plan without claiming that learning has already improved", () => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  render(<App />);
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
      "button",
      { name: /^我的/ },
    ),
  );
  expect(screen.getByRole("region", { name: "一周对照计划" })).toBeTruthy();
  expect(screen.queryByText(/提升了\d/)).toBeNull();
});

it("keeps the draft and the in-dialog retry usable when browser persistence fails", async () => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  render(<App />);
  fireEvent.click(screen.getByText("自由选择生活场景（12个）"));
  fireEvent.click(
    screen.getByRole("button", {
      name: `开始对话：${conversationScenarios[0].title}`,
    }),
  );
  const dialog = await screen.findByRole("dialog", { name: "连续生活对话" });
  fireEvent.click(within(dialog).getByRole("button", { name: "安静打字" }));
  const input = await within(dialog).findByRole("textbox", {
    name: "我的英语回应",
  });
  const before = JSON.parse(localStorage.getItem(STORAGE_KEY)!).conversation;
  const answer = getCurrentConversationTurn(before.active)!.choices[0]
    .accepted[0];
  const original = Storage.prototype.setItem;
  const failed = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(function (this: Storage, key, value) {
      if (key === STORAGE_KEY) throw new Error("quota");
      original.call(this, key, value);
    });
  fireEvent.change(input, { target: { value: answer } });
  await within(dialog).findByText(
    "这一步还没保存，回应仍留在这里。请重试后再退出。",
  );
  expect((input as HTMLTextAreaElement).value).toBe(answer);
  expect(dialog.hasAttribute("inert")).toBe(false);
  expect(
    JSON.parse(localStorage.getItem(STORAGE_KEY)!).conversation.active.nodeId,
  ).toBe(before.active.nodeId);
  failed.mockRestore();
  fireEvent.click(
    within(dialog).getByRole("button", { name: "重试保存这一步" }),
  );
  await vi.waitFor(() =>
    expect(
      JSON.parse(localStorage.getItem(STORAGE_KEY)!).conversation.active.draft,
    ).toBe(answer),
  );
  fireEvent.click(within(dialog).getByRole("button", { name: "提交回应" }));
  await vi.waitFor(() =>
    expect(
      JSON.parse(localStorage.getItem(STORAGE_KEY)!).conversation.active
        .feedback.status,
    ).toBe("accepted"),
  );
});
