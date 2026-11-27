import { CalendarDays } from "lucide-react";
import { useState } from "react";
import { conversationScenarios, getConversationScenario } from "./content";
import { createConversationState, getConversationWeekSummary } from "./engine";
import type { ScenarioId } from "./content-types";
import type { ConversationSession, ConversationStats } from "./types";
import type { ConversationEntryProps } from "./ConversationHome";
import ConversationRecordings from "./ConversationRecordings";
import "./conversation.css";
const source = {
  text: "文字 · 范例核对",
  transcript: "转写文字 · 范例核对",
  self: "开口或对照后的自查",
};
function Evidence({
  session,
  stats,
  label,
  profileId,
  suspended,
}: {
  session: ConversationSession;
  stats: ConversationStats;
  label: string;
  profileId?: string;
  suspended?: boolean;
}) {
  return (
    <section className="conversation-evidence" aria-label={label}>
      <h3>{label}</h3>
      <time>{session.completedDay}</time>
      <dl>
        <div>
          <dt>完成交流</dt>
          <dd>{stats.turns} 轮</dd>
        </div>
        <div>
          <dt>未查看提示</dt>
          <dd>{stats.withoutHints} 轮</dd>
        </div>
        <div>
          <dt>开口练习</dt>
          <dd>{stats.speaking} 轮</dd>
        </div>
        <div>
          <dt>重试次数</dt>
          <dd>{stats.retries} 次</dd>
        </div>
      </dl>
      <p className="practice-note">
        核对来源：自查 {stats.selfChecks} 轮 · 文字 {stats.textChecks} 轮 ·
        转写文字 {stats.transcribed} 轮。
      </p>
      <details>
        <summary>查看当时的回应</summary>
        {session.turns.map((turn, index) => (
          <div
            className="conversation-trace-turn"
            key={`${index}-${turn.nodeId}`}
          >
            <p lang="en">{turn.partner}</p>
            <p lang="en">{turn.response}</p>
            <small>
              {source[turn.source]} · {turn.hints ? "使用过提示" : "未查看提示"}
            </small>
          </div>
        ))}
      </details>
      <ConversationRecordings
        profileId={profileId}
        session={session}
        suspended={suspended}
      />
    </section>
  );
}
export default function ConversationWeek({
  state,
  onStart,
  onResume,
  profileId,
  suspended = false,
}: ConversationEntryProps & { profileId?: string; suspended?: boolean }) {
  const summary = getConversationWeekSummary(
    state ?? createConversationState(),
  );
  const [scenario, setScenario] = useState<ScenarioId>("cafe");
  const active = state?.active && !state.active.complete ? state.active : null;
  return (
    <section className="conversation-week" aria-label="一周对照计划">
      <span className="practice-eyebrow">
        <CalendarDays size={16} /> 给自己留一次对照
      </span>
      <h2>第1次与第7天，听听自己的变化。</h2>
      <p>
        选一个场景先试一次，第7天用不同条件再聊。比较提示、回应和录音，看看下一次该练什么。
      </p>
      {summary.status === "not-started" && (
        <>
          <label htmlFor="conversation-week-scene">这周想练的场景</label>
          <select
            id="conversation-week-scene"
            value={scenario}
            onChange={(event) => setScenario(event.target.value as ScenarioId)}
          >
            {conversationScenarios.map((scene) => (
              <option key={scene.id} value={scene.id}>
                {scene.title}
              </option>
            ))}
          </select>
          <button
            className="primary-button"
            disabled={Boolean(active)}
            onClick={() => onStart(scenario, "baseline")}
          >
            留下第一次尝试
          </button>
          {active && (
            <p className="practice-note">先完成当前对话，再开始本周对照。</p>
          )}
        </>
      )}
      {summary.status === "baseline-in-progress" && (
        <button className="primary-button" onClick={onResume}>
          继续第一次尝试
        </button>
      )}
      {summary.baseline && (
        <p>
          本周场景：
          {getConversationScenario(summary.baseline.scenarioId)?.title}
        </p>
      )}
      {summary.status === "waiting" && (
        <div className="conversation-week-wait" role="status">
          <strong>{summary.availableDay} 开始第7天回访</strong>
          <span>
            还有 {summary.daysRemaining} 天。期间可以继续练三个生活场景。
          </span>
        </div>
      )}
      {summary.status === "ready" && (
        <button
          className="primary-button"
          disabled={Boolean(active && active.kind !== "followup")}
          onClick={() =>
            active?.kind === "followup"
              ? onResume()
              : onStart(summary.baseline!.scenarioId, "followup")
          }
        >
          {active?.kind === "followup" ? "继续第7天回访" : "开始第7天的新情境"}
        </button>
      )}
      {summary.status === "complete" && (
        <p className="conversation-week-done">
          两次尝试都已记录。先看看哪些地方少用了提示，再回听具体表达。
        </p>
      )}
      <div className="conversation-week-comparison">
        {summary.baseline && summary.baselineStats && (
          <Evidence
            session={summary.baseline}
            stats={summary.baselineStats}
            label="第一次尝试"
            profileId={profileId}
            suspended={suspended}
          />
        )}
        {summary.followup && summary.followupStats && (
          <Evidence
            session={summary.followup}
            stats={summary.followupStats}
            label="第7天回访"
            profileId={profileId}
            suspended={suspended}
          />
        )}
      </div>
      <p className="practice-note">
        开口由你自查，文字和转写按本题范例核对。这些记录帮助安排练习，不是口语等级或考试成绩。
      </p>
    </section>
  );
}
