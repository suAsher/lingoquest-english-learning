import {
  ArrowRight,
  Check,
  ChevronRight,
  Clock3,
  Compass,
  Flame,
  Headphones,
  Leaf,
  MapPin,
  Mic,
  Sparkles,
  Sprout,
  Sun,
  Volume2,
  Zap,
} from "lucide-react";
import { lessons } from "../learning/curriculum";
import { allWords as words } from "../learning/catalog";
import { getDueWords, getStreak, getTodayStats } from "../learning/engine";
import type { Progress, Lesson } from "../learning/types";
import { Fox, Island } from "./Art";
import { Ring, SectionHeading, speak } from "./ui";

export type Page =
  | "scripts"
  | "roleplay"
  | "sentence"
  | "reader"
  | "vocab"
  | "listen"
  | "practice"
  | "legacy"
  | "feed"
  | "today"
  | "daily"
  | "path"
  | "map"
  | "review"
  | "speak"
  | "growth"
  | "progress";
export interface SharedProps {
  progress: Progress;
  navigate: (page: Page) => void;
  startLesson: (lesson: Lesson) => void;
  notify: (message: string) => void;
}

export default function Dashboard({
  progress,
  navigate,
  startLesson,
  notify,
}: SharedProps) {
  const next =
    lessons.find((l) => !progress.completedLessons.includes(l.id)) ??
    lessons[0];
  const today = getTodayStats(progress),
    streak = getStreak(progress),
    due = getDueWords(progress).length;
  const learned = words.filter((w) => progress.reviews[w.id]).length;
  const tasks = [
    {
      title: "完成一次冒险",
      detail: "让英语走进生活",
      done: today.lessons > 0,
      action: () => startLesson(next),
      icon: Compass,
    },
    {
      title: "温习记忆背包",
      detail: due ? `${due} 个词句正在等你` : "学过的词句会在这里相遇",
      done: today.reviews > 0,
      action: () => navigate("review"),
      icon: Sprout,
    },
    {
      title: `收集 ${progress.dailyGoal} 点经验`,
      detail: "每一点努力，都有回响",
      done: today.xp >= progress.dailyGoal,
      action: () => navigate("growth"),
      icon: Zap,
    },
  ];
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <Sun size={15} /> A LITTLE EVERY DAY
          </div>
          <h1>每一小步，都算数。</h1>
          <p>{progress.name}，今天也一起探索英语世界吧。</p>
        </div>
        <span className="gentle-label">
          <Leaf size={14} /> 按自己的节奏，慢慢来
        </span>
      </div>
      <div className="dashboard-grid">
        <div className="main-column">
          <section className="adventure-hero">
            <div className="hero-copy">
              <span className="pill">
                <span className="status-dot" /> 第一章 · 初见世界
              </span>
              <h2>
                你的世界，
                <br />
                从一句 <em>Hello</em> 开始。
              </h2>
              <p>
                不用准备好才出发。
                <br />和 Momo 一起，把英语变成小小的日常。
              </p>
              <button
                className="primary-button"
                onClick={() => startLesson(next)}
              >
                开始今日冒险
                <ArrowRight size={17} />
              </button>
              <div className="hero-foot">
                <Clock3 size={13} /> 约 {next.minutes} 分钟 <span>·</span>{" "}
                零基础也能开始
              </div>
            </div>
            <Island />
            <div className="floating-note">
              <span>✦</span> A new world awaits.
            </div>
            <span className="hero-number">01 — 06</span>
          </section>
          <div className="stats-strip">
            <div>
              <span className="stat-icon orange">
                <Flame size={21} />
              </span>
              <span>
                <strong>
                  {streak}
                  <small>天</small>
                </strong>
                <label>连续探索</label>
              </span>
            </div>
            <div>
              <span className="stat-icon sage">
                <Zap size={21} />
              </span>
              <span>
                <strong>
                  {progress.xp}
                  <small>XP</small>
                </strong>
                <label>累计经验</label>
              </span>
            </div>
            <div>
              <span className="stat-icon lavender">
                <Sprout size={21} />
              </span>
              <span>
                <strong>
                  {learned}
                  <small>个</small>
                </strong>
                <label>学过的词句</label>
              </span>
            </div>
          </div>
          <section className="next-section">
            <SectionHeading
              title="下一站，小小的勇敢"
              action="查看地图"
              onAction={() => navigate("map")}
            />
            <button className="next-lesson" onClick={() => startLesson(next)}>
              <div className="lesson-stamp">{next.emoji}</div>
              <div className="next-lesson-copy">
                <div className="small-label">
                  初学者 A0 <span>·</span> 生活英语
                </div>
                <h3>{next.title}</h3>
                <p>{next.subtitle}</p>
                <div className="lesson-meta">
                  <span>
                    <MapPin size={12} />
                    {next.location}
                  </span>
                  <span>
                    <Clock3 size={12} />
                    {next.minutes} 分钟
                  </span>
                  <span>{next.exercises.length} 个挑战</span>
                </div>
              </div>
              <span className="round-arrow">
                <ArrowRight size={20} />
              </span>
            </button>
          </section>
          <section>
            <SectionHeading
              title="换个方式，也很有趣"
              subtitle="听一听，说一说，让英语自然发生。"
            />
            <div className="discovery-grid">
              <button
                className="discovery-card peach"
                onClick={() => startLesson(next)}
              >
                <div className="discovery-icon">
                  <Headphones size={25} />
                </div>
                <span className="tiny-badge">听力挑战</span>
                <h3>听见新世界</h3>
                <p>从听懂一句话开始</p>
                <span className="card-link">
                  去听听 <ArrowRight size={14} />
                </span>
                <span className="deco-circle" />
              </button>
              <button
                className="discovery-card lilac"
                onClick={() => navigate("speak")}
              >
                <div className="discovery-icon">
                  <Mic size={25} />
                </div>
                <span className="tiny-badge">口语练习</span>
                <h3>大胆说 Hello</h3>
                <p>这里，每一次开口都很棒</p>
                <span className="card-link">
                  说一句 <ArrowRight size={14} />
                </span>
                <span className="deco-circle" />
              </button>
              <button
                className="discovery-card pale-green"
                onClick={() => navigate("review")}
              >
                <div className="discovery-icon">
                  <Sprout size={25} />
                </div>
                <span className="tiny-badge">记忆复习</span>
                <h3>让记忆发芽</h3>
                <p>把相遇的词句慢慢记住</p>
                <span className="card-link">
                  打开背包 <ArrowRight size={14} />
                </span>
                <span className="deco-circle" />
              </button>
            </div>
          </section>
        </div>
        <aside className="right-column">
          <section className="companion-card">
            <div className="companion-top">
              <span className="small-label">你的冒险旅伴</span>
              <span className="online-dot" />
            </div>
            <Fox />
            <div className="speech-bubble">Hi! 很高兴遇见你 👋</div>
            <h3>我是 Momo，陪你一起成长。</h3>
            <p>
              英语不是一场考试，
              <br />
              是我们一起发现世界的方式。
            </p>
            <div className="companion-footer">
              <Sparkles size={13} /> 今天，先迈出一小步就好
            </div>
          </section>
          <section className="daily-card">
            <SectionHeading title="今日的小目标" />
            <div className="goal-content">
              <Ring value={today.xp} max={progress.dailyGoal}>
                <strong>{today.xp}</strong>
                <small>/ {progress.dailyGoal} XP</small>
              </Ring>
              <div>
                <h3>
                  {today.xp >= progress.dailyGoal
                    ? "今日目标达成！"
                    : "积少成多，慢慢进步"}
                </h3>
                <p>
                  {today.xp >= progress.dailyGoal
                    ? "给今天的自己一个赞。"
                    : `再收集 ${Math.max(0, progress.dailyGoal - today.xp)} XP，点亮今天`}
                </p>
                <button
                  className="text-button muted"
                  onClick={() => navigate("growth")}
                >
                  调整目标 <ChevronRight size={13} />
                </button>
              </div>
            </div>
            <div className="daily-tasks">
              {tasks.map((task) => (
                <button key={task.title} onClick={task.action}>
                  <span className={`task-check ${task.done ? "done" : ""}`}>
                    {task.done ? <Check size={13} /> : <task.icon size={14} />}
                  </span>
                  <span>
                    <strong>{task.title}</strong>
                    <small>{task.detail}</small>
                  </span>
                  <ChevronRight size={14} />
                </button>
              ))}
            </div>
          </section>
          <section className="phrase-card">
            <div className="phrase-title">
              <span className="small-label">每日一句 · DAILY LITTLE JOY</span>
              <button
                className="icon-button"
                aria-label="朗读每日一句"
                onClick={() => speak("Every little step counts.", notify)}
              >
                <Volume2 size={18} />
              </button>
            </div>
            <blockquote>
              Every little
              <br /> step counts<span>.</span>
            </blockquote>
            <p>每一小步，都有意义。</p>
            <div className="phrase-line" />
            <span className="phrase-note">送给正在开始的你 ♡</span>
          </section>
        </aside>
      </div>
      <footer className="page-footer">
        <Sprout size={14} />
        <span>不用和别人比较，今天的你比昨天前进一步就好。</span>
        <span className="footer-brand">ENJOY THE JOURNEY</span>
      </footer>
    </>
  );
}
