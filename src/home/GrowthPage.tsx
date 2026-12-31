import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { localDate } from "../learning/activity-dates";
import type { Progress } from "../learning/types";
import { wrongQuestions } from "../reader/state";
import {
  growthNext,
  growthReport,
  GROWTH_RANGES,
  type GrowthGroup,
  type GrowthItem,
  type GrowthRange,
  type NextStep,
} from "../study/growth";
import { WORD_STAGES, wordStage, type WordStage } from "../vocab/engine";
import { readDaily } from "../vocab/minutes";
import type { VocabWord } from "../vocab/types";
import { loadWords } from "../vocab/words";
import { readKept } from "../study/kept-store";
import { challengeNote } from "../study/challenge";
import ChallengePage from "./ChallengePage";
import { applyFocus } from "../study/causes";
import { foxOff, setFoxOff } from "../study/fox-choice";
import { mapNote } from "../study/map";
import { monthNote } from "../study/month";
import { routeNote } from "../study/route";
import KeptList from "./KeptList";
import MapPage from "./MapPage";
import MonthPage from "./MonthPage";
import RoutePage from "./RoutePage";
import type { ContinueTo, SaveStudy } from "./Starter";
import WeekPage from "./WeekPage";
import "./growth.css";

type List =
  | GrowthGroup
  | "corrected"
  | "kept"
  | "challenge"
  | "results"
  | "week"
  | "route"
  | "month"
  | "map"
  | WordStage;
/** Kept by the caller, so that returning from a question finds the same place again. */
export interface GrowthPlace {
  range: GrowthRange;
  list: List | null;
  shown: number;
  /** The row opened last, or the open task of the route or place on the map. */
  row?: string;
}
const PAGE = 30;
export const growthStart: GrowthPlace = {
  range: "week",
  list: null,
  shown: PAGE,
};

