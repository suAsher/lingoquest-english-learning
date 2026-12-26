import { useState } from "react";
import { localDate } from "../learning/activity-dates";
import type { Progress } from "../learning/types";
import {
  applyMonth,
  monthReport,
  pickMonth,
  type MonthEvent,
} from "../study/month";
import type { ContinueTo, SaveStudy } from "./Starter";

const monthDay = (day: string) =>
  `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;

/** Each part happens on its usual page. This one only collects the three results. */
export default function MonthPage({
  progress,
  update,
  open,
  onChallenge,
  back,
}: {
  progress: Progress;
  update: SaveStudy;
  open: (target: ContinueTo) => void;
  onChallenge: () => void;
  back: () => void;
}) {
  const today = localDate();
  const report = monthReport(progress, today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (event: MonthEvent) => {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      if (
        await update((latest) => ({
          ...latest,
          month: applyMonth(latest.month, event),
        }))
      )
        return true;
    } catch {
      // Reported below.
    } finally {
      setBusy(false);
    }
    setError("没有保存成功，请再试一次。");
    return false;
  };
  return (
    <div className="lq-page growth-page">
      <button type="button" className="lq-back" onClick={back}>
        ← 我的成长
      </button>
      <header className="lq-heading">
        <h1>月度挑战</h1>
        <p>
          每满一个月开放一次。新的听力、阅读和表达各一项，可以分几次做，也可以不做。
        </p>
      </header>
      {error && <p role="alert">{error}</p>}
      {!report ? (
        <section className="lq-card" aria-label="还没开始">
          <p>从第一道「换个情境试试」算起，满 30 天后开放。</p>
          <div className="lq-actions">
            <button type="button" className="lq-primary" onClick={onChallenge}>
              去做第一道
            </button>
          </div>
        </section>
      ) : !report.open ? (
        <p className="lq-card">
          第一次月度挑战 {monthDay(report.opens)}开放。这之前照常学就好。
        </p>
      ) : !report.started ? (
        <section className="lq-card" aria-label="开始">
          <h2>第 {report.month} 个月</h2>
          <p>会挑和你最早的记录难度相近、还没做过的内容。</p>
          <div className="lq-actions">
            <button
              type="button"
              className="lq-primary"
              disabled={busy}
              onClick={() =>
                void save({
                  type: "open",
                  month: report.month,
                  ...pickMonth(progress, today),
                })
              }
            >
              选好这个月的三项
            </button>
            {!report.skipped && (
              <button
                type="button"
                className="lq-secondary"
                disabled={busy}
                onClick={async () => {
                  if (await save({ type: "skip", month: report.month })) back();
                }}
              >
                这个月先不做
              </button>
            )}
          </div>
        </section>
      ) : (
        <>
          <section className="lq-card" aria-label="进度">
            <h2>{report.finished ? "这个月的都做完了" : report.status}</h2>
            <p className="lq-note">
              {report.finished
                ? `下一次 ${monthDay(report.opens)}开放。`
                : "每一项单独记录，不算总分，也不代表英语等级。"}
            </p>
          </section>
          {report.parts.map((part) => (
            <section
              key={part.part}
              className="lq-card week-part"
              aria-label={part.label}
            >
              <small>
                {part.label} · {part.done ? "已记录" : "待做"}
              </small>
              <h2>{part.title}</h2>
              {part.done && <p>{part.text}</p>}
              {part.change && <p className="challenge-hint">{part.change}</p>}
              <div className="lq-actions">
                <button
                  type="button"
                  className="lq-secondary"
                  onClick={() =>
                    part.part === "speak"
                      ? onChallenge()
                      : open(
                          part.part === "listen"
                            ? { episode: part.id }
                            : { passage: part.id },
                        )
                  }
                >
                  {part.done
                    ? "再看看"
                    : { listen: "去听", read: "去读", speak: "去写" }[
                        part.part
                      ]}
                </button>
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
