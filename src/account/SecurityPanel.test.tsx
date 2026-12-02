import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { SecurityPanel, ReauthPanel } from "./SecurityPanel";
import type { PublicUser } from "./types";
const user: PublicUser = {
  id: "1",
  name: "小树",
  email: null,
  username: "asher",
  resetCodeSet: true,
  role: "user",
  status: "active",
  emailVerified: false,
  mfaEnabled: false,
  createdAt: "2026-11-06",
};
const legacy: PublicUser = {
  ...user,
  email: "a@example.com",
  username: null,
  resetCodeSet: false,
};
const config = {
  registrationEnabled: true,
  emailOtpEnabled: false,
  smsEnabled: false as const,
  manualPaymentsEnabled: false,
  supportText: "",
};
const devices = [
  {
    id: "s-now",
    device: "iPhone · Safari",
    createdAt: "2026-12-01T08:00:00Z",
    lastSeenAt: "2026-12-02T08:00:00Z",
    current: true,
  },
  {
    id: "s-old",
    device: "Windows 电脑 · Edge",
    createdAt: "2026-11-20T08:00:00Z",
    lastSeenAt: "2026-11-21T08:00:00Z",
    current: false,
  },
];
/** Answers by path so the device list loading on mount never steals another call's reply. */
function apiWith(replies: Record<string, unknown> = {}) {
  return vi.fn(async (path: string) =>
    path === "/api/me/sessions"
      ? { items: devices }
      : path in replies
        ? replies[path]
        : {},
  );
}
function show(
  target: PublicUser = user,
  api = apiWith(),
  extra: Partial<Parameters<typeof SecurityPanel>[0]> = {},
) {
  const onRefresh = vi.fn(),
    onLogoutAll = vi.fn();
  render(
    <SecurityPanel
      api={api}
      user={target}
      config={config}
      onRefresh={onRefresh}
      onLogoutAll={onLogoutAll}
      {...extra}
    />,
  );
  return { api, onRefresh, onLogoutAll };
}
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
afterEach(cleanup);

it("changes the password through the server and says every device signs out", async () => {
  const { api, onRefresh } = show();
  const next = screen.getByLabelText("新密码") as HTMLInputElement;
  expect(next.minLength).toBe(8);
  expect(next.maxLength).toBe(128);
  expect(screen.getByLabelText("当前密码").hasAttribute("minlength")).toBe(
    false,
  );
  type("当前密码", "old-password");
  type("新密码", "Harbor2027?");
  press("更新密码");
  await screen.findByText("密码已更新，所有设备需要用新密码重新登录");
  expect(api).toHaveBeenCalledWith("/api/auth/password/change", {
    method: "POST",
    body: { currentPassword: "old-password", newPassword: "Harbor2027?" },
  });
  expect(onRefresh).toHaveBeenCalled();
});

it("keeps learner screens free of staff-only and e-mail concepts", async () => {
  show();
  await screen.findByText("iPhone · Safari");
  expect(screen.queryByText(/双重验证/)).toBeNull();
  expect(screen.queryByText("邮箱")).toBeNull();
  expect(screen.getByText("asher")).toBeTruthy();
});

