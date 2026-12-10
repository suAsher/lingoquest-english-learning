import { stopPracticeAudio } from "./audio";
import { useEffect, useState } from "react";
import { ArrowLeft, Check, Play } from "lucide-react";
import type { PracticeAction, PracticeState } from "./types";
import { getPracticeUnit, practiceUnits } from "./content";
import { usePracticeSessionUi } from "./usePracticeSessionUi";
import PracticeListening from "./PracticeListening";
import PracticeResponse from "./PracticeResponse";
import PracticeFeedback from "./PracticeFeedback";
import "./practice.css";

export interface PracticeSessionProps {
  state?: PracticeState;
  onAction: (action: PracticeAction) => Promise<boolean>;
  onExit: () => void;
  onContinue?: () => void;
  notify: (message: string) => void;
  profileId: string;
  suspended?: boolean;
  /** Called after the finish button closed the session: go to Today. */
  onHome?: () => void;
}
export default function PracticeSession({
  state,
  onAction,
  onExit,
  onContinue,
  notify,
  profileId,
  suspended = false,
  onHome,
}: PracticeSessionProps) {
  const session = state?.active;
  const unit = session ? getPracticeUnit(session.unitId) : undefined;
  const step = session?.steps[session.index];
  const ui = usePracticeSessionUi({ onAction, onExit, notify, suspended });
  const [draft, setDraft] = useState(session?.draft ?? "");
  useEffect(() => {
    setDraft(session?.draft ?? "");
    stopPracticeAudio();
  }, [session?.id, session?.index, session?.feedback, session?.modality]);
  const allCompleted = practiceUnits.every((item) =>
    Boolean(state?.completed[item.id]),
  );
  const disabled = ui.pending || suspended || ui.paused || ui.error;
  const sourceLabels = {
    answer: "本题核对",
    self: "用户自评",
    unverified: "未核实",
  };
  const currentAttempts = (state?.attempts ?? []).filter(
    (attempt) => attempt.sessionId === session?.id,
  );
  return (
    <section
      className="practice-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="生活口语练习"
      tabIndex={-1}
      ref={ui.dialog}
      inert={suspended || undefined}
    >
      <div className="practice-shell">
        <header className="practice-session-header">
          <button
            className="practice-back"
            aria-label="保存并退出练习"
            disabled={ui.pending || suspended}
            onClick={() => void ui.exit()}
          >
            <ArrowLeft size={22} />
          </button>
          <div>
            <span>
              {session?.mode === "quick"
                ? "2 分钟小练习"
                : session?.mode === "review"
                  ? "把学过的，再用一次"
                  : "今天的生活口语"}
            </span>
            <strong>{unit?.title ?? "生活口语练习"}</strong>
          </div>
          <span className="practice-step-count">
            {session
              ? `${Math.min(session.index + 1, session.steps.length)} / ${session.steps.length}`
              : ""}
          </span>
        </header>
        {session && (
          <progress
            className="practice-progress-bar"
            aria-label="本次练习进度"
            max={session.steps.length}
            value={session.complete ? session.steps.length : session.index}
          />
        )}
        {session && (
          <p className="practice-save-status" aria-live="polite">
            {ui.pending ? "正在保存…" : ui.error ? "尚未保存" : "已保存到本机"}
          </p>
        )}
        {ui.error && (
          <div className="practice-save-error" role="alert">
            <p>这一步还没保存。输入仍保留在这里，请重试后再退出。</p>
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
              继续当前练习
            </button>
          </div>
        )}
        {!session || !unit ? (
          <div className="practice-empty">
            <h2>从一件生活小事开始</h2>
            <p>回到今天，选择要练习的沟通目标。</p>
            <button className="primary-button" onClick={() => void ui.exit()}>
              回到今天
            </button>
          </div>
        ) : session.complete ? (
          <div className="practice-complete">
            <span className="practice-complete-icon">
              <Check size={30} />
            </span>
            <h2>这次练习，已经留下记录</h2>
            <p>{unit.goal}</p>
            <ul>
              {currentAttempts.slice(-5).map((attempt) => (
                <li key={attempt.id}>
                  <span>
                    {attempt.modality === "speak"
                      ? "开口"
                      : attempt.modality === "write"
                        ? "文字表达"
                        : attempt.modality === "listen"
                          ? "听音理解"
                          : "阅读辅助"}
                  </span>
                  <strong>
                    {attempt.success === true
                      ? attempt.hints
                        ? "借助提示完成"
                        : "未用提示完成"
                      : "还要再练"}
                  </strong>
                  <small>{sourceLabels[attempt.source]}</small>
                </li>
              ))}
            </ul>
            <p className="practice-note">
              下一次会再练需要巩固的表达。自评和文本核对都不能代替真实口语评估。
            </p>
            <button
              className="primary-button practice-wide"
              onClick={() => void ui.exit().then((closed) => closed && onHome?.())}
            >
              完成，回到今天
            </button>
            {session.mode !== "full" && onContinue && (
              <button
                className="practice-soft-button practice-wide"
                disabled={suspended || ui.pending}
                onClick={onContinue}
              >
                {allCompleted ? "重练已学目标" : "继续今天的新目标"}
              </button>
            )}
          </div>
        ) : (
          step && (
            <div
              key={`${session.id}-${step.id}`}
              className="practice-session-body"
              aria-busy={ui.pending}
            >
              {session.feedback ? (
                <PracticeFeedback
                  session={session}
                  step={step}
                  unit={unit}
                  disabled={disabled}
                  notify={notify}
                  send={ui.send}
                />
              ) : step.kind === "listen" ? (
                <PracticeListening
                  unit={unit}
                  subtitles={session.subtitles}
                  disabled={disabled}
                  notify={notify}
                  onSubtitles={() =>
                    void ui.send({
                      sessionId: session.id,
                      stepId: step.id,
                      type: "subtitles",
                    })
                  }
                  onSubmit={(value) =>
                    void ui.send({
                      sessionId: session.id,
                      stepId: step.id,
                      type: "submit",
                      value,
                    })
                  }
                />
              ) : (
                <PracticeResponse
                  expressionTip={
                    unit.expressions.find(
                      (item) => item.phraseId === step.phraseId,
                    )?.tip
                  }
                  session={session}
                  step={step}
                  draft={draft}
                  profileId={profileId}
                  disabled={disabled}
                  suspended={suspended || ui.paused}
                  notify={notify}
                  send={ui.send}
                  onDraft={(value) => {
                    setDraft(value);
                    void ui.send({
                      sessionId: session.id,
                      stepId: step.id,
                      type: "draft",
                      value,
                    });
                  }}
                />
              )}
            </div>
          )
        )}
      </div>
    </section>
  );
}
