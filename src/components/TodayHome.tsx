import {
  ArrowRight,
  BookOpen,
  Compass,
  MessageCircle,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
} from "lucide-react";
import { getDailyJourney } from "../learning/daily-journey";
import { getRecommendedTask } from "../learning/graded-curriculum";
import {
  getActiveEncounter,
  getRecommendedEncounter,
} from "../adventure/engine";
import type { Progress } from "../learning/types";
import { PlanetArt } from "../defense/DefenseArt";
import AdventureJournal from "./AdventureJournal";
import "../styles/today-home.css";

export interface TodayHomeProps {
  progress: Progress;
  onDaily?: () => void;
  onDefense?: () => void;
  onEncounter?: (attemptId?: string) => void;
  onReview: () => void;
  onCourse: (id: string) => void;
  onScenario: (id: string) => void;
  onFeed: () => void;
}
export default function TodayHome(props: TodayHomeProps) {
  const journey = getDailyJourney(props.progress);
  const recommended = getRecommendedTask(props.progress);
  const encounter = getRecommendedEncounter(props.progress);
  const active = getActiveEncounter(props.progress);
  const run = props.progress.defense.run;
  const unfinished = run && !["victory", "defeat"].includes(run.phase);
  const nextCourse = () =>
    recommended &&
    (recommended.kind === "course"
      ? props.onCourse(recommended.id)
      : props.onScenario(recommended.id));
  return (
    <div className="today-product-home">
      <section className="today-continue" aria-label="继续今天">
        <div className="today-continue-copy">
          <span className="small-label">
            <Compass size={14} /> YOUR NEXT SMALL ADVENTURE
          </span>
          <h2>
            {journey.complete
              ? "今天的小目标，已经完成。"
              : "继续今天，把英语用起来。"}
          </h2>
          <p>
            守过一波，接住一段生活对话，再用自己的信息说一次。每一步都能分开完成。
          </p>
          <button
            className="primary-button"
            disabled={!props.onDaily}
            aria-label="继续今日路线"
            onClick={props.onDaily}
          >
            {journey.complete ? "回看今天的足迹" : "继续今天的任务"}
            <ArrowRight size={16} />
          </button>
        </div>
        <div className="today-route-count">
          <strong>
            {journey.completedTasks} / {journey.totalTasks}
          </strong>
          <span>真实完成的小目标</span>
          <div
            className="progress-track"
            role="progressbar"
            aria-label="首页今日任务进度"
            aria-valuenow={journey.completedTasks}
            aria-valuemax={journey.totalTasks}
            aria-valuemin={0}
          >
            <i
              style={{
                width: `${(100 * journey.completedTasks) / journey.totalTasks}%`,
              }}
            />
          </div>
          <small>建议{journey.minutes}分钟 · 随时暂停</small>
        </div>
      </section>
      <div className="today-primary-actions">
        <section className="today-expedition-card">
          <PlanetArt className="today-planet" />
          <span className="small-label">LEXICON GUARDIANS</span>
          <h3>{unfinished ? "你的远征，停在这里。" : "去守住一座灯塔。"}</h3>
          <p>
            {unfinished
              ? `第${run.stage}关 · 第${run.wave}波，原阵容和构筑都保留着。`
              : "选队长、组阵容、搭配遗物；波间还能用生活英语换补给。"}
          </p>
          <button
            aria-label="进入我的远征"
            disabled={!props.onDefense}
            onClick={props.onDefense}
          >
            <Shield size={16} />
            {unfinished ? "继续保存的远征" : "开始我的远征"}
            <ArrowRight size={15} />
          </button>
        </section>
        <section className="today-encounter-card">
          <span className="today-card-symbol">
            <MessageCircle size={23} />
          </span>
          <span className="small-label">A REAL CONVERSATION</span>
          <h3>
            {active && !active.attempt.completedOn
              ? "上次的话，还能接着说。"
              : "把英语，带回生活。"}
          </h3>
          <p>
            {active && !active.attempt.completedOn
              ? `${active.encounter.title} · 已保存${active.attempt.step}轮回应。`
              : `${encounter.title}：提出需求，听清对方，再把回应说完整。`}
          </p>
          <button
            className="text-button"
            aria-label="进入生活对话"
            disabled={!props.onEncounter}
            onClick={() =>
              props.onEncounter?.(
                active && !active.attempt.completedOn
                  ? active.attempt.id
                  : undefined,
              )
            }
          >
            进入生活对话
            <ArrowRight size={15} />
          </button>
        </section>
      </div>
      <div className="today-small-actions">
        <button onClick={props.onReview}>
          <RotateCcw size={20} />
          <span>
            <strong>
              {journey.dueCount
                ? `${journey.dueCount}个词句，等你回想`
                : "记忆背包，按自己的节奏复习"}
            </strong>
            <small>明确自评后，才更新复习安排</small>
          </span>
          <ArrowRight size={16} />
        </button>
        {recommended && (
          <button onClick={nextCourse}>
            <BookOpen size={20} />
            <span>
              <strong>沿主线，学一点新内容</strong>
              <small>{recommended.label}</small>
            </span>
            <ArrowRight size={16} />
          </button>
        )}
        <button aria-label="去看英语短片" onClick={props.onFeed}>
          <Play size={20} />
          <span>
            <strong>想轻松一点，就刷一段日常</strong>
            <small>短片、字幕和配音，随时继续</small>
          </span>
          <ArrowRight size={16} />
        </button>
      </div>
      <p className="today-product-note">
        <Sparkles size={15} />
        任务记录实际战斗与回应；通关、经验和词卡数量都不代表口语等级。
      </p>
      <AdventureJournal
        progress={props.progress}
        onReview={props.onReview}
        onEncounter={props.onEncounter}
      />
    </div>
  );
}
