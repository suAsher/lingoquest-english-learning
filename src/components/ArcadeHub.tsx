import { useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Clock3,
  Compass,
  Headphones,
  Puzzle,
  Sprout,
} from "lucide-react";
import type { GameMode, StartGameOptions } from "../games/types";
import { getGameSummary } from "../games/rounds";
import { getRecommendedTask } from "../learning/graded-curriculum";
import { localDate } from "../learning/engine";
import type { Progress } from "../learning/types";
import { learningUnits } from "../path";
import { curriculumStages } from "../curriculum/stages";
import "../styles/arcade.css";
import DefenseEntry from "./DefenseEntry";

export interface ArcadeHubProps {
  progress: Progress;
  onStart: (
    mode: GameMode,
    options?: StartGameOptions,
  ) => void | Promise<unknown>;
  onDaily: () => void;
  onDefense?: () => void;
}
const games = [
  {
    mode: "match" as const,
    icon: Sprout,
    art: "🌱",
    title: "词句寻宝",
    subtitle: "让英文与含义，一起开花。",
    description: "找到4组词句搭档。点亮小花圃，遇见一组有用的表达。",
    skill: "认出含义 · 联系例句",
  },
  {
    mode: "build" as const,
    icon: Puzzle,
    art: "🌉",
    title: "句子拼桥",
    subtitle: "一块一块，搭出完整句子。",
    description: "排列词块修好3段桥。可以撤回和调整，走通一句再出发。",
    skill: "回想句型 · 排列词序",
  },
  {
    mode: "listen" as const,
    icon: Headphones,
    art: "📮",
    title: "听音快递",
    subtitle: "听清这一件，送到对的地方。",
    description: "听3个词句，选择包裹的目的地。可重听、慢速或用文字提示。",
    skill: "听辨词句 · 连接意思",
  },
];

export default function ArcadeHub({
  progress,
  onStart,
  onDaily,
  onDefense,
}: ArcadeHubProps) {
  const recommended = getRecommendedTask(progress);
  const recommendedUnit =
    recommended?.unitId ??
    (recommended
      ? learningUnits.find(
          (unit) =>
            unit.day ===
            curriculumStages.find((stage) => stage.id === recommended.stageId)
              ?.toDay,
        )?.id
      : learningUnits.at(-1)?.id) ??
    learningUnits[0].id;
  const [unitId, setUnitId] = useState(recommendedUnit);
  const [launching, setLaunching] = useState<GameMode | null>(null);
  const [issue, setIssue] = useState("");
  const starting = useRef(false);
  const launch = async (mode: GameMode, options: StartGameOptions) => {
    if (starting.current) return;
    starting.current = true;
    setLaunching(mode);
    setIssue("");
    try {
      const request = onStart(mode, options);
      if (request && (await request) === false)
        setIssue("这关还没有开启，原进度保留着，请再试一次。");
    } catch {
      setIssue("这关还没有开启，原进度保留着，请再试一次。");
    } finally {
      starting.current = false;
      setLaunching(null);
    }
  };
  const played = progress.games.log[localDate()] ?? [];
  return (
    <section className="arcade-hub" aria-label="学习小游戏">
      {onDefense && (
        <DefenseEntry state={progress.defense} onOpen={onDefense} />
      )}
      <header className="arcade-hub-heading">
        <div>
          <span className="small-label">PLAY A LITTLE, USE A LITTLE</span>
          <h2>轻练习场，也可以随时来。</h2>
          <p>想专门练词句、语序和听辨时，从下面挑一小关。</p>
        </div>
        <button
          className="text-button"
          aria-label="查看我的今日路线"
          onClick={onDaily}
        >
          <Compass size={17} />
          今日路线
          <ArrowRight size={15} />
        </button>
      </header>
      <div className="arcade-hub-choices">
        <label>
          小游戏学习单元
          <select
            value={unitId}
            disabled={Boolean(launching)}
            onChange={(event) => setUnitId(event.target.value)}
          >
            {curriculumStages.map((stage) => (
              <optgroup key={stage.id} label={stage.title}>
                {learningUnits
                  .filter(
                    (unit) =>
                      unit.day >= stage.fromDay && unit.day <= stage.toDay,
                  )
                  .map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      第{unit.day}单元 · {unit.title}
                      {unit.id === recommendedUnit ? "（推荐）" : ""}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        <span>
          <Check size={16} />
          今日已通关 {played.length} / 3 种
        </span>
      </div>
      <div className="arcade-game-grid">
        {games.map((game) => {
          const saved = progress.games.sessions[game.mode];
          const summary = saved ? getGameSummary(game.mode, saved) : null;
          const continuing = Boolean(saved && !summary?.complete);
          const savedUnit = learningUnits.find(
            (unit) => unit.id === saved?.unitId,
          );
          return (
            <article
              className={`arcade-game-card arcade-card-${game.mode}`}
              key={game.mode}
            >
              <div className="arcade-card-art" aria-hidden="true">
                <span>{game.art}</span>
                <i>✦</i>
                <b>·</b>
              </div>
              <div className="arcade-card-label">
                <game.icon size={17} />
                {game.skill}
              </div>
              <h3>{game.title}</h3>
              <strong>{game.subtitle}</strong>
              <p>{game.description}</p>
              <div className="arcade-card-meta">
                <span>
                  <Clock3 size={14} />
                  约2–3分钟
                </span>
                {played.includes(game.mode) && (
                  <span>
                    <Check size={14} />
                    今日已通关
                  </span>
                )}
              </div>
              {continuing && (
                <p className="arcade-resume-note">
                  上次：第{savedUnit?.day}单元 · 已完成 {summary?.solved} /{" "}
                  {summary?.total}。已确认的进度保留着。
                </p>
              )}
              <button
                className="primary-button"
                aria-label={`${continuing ? "继续" : "开始"}${game.title}`}
                disabled={Boolean(launching)}
                onClick={() =>
                  void launch(
                    game.mode,
                    continuing ? { restart: false } : { unitId, restart: true },
                  )
                }
              >
                {continuing ? "继续这关" : "开始这一小关"}
                <ArrowRight size={16} />
              </button>
              {continuing && (
                <>
                  <button
                    className="text-button arcade-new-round"
                    aria-label={`在所选单元开新关：${game.title}`}
                    disabled={Boolean(launching)}
                    onClick={() =>
                      void launch(game.mode, { unitId, restart: true })
                    }
                  >
                    在所选单元开新关
                  </button>
                  <small className="arcade-replace-note">
                    新开会替换这个玩法未完成的关卡。
                  </small>
                </>
              )}
            </article>
          );
        })}
      </div>
      {issue && (
        <p className="arcade-save-issue" role="alert">
          {issue}
        </p>
      )}
      <p className="arcade-rules">
        每种玩法每日首次完整通关 +5
        XP，三种合计最多15；重玩可以继续练习。题组取自已有课程与到期词句，通关不代表掌握，记忆复习仍需主动自评。
      </p>
    </section>
  );
}
