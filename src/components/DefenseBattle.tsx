import { useEffect, useState } from "react";
import {
  ArrowRight,
  Coins,
  Eye,
  Heart,
  Pause,
  Play,
  Plus,
  Shield,
  Sparkles,
  Swords,
  Volume2,
  Zap,
} from "lucide-react";
import {
  defenseHeroes,
  defenseRelics,
  defenseStages,
  getCommandCards,
  getStageRule,
  defenseCaptains,
} from "../defense/catalog";
import { EnemyArt, HeroArt } from "../defense/DefenseArt";
import type { DefenseAction, DefenseState } from "../defense/types";
import { speak } from "./ui";
import { waveEnemyCount } from "../defense/engine";
interface Props {
  state: DefenseState;
  busy: boolean;
  paused: boolean;
  suspended: boolean;
  onAction: (action: DefenseAction) => Promise<boolean>;
  onPauseChange: (paused: boolean) => void;
  notify: (message: string) => void;
}
const enemyNames = {
  slime: "软泥怪",
  swift: "疾行怪",
  armored: "重甲怪",
  boss: "首领",
};
const branchIcons: Record<string, string> = {
  rapid: "➶",
  ember: "✹",
  frost: "❄",
  supply: "✧",
};
const commandIcons = {
  strike: Swords,
  freeze: Sparkles,
  repair: Heart,
  supply: Coins,
};
const bossState = (stage: number, tick: number) =>
  stage % 3 === 2
    ? tick % 8 < 3
      ? "护壳开启"
      : "护壳间隙"
    : stage % 3 === 1
      ? tick % 8 === 0
        ? "正在冲刺"
        : "冲刺蓄势"
      : tick % 8 === 0
        ? "生命再生"
        : "再生型首领";