const GROUP_TITLES: Record<GrowthGroup, string> = {
  listen: "听力",
  read: "阅读",
  write: "听写、句型和开口",
};
const monthDay = (day: string) =>
  `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;

function keptNote(profile: string) {
  try {
    const { items, mode } = readKept(profile);
    return items.length
      ? `${items.length} 条，只存在这台设备`
      : mode === "off"
        ? "已关闭保存"
        : "还没有保留过";
  } catch {
    return "无法读取，点开查看";
  }
}

interface Row {
  key: string;
  title: string;
  label: string;
  note: string;
  /** The first and the latest try, and where that leaves it. */
  more?: string[];
  target?: ContinueTo;
}

/** What was practised, what shows it, and one next step. Every number opens its records. */
export default function GrowthPage({
  progress,
  profileId,
  update,
  place,
  setPlace,
  open,
  onVocab,
  onStart,
}: {
  progress: Progress;
  profileId: string;
  update: SaveStudy;
  place: GrowthPlace;
  setPlace: (place: GrowthPlace) => void;
  open: (target: ContinueTo) => void;
  onVocab: () => void;
  onStart: () => void;
}) {
  const today = localDate();
  const { range, list, shown } = place;
  const report = useMemo(
    () => growthReport(progress, today, range),
    [progress, today, range],
  );
  const next = useMemo(
    () => growthNext(progress, today, readDaily()),
    [progress, today],
  );
  const stage = WORD_STAGES.find((item) => item.id === list);
  const [words, setWords] = useState<VocabWord[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [quietFox, setQuietFox] = useState(foxOff);
  useEffect(() => {
    if (!stage || words) return;
    let active = true;
    loadWords()
      .then((loaded) => {
        if (active) setWords(loaded);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [stage, words]);
  const last = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    if (last.current) last.current.scrollIntoView?.({ block: "center" });
    else window.scrollTo?.({ top: 0, behavior: "instant" });
  }, [list]);
  const go = (list: List | null) =>
    setPlace({ range, list, shown: PAGE, row: undefined });
  const label = GROWTH_RANGES.find((item) => item.id === range)!.label;

  const targetOf = (item: GrowthItem, seen = false): ContinueTo =>
    item.passage
      ? {
          passage: item.passage,
          ...(wrongQuestions(
            item.passage,
            progress.reader?.passages[item.passage],
          ).length
            ? { retry: true }
            : {}),
        }
      : {
          review: item.review && {
            ...item.review,
            ...(seen ? { seen: true as const } : {}),
          },
        };
  const start = ({ target }: NextStep) => {
    if (target.type === "reader") open({ passage: target.id, retry: true });
    else if (target.type === "review") open({ review: target.review });
    else if (target.type === "vocab") onVocab();
    else open(target.id ? { episode: target.id } : {});
  };

  if (list === "kept")
    return <KeptList profile={profileId} back={() => go(null)} />;
  if (list === "challenge" || list === "results")
    return (
      <ChallengePage
        key={list}
        results={list === "results"}
        progress={progress}
        profileId={profileId}
        update={update}
        back={() => go(null)}
      />
    );
  if (list === "route")
    return (
      <RoutePage
        progress={progress}
        profileId={profileId}
        update={update}
        open={open}
        stepId={place.row}
        go={(row) => setPlace({ ...place, row })}
        back={() => go(null)}
        onChallenge={() => go("challenge")}
      />
    );
  if (list === "month")
    return (
      <MonthPage
        progress={progress}
        update={update}
        open={open}
        onChallenge={() => go("challenge")}
        back={() => go(null)}
      />
    );
  if (list === "map")
    return (
      <MapPage
        progress={progress}
        placeId={place.row}
        go={(row) => setPlace({ ...place, row })}
        open={open}
        onRoute={() => go("route")}
        back={() => go(null)}
      />
    );
  if (list === "week")
    return (
      <WeekPage
        progress={progress}
        back={() => go(null)}
        openItem={(item, seen) => open(targetOf(item, seen))}
        onChallenge={() => go("challenge")}
        onResults={() => go("results")}
        onRoute={() => go("route")}
        onNext={start}
      />
    );
  if (list) {
    const rows: Row[] = stage
      ? Object.entries(progress.vocab?.cards ?? {})
          .filter(([, card]) => wordStage(card) === stage.id)
          .sort(
            (a, b) =>
              a[1].d.localeCompare(b[1].d) || Number(a[0]) - Number(b[0]),
          )
          .flatMap(([rank, card]) => {
            const word = words?.[Number(rank) - 1];
            return word
              ? [
                  {
                    key: rank,
                    title: word.word,
                    label: word.zh,
                    note: `下次复习 ${monthDay(card.d)}`,
                  },
                ]
              : [];
          })
      : report.items
          .filter((item) =>
            list === "corrected" ? item.correctedIn : item.group === list,
          )
          .map((item) => ({
            key: item.key,
            title: item.title,
            label: item.label,
            note: `${monthDay(item.day)} · ${item.result}`,
            more: item.trail ? [item.trail, `现在：${item.state}`] : undefined,
            target: targetOf(item),
          }));
    const title =
      stage?.label ??
      (list === "corrected" ? "已订正的题" : GROUP_TITLES[list as GrowthGroup]);
    return (
      <div className="lq-page growth-page">
        <button type="button" className="lq-back" onClick={() => go(null)}>
          ← 我的成长
        </button>
        <header className="lq-heading">
          <h1>{title}</h1>
          <p>
            {stage?.hint ?? label} · 共{" "}
            {stage && !words ? "…" : `${rows.length} ${stage ? "个" : "题"}`}
          </p>
        </header>
        {failed && (
          <p role="alert" className="lq-note">
            词表加载失败，联网后重新打开。
          </p>
        )}
        {!rows.length && (!stage || words) && (
          <p className="lq-card">
            {stage
              ? "现在没有处在这一步的词。"
              : list === "corrected"
                ? "这段时间没有订正过的题。"
                : "这段时间没有逐题记录。"}
          </p>
        )}
        {rows.length > 0 && (
          <ul className="lq-card growth-rows">
            {rows.slice(0, shown).map((row) => {
              const text = (
                <span>
                  <strong lang={stage ? "en" : undefined}>{row.title}</strong>
                  <span>{row.label}</span>
                  <small>{row.note}</small>
                  {row.more?.map((line) => (
                    <small key={line}>{line}</small>
                  ))}
                </span>
              );
              return (
                <li key={row.key} ref={row.key === place.row ? last : null}>
                  {row.target ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPlace({ ...place, row: row.key });
                        open(row.target!);
                      }}
                    >
                      {text}
                      <ArrowRight size={18} aria-hidden="true" />
                    </button>
                  ) : (
                    text
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {rows.length > shown && (
          <button
            type="button"
            className="lq-secondary"
            onClick={() => setPlace({ ...place, shown: shown + PAGE })}
          >
            再看 {Math.min(PAGE, rows.length - shown)} 条
          </button>
        )}
      </div>
    );
  }

  const { words: answers } = report;
  return (
    <div className="lq-page growth-page">
      <header className="lq-heading">
        <h1>我的成长</h1>
      </header>
      <div className="lq-chips" role="group" aria-label="时间范围">
        {GROWTH_RANGES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === range}
            className={item.id === range ? "is-current" : undefined}
            onClick={() => setPlace({ ...growthStart, range: item.id })}
          >
            {item.label}
          </button>
        ))}
      </div>
      <section className="lq-card" aria-label="概况">
        <h2>{report.headline}</h2>
        {report.empty ? (
          <div className="lq-actions">
            <button type="button" className="lq-primary" onClick={onStart}>
              去今天的练习
            </button>
          </div>
        ) : (
          <div className="growth-numbers">
            <p>
              <strong>{report.days}</strong>
              <span>学习天数</span>
            </p>
            <button type="button" onClick={() => go("corrected")}>
              <strong>{report.corrected}</strong>
              <span>已订正的题 ›</span>
            </button>
            <button type="button" onClick={() => go("solid")}>
              <strong>
                {report.stages.find((item) => item.id === "solid")!.count}
              </strong>
              <span>稳定掌握的词 ›</span>
            </button>
          </div>
        )}
      </section>
      {!report.empty && (
        <>
          <section className="lq-card" aria-label="下一步">
            <small>下一步</small>
            <h2>{next.text}</h2>
            <div className="lq-actions">
              <button
                type="button"
                className="lq-primary"
                onClick={() => start(next)}
              >
                {next.action}
              </button>
            </div>
          </section>
          <h2 className="home-section-title">{label}练了什么</h2>
          <ul className="lq-card growth-rows">
            <li>
              <span>
                <strong>词汇</strong>
                <small>
                  {answers.answered
                    ? `答对 ${answers.correct}/${answers.answered} 次${answers.fresh ? `，新学 ${answers.fresh} 个` : ""}`
                    : answers.fresh
                      ? `新学 ${answers.fresh} 个`
                      : "没有作答"}
                </small>
              </span>
            </li>
            {(["listen", "read", "write"] as const).map((name) => (
              <li key={name}>
                <button type="button" onClick={() => go(name)}>
                  <span>
                    <strong>{GROUP_TITLES[name]}</strong>
                    <small>{report.groups[name].text}</small>
                  </span>
                  <ArrowRight size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          {report.older.length > 0 && (
            <section className="lq-card" aria-label="更早的成绩">
              <small>更早的成绩，没有逐题记录</small>
              {report.older.map((text) => (
                <p key={text}>{text}</p>
              ))}
            </section>
          )}
          <h2 className="home-section-title">词汇现在到哪一步</h2>
          <ul className="lq-card growth-rows">
            {report.stages.map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => go(item.id)}>
                  <span>
                    <strong>{item.label}</strong>
                    <small>{item.hint}</small>
                  </span>
                  <b>{item.count}</b>
                </button>
              </li>
            ))}
          </ul>
          <p className="lq-note">
            按应用里的作答统计，不代表英语等级或考试成绩。“第一次”只算没有提示、没有提前选的作答。
          </p>
        </>
      )}
      <ul className="lq-card growth-rows">
        <li>
          <button type="button" onClick={() => go("week")}>
            <span>
              <strong>每周小结</strong>
              <small>上周和本周练了什么</small>
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </li>
        <li>
          <button type="button" onClick={() => go("route")}>
            <span>
              <strong>职场路线</strong>
              <small>{routeNote(progress)}</small>
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </li>
        <li>
          <button type="button" onClick={() => go("challenge")}>
            <span>
              <strong>换个情境试试</strong>
              <small>{challengeNote(progress.challenge, today)}</small>
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </li>
        <li>
          <button type="button" onClick={() => go("month")}>
            <span>
              <strong>月度挑战</strong>
              <small>{monthNote(progress, today)}</small>
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </li>
        <li>
          <button type="button" onClick={() => go("map")}>
            <span>
              <strong>闯关地图</strong>
              <small>{mapNote(progress)}</small>
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </li>
        <li>
          <button type="button" onClick={() => go("kept")}>
            <span>
              <strong>我保留的回答</strong>
              <small>{keptNote(profileId)}</small>
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </li>
      </ul>
      <h2 className="home-section-title">学习偏好</h2>
      <section className="lq-card growth-choices" aria-label="学习偏好">
        <label>
          <input
            type="checkbox"
            checked={!progress.focus?.off}
            onChange={(event) => {
              const value = !event.target.checked;
              void update((latest) => ({
                ...latest,
                focus: applyFocus(latest.focus, { type: "off", value }),
              }));
            }}
          />
          <span>
            按错题推荐练习
            <small>两道不同的题犯同一类错时，在「今天」推荐一题。</small>
          </span>
        </label>
        <label>
          <input
            type="checkbox"
            checked={!quietFox}
            onChange={(event) => {
              setFoxOff(!event.target.checked);
              setQuietFox(foxOff());
            }}
          />
          <span>
            狐狸的话
            <small>在「今天」说一句和你的练习有关的话。</small>
          </span>
        </label>
      </section>
    </div>
  );
}
