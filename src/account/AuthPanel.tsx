import { useState } from "react";
import type { ApiCall } from "./api";
import type { AccountConfig } from "./types";
import {
  Feedback,
  Field,
  Form,
  PasswordField,
  ResetCodeCard,
  useAction,
} from "./ui";

type Mode = "login" | "register" | "recover" | "activate" | "otp" | "reset";
interface Props {
  api: ApiCall;
  config: AccountConfig;
  onAuthenticated: () => void;
  activationToken?: string;
  /** True while a fresh recovery code is on screen and not yet confirmed as saved. */
  onCodePending?: (pending: boolean) => void;
}
const USERNAME_PATTERN = "[A-Za-z][A-Za-z0-9_]{2,19}";
const titles: Record<Mode, string> = {
  login: "欢迎回来",
  register: "创建账号",
  recover: "用找回码重设密码",
  activate: "激活受邀账号",
  otp: "邮箱验证码登录",
  reset: "用邮箱重设密码",
};

/**
 * Sign-in is a username and a password. With no phone or mailbox behind an account, the
 * one-time recovery code shown after registering is what lets a learner reset a password alone.
 */
export function AuthPanel({
  api,
  config,
  onAuthenticated,
  activationToken,
  onCodePending,
}: Props) {
  const [mode, setMode] = useState<Mode>(
    activationToken !== undefined ? "activate" : "login",
  );
  const [account, setAccount] = useState(""),
    [name, setName] = useState(""),
    [password, setPassword] = useState("");
  const [resetCode, setResetCode] = useState(""),
    [code, setCode] = useState(""),
    [totp, setTotp] = useState(""),
    [recoveryCode, setRecovery] = useState("");
  const [token, setToken] = useState(activationToken ?? ""),
    [prepared, setPrepared] = useState<{
      email: string | null;
      username: string | null;
      role: string;
    } | null>(null);
  // Set once the server has signed the person in and handed over a fresh recovery code.
  const [issued, setIssued] = useState("");
  const [agreed, setAgreed] = useState(false);
  // Only staff accounts use an authenticator: the field appears after a failed attempt.
  const [failedOnce, setFailedOnce] = useState(false);
  const action = useAction();
  const twoStep = {
    ...(totp ? { totp } : {}),
    ...(recoveryCode ? { recoveryCode } : {}),
  };
  const post = (path: string, body: unknown) =>
    api(path, { method: "POST", body });
  const signedIn = (result: { resetCode?: string }) => {
    setPassword("");
    if (result?.resetCode) {
      setIssued(result.resetCode);
      onCodePending?.(true);
    } else onAuthenticated();
  };
  // Checked here first, so an empty or invalid form explains itself before any request.
  const problem = (): string | null => {
    const name = account.trim();
    if (mode === "login" || mode === "register" || mode === "recover") {
      if (!name)
        return mode === "register"
          ? "请填写账号名。"
          : "请填写账号名（或旧账号的邮箱）。";
      if (
        mode === "register" &&
        !new RegExp(`^${USERNAME_PATTERN}$`).test(name)
      )
        return "账号名需要 3–20 位，以字母开头，只用字母、数字和下划线。";
      if (mode === "recover" && !resetCode.trim()) return "请填写找回码。";
      if (!password)
        return mode === "login" ? "请填写密码。" : "请设置新密码。";
      if (mode !== "login") {
        if (password.length < 8) return "密码至少 8 位。";
        if (/^\d+$/.test(password)) return "密码不能是纯数字。";
        if (new Set(password).size < 4) return "密码至少要有 4 种不同的字符。";
        if (
          mode === "register" &&
          password.toLowerCase().includes(name.toLowerCase())
        )
          return "密码不能包含账号名。";
      }
    }
    return null;
  };
  const finish = async () => {
    const message = problem();
    if (message) throw new Error(message);
    if (mode === "login") {
      try {
        return signedIn(
          await post("/api/auth/login", {
            account: account.trim(),
            password,
            ...twoStep,
          }),
        );
      } catch (error) {
        setFailedOnce(true);
        throw error;
      }
    }
    if (mode === "register")
      return signedIn(
        await post("/api/auth/register", {
          username: account.trim(),
          ...(name.trim() ? { name: name.trim() } : {}),
          password,
        }),
      );
    if (mode === "recover")
      return signedIn(
        await post("/api/auth/recover", {
          account: account.trim(),
          resetCode: resetCode.trim(),
          password,
          ...(totp ? { totp } : {}),
        }),
      );
    if (mode === "activate") {
      if (!prepared) {
        const result = await post("/api/auth/activation/prepare", { token });
        setPrepared(result);
        setName(result.name ?? "");
        return;
      }
      const result = await post("/api/auth/activate", {
        token,
        name,
        password,
      });
      setToken("");
      setPrepared(null);
      return signedIn(result);
    }
    if (mode === "reset") {
      await post("/api/auth/password/reset", {
        email: account.trim(),
        code,
        password,
        ...(totp ? { totp } : {}),
      });
      setMode("login");
      setPassword("");
      action.setNotice("密码已重置，请使用新密码登录");
      return;
    }
    signedIn(
      await post("/api/auth/email/login", {
        email: account.trim(),
        code,
        ...(totp ? { totp } : {}),
      }),
    );
  };
  const sendCode = () =>
    action.run(async () => {
      await post("/api/auth/email/code", {
        email: account.trim(),
        purpose: mode === "reset" ? "reset" : "login",
      });
      action.setNotice("已受理；若邮箱对应可用账号，将收到验证码");
    });
  const go = (next: Mode) => {
    // Errors and notices belong to the form they came from.
    action.clear();
    setMode(next);
    setPassword("");
    setTotp("");
    setRecovery("");
  };

  if (issued)
    return (
      <ResetCodeCard
        code={issued}
        onDone={() => {
          setIssued("");
          onCodePending?.(false);
          onAuthenticated();
        }}
      />
    );

  const choosingPassword = mode !== "login" && mode !== "otp";
  const byEmail = mode === "otp" || mode === "reset";
  return (
    <section className="account-card account-auth">
      <div className="account-eyebrow">LINGOQUEST · 我的账号</div>
      <h1>{titles[mode]}</h1>
      {(mode === "login" || mode === "register") && (
        <div className="account-switch" role="tablist" aria-label="登录或注册">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            onClick={() => go("login")}
          >
            登录
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            disabled={!config.registrationEnabled}
            onClick={() => go("register")}
          >
            注册
          </button>
        </div>
      )}
      <p className="account-muted">
        {mode === "register"
          ? "只需要一个账号名和密码，不用手机号和邮箱。"
          : mode === "recover"
            ? "输入注册时保存的找回码，直接设置新密码。"
            : "登录后学习进度会在手机和电脑之间同步；本机游客档案继续保留。"}
      </p>
      {mode === "login" && !config.registrationEnabled && (
        <p className="account-hint">暂未开放注册，已有账号可以直接登录。</p>
      )}
      <Feedback {...action} />
      <Form
        busy={action.busy}
        noValidate={mode !== "activate" && mode !== "otp" && mode !== "reset"}
        onSubmit={() => void action.run(finish)}
      >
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
              <p className="account-hint">
                受邀账号：{prepared.username ?? prepared.email}
                。设置密码后即可用它登录。
              </p>
            )}
          </>
        ) : byEmail ? (
          <Field
            label="邮箱"
            type="email"
            autoComplete="email"
            required
            value={account}
            onChange={(e) => setAccount(e.target.value)}
          />
        ) : (
          <Field
            label={mode === "register" ? "账号名" : "账号"}
            required
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={mode === "register" ? 20 : 254}
            pattern={mode === "register" ? USERNAME_PATTERN : undefined}
            title={
              mode === "register"
                ? "3–20 位字母、数字或下划线，以字母开头"
                : undefined
            }
            placeholder={mode === "login" ? "账号名（老用户可填邮箱）" : ""}
            value={account}
            onChange={(e) => setAccount(e.target.value)}
          />
        )}
        {mode === "register" && (
          <p className="account-hint">
            3–20
            位字母、数字或下划线，以字母开头，不区分大小写。这是你登录用的名字。
          </p>
        )}
        {(mode === "register" || (mode === "activate" && prepared)) && (
          <Field
            label={mode === "register" ? "昵称（可不填）" : "昵称"}
            required={mode === "activate"}
            maxLength={60}
            autoComplete="nickname"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
        {mode === "recover" && (
          <Field
            label="找回码"
            required
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="XXXXX-XXXXX-XXXXX-XXXXX"
            maxLength={64}
            value={resetCode}
            onChange={(e) => setResetCode(e.target.value)}
          />
        )}
        {byEmail && (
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
              disabled={!account || action.busy}
              onClick={sendCode}
            >
              发送邮箱验证码
            </button>
          </>
        )}
        {mode !== "otp" && (mode !== "activate" || prepared) && (
          <PasswordField
            label={
              mode === "login"
                ? "密码"
                : mode === "register" || mode === "activate"
                  ? "设置密码"
                  : "新密码"
            }
            required
            minLength={choosingPassword ? 8 : 1}
            maxLength={128}
            autoComplete={
              choosingPassword ? "new-password" : "current-password"
            }
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
        {choosingPassword && (mode !== "activate" || prepared) && (
          <p className="account-hint">
            至少 8 位，至少 4
            种不同字符，不能是纯数字或常见密码，也不要包含账号名。
          </p>
        )}
        {mode !== "register" &&
          mode !== "activate" &&
          (failedOnce || totp || recoveryCode || mode !== "login") && (
            <details>
              <summary>管理账号开启了双重验证？</summary>
              <p className="account-hint">
                只有开启过验证器的管理账号需要填写：打开手机验证器，输入其中的 6
                位数字。普通学习账号不用填。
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
                  label="或使用验证器恢复码"
                  autoComplete="off"
                  value={recoveryCode}
                  onChange={(e) => setRecovery(e.target.value)}
                />
              )}
            </details>
          )}
        {mode === "register" && (
          <label className="account-check">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(event) => setAgreed(event.target.checked)}
            />
            <span>
              我已阅读并同意
              <a href="/legal/terms.html" target="_blank" rel="noreferrer">
                《用户协议》
              </a>
              和
              <a href="/legal/privacy.html" target="_blank" rel="noreferrer">
                《隐私政策》
              </a>
            </span>
          </label>
        )}
        <button
          className="account-primary"
          type="submit"
          disabled={mode === "register" && !agreed}
        >
          {action.busy
            ? "正在处理…"
            : mode === "login"
              ? "登录"
              : mode === "register"
                ? "创建账号"
                : mode === "otp"
                  ? "验证并登录"
                  : mode === "activate"
                    ? prepared
                      ? "激活账号"
                      : "验证激活邀请"
                    : "重设密码并登录"}
        </button>
      </Form>
      {mode === "register" && (
        <p className="account-hint">
          注册后，账号信息和上传的学习进度保存在本站服务器。获授权的管理员可为提供服务和管理查看已上传的学习记录。本机录音仍保留在当前设备，不会自动上传。
        </p>
      )}
      {mode === "recover" && (
        <p className="account-hint">
          找回码也丢了？{config.supportText || "请联系站点管理员协助重置。"}
        </p>
      )}
      <nav className="account-auth-links" aria-label="其他方式">
        {mode === "login" ? (
          <>
            <button type="button" onClick={() => go("recover")}>
              忘记密码
            </button>
            <button type="button" onClick={() => go("activate")}>
              我有激活邀请
            </button>
            {config.emailOtpEnabled && (
              <>
                <button type="button" onClick={() => go("otp")}>
                  邮箱验证码登录
                </button>
                <button type="button" onClick={() => go("reset")}>
                  用邮箱重设密码
                </button>
              </>
            )}
          </>
        ) : (
          mode !== "register" && (
            <button type="button" onClick={() => go("login")}>
              返回登录
            </button>
          )
        )}
      </nav>
    </section>
  );
}
