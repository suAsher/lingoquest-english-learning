import { useState } from "react";
import {
  Award,
  Check,
  Flame,
  Leaf,
  ShieldCheck,
  Sprout,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";
import {
  allClips as clips,
  allScenarios as scenarios,
  allMicroCourses as microCourses,
} from "../learning/content-registry";
import { getStreak, localDate } from "../learning/engine";
import type { Progress } from "../learning/types";
import { SectionHeading } from "./ui";
import BackupPanel from "./BackupPanel";
import { getLearningDays, hasLearningOn } from "../learning/learning-days";

export default function Growth({
  progress,
  update,
  notify,
  onManageProfiles,
  importBackup,
}: {
  progress: Progress;
  update: (next: Progress) => Promise<boolean>;
  notify: (message: string) => void;
  onManageProfiles?: () => void;
  importBackup?: (next: Progress) => Promise<boolean>;
}) {
  const [name, setName] = useState(progress.name);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - 6 + index);
    return { date, key: localDate(date) };
  });
  const streak = getStreak(progress),
    totalDays = getLearningDays(progress).length;
  const reviewed = Object.values(progress.history).reduce(
    (sum, day) => sum + day.reviews,
    0,
  );
  const level = Math.floor(progress.xp / 150) + 1;
  const badges = [
    {
      icon: "🌱",
      name: "第一颗种子",
      text: "完成第一次学习练习",
      earned:
        progress.completedLessons.length > 0 ||
        progress.experience.completedActivities.length > 0 ||
        Object.values(progress.games.log).some((modes) => modes.length > 0) ||
        totalDays > 0,
    },
    {
      icon: "🎒",
      name: "记忆收藏家",
      text: "温习 10 个词句",
      earned: reviewed >= 10,
    },
    {
      icon: "🔥",
      name: "三日小旅行",
      text: "连续学习 3 天",
      earned: streak >= 3,
    },
    {
      icon: "🏝️",
      name: "小岛探索家",
      text: "完成 6 站起步热身",
      earned: progress.completedLessons.length >= 6,
    },
  ];
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <TrendingUp size={15} /> YOUR OWN KIND OF PROGRESS
          </div>
          <h1>看看，你已经走了这么远。</h1>
          <p>每一次出发都值得被记住，哪怕只是五分钟。</p>
        </div>
        <span className="gentle-label">
          <ShieldCheck size={14} /> 记录保存在当前设备
        </span>
      </div>
      <section className="profile-banner">
        <div className="profile-avatar">{progress.name.charAt(0)}</div>
        <div>
          <span className="small-label">THE ADVENTURER</span>
          <h2>{progress.name}</h2>
          <p>
            Lv.{level} ·{" "}
            {level < 3 ? "初芽探索者" : level < 6 ? "微风旅行家" : "小岛领航员"}
          </p>
        </div>
        <div className="level-progress">
          <span>
            下一级 <strong>{progress.xp % 150} / 150 XP</strong>
          </span>
          <div className="progress-track">
            <i style={{ width: `${((progress.xp % 150) / 150) * 100}%` }} />
          </div>
          <small>等级代表探索经验，不代表语言水平</small>
        </div>
      </section>
      <div className="growth-stats">
        <div>
          <Zap />
          <strong>{progress.xp}</strong>
          <span>累计经验 XP</span>
        </div>
        <div>
          <Flame />
          <strong>{streak}</strong>
          <span>当前连续天数</span>
        </div>
        <div>
          <Leaf />
          <strong>{totalDays}</strong>
          <span>累计学习天数</span>
        </div>
        <div>
          <Sprout />
          <strong>{Object.keys(progress.reviews).length}</strong>
          <span>已收集的词句</span>
        </div>
      </div>
      <section className="surface-card expression-footprints">
        <SectionHeading
          title="你的日常表达足迹"
          subtitle="从听懂，到接话，再到自己表达。这里记录真正完成的练习。"
        />
        <div className="footprint-counts">
          {[
            { kind: "clip:", label: "短片理解", total: clips.length },
            { kind: "scenario:", label: "情景对话", total: scenarios.length },
            { kind: "course:", label: "表达微课", total: microCourses.length },
          ].map((item) => (
            <div key={item.kind}>
              <strong>
                {
                  progress.experience.completedActivities.filter((id) =>
                    id.startsWith(item.kind),
                  ).length
                }
                <small> / {item.total}</small>
              </strong>
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      </section>
      <div className="growth-grid">
        <section className="surface-card">
          <SectionHeading
            title="这一周的足迹"
            subtitle="有学习活动的日子，都会被轻轻点亮。"
          />
          <div className="week-chart">
            {days.map(({ date, key }) => (
              <div key={key}>
                <span>
                  {["日", "一", "二", "三", "四", "五", "六"][date.getDay()]}
                </span>
                <div
                  className={`week-day ${hasLearningOn(progress, key) ? "active" : ""}`}
                >
                  {hasLearningOn(progress, key) ? (
                    <Check size={22} />
                  ) : (
                    date.getDate()
                  )}
                </div>
                <small>
                  {hasLearningOn(progress, key) && !progress.history[key]?.xp
                    ? "已练习"
                    : `${progress.history[key]?.xp ?? 0} XP`}
                </small>
              </div>
            ))}
          </div>
        </section>
        <section className="surface-card goal-settings">
          <SectionHeading
            title="把目标定得刚刚好"
            subtitle="一点短内容，加一段情景对话，保持轻松也能坚持。"
          />
          <div className="goal-options">
            {[
              { xp: 30, label: "轻松出发" },
              { xp: 60, label: "多走一点" },
              { xp: 90, label: "深度探索" },
            ].map((goal) => (
              <button
                key={goal.xp}
                aria-pressed={progress.dailyGoal === goal.xp}
                className={progress.dailyGoal === goal.xp ? "active" : ""}
                onClick={() => update({ ...progress, dailyGoal: goal.xp })}
              >
                <strong>{goal.xp} XP</strong>
                <span>{goal.label}</span>
              </button>
            ))}
          </div>
          <p className="quiet-note">
            短片挑战 10 XP，情景 20 XP，微课 15 XP；基础冒险 30 XP，复习 5
            XP。小游戏每种玩法每日首次完整通关5 XP，每日最多15
            XP；重玩不重复计分。
            守城、营地回应和自主确认开口会记录学习足迹，不要求凑满XP。
          </p>
        </section>
      </div>
      <section className="badges-section">
        <SectionHeading
          title="旅途纪念章"
          subtitle="不是和谁比赛，是给自己的一个小小肯定。"
        />
        <div className="badges-grid">
          {badges.map((badge) => (
            <div
              key={badge.name}
              className={`badge-card ${badge.earned ? "earned" : ""}`}
            >
              <span className="badge-emoji">{badge.icon}</span>
              <h3>{badge.name}</h3>
              <p>{badge.text}</p>
              <small>
                {badge.earned ? (
                  <>
                    <Check size={12} />
                    已点亮
                  </>
                ) : (
                  "等待你的足迹"
                )}
              </small>
            </div>
          ))}
        </div>
      </section>
      <section className="surface-card settings-card">
        <div>
          <h2>你的旅行手帐</h2>
          <p>
            每位学习者有独立的本机档案。换设备或清理浏览器前，请先导出备份。
          </p>
          {onManageProfiles && (
            <button
              className="secondary-button manage-learning-profiles"
              onClick={onManageProfiles}
            >
              <Users size={16} />
              切换学习档案
            </button>
          )}
        </div>
        <form
          className="name-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const trimmed = name.trim();
            if (!trimmed || trimmed.length > 24) {
              notify("请填写 1–24 个字符的称呼。");
              return;
            }
            if (await update({ ...progress, name: trimmed }))
              notify("称呼已更新，下一站也一起出发。");
          }}
        >
          <label htmlFor="learner-name">我希望被称呼为</label>
          <input
            id="learner-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={24}
          />
          <button className="secondary-button" type="submit">
            保存称呼
          </button>
        </form>
        <BackupPanel
          progress={progress}
          update={importBackup ?? update}
          notify={notify}
          onImported={(next) => setName(next.name)}
        />
        <div className="privacy-note">
          <ShieldCheck size={16} />
          <span>无需注册 · 本机档案不设密码 · 不会自动云同步</span>
        </div>
      </section>
    </>
  );
}
