import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { FEEDBACK_NO_WORDS } from "../study/feedback";
import { AccountShell } from "./AccountShell";
import { FeedbackPanel } from "./FeedbackPanel";
import { ReportLink } from "./report-problem";

vi.mock("./cloud-learning", () => ({
  CloudLearning: () => <ReportLink where="词汇 · deadline" />,
  hasPendingAccountDraft: () => false,
  downloadAccountDraft: vi.fn(),
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const item = {
  id: "f1",
  kind: "bug",
  text: "点提交没有反应",
  where: "",
  status: "done",
  reply: "已修复",
  unread: true,
  createdAt: "2026-12-27T00:00:00Z",
  updatedAt: "2026-12-27T00:00:00Z",
};

it("sends the form once per wording, shows the answer and clears the reminder", async () => {
  let fails = 1;
  const api = vi.fn(async (path: string, options?: { method?: string }) => {
    if (path === "/api/me/feedback" && options?.method === "POST") {
      if (fails-- > 0) throw new Error("无法连接账号服务");
      return {};
    }
    if (path === "/api/me/feedback") return { items: [item], unread: 1 };
    return {};
  });
  const onSeen = vi.fn();
  render(<FeedbackPanel api={api} onSeen={onSeen} />);
  expect(await screen.findByText("回复：已修复")).toBeTruthy();
  await waitFor(() => expect(onSeen).toHaveBeenCalled());
  fireEvent.click(screen.getByRole("button", { name: "想要新功能" }));
  const box = screen.getByLabelText<HTMLTextAreaElement>("说说情况");
  fireEvent.change(box, { target: { value: " 想要夜间模式 " } });
  fireEvent.click(screen.getByRole("button", { name: "提交" }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(box.value).toBe(" 想要夜间模式 ");
  fireEvent.click(screen.getByRole("button", { name: "提交" }));
  await screen.findByText(/已提交/);
  const sent = api.mock.calls
    .filter(([path, o]) => path === "/api/me/feedback" && o?.method === "POST")
    .map(([, o]) => (o as { body: Record<string, string> }).body);
  expect(sent).toHaveLength(2);
  expect(sent[0]).toMatchObject({ kind: "idea", text: "想要夜间模式" });
  expect(sent[0].requestId).toBe(sent[1].requestId);
});

it("asks before deleting", async () => {
  const api = vi.fn(async () => ({ items: [item], unread: 0 }));
  render(<FeedbackPanel api={api} />);
  fireEvent.click(await screen.findByRole("button", { name: "删除" }));
  expect(api).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "确认删除这条反馈" }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith("/api/me/feedback/f1", {
      method: "DELETE",
      body: {},
    }),
  );
});

function backend(signedIn: boolean) {
  const fetch = vi.fn(async (path: string, _options?: RequestInit) => {
    const data =
      path === "/api/session"
        ? {
            user: signedIn
              ? { id: "u1", name: "小树", role: "user", status: "active" }
              : null,
            csrfToken: "csrf",
            membership: null,
          }
        : path === "/api/me/feedback"
          ? { items: [], unread: 2 }
          : {};
    return new Response(JSON.stringify({ success: true, data }));
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

it("reports a question on top of the exercise, with or without words", async () => {
  const fetch = backend(true);
  render(
    <AccountShell>
      <p>游客学习</p>
    </AccountShell>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "这题有问题" }));
  expect(screen.getByRole("dialog", { name: "这题有问题" })).toBeTruthy();
  expect(screen.getByText("词汇 · deadline")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "提交" }));
  await screen.findByText("已提交，谢谢");
  const body = JSON.parse(
    String(
      fetch.mock.calls.find(
        ([path, o]) => path === "/api/me/feedback" && o?.method === "POST",
      )![1]!.body,
    ),
  );
  expect(body).toMatchObject({
    kind: "content",
    text: FEEDBACK_NO_WORDS,
    where: "词汇 · deadline",
  });
  expect(body.version).toMatch(/^\d+\.\d+\.\d+$/);
  fireEvent.click(screen.getByRole("button", { name: "继续练习" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(
    screen.getByRole("button", { name: "问题和建议（有新回复）" }),
  ).toBeTruthy();
});

it("tells a guest to sign in and sends nothing", async () => {
  const fetch = backend(false);
  render(
    <AccountShell>
      <ReportLink where="阅读 · 第 1 题" />
    </AccountShell>,
  );
  await screen.findByRole("button", { name: "登录 / 注册" });
  fireEvent.click(screen.getByRole("button", { name: "这题有问题" }));
  expect(screen.getByText(/登录后就能提交/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "去登录" }));
  expect(await screen.findByText("欢迎回来")).toBeTruthy();
  expect(fetch.mock.calls.some(([path]) => path === "/api/me/feedback")).toBe(
    false,
  );
});
