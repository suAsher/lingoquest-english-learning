import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { getProfileStorageKey } from "../learning/storage";
import { CloudLearning } from "./cloud-learning";
let id = "33333333-3333-4333-8333-333333333333";
const p = (name = "Cloud") => ({ ...createInitialProgress(), name });
const remote = (revision = 1, name = "Cloud") => ({
  revision,
  progress: p(name),
  updatedAt: null,
});
vi.mock("../App", () => ({
  default: ({
    account,
  }: {
    account: { profileId: string; onOpenAccount: () => void };
  }) => (
    <div data-testid="learning">
      {account.profileId}
      <button
        onClick={() =>
          window.dispatchEvent(
            new CustomEvent("lingoquest:progress-saved", {
              detail: { profileId: account.profileId, progress: p("Edited") },
            }),
          )
        }
      >
        学习一次
      </button>
      <button
        onClick={() =>
          window.dispatchEvent(
            new CustomEvent("lingoquest:progress-unsaved", {
              detail: {
                profileId: account.profileId,
                progress: p("Emergency"),
              },
            }),
          )
        }
      >
        保存失败
      </button>
    </div>
  ),
}));
beforeEach(() => {
  localStorage.clear();
  id = crypto.randomUUID();
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: vi.fn(() => "blob:test"),
      revokeObjectURL: vi.fn(),
    }),
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("initializes account learning, saves edits, and opens account controls", async () => {
  const api = vi
    .fn()
    .mockResolvedValueOnce(remote())
    .mockResolvedValueOnce(remote(2, "Edited"));
  const open = vi.fn();
  render(<CloudLearning user={{ id }} api={api} onOpenAccount={open} />);
  await screen.findByTestId("learning");
  expect(screen.getByTestId("learning").textContent).toContain(`account-${id}`);
  fireEvent.click(screen.getByText("账号与会员"));
  expect(open).toHaveBeenCalled();
  fireEvent.click(screen.getByText("学习一次"));
  await waitFor(() => expect(screen.getByText("云端已同步")).toBeTruthy());
  expect(api).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByText("导出本机账号进度"));
  expect(URL.createObjectURL).toHaveBeenCalled();
});
it("shows and resolves a conflict only after local backup download", async () => {
  const api = vi
    .fn()
    .mockResolvedValueOnce(remote())
    .mockRejectedValueOnce({ status: 409 })
    .mockResolvedValueOnce(remote(2, "Elsewhere"));
  render(<CloudLearning user={{ id }} api={api} onOpenAccount={() => {}} />);
  await screen.findByTestId("learning");
  fireEvent.click(screen.getByText("学习一次"));
  await screen.findByText("云端版本冲突");
  expect((screen.getByText("使用云端版本") as HTMLButtonElement).disabled).toBe(
    true,
  );
  fireEvent.click(screen.getByText("下载云端版本"));
  fireEvent.click(screen.getByText("导出本机账号进度"));
  fireEvent.click(screen.getByText("使用云端版本"));
  await screen.findByText("云端已同步");
  expect(
    JSON.parse(localStorage.getItem(getProfileStorageKey(`account-${id}`))!)
      .name,
  ).toBe("Elsewhere");
});
it("previews an explicit guest import and keeps the guest record intact", async () => {
  localStorage.setItem(getProfileStorageKey(), JSON.stringify(p("Visitor")));
  const api = vi
    .fn()
    .mockResolvedValueOnce(remote())
    .mockResolvedValueOnce(remote(2, "Visitor"));
  render(<CloudLearning user={{ id }} api={api} onOpenAccount={() => {}} />);
  await screen.findByTestId("learning");
  fireEvent.click(screen.getByText("云备份与导入"));
  fireEvent.click(screen.getByText("选择本机游客档案导入"));
  fireEvent.click(screen.getByText(/预览 Visitor/));
  expect(api).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("取消导入"));
  fireEvent.click(screen.getByText(/预览 Visitor/));
  fireEvent.click(screen.getByText("确认导入所选游客档案"));
  await waitFor(() => expect(api).toHaveBeenCalledTimes(2));
  expect(JSON.parse(localStorage.getItem(getProfileStorageKey())!).name).toBe(
    "Visitor",
  );
  expect(
    JSON.parse(localStorage.getItem(getProfileStorageKey(`account-${id}`))!)
      .name,
  ).toBe("Visitor");
});
it("creates/lists/restores history and exports the entitled report", async () => {
  const api = vi.fn(async (path: string, options?: { method?: string }) => {
    if (path === "/api/me/progress") return remote();
    if (path.endsWith("/restore")) return remote(2, "Restored");
    if (path === "/api/me/report") return { xp: 0 };
    if (options?.method === "POST") return { id: "snapshot" };
    return {
      items: [
        { id: "snapshot", createdAt: "2026-11-06T00:00:00Z", bytes: 100 },
      ],
    };
  });
  render(<CloudLearning user={{ id }} api={api} onOpenAccount={() => {}} />);
  await screen.findByTestId("learning");
  fireEvent.click(screen.getByText("云备份与导入"));
  fireEvent.click(screen.getByText("创建历史备份"));
  await screen.findByText("恢复此备份");
  fireEvent.click(screen.getByText("查看历史备份"));
  fireEvent.click(screen.getByText("恢复此备份"));
  await waitFor(() =>
    expect(
      JSON.parse(localStorage.getItem(getProfileStorageKey(`account-${id}`))!)
        .name,
    ).toBe("Restored"),
  );
  fireEvent.click(screen.getByText("导出服务端报告（Pro）"));
  await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
  fireEvent.click(screen.getByText("收起云备份"));
  expect(screen.queryByText("恢复此备份")).toBeNull();
});
it("recovers initialization and offline saves on online events and ignores other account events", async () => {
  const api = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(remote())
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(remote(2, "Edited"));
  render(<CloudLearning user={{ id }} api={api} onOpenAccount={() => {}} />);
  await screen.findByText("云进度暂不可用");
  expect(screen.queryByTestId("learning")).toBeNull();
  act(() => window.dispatchEvent(new Event("online")));
  await screen.findByTestId("learning");
  act(() =>
    window.dispatchEvent(
      new CustomEvent("lingoquest:progress-saved", {
        detail: { profileId: "default", progress: p("Guest") },
      }),
    ),
  );
  expect(api).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByText("学习一次"));
  await screen.findByText("本机草稿待同步");
  const leaving = new Event("beforeunload", { cancelable: true });
  act(() => window.dispatchEvent(leaving));
  expect(leaving.defaultPrevented).toBe(true);
  fireEvent.click(screen.getByText("重试云同步"));
  await screen.findByText("云端已同步");
  fireEvent.click(screen.getByText("保存失败"));
  await screen.findByText("本机草稿待同步");
});
it("renders server action errors and permits explicit local conflict selection", async () => {
  const api = vi
    .fn()
    .mockResolvedValueOnce(remote())
    .mockRejectedValueOnce({ status: 409 })
    .mockResolvedValueOnce(remote(2, "Elsewhere"))
    .mockResolvedValueOnce(remote(3, "Edited"))
    .mockRejectedValueOnce(new Error("会员权益不足"));
  render(<CloudLearning user={{ id }} api={api} onOpenAccount={() => {}} />);
  await screen.findByTestId("learning");
  fireEvent.click(screen.getByText("学习一次"));
  await screen.findByText("云端版本冲突");
  fireEvent.click(screen.getByText("将本机版本同步到云端"));
  await screen.findByText("云端已同步");
  fireEvent.click(screen.getByText("云备份与导入"));
  fireEvent.click(screen.getByText("导出服务端报告（Pro）"));
  await screen.findByText("会员权益不足");
});
