import { ArrowLeft, Check, Play, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { getConversationScenario } from "./content";
import { getConversationStats, getCurrentConversationTurn } from "./engine";
import type { ConversationAction, ConversationState } from "./types";
import { useConversationSessionUi } from "./useConversationSessionUi";
import { playConversationAudio, stopConversationAudio } from "./audio";
import ConversationResponse from "./ConversationResponse";
import ConversationFeedback, {
  conversationSourceLabel,
} from "./ConversationFeedback";
import "../practice/practice.css";
import "./conversation.css";
export interface ConversationSessionProps {
  state?: ConversationState;
  profileId: string;
  onAction: (action: ConversationAction) => Promise<boolean>;
  onClose: () => void;
  notify: (message: string) => void;
  suspended?: boolean;
  /** Called after the finish button closed the session: go to Today. */
  onHome?: () => void;
}
export default function ConversationSession({
  state,
  profileId,
  onAction,
  onClose,
  notify,
  suspended = false,
  onHome,
}: ConversationSessionProps) {
  const session = state?.active;
  const scenario = session
    ? getConversationScenario(session.scenarioId)
    : undefined;
  const turn = session ? getCurrentConversationTurn(session) : null;
  const ui = useConversationSessionUi({
    onAction,
    onExit: onClose,
    notify,
    suspended,
  });
  const [draft, setDraft] = useState(session?.draft ?? "");
  useEffect(() => {
    setDraft(session?.draft ?? "");
    stopConversationAudio();
  }, [session?.id, session?.nodeId, session?.feedback, session?.modality]);
  const disabled = ui.pending || ui.error || ui.paused || suspended;
  const stats = session ? getConversationStats(session) : null;
  return (
    <section
      className="practice-overlay conversation-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="连续生活对话"
      tabIndex={-1}
      ref={ui.dialog}
      inert={suspended || undefined}
    >
      <div className="practice-shell">
        <header className="practice-session-header">
          <button
            className="practice-back"
            aria-label="保存并退出对话"
            disabled={ui.pending || suspended}
            onClick={() => void ui.exit()}
          >
            <ArrowLeft size={22} />
          </button>
          <div>
            <span>
              {session?.kind === "baseline"
                ? "第一次尝试 · 先试着自己说"
                : session?.kind === "followup"
                  ? "第7天回访 · 换个条件再聊"
                  : "今天的连续对话"}
            </span>
            <strong>{scenario?.title ?? "连续生活对话"}</strong>
          </div>
          <span className="practice-step-count">
            {session ? `已聊 ${session.turns.length} 轮` : ""}
          </span>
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
              <Play size={16} />
              继续当前对话
            </button>
          </div>
        )}
        {!session || !scenario ? (
          <div className="practice-empty">
            <h2>选一件今天想聊的事</h2>
            <button className="primary-button" onClick={() => void ui.exit()}>
              回到今天
            </button>
          </div>
        ) : session.complete ? (
          <div className="practice-complete">
            <span className="practice-complete-icon">
              <Check size={30} />
            </span>
            <h2>这段交流已经完成。</h2>
            <p>{scenario.goal}</p>
            <div className="conversation-complete-stats">
              <span>共聊 {stats!.turns} 轮</span>
              <span>{stats!.withoutHints} 轮未查看提示</span>
              <span>{stats!.speaking} 轮开口</span>
            </div>
            <p className="practice-note">
              口述按你的自查记录；文字和转写只核对本题表达。
            </p>
            {session.kind === "baseline" && (
              <p>
                第一次尝试已留下。第7天回访会换一组条件，从“我的 →
                一周对照计划”继续。
              </p>
            )}
            {session.kind === "followup" && (
              <p>两次尝试都已保存，可在“我的 → 一周对照计划”比较并回听。</p>
            )}
            <button
              className="primary-button practice-wide"
              disabled={ui.pending || suspended}
              onClick={() => void ui.exit().then((closed) => closed && onHome?.())}
            >
              完成，回到今天
            </button>
          </div>
        ) : (
          turn && (
            <div className="practice-session-body" aria-busy={ui.pending}>
              <div className="practice-intent">
                <span>这一轮，接住对方的话</span>
                <h2>{turn.intent}</h2>
              </div>
              <div className="practice-partner">
                <span>对方说</span>
                <p lang="en">{turn.partner}</p>
                <button
                  className="practice-text-button"
                  disabled={disabled}
                  onClick={() => playConversationAudio(turn.partner, notify)}
                >
                  <Volume2 size={18} />
                  听对方说
                </button>
              </div>
              {session.feedback ? (
                <ConversationFeedback
                  session={session}
                  turn={turn}
                  disabled={disabled}
                  send={ui.send}
                  notify={notify}
                />
              ) : (
                <ConversationResponse
                  key={`${session.id}-${session.nodeId}`}
                  session={session}
                  turn={turn}
                  draft={draft}
                  profileId={profileId}
                  disabled={disabled}
                  suspended={suspended || ui.paused}
                  send={ui.send}
                  run={ui.run}
                  onAction={onAction}
                  notify={notify}
                  onDraft={(value) => {
                    setDraft(value);
                    void ui.send({
                      type: "draft",
                      sessionId: session.id,
                      nodeId: session.nodeId,
                      value,
                    });
                  }}
                />
              )}
            </div>
          )
        )}
        {session && session.turns.length > 0 && (
          <details className="conversation-transcript">
            <summary>回看这段对话</summary>
            {session.turns.map((response, index) => (
              <div
                className="conversation-trace-turn"
                key={`${index}-${response.nodeId}`}
              >
                <span>第 {index + 1} 轮</span>
                <p lang="en">{response.partner}</p>
                {response.response ? (
                  <p lang="en">{response.response}</p>
                ) : (
                  <p>你已开口，并确认了自己的意思。</p>
                )}
                <small>
                  {conversationSourceLabel[response.source]} ·{" "}
                  {response.hints ? "使用过提示" : "未查看提示"}
                </small>
              </div>
            ))}
          </details>
        )}
      </div>
    </section>
  );
}
