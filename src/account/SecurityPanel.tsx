import { useCallback, useEffect, useState } from "react";
import type { ApiCall } from "./api";
import type { AccountConfig, DeviceSession, PublicUser } from "./types";
import {
  Feedback,
  Field,
  Form,
  PasswordField,
  RecoveryCodes,
  ResetCodeCard,
  date,
  useAction,
} from "./ui";
interface Props {
  api: ApiCall;
  user: PublicUser;
  config: AccountConfig;
  onRefresh: () => void;
  onLogoutAll: () => void;
}
const post = (api: ApiCall, path: string, body: unknown) =>
  api(path, { method: "POST", body });

/** Everything a learner manages about their own account, one concern per card. */
export function SecurityPanel({
  api,
  user,
  config,
  onRefresh,
  onLogoutAll,
}: Props) {
  const [codes, setCodes] = useState<string[]>([]),
    [resetCode, setResetCode] = useState("");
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
  if (resetCode)
    return (
      <ResetCodeCard
        code={resetCode}
        doneLabel="完成"
        onDone={() => {
          setResetCode("");
          onRefresh();
        }}
      />
    );
  return (
    <section>
      <h2>账号与安全</h2>
      <ProfileCard api={api} user={user} onRefresh={onRefresh} />
      <UsernameCard api={api} user={user} onRefresh={onRefresh} />
      <PasswordCard api={api} user={user} onRefresh={onRefresh} />
      <ResetCodeSection api={api} user={user} onIssued={setResetCode} />
      <DevicesCard api={api} onLogoutAll={onLogoutAll} />
      {user.email && (
        <EmailCard
          api={api}
          user={user}
          config={config}
          onRefresh={onRefresh}
        />
      )}
      {(user.role !== "user" || user.mfaEnabled) && (
        <MfaCard api={api} user={user} onCodes={setCodes} />
      )}
    </section>
  );
}

function ProfileCard({
  api,
  user,
  onRefresh,
}: Pick<Props, "api" | "user" | "onRefresh">) {
  const [name, setName] = useState(user.name);
  const action = useAction();
  return (
    <div className="account-card">
      <h3>昵称</h3>
      <Feedback {...action} />
      <Form
        busy={action.busy}
        onSubmit={() =>
          void action.run(async () => {
            await post(api, "/api/me/profile", { name: name.trim() });
            onRefresh();
            action.setNotice("昵称已更新");
          })
        }
      >
        <Field
          label="显示的名字"
          required
          maxLength={60}
          autoComplete="nickname"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" disabled={name.trim() === user.name}>
          保存昵称
        </button>
      </Form>
    </div>
  );
}

function UsernameCard({
  api,
  user,
  onRefresh,
}: Pick<Props, "api" | "user" | "onRefresh">) {
  const [username, setUsername] = useState(""),
    [password, setPassword] = useState("");
  const action = useAction();
  const form = (
    <Form
      busy={action.busy}
      onSubmit={() =>
        void action.run(async () => {
          await post(api, "/api/me/username", {
            username: username.trim(),
            password,
          });
          setUsername("");
          setPassword("");
          onRefresh();
          action.setNotice("账号名已保存，下次可以用它登录");
        })
      }
    >
      <Field
        label={user.username ? "新账号名" : "账号名"}
        required
        maxLength={20}
        pattern="[A-Za-z][A-Za-z0-9_]{2,19}"
        title="3–20 位字母、数字或下划线，以字母开头"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoComplete="off"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
      />
      <PasswordField
        label="当前密码（确认是你本人）"
        required
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <button type="submit">
        {user.username ? "修改账号名" : "设置账号名"}
      </button>
    </Form>
  );
  return (
    <div className="account-card">
      <h3>登录账号</h3>
      <Feedback {...action} />
      {user.username ? (
        <>
          <p>
            账号名：<strong>{user.username}</strong>
            {user.email && `（也可以用邮箱 ${user.email} 登录）`}
          </p>
          <details>
            <summary>修改账号名</summary>
            {form}
          </details>
        </>
      ) : (
        <>
          <p>
            你目前用邮箱 {user.email}{" "}
            登录。设置一个账号名后，登录时输入它就行，邮箱仍然可用。
          </p>
          <p className="account-hint">
            3–20 位字母、数字或下划线，以字母开头。
          </p>
          {form}
        </>
      )}
    </div>
  );
}

function PasswordCard({
  api,
  user,
  onRefresh,
}: Pick<Props, "api" | "user" | "onRefresh">) {
  const [currentPassword, setCurrent] = useState(""),
    [newPassword, setNew] = useState(""),
    [totp, setTotp] = useState("");
  const action = useAction();
  return (
    <div className="account-card">
      <h3>修改密码</h3>
      <Feedback {...action} />
      <Form
        busy={action.busy}
        onSubmit={() =>
          void action.run(async () => {
            await post(api, "/api/auth/password/change", {
              currentPassword,
              newPassword,
              ...(totp ? { totp } : {}),
            });
            setCurrent("");
            setNew("");
            setTotp("");
            onRefresh();
            action.setNotice("密码已更新，所有设备需要用新密码重新登录");
          })
        }
      >
        <PasswordField
          label="当前密码"
          required
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrent(e.target.value)}
        />
        <PasswordField
          label="新密码"
          required
          minLength={8}
          maxLength={128}
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNew(e.target.value)}
        />
        <p className="account-hint">
          至少 8 位，至少 4
          种不同字符，不能是纯数字或常见密码。修改后所有设备都会退出登录。
        </p>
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
  );
}

