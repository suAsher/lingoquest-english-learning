import { useState } from "react";
import type { ApiCall } from "./api";
import type { AccountConfig, PublicUser } from "./types";
import { Feedback, Field, Form, RecoveryCodes, useAction } from "./ui";
interface Props {
  api: ApiCall;
  user: PublicUser;
  config: AccountConfig;
  onRefresh: () => void;
  onLogoutAll: () => void;
}
export function SecurityPanel({
  api,
  user,
  config,
  onRefresh,
  onLogoutAll,
}: Props) {
  const [currentPassword, setCurrent] = useState(""),
    [newPassword, setNew] = useState(""),
    [totp, setTotp] = useState("");
  const [mfaPassword, setMfaPassword] = useState(""),
    [secret, setSecret] = useState(""),
    [mfaCode, setMfaCode] = useState(""),
    [codes, setCodes] = useState<string[]>([]),
    [emailCode, setEmailCode] = useState("");
  const action = useAction();
  if (codes.length)
    return (
      <RecoveryCodes
        codes={codes}
        onDone={() => {
          setCodes([]);
          onRefresh();
        }}
      />
    );
  return (
    <section>
      <h2>账号安全</h2>
      <Feedback {...action} />
      <div className="account-card">
        <h3>邮箱验证</h3>
        <p>
          {user.email} · {user.emailVerified ? "已验证" : "未验证"}
        </p>
        {!user.emailVerified &&
          (config.emailOtpEnabled ? (
            <Form
              busy={action.busy}
              onSubmit={() =>
                void action.run(async () => {
                  await api("/api/auth/email/verify", {
                    method: "POST",
                    body: { code: emailCode },
                  });
                  setEmailCode("");
                  onRefresh();
                })
              }
            >
              <button
                type="button"
                className="account-secondary"
                onClick={() =>
                  void action.run(async () => {
                    await api("/api/auth/email/code", {
                      method: "POST",
                      body: { email: user.email, purpose: "verify" },
                    });
                    action.setNotice(
                      "已受理；若邮箱对应可用账号，将收到验证码",
                    );
                  })
                }
              >
                发送验证邮件
              </button>
              <Field
                label="邮件验证码"
                required
                autoComplete="one-time-code"
                value={emailCode}
                onChange={(e) => setEmailCode(e.target.value)}
              />
              <button type="submit">验证邮箱</button>
            </Form>
          ) : (
            <p className="account-hint">
              邮件服务尚未配置。邮箱未验证不会影响当前学习进度。
            </p>
          ))}
      </div>
      <div className="account-card">
        <h3>修改密码</h3>
        <Form
          busy={action.busy}
          onSubmit={() =>
            void action.run(async () => {
              await api("/api/auth/password/change", {
                method: "POST",
                body: {
                  currentPassword,
                  newPassword,
                  ...(totp ? { totp } : {}),
                },
              });
              setCurrent("");
              setNew("");
              setTotp("");
              onRefresh();
              action.setNotice("密码已更新，其他旧会话已失效");
            })
          }
        >
          <Field
            label="当前密码"
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrent(e.target.value)}
          />
          <Field
            label="新密码"
            type="password"
            required
            minLength={10}
            maxLength={128}
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNew(e.target.value)}
          />
          <p className="account-hint">密码至少 10 个字符，可使用中文长口令。</p>
          {user.mfaEnabled && (
            <Field
              label="动态验证码"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              value={totp}
              onChange={(e) => setTotp(e.target.value)}
            />
          )}
          <button type="submit">更新密码</button>
        </Form>
      </div>
      <details className="account-card" open={user.mfaEnabled}>
        <summary>
          {user.mfaEnabled ? "双重验证（已启用）" : "可选：双重验证"}
        </summary>
        <p>
          {user.mfaEnabled
            ? "已开启验证器保护"
            : "当前使用邮箱和密码登录。你可以按需启用认证器，为账号增加一层保护。"}
        </p>
        <p className="account-hint">
          动态验证码由手机验证器生成，是 6 位数字，每 30
          秒更新，不是邮件或短信验证码。
        </p>
        {!user.mfaEnabled &&
          (secret ? (
            <Form
              busy={action.busy}
              onSubmit={() =>
                void action.run(async () => {
                  const result = await api("/api/auth/mfa/enable", {
                    method: "POST",
                    body: { code: mfaCode },
                  });
                  setSecret("");
                  setMfaCode("");
                  setCodes(result.recoveryCodes);
                })
              }
            >
              <p>
                可使用 Google Authenticator：添加账号 → 手动输入以下密钥 →
                选择“基于时间”，再将生成的验证码填在下方。
              </p>
              <code className="account-secret">{secret}</code>
              <Field
                label="验证器动态码"
                required
                pattern="[0-9]{6}"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
              />
              <button type="submit">启用双重验证</button>
            </Form>
          ) : (
            <Form
              busy={action.busy}
              onSubmit={() =>
                void action.run(async () => {
                  const result = await api("/api/auth/mfa/prepare", {
                    method: "POST",
                    body: { password: mfaPassword },
                  });
                  setMfaPassword("");
                  setSecret(result.secret);
                })
              }
            >
              <Field
                label="确认账号密码"
                type="password"
                required
                autoComplete="current-password"
                value={mfaPassword}
                onChange={(e) => setMfaPassword(e.target.value)}
              />
              <button type="submit">设置双重验证</button>
            </Form>
          ))}
      </details>
      <div className="account-card">
        <h3>会话管理</h3>
        <p>退出全部设备会同时结束当前会话。</p>
        <button className="account-danger" onClick={onLogoutAll}>
          退出全部设备
        </button>
      </div>
    </section>
  );
}
export function ReauthPanel({
  api,
  mfaEnabled,
  onDone,
  onCancel,
}: {
  api: ApiCall;
  mfaEnabled: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [password, setPassword] = useState(""),
    [totp, setTotp] = useState(""),
    [recoveryCode, setRecovery] = useState("");
  const action = useAction();
  return (
    <section className="account-card">
      <h2>验证管理员身份</h2>
      <p>敏感管理操作需要最近 10 分钟内重新验证。</p>
      <Feedback {...action} />
      <Form
        busy={action.busy}
        onSubmit={() =>
          void action.run(async () => {
            await api("/api/auth/reauth", {
              method: "POST",
              body: {
                password,
                ...(mfaEnabled && totp ? { totp } : {}),
                ...(mfaEnabled && recoveryCode ? { recoveryCode } : {}),
              },
            });
            onDone();
          })
        }
      >
        <Field
          label="账号密码"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {mfaEnabled && (
          <>
            <Field
              label="动态验证码"
              required={!recoveryCode}
              inputMode="numeric"
              autoComplete="one-time-code"
              value={totp}
              onChange={(e) => setTotp(e.target.value)}
            />
            <details>
              <summary>使用一次性恢复码</summary>
              <Field
                label="恢复码"
                value={recoveryCode}
                onChange={(e) => setRecovery(e.target.value)}
              />
            </details>
          </>
        )}
        <button type="submit">验证身份</button>
        <button className="account-secondary" type="button" onClick={onCancel}>
          取消
        </button>
      </Form>
    </section>
  );
}
