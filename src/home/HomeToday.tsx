import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  BookA,
  BookOpen,
  BriefcaseBusiness,
  Check,
  Headphones,
  Play,
  RotateCcw,
  Timer,
} from "lucide-react";
import { localDate } from "../learning/engine";
import { getLearningDays } from "../learning/learning-days";
import type { Progress } from "../learning/types";
import { listenCatalog, parseEpisodeId } from "../listen/catalog";
import { applyFocus } from "../study/causes";
import { applyChallenge, weekStart } from "../study/challenge";
import { foxLine } from "../study/fox";
import { foxOff, setFoxOff } from "../study/fox-choice";
import { applyMonth, monthReport } from "../study/month";
import { findRole, roleEpisode, rolePassage, roles } from "../study/roles";
import { routeNote } from "../study/route";
import { scenes } from "../study/starter";
import { SHORT_TITLE, shortNote } from "../study/short";
import { suggestion } from "../study/suggest";
import { studyToday } from "../study/today";
import Starter, { type ContinueTo, type SaveStudy } from "./Starter";
import ReviewList from "./ReviewList";
import ShortPractice, { readShort } from "./ShortPractice";
import Welcome from "./Welcome";
import { readRole, writeRole } from "./role-choice";

import { loadPlacementDraft, placementLabel } from "../vocab/placement-model";
import { findPassage } from "../reader/content";
import { addDays, createVocabState, startFrom } from "../vocab/engine";
import { readDaily, writeDaily } from "../vocab/minutes";
import "./home.css";

type Target = "vocab" | "listen" | "reader" | "feed" | "practice" | "progress";

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

/** Days with any learning — the same definition as the streak in the top bar. */
export function activeDays(progress: Progress): Set<string> {
  return new Set(getLearningDays(progress));
}

