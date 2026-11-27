import { useState } from "react";
import { ArrowRight, Eye, Volume2 } from "lucide-react";
import type {
  AdventureAction,
  AdventureFeedback,
  EncounterAttempt,
  EncounterIntent,
  LearningEncounter,
} from "../adventure/types";
import { speak } from "./ui";
import EncounterPortrait from "../adventure/EncounterPortrait";

export interface ActiveEncounter {
  attempt: EncounterAttempt;
  encounter: LearningEncounter;
  intent: EncounterIntent;
}
export interface EncounterActionProps {
  busy: boolean;
  onAction: (action: AdventureAction) => Promise<AdventureFeedback | null>;
  notify: (message: string) => void;
}
export default function EncounterConversation({
  active,
  busy,
  onAction,
  notify,
}: EncounterActionProps & { active: ActiveEncounter }) {
  const [value, setValue] = useState("");
  const [chinese, setChinese] = useState(true);
  const { attempt, encounter, intent } = active;
  const step = intent.steps[attempt.step];
  const hinted = attempt.hintedSteps.includes(attempt.step);
  return (
    <section className="enc-conversation" aria-label="生活对话进行中">
      <div className="enc-progress">
        <span>{encounter.title}</span>
        <strong>
          回应 {attempt.step + 1} / {intent.steps.length}
        </strong>
      </div>
      <div className="enc-selected-intent">
        <span>这次的需求</span>
        <strong>{intent.title}</strong>
      </div>
      <div className="enc-npc-message">
        <EncounterPortrait
          stage={encounter.stage}
          className="enc-bubble-portrait"
        />
        <span>{encounter.npc}</span>
        <p lang="en">{step.npc}</p>
        <button
          className="text-button"
          aria-label="听对方说话"
          disabled={busy}
          onClick={() => speak(step.npc, notify)}
        >
          <Volume2 size={16} />
          听对方说话
        </button>
      </div>
      <label className="enc-language-toggle">
        <input
          type="checkbox"
          checked={chinese}
          disabled={busy}
          onChange={(event) => setChinese(event.target.checked)}
        />
        显示中文表达目标
      </label>
      {chinese && <p className="enc-goal">{step.goal}</p>}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (value.trim() && !busy)
            void onAction({ type: "answer", attemptId: attempt.id, value });
        }}
      >
        <label className="enc-reply-label" htmlFor={`enc-reply-${attempt.id}`}>
          用你的英语接住这句话
        </label>
        <textarea
          id={`enc-reply-${attempt.id}`}
          aria-label="用英语回应"
          value={value}
          maxLength={500}
          disabled={busy}
          onChange={(event) => setValue(event.target.value)}
          placeholder="停顿、修改都可以。先尝试说清你的意思。"
          rows={3}
          autoCapitalize="sentences"
          spellCheck={false}
        />
        <div className="enc-answer-actions">
          <button
            className="text-button"
            type="button"
            aria-label="查看参考回应"
            disabled={busy}
            onClick={() =>
              void onAction({ type: "hint", attemptId: attempt.id })
            }
          >
            <Eye size={15} />
            查看参考回应
          </button>
          <button
            className="primary-button"
            type="submit"
            disabled={busy || !value.trim()}
          >
            {busy ? "正在保存…" : "回应这句话"}
            <ArrowRight size={16} />
          </button>
        </div>
      </form>
      {hinted && (
        <section className="enc-reference" aria-label="参考回应">
          <span className="small-label">A LITTLE SUPPORT</span>
          <p lang="en">{step.example}</p>
          <small>{step.explanation}</small>
          <button
            className="text-button"
            disabled={busy}
            onClick={() => speak(step.example, notify)}
          >
            <Volume2 size={15} />
            听参考回应
          </button>
          <div>
            <button
              className="text-button"
              disabled={busy}
              onClick={() => setValue(step.example)}
            >
              用参考句练一次
            </button>
            <button
              className="text-button"
              disabled={busy || !value.trim()}
              onClick={() =>
                void onAction({
                  type: "self-check",
                  attemptId: attempt.id,
                  value,
                })
              }
            >
              我已对照参考，自查后继续
            </button>
          </div>
          <small>用参考或自主核对后继续，会如实记录为辅助练习。</small>
        </section>
      )}
    </section>
  );
}
