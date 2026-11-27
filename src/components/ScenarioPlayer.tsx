import { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Lightbulb,
  MapPin,
  MessageCircle,
  Volume2,
} from "lucide-react";
import type { Progress } from "../learning/types";
import type {
  ActivityFeedback,
  ActivityId,
  Scenario,
} from "../experience/types";
import { Dialog, speak } from "./ui";
import {
  ActivityOutcome,
  ActivityRecovery,
  useActivityAudio,
} from "./ActivityQuestion";

export interface ScenarioPlayerProps {
  scenario: Scenario;
  progress: Progress;
  onClose: () => void;
  onAnswer: (
    activityId: ActivityId,
    answer: string,
  ) => Promise<ActivityFeedback | null>;
  onRestart: (activityId: ActivityId) => Promise<boolean>;
  notify: (message: string) => void;
}

export default function ScenarioPlayer({
  scenario,
  progress,
  onClose,
  onAnswer,
  onRestart,
  notify,
}: ScenarioPlayerProps) {
  const activityId: ActivityId = `scenario:${scenario.id}`;
  const incoming = progress.experience.sessions[activityId]?.index ?? 0;
  const [index, setIndex] = useState(Math.min(incoming, scenario.steps.length));
  const [answer, setAnswer] = useState("");
  const [hint, setHint] = useState(false);
  const [feedback, setFeedback] = useState<ActivityFeedback | null>(null);
  const [outcome, setOutcome] = useState<number | null>(
    incoming >= scenario.steps.length ? 0 : null,
  );
  const [busy, setBusy] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [issue, setIssue] = useState("");
  useActivityAudio();
  useEffect(() => {
    if (busy) return;
    const expected =
      outcome !== null
        ? scenario.steps.length
        : index + (feedback?.correct ? 1 : 0);
    if (incoming !== expected) setRecovery(true);
  }, [incoming, index, feedback, outcome, busy, scenario.steps.length]);
  const sync = () => {
    setIndex(Math.min(incoming, scenario.steps.length));
    setAnswer("");
    setFeedback(null);
    setHint(false);
    setRecovery(false);
    setIssue("");
    setOutcome(incoming >= scenario.steps.length ? 0 : null);
  };
  const check = async () => {
    if (!answer.trim() || busy || feedback) return;
    setBusy(true);
    try {
      const result = await onAnswer(activityId, answer.trim());
      if (!result) {
        setIssue("这次回应还没有记录，内容已保留，请再试一次。");
        return;
      }
      setIssue("");
      setFeedback(result);
      if (result.complete) setOutcome(result.awardedXP);
    } catch {
      notify("暂时没能记录这次回应，请再试一次。");
    } finally {
      setBusy(false);
    }
  };
  const restart = async () => {
    setBusy(true);
    try {
      if (await onRestart(activityId)) {
        setIndex(0);
        setAnswer("");
        setFeedback(null);
        setHint(false);
        setOutcome(null);
        setRecovery(false);
        setIssue("");
      } else setRecovery(true);
    } catch {
      notify("暂时无法重新开始，请稍后再试。");
    } finally {
      setBusy(false);
    }
  };
  const next = () => {
    if (!feedback?.correct) {
      setFeedback(null);
      setAnswer("");
      return;
    }
    setIndex(incoming);
    setAnswer("");
    setFeedback(null);
    setHint(false);
    window.speechSynthesis?.cancel();
  };
  const step = scenario.steps[index];
  const chosen = step?.options.find((option) => option.text === answer);
  const body =
    recovery || (!step && outcome === null) ? (
      <ActivityRecovery onSync={sync} />
    ) : outcome !== null ? (
      <ActivityOutcome
        title="这段对话，你做到了。"
        message={`你在「${scenario.title}」里完成了一段生活对话。把学到的表达带到下次聊天。`}
        emoji={scenario.emoji}
        awardedXP={outcome}
        phraseCount={scenario.phraseIds.length}
        onClose={onClose}
        onRestart={restart}
        busy={busy}
      />
    ) : (
      <>
        <div className="activity-dialog-header">
          <span>
            <MapPin size={15} />
            {scenario.location}
          </span>
          <span>
            {index + 1} / {scenario.steps.length} 个回应
          </span>
        </div>
        <div className="activity-progress">
          <i style={{ width: `${(index / scenario.steps.length) * 100}%` }} />
        </div>
        <div className="scenario-scene">
          <div className="scenario-setting">
            <span className="scenario-scene-emoji" aria-hidden="true">
              {scenario.emoji}
            </span>
            <div>
              <span className="activity-kicker">生活剧情 · 随时可以暂停</span>
              <h2>{scenario.title}</h2>
              <p>{scenario.subtitle}</p>
            </div>
          </div>
          <div className="scenario-character">
            <span aria-hidden="true">
              {scenario.id === "meet"
                ? "🧑"
                : scenario.id === "station"
                  ? "🧑‍✈️"
                  : "👩‍🍳"}
            </span>
            <strong>{step.character}</strong>
            <i />
          </div>
          <div className="scenario-speech">
            <p lang="en">{step.line}</p>
            <button
              className="icon-button"
              aria-label="听听对方怎么说"
              onClick={() => speak(step.line, notify)}
            >
              <Volume2 size={21} />
            </button>
            {hint && <span>{step.translation}</span>}
          </div>
          <button
            className="text-button scenario-hint"
            onClick={() => setHint(!hint)}
          >
            <Lightbulb size={14} />
            {hint ? "收起中文提示" : "看看中文提示"}
          </button>
          <div className="scenario-response-heading">
            <MessageCircle size={16} />
            <h3>{step.prompt}</h3>
          </div>
          {step.acceptedAnswers?.length ? (
            <div className="scenario-typed">
              <label htmlFor="scenario-reply">用英语回应</label>
              <p className="quiet-note">
                本轮只核对有限示例；未匹配不等于英语错误。可以点参考表达练习，再到自主表达中说自己的内容。
              </p>
              <input
                id="scenario-reply"
                lang="en"
                autoComplete="off"
                autoCapitalize="sentences"
                maxLength={240}
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                disabled={busy || Boolean(feedback)}
                placeholder="按情景回应，也可以点下方参考表达"
                onKeyDown={(event) => {
                  if (event.key === "Enter") void check();
                }}
              />
              <div className="scenario-hint-answers">
                <span>想不起来？点一个表达帮你开始：</span>
                {step.options
                  .filter((option) => option.correct)
                  .map((option) => (
                    <button
                      key={option.text}
                      disabled={busy || Boolean(feedback)}
                      onClick={() => setAnswer(option.text)}
                    >
                      {option.text}
                    </button>
                  ))}
              </div>
            </div>
          ) : (
            <div className="activity-choice-list scenario-choices">
              {step.options.map((option, optionIndex) => (
                <button
                  aria-label={option.text}
                  key={option.text}
                  className={answer === option.text ? "selected" : ""}
                  disabled={busy || Boolean(feedback)}
                  onClick={() => setAnswer(option.text)}
                >
                  <span>{String.fromCharCode(65 + optionIndex)}</span>
                  <strong>{option.text}</strong>
                  {answer === option.text && <Check size={17} />}
                </button>
              ))}
            </div>
          )}
        </div>
        {feedback && (
          <div
            className={`activity-feedback ${feedback.correct ? "positive" : "try-again"}`}
            role="status"
          >
            <CheckCircle2 size={21} />
            <div>
              <strong>
                {feedback.correct
                  ? "对方听懂了，继续聊下去。"
                  : "先别急，换个表达再试试。"}
              </strong>
              {chosen?.reply && (
                <p lang="en" className="scenario-npc-reply">
                  {chosen.reply}
                </p>
              )}
              <p>{chosen?.explanation ?? feedback.feedback}</p>
            </div>
          </div>
        )}
        {issue && (
          <p className="activity-save-issue" role="alert">
            {issue}
          </p>
        )}
        <div className="activity-dialog-footer">
          <span>每次回应都会保存，退出后还能继续。</span>
          <button
            className="primary-button"
            disabled={busy || (!answer.trim() && !feedback)}
            onClick={() => {
              if (feedback) next();
              else void check();
            }}
          >
            {busy
              ? "正在记录…"
              : feedback
                ? feedback.correct
                  ? "继续对话"
                  : "再试一次"
                : "确认回应"}
            <ArrowRight size={16} />
          </button>
        </div>
      </>
    );
  return (
    <Dialog title={`${scenario.title} · 情景练习`} onClose={onClose} wide>
      {body}
    </Dialog>
  );
}
