import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { localDate } from "../learning/activity-dates";
import { STANDINGS } from "../learning/evidence";
import type { Progress } from "../learning/types";
import type { GrowthItem, NextStep } from "../study/growth";
import {
  weekReport,
  WEEK_CHOICES,
  type WeekChoice,
  type WeekReport,
} from "../study/week";
import { readDaily } from "../vocab/minutes";
import type { VocabWord } from "../vocab/types";
import { loadWords } from "../vocab/words";
import LearnedCard from "./LearnedCard";

/** Monday to Sunday: what was practised, what changed, and one step to go on with. */
export default function WeekPage({
  progress,
  back,
  openItem,
  onChallenge,
  onResults,
  onRoute,
  onNext,
}: {
  progress: Progress;
  back: () => void;
  openItem: (item: GrowthItem, seen?: boolean) => void;
  onChallenge: () => void;
  /** The results of each try, without opening another task. */
  onResults: () => void;
  onRoute: () => void;
  onNext: (next: NextStep) => void;
}) {
  const today = localDate();
  const reports = useMemo<Record<WeekChoice, WeekReport>>(
    () => ({
      last: weekReport(progress, today, "last", readDaily()),
      this: weekReport(progress, today, "this", readDaily()),
    }),
    [progress, today],
  );
  // Last week is worth a look first, unless there is nothing in it.
  const [choice, setChoice] = useState<WeekChoice>(() =>
    reports.last.days ? "last" : "this",
  );
  const report = reports[choice];
  const { next } = report;
  const [words, setWords] = useState<VocabWord[] | null>(null);
  const needWords = report.solid.length > 0 && !words;
  useEffect(() => {
    if (!needWords) return;
    let active = true;
    loadWords()
      .then((loaded) => {
        if (active) setWords(loaded);
      })
      .catch(() => {
        // The number is still right. Only the list needs the word table.
      });
    return () => {
      active = false;
    };
  }, [needWords]);
  return (
    <div className="lq-page growth-page">
      <button type="button" className="lq-back" onClick={back}>
        ← 我的成长
      </button>
      <header className="lq-heading">
        <h1>每周小结</h1>
      </header>
      <div className="lq-chips" role="group" aria-label="选择哪一周">
        {WEEK_CHOICES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === choice}
            className={item.id === choice ? "is-current" : undefined}
            onClick={() => setChoice(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <section className="lq-card" aria-label="概况">
        <small>
          {report.dates}
          {choice === "this" && " · 截至今天"}
        </small>
        <h2>{report.headline}</h2>
        {report.pair && <p>{report.pair.headline}</p>}
      </section>
      <LearnedCard
        learned={report.learned}
        when={choice === "this" ? "这周" : "上周"}
        openItem={openItem}
        openText={(id) =>
          onNext({ text: "", action: "", target: { type: "reader", id } })
        }
      />
      <section className="lq-card" aria-label="下一步">
        <small>下一步</small>
        <h2>{next.text}</h2>
        <div className="lq-actions">
          <button
            type="button"
            className="lq-primary"
            onClick={() =>
              next.target.type === "challenge"
                ? onChallenge()
                : onNext(next as NextStep)
            }
          >
            {next.action}
          </button>
        </div>
      </section>
      {report.days > 0 && (
        <>
          <section className="lq-card week-part" aria-label="做过的">
            <h2>{choice === "this" ? "本周" : "上周"}做过的</h2>
            {report.effort.map(({ label, text }) => (
              <p key={label}>
                <strong>{label}</strong> {text}
              </p>
            ))}
          </section>
          {report.firm.length > 0 && (
            <section className="lq-card week-part" aria-label="最值得巩固的">
              <h2>接下来最值得巩固的</h2>
              {report.firm.map((item) => (
                <p key={item.key}>
                  {item.title} {item.label}，{STANDINGS[item.standing]}
                </p>
              ))}
            </section>
          )}
          {report.ahead.length > 0 && (
            <section className="lq-card week-part" aria-label="要巩固的">
              <h2>接下来 7 天要巩固的</h2>
              {report.ahead.map((text) => (
                <p key={text}>{text}</p>
              ))}
            </section>
          )}
          {(report.scenes.length > 0 || report.pair) && (
            <section className="lq-card week-part" aria-label="新情景">
              <h2>
                独立做到的新情景 <b>{report.scenes.length}</b>
              </h2>
              <ul className="growth-rows">
                {report.scenes.map(({ id, prompt }) => (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={id.startsWith("invite-") ? onResults : onRoute}
                    >
                      <span>{prompt}</span>
                      <ArrowRight size={18} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
              {!report.pair && <p className="lq-note">还没有可对照的新题。</p>}
              <button
                type="button"
                className="text-button"
                onClick={report.sceneFrom === "route" ? onRoute : onResults}
              >
                看每次的结果 ›
              </button>
            </section>
          )}
          {report.corrected.length > 0 && (
            <section className="lq-card week-part" aria-label="订正">
              <h2>
                订正的题 <b>{report.corrected.length}</b>
              </h2>
              {report.corrected.length > 0 && (
                <ul className="growth-rows">
                  {report.corrected.map((item) => (
                    <li key={item.key}>
                      <button type="button" onClick={() => openItem(item)}>
                        <span>
                          <strong>{item.title}</strong>
                          <small>{item.label}</small>
                        </span>
                        <ArrowRight size={18} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {report.solid.length > 0 && (
            <section className="lq-card week-part" aria-label="词汇">
              <h2>
                新增稳定掌握的词 <b>{report.solid.length}</b>
              </h2>
              {words &&
                report.solid.map((rank) => {
                  const word = words[rank - 1];
                  return (
                    word && (
                      <p key={rank}>
                        <strong lang="en">{word.word}</strong> {word.zh}
                      </p>
                    )
                  );
                })}
              <p className="lq-note">
                按到期复习连续答对计算，不含自评已会的词。
              </p>
            </section>
          )}
          {report.changes.length > 0 && (
            <section className="lq-card week-part" aria-label="和前一周比">
              <h2>和前一周比</h2>
              {report.changes.map((text) => (
                <p key={text}>{text}</p>
              ))}
              <p className="lq-note">题目不同，只作参考，不代表英语等级。</p>
            </section>
          )}
          {report.later && (
            <p className="lq-note">
              {report.later}：要隔几天再练才会出现，现在没有很正常。
            </p>
          )}
        </>
      )}
    </div>
  );
}
