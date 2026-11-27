import { useState, type FormEvent, type ReactNode } from "react";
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
  return { busy, error, notice, setNotice, run };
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
}: {
  children: ReactNode;
  onSubmit: () => void;
  busy?: boolean;
}) {
  return (
    <form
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
