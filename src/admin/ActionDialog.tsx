import { useEffect, useRef, useState } from "react";
import type { Action, AdminApi } from "./types";
import { dateText, errorText } from "./helpers";

export default function ActionDialog({
  action,
  api,
  onClose,
  onDone,
  onReauthenticate,
}: {
  action: Action;
  api: AdminApi;
  onClose: () => void;
  onDone: () => void;
  onReauthenticate: () => Promise<boolean>;
}) {
  const fields = [
    ...(action.fields ?? []),
    ...(action.reason === false
      ? []
      : [
          {
            key: "reason",
            label: "操作原因",
            type: "textarea" as const,
            value: action.reasonValue,
          },
        ]),
  ];
  const [values, setValues] = useState<Record<string, string | boolean>>(
    Object.fromEntries(
      fields.map((field) => [
        field.key,
        field.value ?? (field.type === "checkbox" ? false : ""),
      ]),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reauth, setReauth] = useState(false);
  const [notice, setNotice] = useState("");
  const [activation, setActivation] = useState<{
    activationToken: string;
    expiresAt: string;
  } | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current
      ?.querySelector<HTMLElement>("input,textarea,select,button")
      ?.focus();
    return () => previous?.focus();
  }, []);
  async function submit() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const trimmed = Object.fromEntries(
        Object.entries(values).map(([key, value]) => [
          key,
          typeof value === "string" ? value.trim() : value,
        ]),
      );
      for (const field of fields)
        if (
          field.type !== "checkbox" &&
          field.required !== false &&
          !trimmed[field.key]
        )
          throw new Error(`请填写${field.label}。`);
      const body = {
        ...action.body,
        ...(action.transform ? action.transform(trimmed) : trimmed),
      };
      const result = await api(action.path, { method: action.method, body });
      onDone();
      if (action.activation && result.activationToken) setActivation(result);
      else onClose();
    } catch (err) {
      setError(errorText(err));
      if ((err as { code?: string })?.code === "REAUTH_REQUIRED")
        setReauth(true);
    } finally {
      setBusy(false);
    }
  }
  async function verify() {
    setBusy(true);
    setError("");
    try {
      if (await onReauthenticate()) {
        setReauth(false);
        setNotice("身份已验证，请再次确认操作。");
      } else setError("身份验证未完成。你可以重试或取消本次操作。");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      className="admin-overlay"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !busy) onClose();
        if (event.key === "Tab") {
          const controls = Array.from(
            dialogRef.current?.querySelectorAll<HTMLElement>(
              "button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled)",
            ) ?? [],
          );
          const first = controls[0],
            last = controls.at(-1);
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          }
          if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }
      }}
    >
      <div
        ref={dialogRef}
        className="admin-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-action-title"
      >
        <h2 id="admin-action-title">{action.title}</h2>
        <p>{action.description}</p>
        {activation ? (
          <>
            <p className="admin-message">
              激活令牌仅在这里展示一次。请通过可信渠道交给本人，关闭后不再保留。
            </p>
            <label>
              一次性激活令牌
              <input readOnly value={activation.activationToken} />
            </label>
            <p>有效期至 {dateText(activation.expiresAt)}</p>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    activation.activationToken,
                  );
                  setNotice("令牌已复制");
                } catch {
                  setError("无法自动复制，请手动选择令牌复制。");
                }
              }}
            >
              复制令牌
            </button>
            <button onClick={onClose}>关闭</button>
          </>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            {fields.map((field) => (
              <label key={field.key}>
                {field.label}
                {field.type === "select" ? (
                  <select
                    value={String(values[field.key])}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        [field.key]: event.target.value,
                      }))
                    }
                  >
                    {field.options?.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                ) : field.type === "textarea" ? (
                  <textarea
                    required={field.required !== false}
                    maxLength={300}
                    value={String(values[field.key])}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        [field.key]: event.target.value,
                      }))
                    }
                  />
                ) : field.type === "checkbox" ? (
                  <input
                    type="checkbox"
                    checked={Boolean(values[field.key])}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        [field.key]: event.target.checked,
                      }))
                    }
                  />
                ) : (
                  <input
                    type={field.type ?? "text"}
                    required={field.required !== false}
                    maxLength={
                      field.type === "email"
                        ? 254
                        : field.key === "name"
                          ? 80
                          : field.key.endsWith("Reference")
                            ? 150
                            : 200
                    }
                    min={field.min}
                    max={field.max}
                    value={String(values[field.key])}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        [field.key]: event.target.value,
                      }))
                    }
                  />
                )}
              </label>
            ))}
            <div className="admin-actions">
              <button type="button" disabled={busy} onClick={onClose}>
                取消
              </button>
              {reauth ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void verify()}
                >
                  重新验证身份
                </button>
              ) : (
                <button
                  disabled={busy}
                  className={action.danger ? "admin-danger" : "admin-primary"}
                  type="submit"
                >
                  {busy ? "正在处理…" : `确认${action.title}`}
                </button>
              )}
            </div>
          </form>
        )}
        {error && (
          <p role="alert" className="admin-error">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
      </div>
    </div>
  );
}
