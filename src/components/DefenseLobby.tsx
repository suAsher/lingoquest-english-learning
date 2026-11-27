import {
  ArrowRight,
  ChevronRight,
  Diamond,
  Flag,
  Heart,
  Lock,
  Shield,
  Sparkles,
  Swords,
  Zap,
} from "lucide-react";
import {
  defenseHeroes,
  defenseStages,
  defenseDifficulties,
} from "../defense/catalog";
import { useState } from "react";
import type { AdventureState } from "../adventure/types";
import DefenseSetup, {
  canChooseStage,
  stageLockReason,
  type ExpeditionChoice,
} from "./DefenseSetup";
import DefenseJournal from "./DefenseJournal";
import { getUpgradeCost } from "../defense/engine";
import type {
  DefenseAction,
  DefenseState,
  HeroKind,
  UpgradeId,
} from "../defense/types";
import { HeroArt, PlanetArt } from "../defense/DefenseArt";

interface Props {
  state: DefenseState;
  busy: boolean;
  onStart: (stage: number, choice?: ExpeditionChoice) => void;
  onResume: () => void;
  onAction: (action: DefenseAction) => Promise<boolean>;
  adventure?: AdventureState;
}
const upgrades: {
  id: UpgradeId;
  name: string;
  english: string;
  description: string;
  icon: typeof Swords;
}[] = [
  {
    id: "power",
    name: "星火训练",
    english: "POWER",
    description: "每级提升英雄基础伤害；新一局生效。",
    icon: Swords,
  },
  {
    id: "wall",
    name: "灯塔工事",
    english: "FORTIFY",
    description: "每级提高城门生命上限；新一局生效。",
    icon: Shield,
  },
  {
    id: "focus",
    name: "星能研习",
    english: "FOCUS",
    description: "每级增加开局能量；新一局生效。",
    icon: Zap,
  },
];
export default function DefenseLobby({
  state,
  busy,
  onStart,
  onResume,
  onAction,
  adventure,
}: Props) {
  const [choice, setChoice] = useState<ExpeditionChoice>({
    captain: state.run?.captain ?? "ranger",
    difficulty: state.run?.difficulty ?? "story",
  });
  const mode = defenseDifficulties.find(
    (item) => item.id === choice.difficulty,
  )!;
  const completedForMode = defenseStages.filter((stage) =>
    choice.difficulty === "story"
      ? state.cleared.includes(stage.id)
      : (state.stars?.[`${stage.id}:${choice.difficulty}`] ?? 0) > 0,
  ).length;
  const unfinished =
    state.run &&
    ["draft", "prepare", "battle", "camp"].includes(state.run.phase);
  return (
    <div className="defense-lobby">
      <section className="defense-lobby-hero">
        <div className="defense-lobby-copy">
          <span className="defense-eyebrow">
            <Sparkles size={13} /> BUILD YOUR OWN DEFENSE
          </span>
          <h1 aria-label="选一座星岛，守住它的光。">
            选一座星岛，
            <br />
            守住它的光。
          </h1>
          <p>
            召唤英雄、合成升星，挑选遗物组成自己的流派。用英文下达指令，让每个决定改变战局。
          </p>
          <div className="defense-feature-tags">
            <span>三路守城</span>
            <span>合成升星</span>
            <span>三选一构筑</span>
          </div>
        </div>
        <div className="defense-lobby-planet" aria-hidden="true">
          <PlanetArt />
          <span className="defense-planet-ring" />
        </div>
      </section>
      {unfinished && (
        <button
          className="defense-resume"
          onClick={onResume}
          disabled={busy}
          aria-label="继续保存的战斗"
        >
          <span className="defense-resume-icon">
            <Flag size={22} />
          </span>
          <span>
            <b>你的防线，还在这里。</b>
            <small>
              第{state.run!.stage}关 · 第{state.run!.wave}/5波 ·
              已保存阵容与遗物
            </small>
          </span>
          <ArrowRight size={20} />
        </button>
      )}
      <DefenseSetup choice={choice} onChoice={setChoice} disabled={busy} />
      <section className="defense-campaign" aria-label="星岛关卡">
        <div className="defense-section-title">
          <div>
            <span className="defense-eyebrow">THE CAMPAIGN</span>
            <h2>八座星岛，各有三种挑战</h2>
          </div>
          <span>
            {mode.title} · {completedForMode} / 8 已守住
          </span>
        </div>
        <div className="defense-stage-grid">
          {defenseStages.map((stage) => {
            const cleared =
                choice.difficulty === "story"
                  ? state.cleared.includes(stage.id)
                  : (state.stars?.[`${stage.id}:${choice.difficulty}`] ?? 0) >
                    0,
              locked = !canChooseStage(state, stage.id, choice.difficulty);
            const stars =
              state.stars?.[`${stage.id}:${choice.difficulty}`] ?? 0;
            return (
              <button
                key={stage.id}
                className={`defense-stage defense-biome-${stage.biome} ${cleared ? "is-cleared" : ""}`}
                aria-label={`开始第${stage.id}关：${stage.title}`}
                disabled={busy || locked}
                onClick={() => onStart(stage.id, choice)}
              >
                <span className="defense-stage-number">
                  {locked ? (
                    <Lock size={14} />
                  ) : (
                    String(stage.id).padStart(2, "0")
                  )}
                </span>
                <span className="defense-stage-island" aria-hidden="true">
                  <i />
                  <b>✦</b>
                  <em />
                </span>
                <span className="defense-stage-words">
                  <small>{stage.english}</small>
                  <strong>{stage.title}</strong>
                  <span>
                    {locked
                      ? stageLockReason(choice.difficulty)
                      : cleared && choice.difficulty === "story"
                        ? `已守住 · 最佳城门 ${state.best[String(stage.id)] ?? 0}`
                        : "5波敌袭 · 最终首领"}
                  </span>
                  <em
                    className="defense-stage-stars"
                    aria-label={`第${stage.id}关${mode.title}星级：${stars}星`}
                  >
                    {"★".repeat(stars)}
                    {"☆".repeat(3 - stars)}
                  </em>
                </span>
                <ChevronRight size={17} />
              </button>
            );
          })}
        </div>
      </section>
      <section className="defense-training" aria-label="永久成长">
        <div className="defense-section-title">
          <div>
            <span className="defense-eyebrow">GROW BETWEEN RUNS</span>
            <h2>把这次成长，带到下一局。</h2>
          </div>
          <span className="defense-shard">
            <Diamond size={15} />
            {state.shards} 碎晶
          </span>
        </div>
        <p className="defense-section-note">
          每关每难度首次胜利获得故事3、进阶4、精英5碎晶；重复胜利1碎晶。失败不扣碎晶，成长只影响守城能力。
        </p>
        {unfinished && (
          <p className="defense-section-note">
            先完成当前战斗，再进行永久成长。
          </p>
        )}
        <div className="defense-upgrade-grid">
          {upgrades.map((upgrade) => {
            const level = state.upgrades[upgrade.id],
              max = level >= 5,
              cost = getUpgradeCost(level);
            return (
              <article className="defense-upgrade" key={upgrade.id}>
                <upgrade.icon size={20} />
                <div>
                  <small>{upgrade.english}</small>
                  <h3>{upgrade.name}</h3>
                  <p>{upgrade.description}</p>
                </div>
                <div
                  className="defense-upgrade-level"
                  aria-label={`${upgrade.name}等级${level}/5`}
                >
                  {Array.from({ length: 5 }, (_, i) => (
                    <i key={i} className={i < level ? "lit" : ""} />
                  ))}
                </div>
                <button
                  className="defense-button defense-button-subtle"
                  aria-label={`升级${upgrade.name} · ${cost}碎晶`}
                  disabled={
                    busy || Boolean(unfinished) || max || state.shards < cost
                  }
                  onClick={() =>
                    void onAction({ type: "upgrade", upgrade: upgrade.id })
                  }
                >
                  {max ? (
                    "已达满级"
                  ) : (
                    <>
                      <Diamond size={13} />
                      {cost} · 升级
                    </>
                  )}
                </button>
              </article>
            );
          })}
        </div>
      </section>
      <DefenseJournal state={state} adventure={adventure} />
      <section className="defense-hero-guide" aria-label="英雄图鉴">
        <div className="defense-section-title">
          <div>
            <span className="defense-eyebrow">MEET YOUR TEAM</span>
            <h2>他们会自动战斗，你来决定阵容。</h2>
          </div>
        </div>
        <div>
          {(Object.keys(defenseHeroes) as HeroKind[]).map((kind) => (
            <article key={kind}>
              <HeroArt kind={kind} rank={1} />
              <div>
                <strong>{defenseHeroes[kind].name}</strong>
                <small>{defenseHeroes[kind].english}</small>
                <p>{defenseHeroes[kind].description}</p>
              </div>
            </article>
          ))}
        </div>
        <p className="defense-section-note">
          <Heart size={13} />{" "}
          每局可随时暂停与续玩。星岛通关不代表英语掌握，生活表达仍需开口练习。
        </p>
      </section>
    </div>
  );
}
