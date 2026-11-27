import { ArrowRight, Merge, Shield, Sparkles } from "lucide-react";
import type { DefenseState } from "../defense/types";
import { PlanetArt } from "../defense/DefenseArt";
import "../styles/defense-entry.css";

export default function DefenseEntry({
  state,
  onOpen,
  compact = false,
}: {
  state: DefenseState;
  onOpen: () => void;
  compact?: boolean;
}) {
  return (
    <section
      className={`defense-entry ${compact ? "defense-entry-compact" : ""}`}
      aria-label="星语守城入口"
    >
      <div className="defense-entry-copy">
        <span className="defense-entry-eyebrow">
          <Sparkles size={13} /> STARWORD GUARDIANS
        </span>
        <h2>
          {compact ? "想玩一局真正的策略游戏？" : "先组阵，再守住这颗星球。"}
        </h2>
        <p>
          {compact
            ? "召唤、合成、选道具。把英文指令用在真正的战局里，结束后回到今天的学习与开口。"
            : "星语守城 · 召唤你的英雄，合成升星，搭配三选一道具，用英文指令扭转战局。"}
        </p>
        {!compact && (
          <div className="defense-entry-features">
            <span>
              <Merge size={14} /> 合成与布阵
            </span>
            <span>
              <Sparkles size={14} /> 12种遗物构筑
            </span>
            <span>
              <Shield size={14} /> 8关 · Boss守卫战
            </span>
          </div>
        )}
        <div className="defense-entry-footer">
          <button onClick={onOpen} aria-label="进入星语守城">
            {state.run && !["victory", "defeat"].includes(state.run.phase)
              ? "继续我的守卫战"
              : "进入星语守城"}
            <ArrowRight size={16} />
          </button>
          {!compact && <small>已守住 {state.cleared.length} / 8 座灯塔</small>}
        </div>
      </div>
      {!compact && <PlanetArt className="defense-entry-planet" />}
    </section>
  );
}