it("saves a new nickname only when it changed", async () => {
  const { api, onRefresh } = show();
  const save = screen.getByRole("button", {
    name: "保存昵称",
  }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  type("显示的名字", " 小苏 ");
  fireEvent.click(save);
  await screen.findByText("昵称已更新");
  expect(api).toHaveBeenCalledWith("/api/me/profile", {
    method: "POST",
    body: { name: "小苏" },
  });
  expect(onRefresh).toHaveBeenCalled();
});

it("lets an older e-mail account choose a login name after confirming the password", async () => {
  const { api } = show(legacy);
  expect(screen.getByText(/你目前用邮箱 a@example.com/)).toBeTruthy();
  type("账号名", "Asher_01");
  type("当前密码（确认是你本人）", "River2026!");
  press("设置账号名");
  await screen.findByText("账号名已保存，下次可以用它登录");
  expect(api).toHaveBeenCalledWith("/api/me/username", {
    method: "POST",
    body: { username: "Asher_01", password: "River2026!" },
  });
});

it("generates a recovery code behind the password and shows it once", async () => {
  const { api, onRefresh } = show(
    legacy,
    apiWith({ "/api/me/reset-code": { resetCode: "ABCDE-FGHJK-MNPQR-STUVW" } }),
  );
  expect(screen.getByText(/还没有找回码/)).toBeTruthy();
  type("当前密码（生成找回码前确认）", "River2026!");
  press("生成找回码");
  expect((await screen.findByLabelText("找回码")).textContent).toBe(
    "ABCDE-FGHJK-MNPQR-STUVW",
  );
  expect(api).toHaveBeenCalledWith("/api/me/reset-code", {
    method: "POST",
    body: { password: "River2026!" },
  });
  const finish = screen.getByRole("button", {
    name: "完成",
  }) as HTMLButtonElement;
  expect(finish.disabled).toBe(true);
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(finish);
  expect(onRefresh).toHaveBeenCalled();
  expect(screen.queryByText("ABCDE-FGHJK-MNPQR-STUVW")).toBeNull();
});

it("lists signed-in devices and signs another one out, never the current one", async () => {
  const { api, onLogoutAll } = show();
  const current = (await screen.findByText("iPhone · Safari")).closest("li")!;
  expect(within(current).getByText("当前设备")).toBeTruthy();
  expect(within(current).queryByRole("button")).toBeNull();
  press("让 Windows 电脑 · Edge 退出登录");
  await screen.findByText("这台设备已退出登录");
  expect(api).toHaveBeenCalledWith("/api/me/sessions/s-old", {
    method: "DELETE",
  });
  press("退出全部设备");
  expect(onLogoutAll).toHaveBeenCalled();
});

it("reports a device list that cannot be read instead of showing an empty one", async () => {
  show(
    user,
    vi.fn(async () => {
      throw new Error("无法连接账号服务，请检查网络后重试");
    }),
  );
  expect((await screen.findByRole("alert")).textContent).toBe(
    "无法连接账号服务，请检查网络后重试",
  );
  expect(screen.queryByText("当前设备")).toBeNull();
});

it("staff can enrol an authenticator and must acknowledge its recovery codes", async () => {
  show(
    { ...user, role: "admin" },
    apiWith({
      "/api/auth/mfa/prepare": { secret: "SECRET" },
      "/api/auth/mfa/enable": { recoveryCodes: ["recovery"] },
    }),
  );
  const optional = screen.getByText("管理账号可选：双重验证");
  expect((optional.closest("details") as HTMLDetailsElement).open).toBe(false);
  fireEvent.click(optional);
  type("确认账号密码", "password");
  press("设置双重验证");
  await screen.findByText("SECRET");
  expect(screen.getByText(/6 位数字，每 30 秒更新/)).toBeTruthy();
  expect(screen.getByText(/不是邮件或短信验证码/)).toBeTruthy();
  expect(screen.getByText(/添加账号.*手动输入.*基于时间/)).toBeTruthy();
  type("验证器动态码", "123456");
  press("启用双重验证");
  await screen.findByText("recovery");
  press("已安全保存，继续");
  await screen.findByText("账号与安全");
});

it("verifies an e-mail only where a mail service is configured", async () => {
  const first = show(legacy);
  expect(screen.getByText(/没有接入发信服务/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "发送验证邮件" })).toBeNull();
  cleanup();
  const { api, onRefresh } = show(legacy, first.api, {
    config: { ...config, emailOtpEnabled: true },
  });
  press("发送验证邮件");
  await screen.findByText("已受理；若邮箱对应可用账号，将收到验证码");
  type("邮件验证码", "123456");
  press("验证邮箱");
  await waitFor(() => expect(onRefresh).toHaveBeenCalled());
  expect(api).toHaveBeenCalledWith("/api/auth/email/verify", {
    method: "POST",
    body: { code: "123456" },
  });
});

it("asks for the authenticator code when an enrolled account changes its password", async () => {
  const { api } = show({ ...user, role: "superadmin", mfaEnabled: true });
  type("当前密码", "old");
  type("新密码", "new-password123456");
  type("动态验证码", "123456");
  press("更新密码");
  await screen.findByText("密码已更新，所有设备需要用新密码重新登录");
  expect(api).toHaveBeenCalledWith("/api/auth/password/change", {
    method: "POST",
    body: {
      currentPassword: "old",
      newPassword: "new-password123456",
      totp: "123456",
    },
  });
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
it("reauthentication accepts an authenticator recovery code and can be cancelled", async () => {
  const api = vi.fn().mockResolvedValue({});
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
