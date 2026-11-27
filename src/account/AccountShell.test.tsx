import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { AccountShell } from "./AccountShell";
const pending = vi.hoisted(() => ({ value: false, export: vi.fn() }));
vi.mock("./cloud-learning", () => ({
  CloudLearning: ({
    user,
    onOpenAccount,
  }: {
    user: { name: string };
    onOpenAccount: () => void;
  }) => (
    <div>
      私密学习 {user.name}
      <button onClick={onOpenAccount}>账号设置</button>
    </div>
  ),
  hasPendingAccountDraft: () => pending.value,
  downloadAccountDraft: pending.export,
}));
vi.mock("../admin/AdminConsole", () => ({
  default: ({
    onReauthenticate,
    onBack,
  }: {
    onReauthenticate: () => Promise<boolean>;
    onBack: () => void;
  }) => (
    <div>
      管理后台<button onClick={() => void onReauthenticate()}>重新验证</button>
      <button onClick={onBack}>退出后台</button>
    </div>
  ),
}));
const user = {
  id: "u1",
  name: "小树",
  email: "a@example.com",
  role: "user",
  status: "active",
  emailVerified: false,
  mfaEnabled: false,
  createdAt: "",
};
const config = {
  registrationEnabled: true,
  emailOtpEnabled: false,
  smsEnabled: false,
  manualPaymentsEnabled: false,
  supportText: "",
};
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  pending.value = false;
  window.history.replaceState(null, "", "/");
});
function backend(signed = false) {
  let logged = signed;
  const fetch = vi.fn(async (path, opts) => {
    if (path === "/api/auth/login") logged = true;
    if (path === "/api/auth/logout") logged = false;
    const data =
      path === "/api/config"
        ? config
        : path === "/api/session"
          ? {
              user: logged ? user : null,
              csrfToken: "csrf",
              membership: null,
              reauthUntil: null,
            }
          : {};
    return new Response(JSON.stringify({ success: true, data }));
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
it("keeps guest learning available and opens optional account entry", async () => {
  backend();
  render(
    <AccountShell>
      <p>游客学习</p>
    </AccountShell>,
  );
  expect(screen.getByText("游客学习")).toBeTruthy();
  const guestEntry = screen.getByRole("region", { name: "游客账号入口" });
  expect(
    guestEntry.contains(screen.getByRole("button", { name: "登录 / 注册" })),
  ).toBe(true);
  expect(
    guestEntry.compareDocumentPosition(screen.getByText("游客学习")) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "登录 / 注册" }));
  await screen.findByText("欢迎回来");
  fireEvent.click(screen.getByRole("button", { name: "返回学习" }));
  expect(screen.getByText("游客学习")).toBeTruthy();
});
it("hides all account content after server switches user on focus", async () => {
  const fetch = backend(true);
  render(
    <AccountShell>
      <p>游客学习</p>
    </AccountShell>,
  );
  await screen.findByText("私密学习 小树");
  fetch.mockImplementation(
    async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: { user: { ...user, id: "other" }, csrfToken: "next" },
        }),
      ),
  );
  fireEvent(window, new Event("focus"));
  await waitFor(() => expect(screen.queryByText("私密学习 小树")).toBeNull());
  expect(screen.getByText("游客学习")).toBeTruthy();
});
it("requires export or acknowledgement before logout with pending local changes", async () => {
  const fetch = backend(true);
  pending.value = true;
  render(
    <AccountShell>
      <p>游客学习</p>
    </AccountShell>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "账号设置" }));
  fireEvent.click(screen.getByRole("button", { name: "退出登录" }));
  await screen.findByText("还有未同步的学习记录");
  expect(fetch.mock.calls.some(([path]) => path === "/api/auth/logout")).toBe(
    false,
  );
  fireEvent.click(screen.getByRole("button", { name: "导出未同步记录" }));
  expect(pending.export).toHaveBeenCalledWith("u1");
  fireEvent.click(screen.getByLabelText("我已导出，或确认保留本机草稿并退出"));
  await waitFor(() =>
    expect(
      (screen.getByRole("button", { name: "确认退出" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false),
  );
  fireEvent.click(screen.getByRole("button", { name: "确认退出" }));
  await screen.findByText("游客学习");
});
it("reads activation token and clears fragment immediately", async () => {
  backend();
  window.history.replaceState(null, "", "/#/activate?token=secret");
  render(
    <AccountShell>
      <p>游客学习</p>
    </AccountShell>,
  );
  await screen.findByText("激活受邀账号");
  expect(window.location.hash).toBe("");
  expect((screen.getByLabelText("激活令牌") as HTMLInputElement).value).toBe(
    "secret",
  );
});
it("login verifies fresh session and opens membership and logout-all flows", async () => {
  const fetch = backend();
  fetch.mockImplementation(async (path, opts) => {
    if (path === "/api/auth/logout-all")
      return new Response(JSON.stringify({ success: true, data: {} }));
    if (path === "/api/plans" || path === "/api/orders")
      return new Response(
        JSON.stringify({ success: true, data: { items: [] } }),
      );
    if (path === "/api/payment-instructions")
      return new Response(
        JSON.stringify({ success: true, data: { enabled: false } }),
      );
    const logged = fetch.mock.calls.some(([p]) => p === "/api/auth/login");
    return new Response(
      JSON.stringify({
        success: true,
        data:
          path === "/api/config"
            ? config
            : path === "/api/session"
              ? {
                  user: logged ? user : null,
                  csrfToken: "csrf",
                  membership: null,
                }
              : {},
      }),
    );
  });
  render(
    <AccountShell>
      <p>游客学习</p>
    </AccountShell>,
  );
  fireEvent.click(screen.getByRole("button", { name: "登录 / 注册" }));
  await screen.findByText("欢迎回来");
  fireEvent.change(screen.getByLabelText("邮箱"), {
    target: { value: "a@example.com" },
  });
  fireEvent.change(screen.getByLabelText("密码"), {
    target: { value: "password123456789" },
  });
  fireEvent.click(screen.getByRole("button", { name: "登录" }));
  await screen.findByText("私密学习 小树");
  fireEvent.click(screen.getByRole("button", { name: "账号设置" }));
  fireEvent.click(screen.getByRole("tab", { name: "会员与订单" }));
  await screen.findByText("还没有订单");
  fireEvent.click(screen.getByRole("button", { name: "刷新状态" }));
  await waitFor(() =>
    expect(
      fetch.mock.calls.filter(([p]) => p === "/api/session").length,
    ).toBeGreaterThan(2),
  );
  fireEvent.click(screen.getByRole("tab", { name: "账号安全" }));
  fireEvent.click(screen.getByRole("button", { name: "退出全部设备" }));
  await screen.findByText("游客学习");
});
it.each([false, true])(
  "admin route reauth respects enrolled MFA=%s and supports cancel",
  async (mfaEnabled) => {
    const admin = { ...user, role: "superadmin", mfaEnabled };
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (path) =>
          new Response(
            JSON.stringify({
              success: true,
              data:
                path === "/api/config"
                  ? config
                  : path === "/api/session"
                    ? { user: admin, csrfToken: "csrf", membership: null }
                    : {},
            }),
          ),
      ),
    );
    window.history.replaceState(null, "", "/#/admin");
    render(
      <AccountShell>
        <p>游客学习</p>
      </AccountShell>,
    );
    await screen.findByText("管理后台");
    fireEvent.click(screen.getByRole("button", { name: "重新验证" }));
    await screen.findByText("验证管理员身份");
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(screen.queryByText("验证管理员身份")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "重新验证" }));
    fireEvent.change(screen.getByLabelText("账号密码"), {
      target: { value: "password" },
    });
    if (mfaEnabled) {
      fireEvent.change(screen.getByLabelText("动态验证码"), {
        target: { value: "123456" },
      });
    } else {
      expect(screen.queryByLabelText("动态验证码")).toBeNull();
      expect(screen.queryByLabelText("恢复码")).toBeNull();
    }
    fireEvent.click(screen.getByRole("button", { name: "验证身份" }));
    await waitFor(() =>
      expect(screen.queryByText("验证管理员身份")).toBeNull(),
    );
    fireEvent.click(screen.getByRole("button", { name: "退出后台" }));
    await screen.findByText("私密学习 小树");
    expect(window.location.hash).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "账号设置" }));
    fireEvent.click(screen.getByRole("button", { name: "管理后台" }));
    await screen.findByRole("button", { name: "退出后台" });
  },
);
it("hash route can open invitation while guest, and pending logout can be cancelled", async () => {
  backend(true);
  pending.value = true;
  render(
    <AccountShell>
      <p>游客学习</p>
    </AccountShell>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "账号设置" }));
  fireEvent.click(screen.getByRole("button", { name: "退出登录" }));
  fireEvent.click(screen.getByRole("button", { name: "继续同步" }));
  expect(screen.queryByText("还有未同步的学习记录")).toBeNull();
  fireEvent.click(screen.getByRole("link", { name: "LingoQuest" }));
  await screen.findByText("私密学习 小树");
  window.history.replaceState(null, "", "/#/activate?token=next");
  fireEvent(window, new Event("hashchange"));
  await screen.findByRole("tab", { name: "账号安全" });
  expect(window.location.hash).toBe("");
});
