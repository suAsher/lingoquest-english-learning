import type { ReactNode } from "react";
import {
  ArrowRight,
  BookA,
  BookOpen,
  Check,
  Headphones,
  Play,
  RotateCcw,
} from "lucide-react";
import { localDate } from "../learning/engine";
import type { Progress } from "../learning/types";
import { listenCatalog, parseEpisodeId } from "../listen/catalog";
import { nextEpisodeId } from "../listen/state";
import { findPassage, readerPassages } from "../reader/content";
import { currentPassageId } from "../reader/state";
import { addDays, buildSession, createVocabState } from "../vocab/engine";
import { readMinutes } from "../vocab/minutes";
import "./home.css";

type Target = "vocab" | "listen" | "reader" | "feed" | "practice";

const localDay = (iso: string) => localDate(new Date(iso));
const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

/** Days with any main-line activity: answering words, finishing an episode, or reading. */
export function activeDays(progress: Progress): Set<string> {
  const days = new Set<string>();
  for (const [day, log] of Object.entries(progress.vocab?.log ?? {}))
    if (log.n + log.r > 0) days.add(day);
  for (const entry of Object.values(progress.listen?.episodes ?? {}))
    if (entry.done) days.add(entry.done);
  for (const entry of Object.values(progress.reader?.passages ?? {}))
    if (entry.checks.length || entry.step === "summary")
      days.add(localDay(entry.lastAt));
  return days;
}

/** Home: today's three steps in order — words, listening, reading — and nothing else on top. */
export default function HomeToday({
  progress,
  navigate,
  more,
}: {
  progress: Progress;
  navigate: (page: Target) => void;
  more?: ReactNode;
}) {
  const today = localDate();
  const hour = new Date().getHours();
  const greeting =
    hour < 5
      ? "夜深了"
      : hour < 12
        ? "早上好"
        : hour < 18
          ? "下午好"
          : "晚上好";

  const vocab = progress.vocab ?? createVocabState();
  const plan = buildSession(vocab, today, readMinutes());
  const size = plan.reviews.length + plan.fresh.length;
  const log = vocab.log[today];
  const placed = vocab.placements.length > 0;
  const vocabDone = size === 0 && Boolean(log && log.n + log.r > 0);

  const episodes = progress.listen?.episodes ?? {};
  const listenDone = Object.values(episodes).some(
    (entry) => entry.done === today,
  );
  const nextId = nextEpisodeId(progress.listen);
  const nextInfo = nextId ? parseEpisodeId(nextId) : null;
  const story = listenCatalog.find((item) => item.id === nextInfo?.storyId);
  const episode = story?.episodes.find((item) => item.n === nextInfo?.n);

  const passages = progress.reader?.passages ?? {};
  const currentPassage = currentPassageId(progress.reader);
  const readDone = Object.values(passages).some(
    (entry) => localDay(entry.lastAt) === today && entry.step === "summary",
  );
  const passage =
    (currentPassage && findPassage(currentPassage)) ||
    readerPassages.find((item) => !passages[item.id]) ||
    readerPassages[0];

  const steps = [
    {
      key: "vocab" as const,
      icon: BookA,
      title: "核心词汇",
      done: vocabDone,
      detail: !placed
        ? "先做 8 分钟定级，找到合适的起点"
        : vocabDone
          ? `已完成：新词 ${log!.n} 个，练习 ${log!.r} 次`
          : `复习 ${plan.reviews.length} 个 · 新词 ${plan.fresh.length} 个`,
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
      done: readDone,
      detail: readDone
        ? "今天已读完一篇"
        : `${currentPassage ? "继续读" : "读"}《${passage.titleZh}》`,
    },
  ];
  const next = steps.find((step) => !step.done);
  const finished = steps.filter((step) => step.done).length;

  const active = activeDays(progress);
  const week = Array.from({ length: 7 }, (_, index) =>
    addDays(today, index - 6),
  );

  return (
    <div className="lq-page lq-home">
      <header className="lq-heading">
        <span className="lq-eyebrow">
          {today.slice(5).replace("-", " 月 ")} 日 · 今天 {finished}/3
        </span>
        <h1>{greeting}，今天学三步</h1>
        <p>先记词，再听一集，最后读一篇。每一步都能随时停下，明天接着来。</p>
      </header>

      {next ? (
        <button
          type="button"
          className="lq-hero"
          onClick={() => navigate(next.key)}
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

      <ol className="home-steps" aria-label="今天的三步">
        {steps.map((step, index) => (
          <li key={step.key}>
            <button
              type="button"
              className={step.done ? "is-done" : undefined}
              aria-label={`${step.title}：${step.detail}`}
              onClick={() => navigate(step.key)}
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

      <section className="lq-card home-week" aria-label="最近七天">
        <div>
          <strong>
            最近七天学了 {week.filter((day) => active.has(day)).length} 天
          </strong>
          <small>有背词、听完一集或读完一篇的日子算一天；没有断签惩罚。</small>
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
        <div className="home-tiles">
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
      </section>
    </div>
  );
}
