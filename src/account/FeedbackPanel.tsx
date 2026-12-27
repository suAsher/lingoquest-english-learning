import { useEffect, useRef, useState } from "react";
import { version } from "../../package.json";
import {
  FEEDBACK_KINDS,
  FEEDBACK_MAX,
  FEEDBACK_NOTICE,
  FEEDBACK_NO_WORDS,
  feedbackKind,
  feedbackStatus,
  type FeedbackItem,
  type FeedbackKind,
} from "../study/feedback";
import { AccountDialog } from "./AccountDialog";
import type { ApiCall } from "./api";
import { date, Feedback, Form, useAction } from "./ui";

/** Sends one item. The same words keep the same number, so a retry is never filed twice. */
function useSend(api: ApiCall) {
  const last = useRef({ key: "", id: "" });
  return (kind: FeedbackKind, text: string, where = "") => {
    const key = JSON.stringify([kind, text, where]);
    if (last.current.key !== key)
      last.current = { key, id: crypto.randomUUID() };
    return api("/api/me/feedback", {
      method: "POST",
      body: { requestId: last.current.id, kind, text, where, version },
    }).then(() => {
      last.current = { key: "", id: "" };
    });
  };
}

export function FeedbackPanel({
  api,
  onSeen,
}: {
  api: ApiCall;
  onSeen?: () => void;
}) {
  const [kind, setKind] = useState<FeedbackKind>("bug");
  const [text, setText] = useState("");
  const [items, setItems] = useState<FeedbackItem[] | null>(null);
  const [asking, setAsking] = useState("");
  const action = useAction();
  const send = useSend(api);
  const load = async () => {
    const data = await api("/api/me/feedback");
    setItems(data.items);
    if (data.unread) {
      // The marks stay on screen this time; only the reminder is cleared.
      await api("/api/me/feedback/seen", { method: "POST", body: {} });
      onSeen?.();
    }
  };
  useEffect(() => {
    void action.run(load);
  }, [api]);
  const chosen = FEEDBACK_KINDS.find((item) => item.id === kind)!;
  return (
    <section className="account-feedback">
      <h2>问题和建议</h2>
      <Feedback {...action} />
      <Form
        busy={action.busy}
        onSubmit={() =>
          void action.run(async () => {
            await send(kind, text.trim());
            setText("");
            await load();
            action.setNotice("已提交。处理后会在下面显示结果。");
          })
        }
      >
        <div className="account-term" role="group" aria-label="反馈类型">
          {FEEDBACK_KINDS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={kind === item.id}
              onClick={() => setKind(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <label className="account-field">
          <span>说说情况</span>
          <textarea
            required
            rows={5}
            maxLength={FEEDBACK_MAX}
            placeholder={chosen.hint}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <p className="account-hint">{FEEDBACK_NOTICE}</p>
        <button type="submit" disabled={!text.trim()}>
          提交
        </button>
      </Form>
      <h3>我的反馈</h3>
      {items && !items.length && <p className="account-empty">还没有提交过</p>}
      {items?.map((item) => (
        <article className="account-card" key={item.id}>
          <div className="account-section-title">
            <h4>
              {feedbackKind(item.kind)}
              {item.where && ` · ${item.where}`}
            </h4>
            <span className="account-tag">
              {feedbackStatus(item.status)}
              {item.unread && " · 新"}
            </span>
          </div>
          <p className="account-pre">{item.text}</p>
          {item.reply && (
            <p className="account-notice account-pre">回复：{item.reply}</p>
          )}
          <p className="account-hint">{date(item.createdAt)}</p>
          <button
            type="button"
            className="account-secondary"
            disabled={action.busy}
            onClick={() => {
              if (asking !== item.id) return setAsking(item.id);
              void action.run(async () => {
                await api(`/api/me/feedback/${encodeURIComponent(item.id)}`, {
                  method: "DELETE",
                  body: {},
                });
                setAsking("");
                await load();
              });
            }}
          >
            {asking === item.id ? "确认删除这条反馈" : "删除"}
          </button>
        </article>
      ))}
    </section>
  );
}

/** Opened from a question. It stays on top of the exercise, so nothing there is lost. */
export function ReportDialog({
  api,
  where,
  signedIn,
  onSignIn,
  onClose,
}: {
  api: ApiCall;
  where: string;
  signedIn: boolean;
  onSignIn: () => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const action = useAction();
  const send = useSend(api);
  return (
    <AccountDialog label="这题有问题" onClose={onClose}>
      <div className="account-card">
        <h2>{sent ? "已提交，谢谢" : "这题有问题"}</h2>
        <p className="account-muted">{where}</p>
        {sent ? (
          <>
            <p>处理结果会显示在「账号 → 问题和建议」。</p>
            <button onClick={onClose}>继续练习</button>
          </>
        ) : !signedIn ? (
          <>
            <p>登录后就能提交，也能看到处理结果。</p>
            <button onClick={onClose}>继续练习</button>
            <button className="account-secondary" onClick={onSignIn}>
              去登录
            </button>
          </>
        ) : (
          <Form
            busy={action.busy}
            onSubmit={() =>
              void action.run(async () => {
                await send("content", text.trim() || FEEDBACK_NO_WORDS, where);
                setSent(true);
              })
            }
          >
            <label className="account-field">
              <span>哪里不对（可不填）</span>
              <textarea
                rows={3}
                maxLength={FEEDBACK_MAX}
                placeholder="比如答案不对、翻译不通、声音和文字不一致。也可以附上你的回答"
                value={text}
                onChange={(event) => setText(event.target.value)}
              />
            </label>
            <p className="account-hint">{FEEDBACK_NOTICE}</p>
            <Feedback {...action} />
            <button type="submit">提交</button>
            <button
              type="button"
              className="account-secondary"
              onClick={onClose}
            >
              取消
            </button>
          </Form>
        )}
      </div>
    </AccountDialog>
  );
}
