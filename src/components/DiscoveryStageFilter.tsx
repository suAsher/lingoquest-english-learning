import { curriculumStages, type CurriculumStageId } from "../curriculum/stages";

export type DiscoveryStage = CurriculumStageId | "all";

/** Shared material difficulty filters; these labels do not rate the learner. */
export default function DiscoveryStageFilter({
  label,
  selected,
  onChange,
}: {
  label: string;
  selected: DiscoveryStage;
  onChange: (stage: DiscoveryStage) => void;
}) {
  return (
    <div className="discovery-stage-filter" role="group" aria-label={label}>
      <button aria-pressed={selected === "all"} onClick={() => onChange("all")}>
        全部阶段
      </button>
      {curriculumStages.map((stage) => (
        <button
          key={stage.id}
          aria-pressed={selected === stage.id}
          onClick={() => onChange(stage.id)}
        >
          {stage.title}
        </button>
      ))}
    </div>
  );
}
