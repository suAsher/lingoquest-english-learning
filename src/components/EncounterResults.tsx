import { Check, Leaf, Volume2 } from "lucide-react";
import type { Progress } from "../learning/types";
import type {
  ActiveEncounter,
  EncounterActionProps,
} from "./EncounterConversation";
import SpeakingRecorder from "./SpeakingRecorder";
import { speak } from "./ui";

export default function EncounterResults({
  progress,
  active,
  busy,
  onAction,
  onAnother,
  onReturn,
  notify,
  suspended,
}: EncounterActionProps & {
  progress: Progress;
  active: ActiveEncounter;
  onAnother: () => void;
  onReturn?: () => void;
  suspended?: boolean;
}) {
  const { attempt, encounter, intent } = active;
  const collected = intent.steps.every((step) =>
    progress.experience.savedPhraseIds.includes(step.phraseId),
  );
  return (
    <section className="enc-results" aria-label="生活对话完成记录">
      <div className="enc-complete-symbol">
        <Leaf size={31} />
      </div>
      <h2>这两句，已经用进生活。</h2>
      <p>
        {encounter.title} · {attempt.completedOn}
      </p>
      <div className="enc-reward-note">
        {attempt.rewardClaimed
          ? `已领取营地补给：${intent.reward === "coins" ? "60金币" : intent.reward === "repair" ? "修复25生命（不超过上限）" : "恢复3能量（不超过上限）"}。`
          : attempt.runId === null
            ? "生活练习已保存；本次不发战斗补给。"
            : "练习已保存，当前战斗已离开对应营地，本次没有发放补给。"}
      </div>
      <ol className="enc-saved-responses">
        {attempt.responses.map((response, index) => (
          <li key={index}>
            <span>你实际写下的第 {index + 1} 句</span>
            <p lang="en">{response}</p>
            <small>
              {attempt.hintedSteps.includes(index)
                ? "使用参考或自主核对"
                : "匹配到练习示例"}
            </small>
            <button
              aria-label={`复听第${index + 1}句`}
              disabled={busy}
              onClick={() => speak(response, notify)}
            >
              <Volume2 size={16} />
            </button>
          </li>
        ))}
      </ol>
      <button
        className="primary-button enc-collect"
        disabled={busy || collected}
        onClick={() =>
          void onAction({ type: "collect", attemptId: attempt.id })
        }
      >
        <Check size={16} />
        {collected ? "这两句已加入复习" : "把这两句加入复习"}
      </button>
      <section className="enc-own-words">
        <h3>再往前一步，说成自己的。</h3>
        <p>
          把人物、物品或地点换成你的真实信息，出声试一次。可自愿录音回听，也可以直接说。
        </p>
        <SpeakingRecorder
          prompt={`把「${intent.title}」的两轮回应换成自己的真实信息。`}
          filename={`encounter-${attempt.id}`}
          maxSeconds={60}
          suspended={suspended}
        />
        <button
          className="primary-button"
          disabled={busy || Boolean(attempt.spokenOn)}
          onClick={() =>
            void onAction({ type: "spoken", attemptId: attempt.id })
          }
        >
          {attempt.spokenOn ? "已自行确认开口" : "我已换成自己的信息说过"}
        </button>
        <small>这是自主确认；录音不上传，也不自动评分。</small>
      </section>
      <button
        className="text-button enc-another"
        disabled={busy}
        onClick={onReturn ?? onAnother}
      >
        {onReturn ? "返回远征" : "再选一个生活任务"}
      </button>
    </section>
  );
}
