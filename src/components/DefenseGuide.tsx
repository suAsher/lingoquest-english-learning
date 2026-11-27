import { useState } from "react";
import { Check, Compass, RotateCcw, X } from "lucide-react";
import type { AdventureState, GuideStep } from "../adventure/types";
const steps: { id: GuideStep; title: string; body: string }[] = [
  {
    id: "summon",
    title: "先召唤两名英雄",
    body: "选择遗物后，点两次“召唤英雄”。前两名同职业，可以马上体验合成。",
  },
  {
    id: "merge",
    title: "把两名同星英雄合成",
    body: "先点一名英雄，再点同种同星的另一名。升星会腾出阵位，再补上队友。",
  },
  {
    id: "wave",
    title: "准备好后，开始第一波",
    body: "英雄会自动攻击。你可以换位、继续召唤，也可以随时暂停思考。",
  },
  {
    id: "command",
    title: "根据战况，施放一句英文指令",
    body: "攻击、减速、修复或补给都有实际效果。先看当前需要，再选择指令。",
  },
  {
    id: "camp",
    title: "在营地，把需求说清楚",
    body: "守过第2波后会遇到营地伙伴。完成两轮生活英语回应，选一种补给继续远征。",
  },
];
export default function DefenseGuide({
  adventure,
  busy,
  compact = false,
  onDismiss,
}: {
  adventure: AdventureState;
  busy: boolean;
  compact?: boolean;
  onDismiss?: (value: boolean) => Promise<boolean>;
}) {
  const [saving, setSaving] = useState(false),
    [issue, setIssue] = useState("");
  const [manual, setManual] = useState(false);
  const next = steps.find((step) => !adventure.guideSteps.includes(step.id));
  const save = async (value: boolean) => {
    if (saving || busy || !onDismiss) return;
    setSaving(true);
    setIssue("");
    try {
      if (!(await onDismiss(value)))
        setIssue("引导偏好还没有保存，请再试一次。");
      else setManual(!value);
    } catch {
      setIssue("引导偏好还没有保存，请再试一次。");
    } finally {
      setSaving(false);
    }
  };
  if ((adventure.guideDismissed || !next) && !manual)
    return (
      <div className="defense-guide-reopen">
        <button
          className="defense-link"
          disabled={busy || saving || !onDismiss}
          aria-label="重新查看引导"
          onClick={() => void save(false)}
        >
          <RotateCcw size={13} />
          远征操作指南
        </button>
        {issue && <p role="alert">{issue}</p>}
      </div>
    );
  if (!next)
    return (
      <section className="defense-manual" aria-label="远征操作手册">
        <header>
          <strong>首次远征已走通，随时回来重看。</strong>
          <button
            aria-label="关闭操作手册"
            disabled={busy || saving}
            onClick={() => setManual(false)}
          >
            <X size={16} />
          </button>
        </header>
        <ol>
          {steps.map((step) => (
            <li key={step.id}>
              <strong>{step.title}</strong>
              <p>{step.body}</p>
            </li>
          ))}
        </ol>
      </section>
    );
  return (
    <section
      className={`defense-first-guide ${compact ? "is-compact" : ""}`}
      aria-label="首次远征引导"
    >
      <Compass size={18} />
      <div>
        <span>实际操作引导 · {adventure.guideSteps.length}/5</span>
        <strong>{next.title}</strong>
        {!compact && <p>{next.body}</p>}
        <div className="defense-guide-steps" aria-label="已完成的引导操作">
          {steps.map((step) => (
            <i
              key={step.id}
              className={
                adventure.guideSteps.includes(step.id) ? "is-done" : ""
              }
              title={step.title}
            >
              {adventure.guideSteps.includes(step.id) && <Check size={9} />}
            </i>
          ))}
        </div>
      </div>
      <button
        aria-label="暂时收起引导"
        disabled={busy || saving || !onDismiss}
        onClick={() => void save(true)}
      >
        <X size={16} />
      </button>
      {issue && <p role="alert">{issue}</p>}
    </section>
  );
}
