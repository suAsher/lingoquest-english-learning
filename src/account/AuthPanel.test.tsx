import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { AuthPanel } from "./AuthPanel";
const config = {
  registrationEnabled: true,
  emailOtpEnabled: false,
  smsEnabled: false as const,
  manualPaymentsEnabled: false,
  supportText: "联系管理员协助",
};
afterEach(cleanup);
it("keeps existing-password login independent of the new-password minimum", () => {
  render(<AuthPanel api={vi.fn()} config={config} onAuthenticated={vi.fn()} />);
  const password = screen.getByLabelText("密码") as HTMLInputElement;
  expect(password.minLength).toBe(1);
  expect(password.maxLength).toBe(128);
});
it.each([
  ["注册新账号", "密码"],
  ["忘记密码", "新密码"],
])("sets 10–128 character new-password constraints for %s", (entry, label) => {
  render(
    <AuthPanel
      api={vi.fn()}
      config={{ ...config, emailOtpEnabled: true }}
      onAuthenticated={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: entry }));
  const password = screen.getByLabelText(label) as HTMLInputElement;
  expect(password.minLength).toBe(10);
  expect(password.maxLength).toBe(128);
  expect(screen.getByText(/密码至少 10 个字符/)).toBeTruthy();
});
it("signs in with credentials and permits real registration", async () => {
  const api = vi.fn().mockResolvedValue({ user: { id: "1" } });
  const done = vi.fn();
  render(<AuthPanel api={api} config={config} onAuthenticated={done} />);
  fireEvent.change(screen.getByLabelText("邮箱"), {
    target: { value: "a@example.com" },
  });
  fireEvent.change(screen.getByLabelText("密码"), {
    target: { value: "my-password123456786" },
  });
  fireEvent.click(screen.getByRole("button", { name: "登录" }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith("/api/auth/login", {
      method: "POST",
      body: { email: "a@example.com", password: "my-password123456786" },
    }),
  );
  expect(done).toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "注册新账号" }));
  fireEvent.change(screen.getByLabelText("称呼"), {
    target: { value: "小树" },
  });
  fireEvent.click(screen.getByRole("button", { name: "创建账号" }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      "/api/auth/register",
      expect.objectContaining({
        body: {
          email: "a@example.com",
          password: "my-password123456786",
          name: "小树",
        },
      }),
    ),
  );
});
it("does not claim unavailable email OTP is sent", () => {
  render(<AuthPanel api={vi.fn()} config={config} onAuthenticated={vi.fn()} />);
  expect(
    (
      screen.getByRole("button", {
        name: "邮箱验证码登录",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "忘记密码" }));
  expect(screen.getByText("联系管理员协助")).toBeTruthy();
});
it("activates superadmin with password only and ignores legacy enrollment fields", async () => {
  const api = vi
    .fn()
    .mockResolvedValueOnce({
      email: "owner@example.com",
      name: "Owner",
      role: "superadmin",
      totpSecret: "LEGACY-SECRET",
    })
    .mockResolvedValueOnce({ session: { user: { id: "1" } } });
  const done = vi.fn();
  render(
    <AuthPanel
      api={api}
      config={config}
      onAuthenticated={done}
      activationToken="token"
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "验证激活邀请" }));
  await screen.findByText("受邀邮箱：owner@example.com");
  expect(screen.queryByText("LEGACY-SECRET")).toBeNull();
  expect(screen.queryByLabelText("动态验证码")).toBeNull();
  expect(screen.queryByText(/Google Authenticator/)).toBeNull();
  const password = screen.getByLabelText("设置密码") as HTMLInputElement;
  expect(password.minLength).toBe(10);
  expect(password.maxLength).toBe(128);
  fireEvent.change(password, { target: { value: "0123456789" } });
  fireEvent.click(screen.getByRole("button", { name: "激活账号" }));
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
  expect(api).toHaveBeenCalledWith("/api/auth/activate", {
    method: "POST",
    body: { token: "token", name: "Owner", password: "0123456789" },
  });
  expect(screen.queryByText("已安全保存，继续")).toBeNull();
});
it("requests and consumes configured email login code with optional MFA", async () => {
  const api = vi.fn().mockResolvedValue({});
  const done = vi.fn();
  render(
    <AuthPanel
      api={api}
      config={{ ...config, emailOtpEnabled: true }}
      onAuthenticated={done}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "邮箱验证码登录" }));
  fireEvent.change(screen.getByLabelText("邮箱"), {
    target: { value: "a@example.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: "发送邮箱验证码" }));
  await screen.findByText("已受理；若邮箱对应可用账号，将收到验证码");
  fireEvent.change(screen.getByLabelText("邮件验证码"), {
    target: { value: "123456" },
  });
  fireEvent.change(screen.getByLabelText("动态验证码"), {
    target: { value: "654321" },
  });
  fireEvent.click(screen.getByRole("button", { name: "验证并登录" }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith("/api/auth/email/login", {
      method: "POST",
      body: { email: "a@example.com", code: "123456", totp: "654321" },
    }),
  );
  expect(done).toHaveBeenCalled();
});
it("reset uses purpose-bound code and returns to password login", async () => {
  const api = vi.fn().mockResolvedValue({});
  render(
    <AuthPanel
      api={api}
      config={{ ...config, emailOtpEnabled: true }}
      onAuthenticated={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "忘记密码" }));
  fireEvent.change(screen.getByLabelText("邮箱"), {
    target: { value: "a@example.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: "发送邮箱验证码" }));
  await screen.findByText("已受理；若邮箱对应可用账号，将收到验证码");
  expect(api).toHaveBeenCalledWith("/api/auth/email/code", {
    method: "POST",
    body: { email: "a@example.com", purpose: "reset" },
  });
  fireEvent.change(screen.getByLabelText("邮件验证码"), {
    target: { value: "123456" },
  });
  fireEvent.change(screen.getByLabelText("新密码"), {
    target: { value: "new-password123456" },
  });
  fireEvent.click(screen.getByRole("button", { name: "重置密码" }));
  await screen.findByText("密码已重置，请使用新密码登录");
});
it("surfaces server errors and supports recovery-code login", async () => {
  const api = vi
    .fn()
    .mockRejectedValueOnce(new Error("登录信息无效"))
    .mockResolvedValue({});
  render(<AuthPanel api={api} config={config} onAuthenticated={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("邮箱"), {
    target: { value: "a@example.com" },
  });
  fireEvent.change(screen.getByLabelText("密码"), {
    target: { value: "password123456789" },
  });
  fireEvent.change(screen.getByLabelText("或使用恢复码"), {
    target: { value: "recovery" },
  });
  fireEvent.click(screen.getByRole("button", { name: "登录" }));
  await screen.findByRole("alert");
  expect(api).toHaveBeenCalledWith("/api/auth/login", {
    method: "POST",
    body: {
      email: "a@example.com",
      password: "password123456789",
      recoveryCode: "recovery",
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "我有激活邀请" }));
  fireEvent.change(screen.getByLabelText("激活令牌"), {
    target: { value: "newtoken" },
  });
  fireEvent.click(screen.getByRole("button", { name: "返回密码登录" }));
  expect(screen.getByText("欢迎回来")).toBeTruthy();
});
it("activates ordinary invitations without MFA secrets or recovery codes", async () => {
  const api = vi
    .fn()
    .mockResolvedValueOnce({
      email: "user@example.com",
      name: "",
      role: "user",
    })
    .mockResolvedValueOnce({ session: {} });
  const done = vi.fn();
  render(
    <AuthPanel
      api={api}
      config={config}
      onAuthenticated={done}
      activationToken="token"
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "验证激活邀请" }));
  await screen.findByText("受邀邮箱：user@example.com");
  fireEvent.change(screen.getByLabelText("称呼"), {
    target: { value: "小林" },
  });
  fireEvent.change(screen.getByLabelText("设置密码"), {
    target: { value: "password123456789" },
  });
  fireEvent.click(screen.getByRole("button", { name: "激活账号" }));
  await waitFor(() => expect(done).toHaveBeenCalled());
});
it("explains server data and administrator access before registration", () => {
  render(<AuthPanel api={vi.fn()} config={config} onAuthenticated={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "注册新账号" }));
  expect(
    screen.getByText(/邮箱、账号信息和上传的学习进度保存在本站服务器/),
  ).toBeTruthy();
  expect(
    screen.getByText(/获授权的管理员可为提供服务和管理查看已上传的学习记录/),
  ).toBeTruthy();
  expect(
    screen.getByText(/本机录音仍保留在当前设备，不会自动上传/),
  ).toBeTruthy();
});
