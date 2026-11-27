import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { SecurityPanel, ReauthPanel } from "./SecurityPanel";
import type { PublicUser } from "./types";
const user: PublicUser = {
  id: "1",
  name: "小树",
  email: "a@example.com",
  role: "user",
  status: "active",
  emailVerified: false,
  mfaEnabled: false,
  createdAt: "2026-11-06",
};
const config = {
  registrationEnabled: true,
  emailOtpEnabled: false,
  smsEnabled: false as const,
  manualPaymentsEnabled: false,
  supportText: "",
};
afterEach(cleanup);
it("changes password through server and refreshes session", async () => {
  const api = vi.fn().mockResolvedValue({});
  const refresh = vi.fn();
  render(
    <SecurityPanel
      api={api}
      user={user}
      config={config}
      onRefresh={refresh}
      onLogoutAll={vi.fn()}
    />,
  );
  const newPassword = screen.getByLabelText("新密码") as HTMLInputElement;
  expect(newPassword.minLength).toBe(10);
  expect(newPassword.maxLength).toBe(128);
  expect(screen.getByLabelText("当前密码").hasAttribute("minlength")).toBe(
    false,
  );
  expect(screen.getByText(/至少 10 个字符/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("当前密码"), {
    target: { value: "old-password" },
  });
  fireEvent.change(screen.getByLabelText("新密码"), {
    target: { value: "0123456789" },
  });
  fireEvent.click(screen.getByRole("button", { name: "更新密码" }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith("/api/auth/password/change", {
      method: "POST",
      body: {
        currentPassword: "old-password",
        newPassword: "0123456789",
      },
    }),
  );
  expect(refresh).toHaveBeenCalled();
});
it("prepares and verifies MFA then requires recovery-code acknowledgement", async () => {
  const api = vi
    .fn()
    .mockResolvedValueOnce({ secret: "SECRET" })
    .mockResolvedValueOnce({ recoveryCodes: ["recovery"] });
  render(
    <SecurityPanel
      api={api}
      user={user}
      config={config}
      onRefresh={vi.fn()}
      onLogoutAll={vi.fn()}
    />,
  );
  const optional = screen.getByText("可选：双重验证");
  expect((optional.closest("details") as HTMLDetailsElement).open).toBe(false);
  fireEvent.click(optional);
  fireEvent.change(screen.getByLabelText("确认账号密码"), {
    target: { value: "password" },
  });
  fireEvent.click(screen.getByRole("button", { name: "设置双重验证" }));
  await screen.findByText("SECRET");
  expect(screen.getByText(/6 位数字，每 30 秒更新/)).toBeTruthy();
  expect(screen.getByText(/不是邮件或短信验证码/)).toBeTruthy();
  expect(screen.getByText(/Google Authenticator/)).toBeTruthy();
  expect(screen.getByText(/添加账号.*手动输入.*基于时间/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("验证器动态码"), {
    target: { value: "123456" },
  });
  fireEvent.click(screen.getByRole("button", { name: "启用双重验证" }));
  await screen.findByText("recovery");
  fireEvent.click(screen.getByRole("button", { name: "已安全保存，继续" }));
  await screen.findByText("账号安全");
});
it("reauthentication requires server password and MFA validation", async () => {
  const api = vi.fn().mockResolvedValue({});
  const done = vi.fn();
  render(
    <ReauthPanel
      mfaEnabled={true}
      api={api}
      onDone={done}
      onCancel={vi.fn()}
    />,
  );
  fireEvent.change(screen.getByLabelText("账号密码"), {
    target: { value: "password" },
  });
  fireEvent.change(screen.getByLabelText("动态验证码"), {
    target: { value: "123456" },
  });
  fireEvent.click(screen.getByRole("button", { name: "验证身份" }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith("/api/auth/reauth", {
      method: "POST",
      body: { password: "password", totp: "123456" },
    }),
  );
  expect(done).toHaveBeenCalled();
});
it("verifies configured email, refreshes user and lets user close recovery codes", async () => {
  const api = vi.fn().mockResolvedValue({});
  const refresh = vi.fn();
  render(
    <SecurityPanel
      api={api}
      user={user}
      config={{ ...config, emailOtpEnabled: true }}
      onRefresh={refresh}
      onLogoutAll={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "发送验证邮件" }));
  await screen.findByText("已受理；若邮箱对应可用账号，将收到验证码");
  fireEvent.change(screen.getByLabelText("邮件验证码"), {
    target: { value: "123456" },
  });
  fireEvent.click(screen.getByRole("button", { name: "验证邮箱" }));
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(api).toHaveBeenCalledWith("/api/auth/email/verify", {
    method: "POST",
    body: { code: "123456" },
  });
});
it("requires MFA for password changes and supports recovery reauthentication", async () => {
  const api = vi.fn().mockResolvedValue({});
  const logout = vi.fn();
  const rendered = render(
    <SecurityPanel
      api={api}
      user={{ ...user, emailVerified: true, mfaEnabled: true }}
      config={config}
      onRefresh={vi.fn()}
      onLogoutAll={logout}
    />,
  );
  fireEvent.change(screen.getByLabelText("当前密码"), {
    target: { value: "old" },
  });
  fireEvent.change(screen.getByLabelText("新密码"), {
    target: { value: "new-password123456" },
  });
  fireEvent.change(screen.getByLabelText("动态验证码"), {
    target: { value: "123456" },
  });
  fireEvent.click(screen.getByRole("button", { name: "更新密码" }));
  await screen.findByText("密码已更新，其他旧会话已失效");
  fireEvent.click(screen.getByRole("button", { name: "退出全部设备" }));
  expect(logout).toHaveBeenCalled();
  rendered.unmount();
  const cancel = vi.fn();
  render(
    <ReauthPanel
      mfaEnabled={true}
      api={api}
      onDone={vi.fn()}
      onCancel={cancel}
    />,
  );
  fireEvent.change(screen.getByLabelText("账号密码"), {
    target: { value: "password" },
  });
  fireEvent.change(screen.getByLabelText("恢复码"), {
    target: { value: "recovery" },
  });
  fireEvent.click(screen.getByRole("button", { name: "验证身份" }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith("/api/auth/reauth", {
      method: "POST",
      body: { password: "password", recoveryCode: "recovery" },
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "取消" }));
  expect(cancel).toHaveBeenCalled();
});

it("reauthenticates a password-only administrator without dynamic or recovery codes", async () => {
  const api = vi.fn().mockResolvedValue({});
  const done = vi.fn();
  render(
    <ReauthPanel
      mfaEnabled={false}
      api={api}
      onDone={done}
      onCancel={vi.fn()}
    />,
  );
  expect(screen.queryByLabelText("动态验证码")).toBeNull();
  expect(screen.queryByLabelText("恢复码")).toBeNull();
  fireEvent.change(screen.getByLabelText("账号密码"), {
    target: { value: "River2026!" },
  });
  fireEvent.click(screen.getByRole("button", { name: "验证身份" }));
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
  expect(api).toHaveBeenCalledWith("/api/auth/reauth", {
    method: "POST",
    body: { password: "River2026!" },
  });
});
