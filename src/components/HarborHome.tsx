import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  Compass,
  Gamepad2,
  GraduationCap,
  Headphones,
  Play,
  Puzzle,
  Shield,
} from "lucide-react";
import type { Progress } from "../learning/types";
import { getRecommendedTask } from "../learning/graded-curriculum";
import { allMicroCourses, allScenarios } from "../learning/content-registry";
import { HeroArt } from "../defense/DefenseArt";
import AdventureJournal from "./AdventureJournal";
import "../styles/today-home.css";
import "./harbor-home.css";
export type DiscoveryMode = "home" | "feed" | "game" | "class" | "arcade";
interface Props {
  progress: Progress;
  onHarbor?: () => void;
  onReview: () => void;
  onMode: (mode: DiscoveryMode) => void;
  onPath?: () => void;
  onDaily?: () => void;
  onDefense?: () => void;
  onEncounter?: (id?: string) => void;
  onCourse: (id: string) => void;
  onScenario: (id: string) => void;
  onLegacy: () => void;
}
const phases: Record<string, string> = {
  briefing: "码头 · 听清伙伴的需要",
  order: "集市 · 为队伍采购",
  delivery: "城门 · 把物资送到",
  equipment: "工坊 · 选择这次的装备",
  battle: "防线 · 守住灯塔",
  debrief: "战后 · 回应伙伴",
  complete: "这一程已保存",
};
export default function HarborHome(props: Props) {
  const [more, setMore] = useState(false);
  const run = props.progress.harbor?.run;
  const active = run && run.phase !== "complete";
  const recommended = getRecommendedTask(props.progress);
  const unfinished = Object.entries(props.progress.experience.sessions)
    .reverse()
    .find(([id, s]) => {
      const [kind, cid] = id.split(":");
      const length =
        kind === "scenario"
          ? allScenarios.find((v) => v.id === cid)?.steps.length
          : allMicroCourses.find((v) => v.id === cid)?.checks.length;
      return length && (s.index > 0 || (s.slide ?? 0) > 0) && s.index < length;
    });
  return (
    <div className="harbor-home">
      <header className="harbor-home-heading">
        <span>第一章</span>
        <h1>海港灯塔</h1>
        <p>
          {active
            ? phases[run.phase]
            : "伙伴在码头等你。听清他的需要，一起守住灯塔。"}
        </p>
      </header>
      <section className="harbor-home-chapter" aria-label="海港灯塔章节">
        <div className="harbor-home-scene" aria-hidden="true">
          <img
            className="harbor-home-landscape"
            src="/art/harbor-scene.webp"
            alt=""
          />
          <div className="harbor-home-party">
            <HeroArt kind="ranger" />
            <HeroArt kind="mage" />
            <HeroArt kind="frost" />
          </div>
        </div>
        <div className="harbor-home-chapter-copy">
          <span className="harbor-home-duration">
            一程约 3–5 分钟 · 随时续玩
          </span>
          <h2>{active ? "上次的旅程，接着走。" : "今天，带队伍平安抵达。"}</h2>
          <p>听需求，采购维修包，选择装备，再试试你的小队。</p>
          {props.onHarbor ? (
            <button
              className="primary-button harbor-home-start"
              onClick={props.onHarbor}
            >
              {active ? "继续冒险" : "开始海港灯塔"}
              <ArrowRight size={19} />
            </button>
          ) : (
            <p role="status">章节暂时无法打开，可在下面继续学习。</p>
          )}
          <small>可听音、看提示或打字。无需一直开着麦克风。</small>
        </div>
      </section>
      <div className="harbor-home-footnote">
        <Headphones size={17} />
        <span>先听懂一句，再试着把它用出来。</span>
      </div>
      <details className="harbor-home-more" open={more}>
        <summary
          onClick={(event) => {
            event.preventDefault();
            setMore(!more);
          }}
        >
          更多练习
          <ChevronRight size={17} />
        </summary>
        {more && (
          <div className="harbor-home-resources">
            <div
              className="harbor-home-mode-list"
              role="tablist"
              aria-label="学习方式"
            >
              {[
                { id: "home", title: "今日", icon: Compass },
                { id: "feed", title: "随心刷", icon: Play },
                { id: "game", title: "剧情闯关", icon: Gamepad2 },
                { id: "class", title: "轻课堂", icon: GraduationCap },
                { id: "arcade", title: "游戏城", icon: Puzzle },
              ].map((m) => (
                <button
                  key={m.id}
                  role="tab"
                  aria-selected={m.id === "home"}
                  onClick={() => props.onMode(m.id as DiscoveryMode)}
                >
                  <m.icon size={18} />
                  {m.title}
                </button>
              ))}
            </div>
            {props.onPath && (
              <button aria-label="打开分级学习主线" onClick={props.onPath}>
                <BookOpen size={18} />
                分级学习
                <ArrowRight size={16} />
              </button>
            )}
            {props.onDaily && (
              <button aria-label="打开今日学习路线" onClick={props.onDaily}>
                今日学习路线
                <ArrowRight size={16} />
              </button>
            )}
            {recommended ? (
              <button
                aria-label="开始推荐任务"
                onClick={() =>
                  recommended.kind === "course"
                    ? props.onCourse(recommended.id)
                    : props.onScenario(recommended.id)
                }
              >
                开始推荐任务<small>{recommended.label}</small>
              </button>
            ) : (
              <p>全部主线任务已完成，可以换个场景再练一次。</p>
            )}
            {unfinished && (
              <button
                onClick={() => {
                  const [k, id] = unfinished[0].split(":");
                  k === "scenario" ? props.onScenario(id) : props.onCourse(id);
                }}
              >
                继续学习
              </button>
            )}
            <button onClick={props.onReview}>
              今天学的，记得再见一面
              <ArrowRight size={16} />
            </button>
            {props.onEncounter && (
              <button onClick={() => props.onEncounter?.()}>
                生活对话练习
                <ArrowRight size={16} />
              </button>
            )}
            {props.onDefense && (
              <button onClick={props.onDefense}>
                <Shield size={18} />
                星语守城 · 原有远征
                <ArrowRight size={16} />
              </button>
            )}
            <AdventureJournal
              progress={props.progress}
              onReview={props.onReview}
              onEncounter={props.onEncounter}
            />
            <button onClick={props.onLegacy}>
              六站起步热身 开始今日冒险
              <ArrowRight size={16} />
            </button>
          </div>
        )}
      </details>
    </div>
  );
}
