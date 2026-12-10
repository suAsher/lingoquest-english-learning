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
const CODE = "ABCDE-FGHJK-MNPQR-STUVW";
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
afterEach(cleanup);

it("signs in with an account name and a password, nothing else", async () => {
  const api = vi.fn().mockResolvedValue({ user: { id: "1" } });
  const done = vi.fn();
  render(<AuthPanel api={api} config={config} onAuthenticated={done} />);
  const password = screen.getByLabelText("密码") as HTMLInputElement;
  expect(password.minLength).toBe(1);
  expect(password.maxLength).toBe(128);
  expect(screen.queryByLabelText("邮箱")).toBeNull();
  expect(screen.queryByText(/手机验证码/)).toBeNull();
  type("账号", " Asher ");
  type("密码", "River2026!");
  press("登录");
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith("/api/auth/login", {
      method: "POST",
      body: { account: "Asher", password: "River2026!" },
    }),
  );
  expect(done).toHaveBeenCalledOnce();
});

it("lets the learner check a password typed on a phone", () => {
  render(<AuthPanel api={vi.fn()} config={config} onAuthenticated={vi.fn()} />);
  const password = screen.getByLabelText("密码") as HTMLInputElement;
  expect(password.type).toBe("password");
  press("显示密码");
  expect(password.type).toBe("text");
  press("隐藏密码");
  expect(password.type).toBe("password");
});

