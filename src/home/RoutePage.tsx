import { useEffect, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { ReportLink } from "../account/report-problem";
import type { Progress } from "../learning/types";
import { CHALLENGE_HINT_NOTICE } from "../study/challenge";
import { grammarSlip, slipText } from "../study/grammar";
import KeepAnswer from "../study/KeepAnswer";
import type { PartCheck } from "../study/negotiate-check";
import {
  answerFinal,
  applyRoute,
  nextRouteStep,
  routeKept,
  routeParts,
  routeReport,
  routeResults,
  routeSteps,
  sentencesShort,
  type RouteEvent,
  type RouteInput,
  type RouteStep,
} from "../study/route";
import type { ContinueTo, SaveStudy } from "./Starter";

/** Unsent text stays in memory while the app is open. It is never written to storage. */
const drafts = new Map<string, string[]>();

interface Shared {
  progress: Progress;
  profileId: string;
  update: SaveStudy;
  open: (target: ContinueTo) => void;
  onChallenge: () => void;
}

/** Seven workplace tasks. The list and each task are separate places, kept by the caller. */
export default function RoutePage({
  stepId,
  go,
  back,
  ...shared
}: Shared & {
  stepId?: string;
  go: (stepId?: string) => void;
  back: () => void;
}) {
  const step = routeSteps.find((item) => item.id === stepId);
  return step ? (
    <StepPage key={step.id} step={step} go={go} {...shared} />
  ) : (
    <Overview
      progress={shared.progress}
      go={go}
      back={back}
      onChallenge={shared.onChallenge}
    />
  );
}

function Overview({
  progress,
  go,
  back,
  onChallenge,
}: {
  progress: Progress;
  go: (stepId: string) => void;
  back: () => void;
  onChallenge: () => void;
}) {
  const report = routeReport(progress);
  const { current, done, hinted } = report;
  const final = report.steps[report.steps.length - 1];
  const results = routeResults(progress);
  return (
    <div className="lq-page growth-page">
      <button type="button" className="lq-back" onClick={back}>
        ← 我的成长
      </button>
      <header className="lq-heading">
        <h1>职场路线</h1>
        <p>
          从入职第一天到和客户协商，共七次任务。每次听或读一点，再自己说一件事。可以先跳过，随时回来。
        </p>
      </header>
      <section className="lq-card" aria-label="进度">
        {report.finished ? (
          <>
            <h2>七次任务都做完了</h2>
            <p>
              没看提示完成 {done - hinted} 次
              {hinted > 0 && `，看了提示 ${hinted} 次`}。综合挑战：{final.text}
              。
            </p>
            <p className="lq-note">
              做完路线不等于都记住了。过几天再做一道「换个情境试试」，看看还能不能自己说。
            </p>
            <div className="lq-actions">
              <button
                type="button"
                className="lq-secondary"
                onClick={onChallenge}
              >
                换个情境试试
              </button>
            </div>
          </>
        ) : (
          <>
            <h2>
              已完成 {done} / {routeSteps.length}
            </h2>
            {current && (
              <div className="lq-actions">
                <button
                  type="button"
                  className="lq-primary"
                  onClick={() => go(current.step.id)}
                >
                  {done || report.started ? "接着做" : "从第一次开始"}：
                  {current.step.title}
                </button>
              </div>
            )}
          </>
        )}
      </section>
      <ol className="lq-card growth-rows route-list" aria-label="七次任务">
        {report.steps.map(({ step, status, text }, index) => (
          <li key={step.id}>
            <button type="button" onClick={() => go(step.id)}>
              <i className={`is-${status}`} aria-hidden="true">
                {status === "done" ? <Check size={16} /> : index + 1}
              </i>
              <span>
                <strong>{step.title}</strong>
                <span>{step.goal}</span>
                <small>{text}</small>
              </span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>
      {results.length > 0 && (
        <section className="lq-card week-part" aria-label="每次的结果">
          <h2>每次的结果</h2>
          {results.map(({ id, title, first, last, tries }) => (
            <p key={id}>
              <strong>{title}</strong> 第一次 {first.day}：{first.text}
              {last &&
                `。最近一次 ${last.day}：${last.text}（一共交过 ${tries} 次）`}
            </p>
          ))}
        </section>
      )}
    </div>
  );
}

interface Result {
  texts: string[];
  checks: PartCheck[] | null;
}

function StepPage({
  step,
  progress,
  profileId,
  update,
  open,
  go,
  onChallenge,
}: Shared & { step: RouteStep; go: (stepId?: string) => void }) {
  const index = routeSteps.indexOf(step);
  const entry = progress.route?.items[step.id];
  const view = routeReport(progress).steps[index];
  const next = nextRouteStep(progress, step.id);
  const key = `${profileId}:${step.id}`;
  const parts = step.kind === "parts" ? routeParts : null;
  const [texts, setTexts] = useState(
    () => drafts.get(key) ?? (parts ? parts.map(() => "") : [""]),
  );
  const [result, setResult] = useState<Result | null>(null);
  /** Practising a task that already has its first result. */
  const [again, setAgain] = useState(Boolean(entry?.first));
  const [practiceHint, setPracticeHint] = useState(false);
  const [asking, setAsking] = useState(false);
  const [short, setShort] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const hint = again ? practiceHint : Boolean(entry?.hint);
  const filled = texts.every((text) => /[A-Za-z]/.test(text));

  const save = async (event: RouteEvent) => {
    if (busy) return false;
    const now = new Date().toISOString();
    setBusy(true);
    setError("");
    try {
      if (
        await update((latest) => ({
          ...latest,
          route: applyRoute(latest.route, event, now),
        }))
      )
        return true;
    } catch {
      // Reported below. The text stays in the box.
    } finally {
      setBusy(false);
    }
    setError("没有保存成功，内容还在，请再试一次。");
    return false;
  };
  useEffect(() => {
    window.scrollTo?.({ top: 0, behavior: "instant" });
    // Remembers the place. Losing this one is harmless, so it is not reported.
    if (!entry?.first)
      void update((latest) => ({
        ...latest,
        route: applyRoute(latest.route, { type: "open", id: step.id }),
      })).catch(() => false);
    // Only when the task opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const write = (at: number, value: string) => {
    const changed = texts.map((text, i) => (i === at ? value : text));
    drafts.set(key, changed);
    setTexts(changed);
    setShort(0);
  };
  const showHint = async () => {
    if (again) return setPracticeHint(true);
    if (!asking) return setAsking(true);
    if (await save({ type: "hint", id: step.id })) setAsking(false);
  };
  const submit = async () => {
    if (!filled || result) return;
    const written = texts.map((text) => text.trim());
    const judged = parts ? answerFinal(written) : null;
    if (!judged && !short) {
      // Said once. A shorter answer can still be handed in.
      const missing = sentencesShort(step, written[0]);
      if (missing) return setShort(missing);
    }
    if (!(await save(judged?.event ?? { type: "answer", id: step.id }))) return;
    drafts.delete(key);
    setResult({ texts: written, checks: judged?.checks ?? null });
    window.scrollTo?.({ top: 0, behavior: "instant" });
  };
  const onward = () => go(next?.step.id);
  const finished = ({ type, id }: RouteInput) =>
    type === "episode"
      ? Boolean(progress.listen?.episodes[id]?.done)
      : progress.reader?.passages[id]?.step === "summary";
  const answer = result?.texts.join(" ") ?? "";
  const slip = answer ? grammarSlip(answer) : null;
  const passed =
    result?.checks?.filter(({ verdict }) => verdict === "pass").length ?? 0;
  const latest = progress.route?.items[step.id]?.self;

  return (
    <div className="lq-page growth-page">
      <button type="button" className="lq-back" onClick={() => go()}>
        ← 职场路线
      </button>
      <header className="lq-heading">
        <span className="lq-eyebrow">
          第 {index + 1} / {routeSteps.length} 次
        </span>
        <h1>{step.title}</h1>
        <p>{step.goal}</p>
      </header>

      {!result && step.inputs.length > 0 && (
        <ul className="lq-card growth-rows" aria-label="先听或先读">
          {step.inputs.map((input) => (
            <li key={input.id}>
              <button
                type="button"
                onClick={() =>
                  open(
                    input.type === "episode"
                      ? { episode: input.id }
                      : { passage: input.id },
                  )
                }
              >
                <span>
                  <small>{input.type === "episode" ? "先听" : "先读"}</small>
                  <strong>《{input.title}》</strong>
                </span>
                {finished(input) && <small>已完成</small>}
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {step.kind === "invite" ? (
        <section className="lq-card challenge-task" aria-label="任务">
          <small>再说</small>
          <h2>{step.prompt}</h2>
          {view.status === "done" && <p role="status">{view.text}</p>}
          <div className="lq-actions">
            <button
              type="button"
              className={view.status === "done" ? "lq-secondary" : "lq-primary"}
              onClick={onChallenge}
            >
              {view.status === "done" ? "看结果" : "去写邀约"}
            </button>
            {view.status === "done" && next && (
              <button type="button" className="lq-primary" onClick={onward}>
                下一次：{next.step.title}
              </button>
            )}
          </div>
        </section>
      ) : !result ? (
        <section className="lq-card challenge-task" aria-label="任务">
          <small>{again ? "再做一次 · 不改变第一次的结果" : "再说"}</small>
          <h2>{step.prompt}</h2>
          {texts.map((text, i) => (
            <label key={parts?.[i].id ?? "own"} className="route-field">
              {parts && (
                <span>
                  {i + 1}. {parts[i].cue}
                </span>
              )}
              <textarea
                aria-label={parts ? parts[i].label : "我的回答"}
                lang="en"
                rows={parts ? 2 : 4}
                maxLength={parts ? 300 : 900}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder={parts ? parts[i].label : "用英文写下你会怎么说"}
                value={text}
                onChange={(event) => write(i, event.target.value)}
              />
            </label>
          ))}
          {hint && <p className="challenge-hint">{step.hint}</p>}
          {asking && !hint && (
            <p role="status" className="lq-note">
              {CHALLENGE_HINT_NOTICE}
            </p>
          )}
          {short > 0 && (
            <p role="status" className="lq-note">
              题目要 {step.sentences} 句左右，还差 {short}{" "}
              句。可以补上，也可以直接再点一次提交。
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="lq-actions">
            <button
              type="button"
              className="lq-primary"
              disabled={busy || !filled}
              onClick={() => void submit()}
            >
              提交
            </button>
            {!hint && (
              <button
                type="button"
                className="lq-secondary"
                disabled={busy}
                onClick={() => void showHint()}
              >
                {asking ? "仍然看提示" : "给我提示"}
              </button>
            )}
          </div>
          <p className="lq-note">只看文字，不录音。写的内容默认不保存。</p>
        </section>
      ) : (
        <section className="lq-card challenge-task" aria-label="结果">
          {result.checks ? (
            <>
              <h2>
                说清了 {passed} / {routeParts.length} 项
              </h2>
              {routeParts.map(({ id, label, sample }, i) => {
                const { verdict, message } = result.checks![i];
                return (
                  <div key={id} className="route-part">
                    <ul className="challenge-checks">
                      <li
                        className={
                          verdict === "pass"
                            ? "is-ok"
                            : verdict === "unsure"
                              ? undefined
                              : "is-miss"
                        }
                      >
                        {verdict === "pass"
                          ? "✓ "
                          : verdict === "unsure"
                            ? "待确认："
                            : "要改："}
                        {label}
                      </li>
                    </ul>
                    <strong lang="en" className="challenge-own">
                      {result.texts[i]}
                    </strong>
                    <p>{message}</p>
                    <small>
                      一种说法：<span lang="en">{sample}</span>
                    </small>
                  </div>
                );
              })}
            </>
          ) : (
            <>
              <small>你写的</small>
              <strong lang="en" className="challenge-own">
                {answer}
              </strong>
              {slip && <p role="status">{slipText(slip)}</p>}
              <small>自己对照一下</small>
              <ul className="route-points">
                {step.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              <small>一种说法</small>
              <p lang="en">{step.sample}</p>
              <div className="lq-actions" role="group" aria-label="自己判断">
                {[true, false].map((ok) => (
                  <button
                    key={String(ok)}
                    type="button"
                    className="lq-secondary"
                    aria-pressed={latest === ok}
                    disabled={busy}
                    onClick={() => void save({ type: "self", id: step.id, ok })}
                  >
                    {ok ? "都说到了" : "还要改"}
                  </button>
                ))}
              </div>
              <p className="lq-note">
                这是开放题，由你自己判断，不算作独立达标。
              </p>
            </>
          )}
          <KeepAnswer
            key={answer}
            profile={profileId}
            entry={routeKept(step, answer, progress.route?.items[step.id])}
          />
          {error && <p role="alert">{error}</p>}
          <div className="lq-actions">
            <button type="button" className="lq-primary" onClick={onward}>
              {next ? `下一次：${next.step.title}` : "回到路线"}
            </button>
            {!(result.checks && passed === routeParts.length) && (
              <button
                type="button"
                className="lq-secondary"
                onClick={() => {
                  setAgain(true);
                  setPracticeHint(false);
                  setResult(null);
                }}
              >
                改一改再提交
              </button>
            )}
          </div>
          <ReportLink where={`职场路线 · ${step.title}`} />
        </section>
      )}
      {!result && view.status === "todo" && (
        <button
          type="button"
          className="text-button"
          disabled={busy}
          onClick={async () => {
            if (await save({ type: "skip", id: step.id })) onward();
          }}
        >
          先跳过这一次
        </button>
      )}
    </div>
  );
}
