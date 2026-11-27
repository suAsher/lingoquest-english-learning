import { useState } from "react";
import type { ApiCall } from "./api";
import type { AccountConfig } from "./types";
import { Feedback, Field, Form, useAction } from "./ui";
type Mode = "login" | "register" | "otp" | "reset" | "activate";
interface Props {
  api: ApiCall;
  config: AccountConfig;
  onAuthenticated: () => void;
  activationToken?: string;
}
export function AuthPanel({
  api,
  config,
  onAuthenticated,
  activationToken,
}: Props) {
  const [mode, setMode] = useState<Mode>(
    activationToken !== undefined ? "activate" : "login",
  );
  const [email, setEmail] = useState(""),
    [name, setName] = useState(""),
    [password, setPassword] = useState("");
  const [code, setCode] = useState(""),
    [totp, setTotp] = useState(""),
    [recoveryCode, setRecovery] = useState("");
  const [token, setToken] = useState(activationToken ?? ""),
    [prepared, setPrepared] = useState<{
      email: string;
      role: string;
    } | null>(null);
  const action = useAction();
  const secondFactor = {
    ...(totp ? { totp } : {}),
    ...(recoveryCode ? { recoveryCode } : {}),
  };
  const finish = async () => {
    if (mode === "activate" && !prepared) {
      const result = await api("/api/auth/activation/prepare", {
        method: "POST",
        body: { token },
      });
      setPrepared(result);
      setName(result.name ?? "");
      return;
    }
    if (mode === "register") {
      await api("/api/auth/register", {
        method: "POST",
        body: { email, name, password },
      });
      onAuthenticated();
      return;
    }
    if (mode === "activate") {
      await api("/api/auth/activate", {
        method: "POST",
        body: { token, name, password },
      });
      setToken("");
      setPrepared(null);
      onAuthenticated();
      return;
    }
    if (mode === "reset") {
      await api("/api/auth/password/reset", {
        method: "POST",
        body: { email, code, password, ...(totp ? { totp } : {}) },
      });
      setMode("login");
      setPassword("");
      action.setNotice("密码已重置，请使用新密码登录");
      return;
    }
    await api(mode === "otp" ? "/api/auth/email/login" : "/api/auth/login", {
      method: "POST",
      body:
        mode === "otp"
          ? { email, code, ...(totp ? { totp } : {}) }
          : { email, password, ...secondFactor },
    });
    onAuthenticated();
  };
  const sendCode = () =>
    action.run(async () => {
      await api("/api/auth/email/code", {
        method: "POST",
        body: { email, purpose: mode === "reset" ? "reset" : "login" },
      });
      action.setNotice("已受理；若邮箱对应可用账号，将收到验证码");
    });
  const title = {
    login: "欢迎回来",
    register: "开始你的英语成长",
    otp: "邮箱验证码登录",
    reset: "找回密码",
    activate: "激活受邀账号",
  }[mode];
  return (
    <section className="account-card account-auth">
      <div className="account-eyebrow">LINGOQUEST · 我的账号</div>
      <h1>{title}</h1>
      <p className="account-muted">
        登录后同步学习进度；本机游客档案继续保留。
      </p>
      {mode === "register" && (
        <p className="account-hint">
          注册后，邮箱、账号信息和上传的学习进度保存在本站服务器。获授权的管理员可为提供服务和管理查看已上传的学习记录。本机录音仍保留在当前设备，不会自动上传。
        </p>
      )}
      <Feedback {...action} />
      {mode === "reset" && !config.emailOtpEnabled ? (
        <div className="account-empty">
          <p>邮件服务尚未配置，请联系管理员协助重置密码。</p>
          <p>{config.supportText || "请向站点管理员申请协助。"}</p>
        </div>
      ) : (
        <Form busy={action.busy} onSubmit={() => void action.run(finish)}>
          {mode === "activate" ? (
            <>
              <Field
                label="激活令牌"
                value={token}
                onChange={(e) => {
                  setToken(e.target.value);
                  setPrepared(null);
                }}
                type="password"
                autoComplete="off"
                required
              />
              {prepared && (
                <>
                  <p>受邀邮箱：{prepared.email}</p>
                  <p className="account-hint">
                    设置密码后即可激活，之后使用邮箱和密码登录。
                  </p>
                </>
              )}
            </>
          ) : (
            <Field
              label="邮箱"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
          {(mode === "register" || (mode === "activate" && prepared)) && (
            <Field
              label="称呼"
              required
              maxLength={60}
              autoComplete="nickname"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
          {(mode === "login" ||
            mode === "register" ||
            mode === "reset" ||
            (mode === "activate" && prepared)) && (
            <Field
              label={
                mode === "activate"
                  ? "设置密码"
                  : mode === "reset"
                    ? "新密码"
                    : "密码"
              }
              type="password"
              required
              minLength={mode === "login" ? 1 : 10}
              maxLength={128}
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
          {(mode === "register" ||
            mode === "reset" ||
            (mode === "activate" && prepared)) && (
            <p className="account-hint">
              密码至少 10 个字符，请使用独立且难以猜测的密码。
            </p>
          )}
          {(mode === "otp" || mode === "reset") && (
            <>
              <Field
                label="邮件验证码"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              <button
                type="button"
                className="account-secondary"
                disabled={!email || action.busy}
                onClick={sendCode}
              >
                发送邮箱验证码
              </button>
            </>
          )}
          {mode !== "register" && mode !== "activate" && (
            <details>
              <summary>已开启双重验证？</summary>
              <p className="account-hint">
                打开已绑定的手机验证器，输入其中的 6 位数字，每 30
                秒更新。这不是邮件或短信验证码。
              </p>
              <Field
                label="动态验证码"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={totp}
                onChange={(e) => setTotp(e.target.value)}
              />
              {mode === "login" && (
                <Field
                  label="或使用恢复码"
                  autoComplete="off"
                  value={recoveryCode}
                  onChange={(e) => setRecovery(e.target.value)}
                />
              )}
            </details>
          )}
          <button className="account-primary" type="submit">
            {action.busy
              ? "正在处理…"
              : mode === "login"
                ? "登录"
                : mode === "register"
                  ? "创建账号"
                  : mode === "reset"
                    ? "重置密码"
                    : mode === "otp"
                      ? "验证并登录"
                      : prepared
                        ? "激活账号"
                        : "验证激活邀请"}
          </button>
        </Form>
      )}
      <nav className="account-auth-links" aria-label="登录方式">
        {mode !== "login" && (
          <button onClick={() => setMode("login")}>返回密码登录</button>
        )}
        {mode === "login" && (
          <>
            <button
              disabled={!config.registrationEnabled}
              onClick={() => setMode("register")}
            >
              注册新账号
            </button>
            <button
              disabled={!config.emailOtpEnabled}
              onClick={() => setMode("otp")}
            >
              邮箱验证码登录
            </button>
            <button onClick={() => setMode("reset")}>忘记密码</button>
            <button onClick={() => setMode("activate")}>我有激活邀请</button>
          </>
        )}
      </nav>
      {!config.emailOtpEnabled && (
        <p className="account-hint">
          邮箱验证码服务尚未启用；新账号邮箱将标记为未验证。
        </p>
      )}
      <p className="account-hint">手机验证码尚未接入。</p>
    </section>
  );
}
