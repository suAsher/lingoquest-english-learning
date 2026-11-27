import { ArrowRight, Check, Clock3 } from "lucide-react";
import { useState } from "react";
import type { Progress } from "../learning/types";
import type { ScenarioId } from "../conversation/content-types";
import type { ExpressionId } from "./types";
import { getDailyPlan } from "./engine";
import "../practice/practice.css";
import "./coach.css";
export interface CoachHomeProps {
  progress: Progress;
  onMinutes: (minutes: 2 | 10 | 20) => Promise<boolean>;
  onStartExpression: (id?: ExpressionId) => void;
  onResumeExpression: () => void;
  onStartConversation: (id: ScenarioId) => void;
  onResumeConversation: () => void;
  onLibrary?: () => void;
}
export default function CoachHome(props: CoachHomeProps) {
  const plan = getDailyPlan(props.progress);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const saveMinutes = async (value: 2 | 10 | 20) => {
    if (saving) return;
    setSaving(true);
    setError(false);
    try {
      setError(!(await props.onMinutes(value)));
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };
  const action = plan.resumeReview
    ? {
        label: "继续上次的表达",
        run: props.onResumeExpression,
        reason: "上次的回应和提示记录已经保留，先把这一小步练完。",
      }
    : plan.resumeConversation
      ? {
          label: "继续上次的对话",
          run: props.onResumeConversation,
          reason: "接着上次的情境聊，前面的选择会继续保留。",
        }
      : plan.complete
        ? null
        : plan.review
          ? {
              label: "开始今天的表达",
              run: () => props.onStartExpression(plan.review!.expressionId),
              reason: plan.review.reason,
            }
          : plan.conversation
            ? {
                label: "开始今天的对话",
                run: () =>
                  props.onStartConversation(plan.conversation!.scenarioId),
                reason: plan.conversation.reason,
              }
            : null;
  return (
    <section className="coach-home" aria-label="我的每日练习">
      <div className="coach-kicker">
        <Clock3 size={16} /> 按今天的时间，练一件用得上的事
      </div>
      <h2>
        {plan.complete && !action
          ? "今天的安排完成了。"
          : "今天，先练这一小步。"}
      </h2>
      <div className="coach-minutes" role="group" aria-label="今天练习多久">
        {([2, 10, 20] as const).map((value) => (
          <button
            key={value}
            disabled={saving}
            aria-pressed={plan.minutes === value}
            onClick={() => void saveMinutes(value)}
          >
            {value} 分钟
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="coach-error">
          时长还没保存，请再点一次。当前练习仍可继续。
        </p>
      )}
      <p className="coach-work-count">
        表达 {plan.reviewDone} / {plan.reviewTarget} · 对话{" "}
        {plan.conversationDone} / {plan.conversationTarget}
      </p>
      <div className="coach-next">
        {action ? (
          <>
            <p>{action.reason}</p>
            <button className="primary-button" onClick={action.run}>
              {action.label}
              <ArrowRight size={18} />
            </button>
          </>
        ) : (
          <>
            <Check size={24} />
            <p>这次的实际回应已留下。下次回来，再换个情境试一试。</p>
          </>
        )}
      </div>
      <p className="practice-note">
        时长是安排参考，可随时暂停。提示与自查会分别记录。
      </p>
      {props.onLibrary && (
        <button className="practice-text-button" onClick={props.onLibrary}>
          查看我的表达库
          <ArrowRight size={16} />
        </button>
      )}
    </section>
  );
}