it("registers with a name and password, then insists the recovery code is saved", async () => {
  const api = vi.fn().mockResolvedValue({ user: { id: "1" }, resetCode: CODE });
  const done = vi.fn();
  render(<AuthPanel api={api} config={config} onAuthenticated={done} />);
  fireEvent.click(screen.getByRole("tab", { name: "注册" }));
  const username = screen.getByLabelText("账号名") as HTMLInputElement;
  expect(username.pattern).toBe("[A-Za-z][A-Za-z0-9_]{2,19}");
  const password = screen.getByLabelText("设置密码") as HTMLInputElement;
  expect(password.minLength).toBe(8);
  expect(password.maxLength).toBe(128);
  expect(screen.getByText(/至少 8 个字符/)).toBeTruthy();
  expect(
    screen.getByText(/获授权的管理员可为提供服务和管理查看已上传的学习记录/),
  ).toBeTruthy();
  expect(
    screen.getByText(/本机录音仍保留在当前设备，不会自动上传/),
  ).toBeTruthy();
  type("账号名", "asher");
  type("设置密码", "River2026!");
  // Signing up needs the user's explicit agreement to the terms and privacy policy.
  expect(
    (screen.getByRole("button", { name: "创建账号" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  expect(
    screen.getByRole("link", { name: "《用户协议》" }).getAttribute("href"),
  ).toBe("/legal/terms.html");
  fireEvent.click(screen.getByRole("checkbox"));
  press("创建账号");
  expect(await screen.findByLabelText("找回码")).toHaveProperty(
    "textContent",
    CODE,
  );
  expect(api).toHaveBeenCalledWith("/api/auth/register", {
    method: "POST",
    body: { username: "asher", password: "River2026!" },
  });
  // Signed in on the server already, but the app waits until the code is kept.
  expect(done).not.toHaveBeenCalled();
  const enter = screen.getByRole("button", {
    name: "进入学习",
  }) as HTMLButtonElement;
  expect(enter.disabled).toBe(true);
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(enter);
  expect(done).toHaveBeenCalledOnce();
});

it("sends the optional nickname and closes registration when the site does", () => {
  const { unmount } = render(
    <AuthPanel
      api={vi.fn()}
      config={{ ...config, registrationEnabled: false }}
      onAuthenticated={vi.fn()}
    />,
  );
  expect(
    (screen.getByRole("tab", { name: "注册" }) as HTMLButtonElement).disabled,
  ).toBe(true);
  expect(screen.getByText(/暂未开放注册/)).toBeTruthy();
  unmount();
  const api = vi.fn().mockResolvedValue({ resetCode: CODE });
  render(<AuthPanel api={api} config={config} onAuthenticated={vi.fn()} />);
  fireEvent.click(screen.getByRole("tab", { name: "注册" }));
  type("账号名", "asher");
  type("昵称（可不填）", " 小苏 ");
  type("设置密码", "River2026!");
  fireEvent.click(screen.getByRole("checkbox"));
  press("创建账号");
  expect(api).toHaveBeenCalledWith("/api/auth/register", {
    method: "POST",
    body: { username: "asher", name: "小苏", password: "River2026!" },
  });
});

it("resets a forgotten password with the recovery code and shows the replacement", async () => {
  const api = vi.fn().mockResolvedValue({ user: { id: "1" }, resetCode: CODE });
  const done = vi.fn();
  render(<AuthPanel api={api} config={config} onAuthenticated={done} />);
  press("忘记密码");
  expect(screen.getByText(/联系管理员协助/)).toBeTruthy();
  type("账号", "asher");
  type("找回码", "zzzzz-yyyyy-xxxxx-wwwww");
  const password = screen.getByLabelText("新密码") as HTMLInputElement;
  expect(password.minLength).toBe(8);
  type("新密码", "Harbor2027?");
  press("重设密码并登录");
  await screen.findByText("请保存你的找回码");
  expect(api).toHaveBeenCalledWith("/api/auth/recover", {
    method: "POST",
    body: {
      account: "asher",
      resetCode: "zzzzz-yyyyy-xxxxx-wwwww",
      password: "Harbor2027?",
    },
  });
  expect(done).not.toHaveBeenCalled();
});

it("surfaces server errors, supports the authenticator recovery code and returns to sign-in", async () => {
  const api = vi
    .fn()
    .mockRejectedValue(new Error("账号或验证信息不正确。"));
  render(<AuthPanel api={api} config={config} onAuthenticated={vi.fn()} />);
  // Learners never see the authenticator fields; they appear after a failed sign-in.
  expect(screen.queryByLabelText("或使用验证器恢复码")).toBeNull();
  type("账号", "owner@example.com");
  type("密码", "password123456789");
  press("登录");
  expect((await screen.findByRole("alert")).textContent).toBe(
    "账号或验证信息不正确。",
  );
  type("或使用验证器恢复码", "recovery");
  press("登录");
  await waitFor(() => expect(api).toHaveBeenCalledTimes(2));
  expect(api).toHaveBeenLastCalledWith("/api/auth/login", {
    method: "POST",
    body: {
      account: "owner@example.com",
      password: "password123456789",
      recoveryCode: "recovery",
    },
  });
  press("我有激活邀请");
  type("激活令牌", "newtoken");
  press("返回登录");
  expect(screen.getByText("欢迎回来")).toBeTruthy();
});

it("activates an invitation with a password only and hands over a recovery code", async () => {
  const api = vi
    .fn()
    .mockResolvedValueOnce({
      email: null,
      username: "newbie",
      name: "",
      role: "user",
      totpSecret: "LEGACY-SECRET",
    })
    .mockResolvedValueOnce({ session: { user: { id: "1" } }, resetCode: CODE });
  const done = vi.fn();
  render(
    <AuthPanel
      api={api}
      config={config}
      onAuthenticated={done}
      activationToken="token"
    />,
  );
  press("验证激活邀请");
  await screen.findByText(/受邀账号：newbie/);
  expect(screen.queryByText("LEGACY-SECRET")).toBeNull();
  expect(screen.queryByLabelText("动态验证码")).toBeNull();
  type("昵称", "小林");
  type("设置密码", "River2026!");
  press("激活账号");
  await screen.findByText("请保存你的找回码");
  expect(api).toHaveBeenCalledWith("/api/auth/activate", {
    method: "POST",
    body: { token: "token", name: "小林", password: "River2026!" },
  });
  expect(done).not.toHaveBeenCalled();
});

it("activates an older e-mail invitation that returns no recovery code", async () => {
  const api = vi
    .fn()
    .mockResolvedValueOnce({
      email: "owner@example.com",
      username: null,
      name: "Owner",
      role: "superadmin",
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
  press("验证激活邀请");
  await screen.findByText(/受邀账号：owner@example.com/);
  type("设置密码", "River2026!");
  press("激活账号");
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
});

it("offers e-mail codes only where a mail service exists", async () => {
  const { unmount } = render(
    <AuthPanel api={vi.fn()} config={config} onAuthenticated={vi.fn()} />,
  );
  expect(screen.queryByRole("button", { name: "邮箱验证码登录" })).toBeNull();
  expect(screen.queryByRole("button", { name: "用邮箱重设密码" })).toBeNull();
  unmount();
  const api = vi.fn().mockResolvedValue({});
  const done = vi.fn();
  render(
    <AuthPanel
      api={api}
      config={{ ...config, emailOtpEnabled: true }}
      onAuthenticated={done}
    />,
  );
  press("邮箱验证码登录");
  type("邮箱", "a@example.com");
  press("发送邮箱验证码");
  await screen.findByText("已受理；若邮箱对应可用账号，将收到验证码");
  type("邮件验证码", "123456");
  type("动态验证码", "654321");
  press("验证并登录");
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith("/api/auth/email/login", {
      method: "POST",
      body: { email: "a@example.com", code: "123456", totp: "654321" },
    }),
  );
  expect(done).toHaveBeenCalled();
});

it("e-mail reset uses a purpose-bound code and returns to sign-in", async () => {
  const api = vi.fn().mockResolvedValue({});
  render(
    <AuthPanel
      api={api}
      config={{ ...config, emailOtpEnabled: true }}
      onAuthenticated={vi.fn()}
    />,
  );
  press("用邮箱重设密码");
  type("邮箱", "a@example.com");
  press("发送邮箱验证码");
  await screen.findByText("已受理；若邮箱对应可用账号，将收到验证码");
  expect(api).toHaveBeenCalledWith("/api/auth/email/code", {
    method: "POST",
    body: { email: "a@example.com", purpose: "reset" },
  });
  type("邮件验证码", "123456");
  type("新密码", "new-password123456");
  press("重设密码并登录");
  await screen.findByText("密码已重置，请使用新密码登录");
  expect(screen.getByText("欢迎回来")).toBeTruthy();
});
