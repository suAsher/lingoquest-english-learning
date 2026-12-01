import { createContext, useContext } from "react";
import type { Progress } from "../learning/types";

/**
 * How much Chinese the main-line pages show. "zh" keeps Chinese glosses and prompts;
 * "en" puts English definitions and prompts first, with Chinese one tap away.
 */
export type Support = "zh" | "en";

export interface StudyPrefs {
  support: Support;
}

const INVALID = "学习偏好格式无效，请保留备份后重试。";

export function parseStudyPrefs(value: unknown): StudyPrefs {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    !["zh", "en"].includes((value as { support?: unknown }).support as string)
  )
    throw new Error(INVALID);
  return { support: (value as StudyPrefs).support };
}

/** Until the learner chooses, follow the level test: English-first once the first 1,000 words are known by sight. */
export function recommendedSupport(progress: Progress): Support {
  const placement = progress.vocab?.placements.at(-1);
  return placement && placement.startRank > 1000 ? "en" : "zh";
}

export const getSupport = (progress: Progress): Support =>
  progress.prefs?.support ?? recommendedSupport(progress);

export const setSupport = (progress: Progress, support: Support): Progress => ({
  ...progress,
  prefs: { ...progress.prefs, support },
});

export function SupportSwitch({
  progress,
  onChange,
}: {
  progress: Progress;
  onChange: (support: Support) => void;
}) {
  const current = getSupport(progress);
  const chosen = Boolean(progress.prefs);
  return (
    <div className="lq-support">
      <div className="lq-chips" role="group" aria-label="中文辅助">
        {(
          [
            ["zh", "中文辅助"],
            ["en", "英文为主"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={current === value}
            className={current === value ? "is-current" : undefined}
            onClick={() => onChange(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <small>
        {current === "en"
          ? "释义、题目和提示先用英文，中文点一下才显示。"
          : "释义、题目和提示用中文。"}
        {!chosen && "（按定级结果自动选择，可随时改）"}
      </small>
    </div>
  );
}

/** Lets deep exercise components read the mode without threading it through every prop list. */
export const SupportContext = createContext<Support>("zh");
export const useSupport = () => useContext(SupportContext);
