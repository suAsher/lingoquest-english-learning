import { Check, Shield, Swords } from "lucide-react";
import { defenseCaptains, defenseDifficulties } from "../defense/catalog";
import type { DefenseState, Difficulty, HeroKind } from "../defense/types";
import { HeroArt } from "../defense/DefenseArt";

export interface ExpeditionChoice {
  captain: HeroKind;
  difficulty: Difficulty;
}
export function canChooseStage(
  state: DefenseState,
  stage: number,
  difficulty: Difficulty,
) {
  if (difficulty === "story") return stage <= state.cleared.length + 1;
  if (difficulty === "veteran") return state.cleared.includes(stage);
  return (state.stars?.[`${stage}:veteran`] ?? 0) > 0;
}
export function stageLockReason(difficulty: Difficulty) {
  return difficulty === "story"
    ? "守住上一座星岛后开启"
    : difficulty === "veteran"
      ? "先完成本关故事难度"
      : "先完成本关进阶难度";
}
export default function DefenseSetup({
  choice,
  disabled,
  onChoice,
}: {
  choice: ExpeditionChoice;
  disabled: boolean;
  onChoice: (choice: ExpeditionChoice) => void;
}) {
  return (
    <section className="defense-expedition-setup" aria-label="远征配置">
      <div className="defense-section-title">
        <div>
          <span className="defense-eyebrow">YOUR TEAM, YOUR STRATEGY</span>
          <h2>这一次，带谁出发？</h2>
        </div>
      </div>
      <div
        className="defense-captain-options"
        role="group"
        aria-label="选择远征队长"
      >
        {defenseCaptains.map((captain) => (
          <button
            key={captain.id}
            disabled={disabled}
            aria-label={`选择队长：${captain.name}`}
            aria-pressed={choice.captain === captain.id}
            onClick={() => onChoice({ ...choice, captain: captain.id })}
          >
            <HeroArt kind={captain.id} rank={2} />
            <div>
              <span>{captain.english}</span>
              <strong>{captain.name}</strong>
              <p>{captain.description}</p>
            </div>
            {choice.captain === captain.id && <Check size={16} />}
          </button>
        ))}
      </div>
      <div
        className="defense-difficulty-options"
        role="group"
        aria-label="选择远征难度"
      >
        {defenseDifficulties.map((difficulty) => (
          <button
            key={difficulty.id}
            disabled={disabled}
            aria-label={`选择远征难度：${difficulty.title}`}
            aria-pressed={choice.difficulty === difficulty.id}
            onClick={() => onChoice({ ...choice, difficulty: difficulty.id })}
          >
            {difficulty.id === "story" ? (
              <Shield size={17} />
            ) : (
              <Swords size={17} />
            )}
            <div>
              <strong>{difficulty.title}</strong>
              <small>{difficulty.description}</small>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
