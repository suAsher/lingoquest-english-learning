import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
export function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "操作未完成，请重试");
    } finally {
      setBusy(false);
    }
  }
  const clear = () => {
    setError("");
    setNotice("");
  };
  return { busy, error, notice, setNotice, run, clear };
}
export function Feedback({
  error,
  notice,
}: {
  error: string;
  notice?: string;
}) {
  return (
    <>
      {error && (
        <p className="account-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="account-notice" role="status">
          {notice}
        </p>
      )}
    </>
  );
}
export function Field({
  label,
  ...props
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="account-field">
      <span>{label}</span>
      <input {...props} />
    </label>
  );
}
export function Form({
  children,
  onSubmit,
  busy = false,
  noValidate = false,
}: {
  children: ReactNode;
  onSubmit: () => void;
  busy?: boolean;
  /** Skip the browser's own bubbles when the form shows its own, clearer messages. */
  noValidate?: boolean;
}) {
  return (
    <form
      noValidate={noValidate}
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <fieldset disabled={busy}>{children}</fieldset>
    </form>
  );
}
export function RecoveryCodes({
  codes,
  onDone,
}: {
  codes: string[];
  onDone: () => void;
}) {
  return (
    <section className="account-card">
      <h2>请保存恢复码</h2>
      <p>
        恢复码仅展示这一次，每个只能使用一次。请保存在安全的位置，用于验证器不可用时登录。
      </p>
      <div className="account-codes">
        {codes.map((code) => (
          <code key={code}>{code}</code>
        ))}
      </div>
      <button onClick={onDone}>已安全保存，继续</button>
    </section>
  );
}
export const money = (cents: number) => `¥${(cents / 100).toFixed(2)}`;
export const date = (value: string | null) =>
  value ? new Date(value).toLocaleString("zh-CN") : "长期有效";

/** A password box with a show/hide switch, so a phone keyboard typo is easy to catch. */
export function PasswordField({
  label,
  ...props
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false);
  const id = useId();
  // Not a wrapping <label>: the eye button must not become part of the field's label.
  return (
    <div className="account-field account-password">
      <label htmlFor={id}>{label}</label>
      <span className="account-password-box">
        <input {...props} id={id} type={shown ? "text" : "password"} />
        <button
          type="button"
          className="account-eye"
          aria-label={shown ? `隐藏${label}` : `显示${label}`}
          aria-pressed={shown}
          onClick={() => setShown((value) => !value)}
        >
          {shown ? (
            <EyeOff size={18} aria-hidden="true" />
          ) : (
            <Eye size={18} aria-hidden="true" />
          )}
        </button>
      </span>
    </div>
  );
}
/**
 * The recovery code is the only way back in without an administrator, and it is shown once.
 * The learner must confirm they kept it before moving on.
 */
export function ResetCodeCard({
  code,
  onDone,
  doneLabel = "进入学习",
}: {
  code: string;
  onDone: () => void;
  doneLabel?: string;
}) {
  const [kept, setKept] = useState(false),
    [copied, setCopied] = useState("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied("已复制，请粘贴到备忘录或密码管理器里保存");
    } catch {
      setCopied("无法自动复制，请手动抄写或截图保存");
    }
  };
  const download = () => {
    const text = `LingoQuest 找回码\n\n${code}\n\n忘记密码时，在登录页选“忘记密码”，用账号名 + 找回码重设密码。\n请妥善保存，不要发给别人。\n`;
    const url = URL.createObjectURL(
      new Blob([text], { type: "text/plain;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "LingoQuest-找回码.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setCopied("已下载，请把文件存到安全的地方");
  };
  return (
    <section className="account-card account-reset-code">
      <h2>请保存你的找回码</h2>
      <p>
        忘记密码时，用<strong>账号名 + 找回码</strong>
        就能自己重设密码。它只显示这一次；本站不绑定手机和邮箱，丢失后只能联系管理员协助。
      </p>
      <code className="account-secret" aria-label="找回码">
        {code}
      </code>
      <div className="account-code-actions">
        <button type="button" className="account-secondary" onClick={copy}>
          复制找回码
        </button>
        <button type="button" className="account-secondary" onClick={download}>
          下载为 .txt
        </button>
      </div>
      {copied && (
        <p className="account-notice" role="status">
          {copied}
        </p>
      )}
      <label className="account-check">
        <input
          type="checkbox"
          checked={kept}
          onChange={(event) => setKept(event.target.checked)}
        />
        我已保存找回码（截图、抄写或存入密码管理器）
      </label>
      <button type="button" disabled={!kept} onClick={onDone}>
        {doneLabel}
      </button>
    </section>
  );
}
