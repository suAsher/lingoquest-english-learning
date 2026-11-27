import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import AppUpdateNotice from "./AppUpdateNotice";
import { useAppUpdate } from "../hooks/useAppUpdate";

vi.mock("../hooks/useAppUpdate", () => ({ useAppUpdate: vi.fn() }));
let state: ReturnType<typeof useAppUpdate>;
beforeEach(() => {
  state = {
    supported: true,
    available: false,
    version: null,
    checking: false,
    applying: false,
    needsPreparation: false,
    preparingResources: false,
    error: null,
    check: vi.fn().mockResolvedValue(false),
    apply: vi.fn().mockResolvedValue(true),
    prepare: vi.fn().mockResolvedValue(true),
  };
  vi.mocked(useAppUpdate).mockImplementation(() => state);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const props = () => ({
  beforeUpdate: vi.fn().mockResolvedValue(true),
  notify: vi.fn(),
  onPreparing: vi.fn(),
});

it("offers an explicit manual check without requesting activation", async () => {
  render(<AppUpdateNotice {...props()} />);
  fireEvent.click(screen.getByRole("button", { name: "检查应用更新" }));
  await waitFor(() => expect(state.check).toHaveBeenCalledOnce());
  expect(state.apply).not.toHaveBeenCalled();
  expect(screen.getByRole("status").textContent).toContain("准备好后");
});
it("explains what updating saves and what needs a download before restarting", () => {
  state = { ...state, available: true, version: "0123456789abcdef" };
  const p = props();
  render(<AppUpdateNotice {...p} />);
  expect(screen.getByText("新版已准备好")).toBeTruthy();
  expect(screen.getByText(/录音请先下载/)).toBeTruthy();
  expect(screen.getByText(/未提交的输入/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "保存并更新此窗口" }));
  expect(state.apply).toHaveBeenCalledOnce();
  expect(useAppUpdate).toHaveBeenCalledWith(p);
});
it("lets the user postpone and later reopen a prepared update", () => {
  state = { ...state, available: true };
  render(<AppUpdateNotice {...props()} />);
  fireEvent.click(screen.getByRole("button", { name: "稍后更新" }));
  expect(screen.queryByText("新版已准备好")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "查看已准备好的更新" }));
  expect(screen.getByText("新版已准备好")).toBeTruthy();
  expect(state.apply).not.toHaveBeenCalled();
});
it("keeps update errors visible and prevents duplicate clicks while switching", () => {
  state = {
    ...state,
    available: true,
    applying: true,
    error: "记录还没有保存",
  };
  render(<AppUpdateNotice {...props()} />);
  expect(screen.getByRole("alert").textContent).toContain("记录还没有保存");
  expect(
    screen
      .getByRole("button", { name: "正在保存并切换…" })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(
    screen.getByRole("button", { name: "稍后更新" }).hasAttribute("disabled"),
  ).toBe(true);
});
it("does not advertise unsupported browser updates", () => {
  state = { ...state, supported: false };
  render(<AppUpdateNotice {...props()} />);
  expect(screen.queryByRole("button")).toBeNull();
});
it("can restrict manual checks to the growth page while keeping ready updates global", () => {
  const view = render(<AppUpdateNotice {...props()} showCheck={false} />);
  expect(screen.queryByRole("button")).toBeNull();
  state = { ...state, available: true };
  view.rerender(<AppUpdateNotice {...props()} showCheck={false} />);
  expect(screen.getByRole("button", { name: "保存并更新此窗口" })).toBeTruthy();
});
it("shows check failures and check progress when no update is ready", () => {
  state = { ...state, checking: true, error: "无法检查" };
  render(<AppUpdateNotice {...props()} />);
  expect(
    screen
      .getByRole("button", { name: "正在检查更新…" })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(screen.getByRole("alert").textContent).toContain("无法检查");
});
it("offers a separate explicit download when the waiting version lost cached content", () => {
  state = { ...state, available: true, needsPreparation: true };
  render(<AppUpdateNotice {...props()} />);
  expect(screen.getByText("新版内容需要重新准备")).toBeTruthy();
  expect(
    screen
      .getByRole("button", { name: "保存并更新此窗口" })
      .hasAttribute("disabled"),
  ).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "重新下载新版内容" }));
  expect(state.prepare).toHaveBeenCalledOnce();
  expect(state.apply).not.toHaveBeenCalled();
});