/** Home: today's three steps in order — words, listening, reading — and nothing else on top. */
export default function HomeToday({
  progress,
  navigate,
  more,
  profileId,
  update,
  open,
}: {
  progress: Progress;
  navigate: (page: Target) => void;
  more?: ReactNode;
  profileId?: string;
  update?: SaveStudy;
  open?: (target: ContinueTo) => void;
}) {
  const today = localDate();
  const [scene, setScene] = useState<string | null>(null);
  const [short, setShort] = useState(false);
  /** How often another question was asked for. */
  const [turn, setTurn] = useState(0);
  const [quietFox, setQuietFox] = useState(foxOff);
  const [role, setRole] = useState(readRole);
  const chooseRole = (id: string) => {
    writeRole(id);
    setRole(findRole(id));
  };
  const untouched =
    !Object.keys(progress.vocab?.cards ?? {}).length &&
    !progress.vocab?.placements.length &&
    !progress.listen &&
    !progress.starter &&
    !progress.reader &&
    !activeDays(progress).size;
  const showShort = (open: boolean) => {
    setShort(open);
    window.scrollTo?.({ top: 0, behavior: "instant" });
  };
  const choose = (id: string | null) => {
    setScene(id);
    window.scrollTo?.({ top: 0, behavior: "instant" });
  };
  const {
    starter,
    warmup,
    reading,
    vocab: plan,
    placed,
    listened: listenDone,
    finished,
  } = studyToday(
    progress,
    today,
    readDaily(),
    role?.stories.find((id) => scenes.some((item) => item.id === id)),
  );
  if (scene && update && open)
    return (
      <Starter
        key={scene}
        profileId={profileId}
        progress={progress}
        id={scene}
        update={update}
        open={open}
        select={choose}
        close={() => choose(null)}
      />
    );
  if (short && update && profileId)
    return (
      <ShortPractice
        progress={progress}
        profileId={profileId}
        update={update}
        close={() => showShort(false)}
      />
    );
  const draft = loadPlacementDraft(profileId);
  if (!role && untouched && !draft && update && open)
    return (
      <Welcome
        onSkip={() => chooseRole("any")}
        onStart={(picked, from) => {
          chooseRole(picked.id);
          writeDaily(picked.daily);
          if (from > 1)
            void update((latest) => ({
              ...latest,
              vocab: startFrom(latest.vocab ?? createVocabState(), from),
            }));
          choose(
            picked.stories.find((id) => scenes.some((s) => s.id === id)) ??
              scenes[0].id,
          );
        }}
      />
    );
  const hour = new Date().getHours();
  const greeting =
    hour < 5
      ? "夜深了"
      : hour < 12
        ? "早上好"
        : hour < 18
          ? "下午好"
          : "晚上好";

  const log = progress.vocab?.log[today];
  const vocabDone = plan.done;
  const nextId = roleEpisode(progress.listen, role);
  // A new text follows the role. One already open is finished first.
  const own =
    reading.started || reading.pending || reading.done
      ? null
      : findPassage(
          rolePassage(progress.reader, role, progress.vocab?.startRank) ?? "",
        );
  const text = own ? { ...reading, id: own.id, title: own.titleZh } : reading;
  const nextInfo = nextId ? parseEpisodeId(nextId) : null;
  const story = listenCatalog.find((item) => item.id === nextInfo?.storyId);
  const episode = story?.episodes.find((item) => item.n === nextInfo?.n);

  const begin = (key: "listen" | "reader" | "vocab") => {
    if (!open) return navigate(key);
    if (key === "vocab" && !vocabDone) return open({ exercise: "practice" });
    if (key === "listen" && nextId) return open({ episode: nextId });
    if (key === "reader" && (!reading.done || reading.pending))
      return open({ passage: reading.pending ?? text.id });
    navigate(key);
  };
  const steps = [
    {
      key: "vocab" as const,
      icon: BookA,
      title: "核心词汇",
      done: vocabDone,
      detail: vocabDone
        ? `已完成：新词 ${log!.n} 个，练习 ${log!.r} 次${log!.k ? " · 自评 " + log!.k + " 个待抽查" : ""}`
        : `复习 ${plan.reviews} 个 · 新词 ${plan.fresh} 个${plan.priority ? ` · 含 ${plan.priority} 个错词或收藏词` : ""}`,
    },
    {
      key: "listen" as const,
      icon: Headphones,
      title: "听力剧集",
      done: listenDone,
      detail: listenDone
        ? "今天已听完一集"
        : story && episode
          ? `${story.titleZh} · 第 ${episode.n} 集 ${episode.titleZh}`
          : "全部剧集已听完，可以重听",
    },
    {
      key: "reader" as const,
      icon: BookOpen,
      title: "分级朗读",
      done: reading.done,
      detail: reading.aloud
        ? "今天已练习朗读"
        : reading.quiet
          ? "精读已完成 · 待补朗读"
          : reading.pending
            ? "继续补朗读"
            : `${reading.started ? "继续读" : "读"}《${text.title}》 · 可安静精读`,
    },
  ];
  const next = steps.find((step) => !step.done);
  const offered = open && update ? suggestion(progress, today, turn) : null;
  const unfinished =
    nextId && progress.listen?.episodes[nextId] && !listenDone && episode
      ? { title: episode.titleZh }
      : null;
  const fox = quietFox ? "" : foxLine(progress, today, unfinished);
  const take = () => {
    if (!offered || !open) return;
    if (offered.kind === "month") return open({ month: true });
    if (offered.kind === "focus" && offered.focus.target.type === "review")
      return open({ review: offered.focus.target.review });
    open({ challenge: true });
  };
  const later = () =>
    offered &&
    void update?.((latest) =>
      offered.kind === "focus"
        ? {
            ...latest,
            focus: applyFocus(latest.focus, {
              type: "later",
              cause: offered.focus.cause,
              day: today,
            }),
          }
        : offered.kind === "month"
          ? {
              ...latest,
              month: applyMonth(latest.month, {
                type: "skip",
                month: monthReport(latest, today)?.month ?? 0,
              }),
            }
          : {
              ...latest,
              challenge: applyChallenge(latest.challenge, {
                type: "skip",
                week: weekStart(today),
              }),
            },
    );

  const active = activeDays(progress);
  const week = Array.from({ length: 7 }, (_, index) =>
    addDays(today, index - 6),
  );

  const lead =
    update &&
    open &&
    (starter.phase === "recall" ||
      starter.phase === "answer" ||
      (!active.size && starter.phase === "listen"));
  return (
    <div className="lq-page lq-home">
      <header className="lq-heading">
        <span className="lq-eyebrow">
          {today.slice(5).replace("-", " 月 ")} 日 · 今天 {finished}/3
          {warmup ? " · 情景练习已完成" : ""}
        </span>
        <h1>{greeting}，今天学三步</h1>
        <p>
          {lead
            ? starter.phase === "recall"
              ? "上次你做了回答，今天换你主动开口。"
              : "先用两分钟热身，或直接开始下面的三步。"
            : `${role?.line ?? "先记词，再听一集，最后读一篇"}。每一步都能随时停下，明天接着来。`}
        </p>
      </header>

      {fox && (
        <div className="home-fox">
          <img src="/art/fox.png" alt="" width={36} height={36} />
          <span>{fox}</span>
          <button
            type="button"
            className="text-button"
            aria-label="不再显示狐狸的话"
            onClick={() => {
              setFoxOff(true);
              setQuietFox(true);
            }}
          >
            不再显示
          </button>
        </div>
      )}
      {lead ? (
        <button
          type="button"
          className="lq-hero"
          onClick={() => choose(starter.id)}
        >
          <span className="lq-hero-icon">
            <Play size={22} />
          </span>
          <span>
            <small>{starter.label}</small>
            <strong>{starter.title}</strong>
          </span>
        </button>
      ) : next ? (
        <button
          type="button"
          className="lq-hero"
          onClick={() => begin(next.key)}
        >
          <span className="lq-hero-icon">
            <Play size={22} aria-hidden="true" />
          </span>
          <span>
            <small>{finished === 0 ? "从这里开始" : "接着做"}</small>
            <strong>{next.title}</strong>
          </span>
        </button>
      ) : (
        <div className="lq-hero is-done" role="status">
          <span className="lq-hero-icon">
            <Check size={22} aria-hidden="true" />
          </span>
          <span>
            <small>今天的三步都完成了</small>
            <strong>明天见，或者再多练一点</strong>
          </span>
        </div>
      )}

      {open && update && (
        <div className="home-options">
          {lead && next ? (
            <button
              type="button"
              className="text-button"
              onClick={() => begin(next.key)}
            >
              直接开始{next.title} ›
            </button>
          ) : (
            <button className="text-button" onClick={() => choose(starter.id)}>
              {starter.label} ›
            </button>
          )}
          {(draft || (!placed && !vocabDone)) && (
            <button
              type="button"
              className="text-button"
              onClick={() => open({ exercise: "placement" })}
            >
              {placementLabel(draft)}
            </button>
          )}
        </div>
      )}
      {update && profileId && (
        <button
          type="button"
          className="lq-card home-short"
          onClick={() => showShort(true)}
        >
          <Timer size={20} aria-hidden="true" />
          <span>
            <strong>{SHORT_TITLE}</strong>
            <small>
              {shortNote(progress, today, readShort(profileId, today))}
            </small>
          </span>
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      )}
      {open && <ReviewList progress={progress} open={open} />}
      <ol className="home-steps" aria-label="今天的三步">
        {steps.map((step, index) => (
          <li key={step.key}>
            <button
              type="button"
              className={step.done ? "is-done" : undefined}
              aria-label={`${step.title}：${step.detail}`}
              onClick={() => begin(step.key)}
            >
              <span className="home-step-icon">
                {step.done ? (
                  <Check size={20} aria-hidden="true" />
                ) : (
                  <step.icon size={20} aria-hidden="true" />
                )}
              </span>
              <span className="home-step-text">
                <small>第 {index + 1} 步</small>
                <strong>{step.title}</strong>
                <span>{step.detail}</span>
              </span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>

      {offered && (
        <section className="lq-card home-challenge" aria-label="建议">
          <small>{offered.small}</small>
          <strong>{offered.title}</strong>
          <div className="lq-actions">
            <button type="button" className="lq-secondary" onClick={take}>
              {offered.action}
            </button>
            {offered.kind === "focus" && offered.focus.others > 0 && (
              <button
                type="button"
                className="text-button"
                onClick={() => setTurn(turn + 1)}
              >
                换一个
              </button>
            )}
            <button type="button" className="text-button" onClick={later}>
              {offered.kind === "focus"
                ? "稍后"
                : offered.kind === "month"
                  ? "这个月先不做"
                  : "这周先不做"}
            </button>
          </div>
        </section>
      )}

      <section className="lq-card home-week" aria-label="最近七天">
        <div>
          <strong>
            最近七天学了 {week.filter((day) => active.has(day)).length} 天
          </strong>
          <small>完成练习、听完一集或精读都计入学习日，每天只算一次。</small>
          <button
            type="button"
            className="text-button"
            onClick={() => navigate("progress")}
          >
            看我的成长 ›
          </button>
        </div>
        <ol>
          {week.map((day) => (
            <li
              key={day}
              className={`${active.has(day) ? "is-active" : ""}${day === today ? " is-today" : ""}`}
              aria-label={`${day}${active.has(day) ? " 学习过" : " 没有记录"}`}
            >
              <span>{WEEKDAYS[new Date(`${day}T12:00:00`).getDay()]}</span>
              <i />
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="home-more">
        <h2 id="home-more" className="home-section-title">
          更多练习
        </h2>
        <p className="home-more-note">
          每天的主线是上面三步；下面是选做练习，做了同样算进学习天数。
        </p>
        <div className="home-tiles">
          {open && (!role || role.route) && (
            <button type="button" onClick={() => open({ route: true })}>
              <BriefcaseBusiness size={20} aria-hidden="true" />
              <span>
                <strong>职场路线</strong>
                <small>{routeNote(progress)}</small>
              </span>
            </button>
          )}
          <button type="button" onClick={() => navigate("feed")}>
            <Play size={20} aria-hidden="true" />
            <span>
              <strong>短视频</strong>
              <small>刷几条情景短片</small>
            </span>
          </button>
          <button type="button" onClick={() => navigate("practice")}>
            <RotateCcw size={20} aria-hidden="true" />
            <span>
              <strong>表达复习</strong>
              <small>换个情境再说一次</small>
            </span>
          </button>
        </div>
        {more}
        <p className="home-role">
          <label>
            学习安排：
            <select
              value={role?.id ?? ""}
              onChange={(event) => chooseRole(event.target.value)}
            >
              {!role && <option value="">未选择</option>}
              {roles.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>{" "}
          决定先听什么、先读什么，学习记录不受影响。
        </p>
      </section>
    </div>
  );
}
