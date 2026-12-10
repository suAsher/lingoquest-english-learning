import { ArrowLeft, Check, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { getCoachExpression, getCoachTask } from "./content";
import type { CoachAction, CoachState } from "./types";
import { useConversationSessionUi } from "../conversation/useConversationSessionUi";
import {
  playConversationAudio,
  stopConversationAudio,
} from "../conversation/audio";
import ExpressionResponse from "./ExpressionResponse";
import ExpressionFeedback from "./ExpressionFeedback";
import "../practice/practice.css";
import "./coach.css";
export interface ExpressionSessionProps {
  state?: CoachState;
  onAction: (action: CoachAction) => Promise<boolean>;
  onClose: () => void;
  notify: (message: string) => void;
  suspended?: boolean;
  /** Called after the finish button closed the session: go to Today. */
  onHome?: () => void;
}
export default function ExpressionSession({
  state,
  onAction,
  onClose,
  notify,
  suspended = false,
  onHome,
}: ExpressionSessionProps) {
  const session = state?.active,
    task = session ? getCoachTask(session.taskId) : undefined,
    expression = session ? getCoachExpression(session.expressionId) : undefined;
  const ui = useConversationSessionUi({
    onAction: async () => true,
    onExit: onClose,
    notify,
    suspended,
  });
  const [draft, setDraft] = useState(session?.draft ?? "");
  useEffect(() => {
    setDraft(session?.draft ?? "");
    stopConversationAudio();
  }, [session?.id, session?.modality, session?.feedback]);
  const disabled = ui.pending || ui.error || ui.paused || suspended;
  const send = (action: CoachAction) => ui.run(() => onAction(action));
  return (
    <section
      className="practice-overlay expression-session"
      role="dialog"
      aria-modal="true"
      aria-label="表达复习"
      tabIndex={-1}
      ref={ui.dialog}
      inert={suspended || undefined}
    >
      <div className="practice-shell">
        <header className="practice-session-header">
          <button
            className="practice-back"
            aria-label="保存并退出表达练习"
            disabled={ui.pending || suspended}
            onClick={() => void ui.exit()}
          >
            <ArrowLeft size={22} />
          </button>
          <div>
            <span>换个情境，把意思说清楚</span>
            <strong>{expression?.title ?? "表达练习"}</strong>
          </div>
        </header>
        <p className="practice-save-status" aria-live="polite">
          {ui.pending ? "正在保存…" : ui.error ? "尚未保存" : "已保存到本机"}
        </p>
        {ui.error && (
          <div className="practice-save-error" role="alert">
            <p>这一步还没保存，回应仍留在这里。请重试后再退出。</p>
            <button
              className="practice-soft-button"
              disabled={ui.pending}
              onClick={() => void ui.retry()}
            >
              重试保存这一步
            </button>
          </div>
        )}
        {ui.paused && !suspended && (
          <div className="practice-pause" role="status">
            <span>声音已暂停，准备好后继续。</span>
            <button className="practice-soft-button" onClick={ui.resume}>
              继续当前表达
            </button>
          </div>
        )}
        {!session || !task || !expression ? (
          <div className="practice-empty">
            <h2>选一个今天想练的表达</h2>
            <button className="primary-button" onClick={() => void ui.exit()}>
              回到今天
            </button>
          </div>
        ) : session.complete ? (
          <div className="practice-complete">
            <span className="practice-complete-icon">
              <Check size={30} />
            </span>
            <h2>这次表达已经留下。</h2>
            <p>
              {expression.title} ·{" "}
              {session.feedback?.hints ? "使用过提示或对照帮助" : "未查看提示"}
            </p>
            <p className="practice-note">
              下次换一个情境再试。文字核对和口述自查分别记录，不换算口语等级。
            </p>
            <button
              className="primary-button practice-wide"
              disabled={ui.pending || suspended}
              onClick={() => void ui.exit().then((closed) => closed && onHome?.())}
            >
              完成，回到今天
            </button>
          </div>
        ) : (
          <div className="practice-session-body" aria-busy={ui.pending}>
            <div className="practice-intent">
              <span>这一次，你要表达的是</span>
              <h2>{task.prompt}</h2>
            </div>
            <div className="practice-partner">
              <span>对方说</span>
              <p lang="en">{task.partner}</p>
              <button
                className="practice-text-button"
                disabled={disabled}
                onClick={() => playConversationAudio(task.partner, notify)}
              >
                <Volume2 size={17} />
                听对方说
              </button>
            </div>
            {session.feedback ? (
              <ExpressionFeedback
                session={session}
                task={task}
                disabled={disabled}
                send={send}
                notify={notify}
              />
            ) : (
              <ExpressionResponse
                key={session.id}
                session={session}
                task={task}
                draft={draft}
                disabled={disabled}
                suspended={ui.paused || suspended || ui.error}
                send={send}
                notify={notify}
                onDraft={(value) => {
                  setDraft(value);
                  void send({ type: "draft", sessionId: session.id, value });
                }}
              />
            )}
          </div>
        )}
      </div>
    </section>
  );
}