function ResetCodeSection({
  api,
  user,
  onIssued,
}: Pick<Props, "api" | "user"> & { onIssued: (code: string) => void }) {
  const [password, setPassword] = useState("");
  const action = useAction();
  return (
    <div className="account-card">
      <h3>找回码</h3>
      <p>
        {user.resetCodeSet
          ? "已设置。忘记密码时，用账号名和找回码就能自己重设密码。"
          : "还没有找回码。现在生成一个并保存好，忘记密码时就不用找管理员了。"}
      </p>
      <Feedback {...action} />
      <Form
        busy={action.busy}
        onSubmit={() =>
          void action.run(async () => {
            const result = await post(api, "/api/me/reset-code", { password });
            setPassword("");
            onIssued(result.resetCode);
          })
        }
      >
        <PasswordField
          label="当前密码（生成找回码前确认）"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {user.resetCodeSet && (
          <p className="account-hint">重新生成后，旧的找回码立即作废。</p>
        )}
        <button type="submit" className="account-secondary">
          {user.resetCodeSet ? "重新生成找回码" : "生成找回码"}
        </button>
      </Form>
    </div>
  );
}

function DevicesCard({ api, onLogoutAll }: Pick<Props, "api" | "onLogoutAll">) {
  const [items, setItems] = useState<DeviceSession[] | null>(null);
  const action = useAction();
  const { run } = action;
  const load = useCallback(
    () =>
      run(async () => {
        setItems((await api("/api/me/sessions"))?.items ?? []);
      }),
    // `run` is recreated each render; the list only depends on the API identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [api],
  );
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <div className="account-card">
      <h3>我的设备</h3>
      <p className="account-hint">
        这里是登录着这个账号的设备。不认识的设备可以让它退出，然后尽快修改密码。
      </p>
      <Feedback {...action} />
      {items === null ? (
        !action.error && <p role="status">正在读取设备…</p>
      ) : (
        <ul className="account-devices">
          {items.map((item) => (
            <li key={item.id}>
              <div>
                <strong>{item.device}</strong>
                {item.current && <span className="account-tag">当前设备</span>}
                <small>最近使用：{date(item.lastSeenAt)}</small>
              </div>
              {!item.current && (
                <button
                  type="button"
                  className="account-secondary"
                  aria-label={`让 ${item.device} 退出登录`}
                  disabled={action.busy}
                  onClick={() =>
                    void action.run(async () => {
                      await api(`/api/me/sessions/${item.id}`, {
                        method: "DELETE",
                      });
                      setItems((await api("/api/me/sessions"))?.items ?? []);
                      action.setNotice("这台设备已退出登录");
                    })
                  }
                >
                  退出
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <button className="account-danger" onClick={onLogoutAll}>
        退出全部设备
      </button>
    </div>
  );
}

function EmailCard({
  api,
  user,
  config,
  onRefresh,
}: Pick<Props, "api" | "user" | "config" | "onRefresh">) {
  const [emailCode, setEmailCode] = useState("");
  const action = useAction();
  return (
    <div className="account-card">
      <h3>邮箱</h3>
      <p>
        {user.email} · {user.emailVerified ? "已验证" : "未验证"}
      </p>
      <Feedback {...action} />
      {!user.emailVerified &&
        (config.emailOtpEnabled ? (
          <Form
            busy={action.busy}
            onSubmit={() =>
              void action.run(async () => {
                await post(api, "/api/auth/email/verify", { code: emailCode });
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
                  await post(api, "/api/auth/email/code", {
                    email: user.email,
                    purpose: "verify",
                  });
                  action.setNotice("已受理；若邮箱对应可用账号，将收到验证码");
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
            本站没有接入发信服务，邮箱不需要验证，也不影响学习和登录。
          </p>
        ))}
    </div>
  );
}

function MfaCard({
  api,
  user,
  onCodes,
}: Pick<Props, "api" | "user"> & { onCodes: (codes: string[]) => void }) {
  const [mfaPassword, setMfaPassword] = useState(""),
    [secret, setSecret] = useState(""),
    [mfaCode, setMfaCode] = useState("");
  const action = useAction();
  return (
    <details className="account-card" open={user.mfaEnabled}>
      <summary>
        {user.mfaEnabled ? "双重验证（已启用）" : "管理账号可选：双重验证"}
      </summary>
      <p>
        {user.mfaEnabled
          ? "已开启验证器保护"
          : "管理账号能看到其他人的资料，建议启用认证器，为账号增加一层保护。"}
      </p>
      <p className="account-hint">
        动态验证码由手机验证器生成，是 6 位数字，每 30
        秒更新，不是邮件或短信验证码。
      </p>
      <Feedback {...action} />
      {!user.mfaEnabled &&
        (secret ? (
          <Form
            busy={action.busy}
            onSubmit={() =>
              void action.run(async () => {
                const result = await post(api, "/api/auth/mfa/enable", {
                  code: mfaCode,
                });
                setSecret("");
                setMfaCode("");
                onCodes(result.recoveryCodes);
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
                const result = await post(api, "/api/auth/mfa/prepare", {
                  password: mfaPassword,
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
