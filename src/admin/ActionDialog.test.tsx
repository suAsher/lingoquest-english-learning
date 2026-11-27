import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ActionDialog from "./ActionDialog";
import type { Action } from "./types";
afterEach(cleanup);
const action: Action = {
  title: "执行操作",
  description: "确认目标账号",
  path: "/api/admin/users/u",
  method: "PATCH",
  fields: [{ key: "name", label: "姓名", value: "测试" }],
};
function setup(overrides: Partial<Parameters<typeof ActionDialog>[0]> = {}) {
  const props = {
    action,
    api: vi.fn().mockResolvedValue({}),
    onClose: vi.fn(),
    onDone: vi.fn(),
    onReauthenticate: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
  render(<ActionDialog {...props} />);
  return props;
}
function submit(reason = "测试原因") {
  fireEvent.change(screen.getByLabelText("操作原因"), {
    target: { value: reason },
  });
  fireEvent.click(screen.getByRole("button", { name: "确认执行操作" }));
}
describe("admin confirmation dialog", () => {
  it("rejects whitespace-only reason, supports cancel and keyboard escape", async () => {
    const { api, onClose } = setup();
    submit("  ");
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(api).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(onClose).toHaveBeenCalledOnce();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
  it("keeps failed operations recoverable and shows verification cancellation", async () => {
    const { onReauthenticate } = setup({
      api: vi
        .fn()
        .mockRejectedValue(
          Object.assign(new Error("需要验证"), { code: "REAUTH_REQUIRED" }),
        ),
      onReauthenticate: vi.fn().mockResolvedValue(false),
    });
    submit();
    fireEvent.click(
      await screen.findByRole("button", { name: "重新验证身份" }),
    );
    expect(
      await screen.findByText("身份验证未完成。你可以重试或取消本次操作。"),
    ).toBeTruthy();
    expect(onReauthenticate).toHaveBeenCalledOnce();
  });
  it("handles failed reauthentication without freezing the cancel button", async () => {
    setup({
      api: vi
        .fn()
        .mockRejectedValue(
          Object.assign(new Error("需要验证"), { code: "REAUTH_REQUIRED" }),
        ),
      onReauthenticate: vi.fn().mockRejectedValue(new Error("网络中断")),
    });
    submit();
    fireEvent.click(
      await screen.findByRole("button", { name: "重新验证身份" }),
    );
    await screen.findByText("网络中断");
    expect(
      screen.getByRole("button", { name: "取消" }).hasAttribute("disabled"),
    ).toBe(false);
  });
  it("copies a one-time token and handles clipboard denial", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    setup({
      action: { ...action, activation: true },
      api: vi.fn().mockResolvedValue({
        activationToken: "single-token",
        expiresAt: "2026-11-07",
      }),
    });
    submit();
    fireEvent.click(await screen.findByRole("button", { name: "复制令牌" }));
    expect(await screen.findByText("令牌已复制")).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith("single-token");
    writeText.mockRejectedValue(new Error("denied"));
    fireEvent.click(screen.getByRole("button", { name: "复制令牌" }));
    expect(
      await screen.findByText("无法自动复制，请手动选择令牌复制。"),
    ).toBeTruthy();
  });
  it("traps tab focus and handles checkbox changes", async () => {
    const { api } = setup({
      action: {
        ...action,
        fields: [
          { key: "active", label: "启用", type: "checkbox", value: true },
        ],
      },
    });
    const first = screen.getByLabelText("启用");
    const last = screen.getByRole("button", { name: "确认执行操作" });
    first.focus();
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
    fireEvent.keyDown(last, { key: "Tab" });
    expect(document.activeElement).toBe(first);
    fireEvent.click(first);
    submit();
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(action.path, {
        method: "PATCH",
        body: { active: false, reason: "测试原因" },
      }),
    );
  });
});
