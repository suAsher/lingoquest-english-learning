import { ArrowRight, Coffee, Coins, Heart, Tent, Zap } from "lucide-react";
import type { DefenseAction, DefenseRun } from "../defense/types";
import { adventureEncounters } from "../adventure/content";

export interface CampContext {
  runId: number;
  campWave: 3 | 5;
  stage: number;
}
export default function DefenseCamp({
  run,
  busy,
  onEncounter,
  onAction,
}: {
  run: DefenseRun;
  busy: boolean;
  onEncounter?: (context: CampContext) => void;
  onAction: (action: DefenseAction) => Promise<boolean>;
}) {
  const encounter = adventureEncounters.find(
    (item) => item.stage === run.stage,
  );
  return (
    <section className="defense-camp" aria-label="远征营地">
      <div className="defense-camp-art" aria-hidden="true">
        <Tent size={76} />
        <i>✦</i>
        <Coffee size={30} />
      </div>
      <span className="defense-eyebrow">A CONVERSATION BETWEEN WAVES</span>
      <h1>{encounter?.title ?? "营地的灯，还亮着。"}</h1>
      <p>
        {encounter?.scene ??
          "伙伴们正在整理下一波的补给。先说清楚你需要什么，再带上物资回到防线。"}
      </p>
      <div className="defense-camp-speaker">
        <strong>{encounter?.npc ?? "营地伙伴"}</strong>
        <span>“Hello! What do you need?”</span>
      </div>
      <div className="defense-camp-supplies" aria-label="可选择的营地补给">
        <span>
          <Coins size={20} />
          <strong>60金币</strong>
          <small>召唤一名新英雄</small>
        </span>
        <span>
          <Heart size={20} />
          <strong>25生命</strong>
          <small>修复城门，不超上限</small>
        </span>
        <span>
          <Zap size={20} />
          <strong>3能量</strong>
          <small>补充战术指令储备</small>
        </span>
      </div>
      <p className="defense-camp-note">
        用两轮生活英语表达你的需求，选择一种补给。可以查看参考、自查后继续；不要求麦克风。
      </p>
      <button
        className="defense-button"
        aria-label="与营地伙伴交谈"
        disabled={busy || !onEncounter}
        onClick={() =>
          onEncounter?.({
            runId: run.id,
            campWave: run.wave as 3 | 5,
            stage: run.stage,
          })
        }
      >
        与营地伙伴交谈
        <ArrowRight size={17} />
      </button>
      {!onEncounter && (
        <p className="defense-camp-note">
          对话暂时无法打开，原战局保留着，也可以跳过后继续。
        </p>
      )}
      <button
        className="defense-button defense-button-plain"
        aria-label="跳过这次营地"
        disabled={busy}
        onClick={() => void onAction({ type: "camp", runId: run.id })}
      >
        这次不补给，继续守城
      </button>
    </section>
  );
}