export default function DefenseBattle({
  state,
  busy,
  paused,
  suspended,
  onAction,
  onPauseChange,
  notify,
}: Props) {
  const run = state.run!;
  const [selection, setSelection] = useState<number | null>(null);
  const [showRelics, setShowRelics] = useState(false);
  useEffect(() => {
    setSelection(null);
  }, [run.id]);
  const blocked = busy || suspended;
  const battle = run.phase === "battle";
  const stage = defenseStages.find((s) => s.id === run.stage)!;
  const selected = selection === null ? null : run.board[selection];
  const cost = run.relics.includes("battery") ? 2 : 3;
  const cards = getCommandCards(run.stage);
  const rule = getStageRule(run.stage, run.difficulty);
  const captain = defenseCaptains.find((item) => item.id === run.captain)!;
  const firstHero = defenseHeroes[run.captain].name;
  const thirdHero =
    defenseHeroes[run.captain === "frost" ? "mage" : "frost"].name;
  const chooseSlot = async (index: number) => {
    if (blocked) return;
    if (selection !== null && selection !== index && run.board[selection]) {
      if (
        await onAction({
          type: "move",
          from: selection,
          to: index,
          runId: run.id,
        })
      )
        setSelection(null);
    } else setSelection(selection === index ? null : index);
  };
  const summonSlot =
    selection !== null && !run.board[selection]
      ? selection
      : run.board.findIndex((hero) => !hero);
  return (
    <div
      className={`defense-battle-layout ${run.phase === "draft" ? "is-drafting" : battle ? "is-battling" : "is-preparing"}`}
    >
      <section className="defense-combat-column" aria-label="守城战场">
        <div className="defense-wave-heading">
          <div>
            <span className="defense-eyebrow">
              ISLAND {String(run.stage).padStart(2, "0")} · {stage.english}
            </span>
            <h1>{stage.title}</h1>
          </div>
          <span className="defense-wave-badge">
            WAVE <b>{run.wave}</b>
            <i>/ 5</i>
          </span>
        </div>
        <div className="defense-battle-resources">
          <span>
            <Shield size={16} />
            <b>{Math.max(0, run.hp)}</b>
            <small>/{run.maxHp}</small>
            <i className="defense-hp-track">
              <em
                style={{ width: `${Math.max(0, (run.hp / run.maxHp) * 100)}%` }}
              />
            </i>
          </span>
          <span>
            <Coins size={16} />
            <b>{run.coins}</b>
            <small>金币</small>
          </span>
          <span>
            <Zap size={16} />
            <b>{run.energy}</b>
            <small>能量</small>
          </span>
        </div>
        <div
          className={`defense-field defense-biome-${stage.biome} ${battle && !paused ? "is-running" : ""}`}
          aria-label={`第${run.wave}波战场，${run.enemies.length}个敌人`}
        >
          <div className="defense-field-sky" aria-hidden="true">
            <i />
            <i />
            <i />
            <b>✦</b>
            <span>✧</span>
          </div>
          <div className="defense-lanes" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          <div className="defense-spawn-label">
            {battle
              ? run.wave === 5
                ? "首领正在接近"
                : "敌袭前线"
              : "准备你的防线"}
          </div>
          {run.enemies.map((enemy) => (
            <div
              key={enemy.id}
              role="img"
              aria-label={`${enemyNames[enemy.kind]}，生命${enemy.hp}/${enemy.maxHp}`}
              data-enemy-id={enemy.id}
              className={`defense-enemy ${enemy.slowUntil > run.tick ? "is-frozen" : ""} ${enemy.burnUntil > run.tick ? "is-burning" : ""} ${enemy.kind === "boss" ? "is-boss" : ""}`}
              style={{
                left: `${((enemy.lane + 0.5) / 3) * 100}%`,
                top: `${9 + (enemy.position / 1000) * 66}%`,
              }}
            >
              <EnemyArt kind={enemy.kind} />
              {enemy.kind === "boss" && (
                <span
                  className="defense-boss-state"
                  aria-label={`首领状态：${bossState(run.stage, run.tick)}`}
                >
                  {bossState(run.stage, run.tick)}
                </span>
              )}
              <span className="defense-enemy-hp">
                <i
                  style={{
                    width: `${Math.max(0, (enemy.hp / enemy.maxHp) * 100)}%`,
                  }}
                />
              </span>
            </div>
          ))}
          {run.effects.map((effect) => (
            <span
              key={effect.id}
              className={`defense-fx defense-fx-${effect.kind}`}
              style={{
                left: `${((effect.lane + 0.5) / 3) * 100}%`,
                top: `${9 + (effect.position / 1000) * 66}%`,
              }}
              aria-hidden="true"
            >
              {effect.kind === "shot"
                ? "✦"
                : effect.kind === "freeze"
                  ? "❄"
                  : effect.kind === "heal"
                    ? "+"
                    : effect.kind === "supply"
                      ? "✧"
                      : "✹"}
              {effect.damage && <small>{effect.damage}</small>}
            </span>
          ))}
          {!battle && (
            <div className="defense-field-waiting">
              <span>✦</span>
              <p>
                {run.phase === "draft"
                  ? "一件遗物，一种新可能。"
                  : "英雄就位后，迎接下一波。"}
              </p>
            </div>
          )}
          <div className="defense-wall" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <span>BEACON GATE</span>
          </div>
          {battle && paused && (
            <div className="defense-pause-overlay">
              <Pause size={30} />
              <h2>战局暂停，慢慢想。</h2>
              <p>调整阵容，读一遍指令，再决定下一步。</p>
              <button
                className="defense-button"
                aria-label="继续战斗"
                onClick={() => onPauseChange(false)}
                disabled={suspended}
              >
                <Play size={16} />
                继续战斗
              </button>
            </div>
          )}
        </div>
        <div className="defense-formation" aria-label="英雄阵容">
          {run.board.map((hero, index) => (
            <button
              key={index}
              data-slot={index}
              aria-label={`阵位${index + 1}：${hero ? `${defenseHeroes[hero.kind].name}，${hero.rank}星` : "空位"}`}
              aria-pressed={selection === index}
              className={`defense-slot ${hero ? `defense-slot-${hero.kind}` : "is-empty"} ${selection === index ? "is-selected" : ""}`}
              onClick={() => void chooseSlot(index)}
              disabled={blocked}
            >
              <small>
                {(index % 3) + 1} 路 · {index < 3 ? "前" : "后"}
              </small>
              {hero ? (
                <>
                  <HeroArt kind={hero.kind} rank={hero.rank} />
                  <span className="defense-hero-stars">
                    {"★".repeat(hero.rank)}
                  </span>
                  <b>{defenseHeroes[hero.kind].english}</b>
                </>
              ) : (
                <>
                  <Plus size={23} />
                  <span>点选空位</span>
                </>
              )}
            </button>
          ))}
        </div>
        <div className="defense-formation-tools">
          <div aria-live="polite">
            {selected ? (
              <>
                <strong>
                  {defenseHeroes[selected.kind].name} · {selected.rank}星
                </strong>
                <small>
                  再点同种同星英雄可合成；点空位移动，点其他英雄换位。三星为满星。
                </small>
              </>
            ) : (
              <>
                <strong>
                  {selection === null
                    ? "点选两名英雄，合成或换位。"
                    : `已选择阵位${selection + 1}`}
                </strong>
                <small>
                  前两名为{firstHero}，第三名为{thirdHero}
                  ；之后三职业等概率。同种同星可合成。
                </small>
              </>
            )}
          </div>
          <button
            className="defense-button defense-summon"
            aria-label="召唤英雄 · 60金币"
            disabled={blocked || run.coins < 60 || summonSlot < 0}
            onClick={() =>
              void onAction({ type: "summon", slot: summonSlot, runId: run.id })
            }
          >
            <Plus size={16} />
            <span>
              召唤英雄
              <small>
                <Coins size={12} />
                60
              </small>
            </span>
          </button>
        </div>
      </section>
      <aside className="defense-command-column">
        {!battle && (
          <section className="defense-rule-preview" aria-label="本关敌情">
            <span className="defense-eyebrow">KNOW THE NEXT WAVE</span>
            <h2>{rule.title}</h2>
            <p className="defense-wave-preview">
              第{run.wave}波 · {waveEnemyCount(run.wave)}名敌人
              {run.wave === 5 ? " · 包含首领" : ""}
            </p>
            <p>{rule.description}</p>
            <small>
              队长：{captain.name} · {captain.description}
            </small>
          </section>
        )}
        {run.phase === "draft" ? (
          <section className="defense-draft" aria-label="三选一遗物">
            <span className="defense-eyebrow">CHOOSE YOUR PATH</span>
            <h2>三件遗物，选一种可能。</h2>
            <p>本局持续生效。挑选能配合现有英雄的能力，走出自己的流派。</p>
            <div>
              {run.offered.map((id) => {
                const relic = defenseRelics.find((r) => r.id === id);
                return (
                  relic && (
                    <button
                      className={`defense-relic defense-relic-${relic.branch}`}
                      key={id}
                      aria-label={`选择遗物：${relic.name}`}
                      disabled={blocked}
                      onClick={() =>
                        void onAction({
                          type: "draft",
                          relicId: id,
                          runId: run.id,
                        })
                      }
                    >
                      <span className="defense-relic-icon">
                        {branchIcons[relic.branch] ?? "✦"}
                      </span>
                      <div>
                        <small>{relic.english}</small>
                        <h3>{relic.name}</h3>
                        <p>{relic.description}</p>
                      </div>
                      <ArrowRight size={17} />
                    </button>
                  )
                );
              })}
            </div>
          </section>
        ) : (
          <section className="defense-orders" aria-label="英文战术指令">
            <div className="defense-orders-heading">
              <div>
                <span className="defense-eyebrow">YOUR WORDS, REAL IMPACT</span>
                <h2>指挥官，现在由你决定。</h2>
              </div>
              <Zap size={20} />
            </div>
            <p>
              四条指令都有实际作用。根据敌群、生命和金币选择，用英语改变战局。
            </p>
            <label className="defense-chinese-toggle">
              <input
                type="checkbox"
                checked={state.chinese}
                disabled={blocked}
                onChange={(event) =>
                  void onAction({
                    type: "chinese",
                    value: event.target.checked,
                  })
                }
              />
              显示中文辅助
            </label>
            <div className="defense-command-grid">
              {cards.map((card) => {
                const Icon = commandIcons[card.id];
                return (
                  <article
                    className={`defense-command defense-command-${card.id}`}
                    key={card.id}
                  >
                    <button
                      className="defense-cast"
                      data-command={card.id}
                      aria-label={`施放指令：${card.english}`}
                      disabled={
                        blocked ||
                        paused ||
                        !battle ||
                        run.energy < cost ||
                        run.tick - run.castAt < 2 ||
                        ((card.id === "strike" || card.id === "freeze") &&
                          run.enemies.length === 0) ||
                        (card.id === "repair" && run.hp >= run.maxHp)
                      }
                      onClick={() =>
                        void onAction({
                          type: "cast",
                          command: card.id,
                          runId: run.id,
                        })
                      }
                    >
                      <span className="defense-command-symbol">
                        <Icon size={21} />
                      </span>
                      <span>
                        <strong>{card.english}</strong>
                        {state.chinese && <small>{card.meaning}</small>}
                      </span>
                      <i>
                        <Zap size={11} />
                        {cost}
                      </i>
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        )}
        {run.phase === "prepare" && (
          <div className="defense-next-wave">
            <span className="defense-eyebrow">TAKE YOUR TIME</span>
            <p>
              {run.board.some(Boolean)
                ? "阵容准备好了吗？先合成、换位，或攒金币等待下一波。"
                : "先召唤英雄，再迎接敌袭。英雄会自动守住自己的路线。"}
            </p>
            <button
              className="defense-button"
              aria-label={`开始第${run.wave}波`}
              disabled={blocked || !run.board.some(Boolean)}
              onClick={async () => {
                if (await onAction({ type: "wave", runId: run.id }))
                  onPauseChange(false);
              }}
            >
              <Play size={16} />
              开始第{run.wave}波<ArrowRight size={16} />
            </button>
          </div>
        )}
        {battle && !paused && (
          <div className="defense-live-tip">
            <span className="defense-live-dot" />
            自动战斗进行中<span>随时暂停再做决定</span>
          </div>
        )}
        <details
          className="defense-tactical-guide"
          open={run.phase === "prepare"}
        >
          <summary
            onClick={(event) => {
              if (
                battle &&
                !event.currentTarget.parentElement?.hasAttribute("open")
              )
                onPauseChange(true);
            }}
          >
            玩法与指令说明 · {run.relics.length}件遗物
          </summary>
          <div className="defense-guide-content">
            <p className="defense-guide-formation">
              点选英雄，再点同种同星英雄合成升星；点空位移动，点其他英雄换位。前两次召唤为
              {firstHero}，第三次为{thirdHero}
              ，之后三职业等概率出现。英雄会优先攻击本路敌人，无本路目标时支援其他路线。
            </p>
            {battle && (
              <section className="defense-rule-preview" aria-label="本关敌情">
                <h2>{rule.title}</h2>
                <p>{rule.description}</p>
                <small>
                  队长：{captain.name} · {captain.description}
                </small>
              </section>
            )}
            <div className="defense-command-explanations">
              {cards.map((card) => (
                <article key={card.id}>
                  <div>
                    <strong>{card.english}</strong>
                    {state.chinese && <span>{card.meaning}</span>}
                    <p>{card.description}</p>
                  </div>
                  <button
                    aria-label={`收听指令：${card.english}`}
                    disabled={blocked}
                    onClick={() => speak(card.english, notify)}
                  >
                    <Volume2 size={18} />
                  </button>
                </article>
              ))}
            </div>
            <small className="defense-command-hint">
              每击退敌人获得金币，波间恢复能量。指令有短暂冷却，不需要对着麦克风才能施放。
            </small>
            <div className="defense-current-build">
              <button
                className="defense-link"
                aria-expanded={showRelics}
                onClick={() => setShowRelics(!showRelics)}
              >
                <Sparkles size={14} />
                本局构筑 · {run.relics.length}件遗物
                <Eye size={14} />
              </button>
              {showRelics && (
                <div>
                  {run.relics.length ? (
                    run.relics.map((id, index) => {
                      const relic = defenseRelics.find((r) => r.id === id);
                      return (
                        relic && (
                          <p key={`${id}-${index}`}>
                            <strong>{relic.name}</strong>
                            {relic.description}
                          </p>
                        )
                      );
                    })
                  ) : (
                    <p>选择第一件遗物，开始构筑。</p>
                  )}
                </div>
              )}
            </div>
            <div className="defense-rules-note">
              <Shield size={16} />
              <p>
                敌人抵达城门会造成伤害。守过5波即获胜；第5波会出现首领。没有体力消耗，可以反复尝试阵容。
              </p>
            </div>
          </div>
        </details>
      </aside>
    </div>
  );
}
