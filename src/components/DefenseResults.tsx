import {
  ArrowRight,
  Diamond,
  Flag,
  RotateCcw,
  Shield,
  Swords,
  Volume2,
} from "lucide-react";
import {
  defenseRelics,
  defenseStages,
  getCommandCards,
  defenseCaptains,
  defenseDifficulties,
} from "../defense/catalog";
import DefenseDebrief from "./DefenseDebrief";
import { canChooseStage } from "./DefenseSetup";
import type { DefenseState } from "../defense/types";
import { PlanetArt } from "../defense/DefenseArt";
import { speak } from "./ui";
interface Props {
  state: DefenseState;
  busy: boolean;
  onStart: (stage: number) => void;
  onLobby: () => void;
  onUnit?: (unitId: string) => void;
  notify: (message: string) => void;
}
export default function DefenseResults({
  state,
  busy,
  onStart,
  onLobby,
  onUnit,
  notify,
}: Props) {
  const run = state.run!;
  const won = run.phase === "victory",
    stage = defenseStages.find((s) => s.id === run.stage)!;
  const commands = getCommandCards(run.stage).filter(
    (card) => run.commands[card.id] > 0,
  );
  return (
    <div className={`defense-results ${won ? "is-victory" : "is-defeat"}`}>
      <span className="defense-eyebrow">
        {won ? "A LIGHT STILL SHINING" : "A NEW STRATEGY AWAITS"}
      </span>
      <div className="defense-results-art" aria-hidden="true">
        <PlanetArt />
        <span>{won ? "✦" : "◇"}</span>
      </div>
      <h1>{won ? "灯塔守住了。" : "这次，先调整阵容。"}</h1>
      <div className="defense-result-mode">
        <span>
          {
            defenseDifficulties.find((mode) => mode.id === run.difficulty)
              ?.title
          }{" "}
          ·{" "}
          {defenseCaptains.find((captain) => captain.id === run.captain)?.name}
        </span>
        {won && (
          <b
            aria-label={`本难度最佳${state.stars?.[`${run.stage}:${run.difficulty}`] ?? 0}星`}
          >
            {"★".repeat(state.stars?.[`${run.stage}:${run.difficulty}`] ?? 0)}
          </b>
        )}
      </div>
      <p>
        {won
          ? `你守住了「${stage.title}」，把这份经验带去下一座星岛。`
          : `「${stage.title}」还在等你。看看本局真实战况，再决定下一次带谁出发。`}
      </p>
      <div className="defense-result-stats">
        <span>
          <Shield size={18} />
          <b>
            {Math.max(0, run.hp)} / {run.maxHp}
          </b>
          <small>城门剩余生命</small>
        </span>
        <span>
          <Swords size={18} />
          <b>{run.kills}</b>
          <small>击退敌人</small>
        </span>
        <span>
          <Diamond size={18} />
          <b>{state.shards}</b>
          <small>当前碎晶</small>
        </span>
      </div>
      <DefenseDebrief run={run} />
      <div className="defense-result-build">
        <span className="defense-eyebrow">YOUR BUILD</span>
        <h2>这一局的构筑</h2>
        <div>
          {run.relics.length ? (
            run.relics.map((id, index) => {
              const relic = defenseRelics.find((r) => r.id === id);
              return (
                relic && (
                  <span key={`${id}-${index}`} title={relic.description}>
                    ✦ {relic.name}
                  </span>
                )
              );
            })
          ) : (
            <span>尚未收集遗物</span>
          )}
        </div>
      </div>
      <section className="defense-command-review" aria-label="本局英文指令复盘">
        <span className="defense-eyebrow">WORDS YOU PUT INTO ACTION</span>
        <h2>你让这些英语，产生了作用。</h2>
        {commands.length ? (
          <ul>
            {commands.map((card) => (
              <li key={card.id}>
                <div>
                  <strong>{card.english}</strong>
                  <span>
                    {card.meaning} · 使用{run.commands[card.id]}次
                  </span>
                </div>
                <button
                  aria-label={`复听指令：${card.english}`}
                  onClick={() => speak(card.english, notify)}
                  disabled={busy}
                >
                  <Volume2 size={17} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            这一局还没有施放英文指令。下一局可以在需要时试试 Slow them down! 或
            Send help!
          </p>
        )}
        <p className="defense-result-speaking">
          试着说一句：“I used … because …”
          描述你为什么选择这套阵容。这里记录的是游戏行为，没有自动判断口语或词汇掌握。
        </p>
        {onUnit && (
          <button
            className="defense-button defense-button-subtle"
            onClick={() => onUnit(stage.unitId)}
            disabled={busy}
          >
            把英语带回生活
            <ArrowRight size={15} />
          </button>
        )}
      </section>
      <div className="defense-results-actions">
        {won &&
          run.stage < defenseStages.length &&
          canChooseStage(state, run.stage + 1, run.difficulty) && (
            <button
              className="defense-button"
              aria-label="挑战下一座星岛"
              disabled={busy}
              onClick={() => onStart(run.stage + 1)}
            >
              挑战下一座星岛
              <ArrowRight size={17} />
            </button>
          )}
        <button
          className={`defense-button ${won ? "defense-button-subtle" : ""}`}
          aria-label="重新挑战本关"
          disabled={busy}
          onClick={() => onStart(run.stage)}
        >
          <RotateCcw size={16} />
          再试一种阵容
        </button>
        <button
          className="defense-button defense-button-plain"
          onClick={onLobby}
          disabled={busy}
        >
          <Flag size={15} />
          返回星球大厅
        </button>
      </div>
    </div>
  );
}
