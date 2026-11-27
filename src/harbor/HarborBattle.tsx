import { useState } from "react";
import { Heart, Shield, Zap, Play, MoveHorizontal } from "lucide-react";
import type { HarborAction, HarborLane, HarborRun } from "./types";
import { harborEquipment } from "./content";
import { HeroArt, EnemyArt } from "../defense/DefenseArt";
interface Props {
  run: HarborRun;
  busy: boolean;
  paused: boolean;
  onAction: (a: HarborAction) => Promise<boolean>;
  onResume: () => void;
}
const names = { ranger: "游侠", mage: "法师", frost: "寒冰守卫" };
export default function HarborBattle({
  run,
  busy,
  paused,
  onAction,
  onResume,
}: Props) {
  const [selected, setSelected] = useState<number | null>(null),
    [lane, setLane] = useState<HarborLane>(0);
  const equipment = harborEquipment.find((e) => e.id === run.equipment)!;
  const selectHero = async (index: number) => {
    if (selected === null || selected === index)
      setSelected(selected === index ? null : index);
    else if (
      await onAction({ type: "move", runId: run.id, from: selected, to: index })
    )
      setSelected(null);
  };
  return (
    <div className={`harbor-combat ${paused ? "is-paused" : ""}`}>
      <div className="harbor-battle-heading">
        <div>
          <h1>守住海港灯塔</h1>
          <span>
            {run.wave === 3
              ? `重甲集中${run.gate === "left" ? "左" : "右"}路：箭矢减半，调法师去破甲。`
              : run.wave === 2
                ? "疾行怪来了：用寒冰减速，留意三路。"
                : "软泥怪正在靠近。三名伙伴会自动攻击。"}
          </span>
        </div>
        <strong>{run.wave} / 3</strong>
      </div>
      <div className="harbor-resources">
        <span>
          <Heart size={16} />
          <b>{run.hp}</b> / {run.maxHp}
          <meter min={0} max={run.maxHp} value={run.hp} aria-label="防线生命" />
        </span>
        <span>
          <Zap size={16} />
          {run.energy} / 6
        </span>
        <span>
          <Shield size={16} />
          {run.defeated} 击退
        </span>
      </div>
      <div
        className={`harbor-field harbor-build-${run.equipment}`}
        aria-label={`第${run.wave}波，${run.enemies.length}名敌人`}
      >
        <div className="harbor-lane-lines" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className="harbor-field-label">海雾前线</div>
        {run.enemies.map((enemy) => (
          <div
            key={enemy.id}
            className={`harbor-enemy ${enemy.burn > 0 ? "is-burning" : ""} ${enemy.slow > 0 ? "is-frozen" : ""}`}
            role="img"
            aria-label={`第${enemy.lane + 1}路敌人，生命${enemy.hp}/${enemy.maxHp}`}
            style={{
              left: `${((enemy.lane + 0.5) * 100) / 3}%`,
              top: `${7 + enemy.position * 0.056}%`,
            }}
          >
            <EnemyArt kind={enemy.kind} />
            <span style={{ width: `${(enemy.hp / enemy.maxHp) * 100}%` }} />
          </div>
        ))}
        <svg
          className="harbor-projectiles"
          viewBox="0 0 300 400"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {!paused &&
            run.effects
              .filter((e) => e.kind !== "leak")
              .map((effect) => {
                const origin = effect.source ?? effect.lane;
                return (
                  <line
                    key={effect.id}
                    className={`harbor-trail harbor-trail-${effect.kind}`}
                    x1={(origin + 0.5) * 100}
                    y1="320"
                    x2={(effect.lane + 0.5) * 100}
                    y2={28 + effect.position * 0.224}
                  />
                );
              })}
        </svg>
        {!paused &&
          run.effects.map((effect) => (
            <span
              key={effect.id}
              className={`harbor-impact harbor-impact-${effect.kind}`}
              style={{
                left: `${((effect.lane + 0.5) * 100) / 3}%`,
                top: `${7 + effect.position * 0.056}%`,
              }}
              aria-hidden="true"
            >
              {effect.kind === "leak" ? "−" : effect.kind === "ice" ? "❄" : "✦"}
              <small>{effect.damage}</small>
            </span>
          ))}
        <div className="harbor-front-gates" aria-hidden="true">
          <span className={run.gate === "left" ? "is-repaired" : ""}>
            左门{run.gate === "left" ? " · 已修复" : ""}
          </span>
          <span className={run.gate === "right" ? "is-repaired" : ""}>
            右门{run.gate === "right" ? " · 已修复" : ""}
          </span>
        </div>
        <div className="harbor-team">
          {run.board.map((hero, i) => (
            <button
              key={i}
              aria-label={`第${i + 1}路${names[hero]}`}
              aria-pressed={selected === i}
              disabled={busy}
              className={`harbor-hero harbor-hero-${hero} ${selected === i ? "selected" : ""}`}
              onClick={() => void selectHero(i)}
            >
              <HeroArt kind={hero} rank={2} />
              <span>{names[hero]}</span>
            </button>
          ))}
        </div>
        {paused && (
          <div className="harbor-pause">
            <h2>海港等你回来。</h2>
            <p>战局已暂停，阵容和物资都在。</p>
            <button
              className="harbor-primary"
              disabled={busy}
              aria-label="继续守卫灯塔"
              onClick={onResume}
            >
              <Play size={18} />
              继续守卫
            </button>
          </div>
        )}
      </div>
      <div className="harbor-battle-under">
        <span>
          <MoveHorizontal size={14} />
          {selected === null
            ? "点选两名伙伴，交换路线"
            : "再点一名伙伴，交换位置"}
        </span>
        <strong className={`harbor-build-label harbor-label-${equipment.id}`}>
          {equipment.name}已生效
        </strong>
      </div>
      <div className="harbor-active-skill">
        <div>
          <strong>集中火力</strong>
          <span>选择危险的一路，造成30点伤害</span>
        </div>
        <div className="harbor-target-lanes">
          {([0, 1, 2] as const).map((i) => (
            <button
              key={i}
              aria-pressed={lane === i}
              disabled={busy}
              onClick={() => setLane(i)}
              aria-label={`瞄准第${i + 1}路`}
            >
              {i + 1}路
            </button>
          ))}
        </div>
        <button
          className="harbor-primary"
          disabled={
            busy ||
            paused ||
            run.energy < 2 ||
            run.tick - run.castAt < 4 ||
            !run.enemies.some((e) => e.lane === lane)
          }
          onClick={() => void onAction({ type: "cast", runId: run.id, lane })}
        >
          施放
          <Zap size={15} />2
        </button>
      </div>
      <p className="harbor-quiet harbor-tactic-note">
        {equipment.description}{" "}
        {run.leaks > 0
          ? "有敌人穿过了防线，留意该路线，换位或集中火力。"
          : "观察敌群，再决定哪一路需要支援。"}
      </p>
    </div>
  );
}
