import { ArrowRight, MessageCircle } from "lucide-react";
import { conversationScenarios, getConversationScenario } from "./content";
import type { ScenarioId } from "./content-types";
import type { ConversationKind, ConversationState } from "./types";
import "../practice/practice.css";
import "./conversation.css";
export interface ConversationEntryProps {
  state?: ConversationState;
  compact?: boolean;
  onStart: (scenarioId: ScenarioId, kind: ConversationKind) => void;
  onResume: () => void;
  onWeek?: () => void;
}
export default function ConversationHome({
  state,
  onStart,
  onResume,
  onWeek,
  compact = false,
}: ConversationEntryProps) {
  const active = state?.active && !state.active.complete ? state.active : null;
  const content = (
    <>
      <span className="practice-eyebrow">把几句话，连成一次交流</span>
      <h2>今天，聊成一件事。</h2>
      <p>
        从点单、购物到讲述经历。对方会接着你的选择继续聊，每次练清楚一件事。
      </p>
      {active && (
        <div className="conversation-resume">
          <strong>{getConversationScenario(active.scenarioId)?.title}</strong>
          <span>已聊 {active.turns.length} 轮 · 回应与选择已经保留</span>
          <button className="primary-button" onClick={onResume}>
            继续这段对话
            <ArrowRight size={18} />
          </button>
        </div>
      )}
      <div className="conversation-scene-list">
        {conversationScenarios.map((scene, index) => (
          <button
            key={scene.id}
            disabled={Boolean(active)}
            onClick={() => onStart(scene.id, "practice")}
            aria-label={`开始对话：${scene.title}`}
          >
            <span className="conversation-scene-number">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div>
              <strong>{scene.title}</strong>
              <small>{scene.goal}</small>
            </div>
            <MessageCircle size={21} />
          </button>
        ))}
      </div>
      <p className="practice-note">
        每段 3–5 轮，可以随时暂停。不方便开口时可切换打字。
      </p>
      {onWeek && (
        <button className="practice-text-button" onClick={onWeek}>
          看看一周对照计划
          <ArrowRight size={16} />
        </button>
      )}
    </>
  );
  return (
    <section className="conversation-home" aria-label="连续生活对话">
      {compact ? (
        <details className="conversation-catalog">
          <summary>
            自由选择生活场景（{conversationScenarios.length}个）
          </summary>
          {content}
        </details>
      ) : (
        content
      )}
    </section>
  );
}
