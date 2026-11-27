import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Flag, RotateCcw, Sparkles } from "lucide-react";
import type { Progress } from "../learning/types";
import { localDate } from "../learning/engine";
import type {
  GameBoard,
  GameFeedback,
  GameMode,
  GameSession,
} from "../games/types";
import { getGameBoard, getGameSummary } from "../games/rounds";
import { Dialog } from "./ui";
import MatchGame from "./MatchGame";
import BuildGame from "./BuildGame";
import ListenGame from "./ListenGame";
import "../styles/arcade.css";

export const GAME_TITLES: Record<GameMode, string> = {
  match: "词句寻宝",
  build: "句子拼桥",
  listen: "听音快递",
};
export interface GameViewProps {
  board: GameBoard;
  session: GameSession;
  busy: boolean;
  onAnswer: (
    questionId: string,
    answer: string,
  ) => Promise<GameFeedback | null>;
  onHint: (questionId: string) => Promise<boolean>;
  notify: (message: string) => void;
}
export interface GamePlayerProps {
  mode: GameMode;
  progress: Progress;
  notify: (message: string) => void;
  suspended?: boolean;
  onAnswer: (
    mode: GameMode,
    seed: number,
    questionId: string,
    answer: string,
  ) => Promise<GameFeedback | null>;
  onHint: (
    mode: GameMode,
    seed: number,
    questionId: string,
  ) => Promise<boolean>;
  onRestart: (mode: GameMode) => Promise<boolean>;
  onClose: () => void;
  onReview?: (wordId: string, remembered: boolean) => Promise<boolean>;
  onUnit?: (unitId: string) => void;
}

export default function GamePlayer({
  mode,
  progress,
  notify,
  suspended = false,
  onAnswer,
  onHint,
  onRestart,
  onClose,
  onReview,
  onUnit,
}: GamePlayerProps) {
  const session = progress.games.sessions[mode];
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState("");
  const [feedback, setFeedback] = useState<GameFeedback | null>(null);
  const [award, setAward] = useState<number | null>(null);
  const [reviewBusy, setReviewBusy] = useState<string | null>(null);
  const [references, setReferences] = useState<string[]>([]);
  const generation = useRef(0);
  const operating = useRef(false);
  useEffect(() => {
    generation.current += 1;
    operating.current = false;
    setBusy(false);
    setIssue("");
    setFeedback(null);
    setAward(null);
    setReviewBusy(null);
    setReferences([]);
    window.speechSynthesis?.cancel();
    return () => {
      generation.current += 1;
      window.speechSynthesis?.cancel();
    };
  }, [mode, session?.seed]);
  useEffect(() => {
    const stop = () => window.speechSynthesis?.cancel();
    const hidden = () => {
      if (document.hidden) stop();
    };
    if (suspended) stop();
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", stop);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [suspended]);
  if (!session)
    return (
      <Dialog
        title={`${GAME_TITLES[mode]} · 小游戏`}
        onClose={onClose}
        closeLabel="退出小游戏"
      >
        <div className="arcade-recovery">
          <Flag size={34} />
          <h2>没有找到这关的保存记录。</h2>
          <p>先回到小游戏入口，再选择一个玩法。你的课程记录没有改变。</p>
          <button className="primary-button" onClick={onClose}>
            回到小游戏
          </button>
        </div>
      </Dialog>
    );
  const board = getGameBoard(mode, session);
  const summary = getGameSummary(mode, session);
  const answer = async (questionId: string, value: string) => {
    if (operating.current || suspended) return null;
    operating.current = true;
    setBusy(true);
    setIssue("");
    const token = generation.current;
    try {
      const result = await onAnswer(mode, session.seed, questionId, value);
      if (token !== generation.current) return null;
      if (!result) {
        setIssue("这一步还没有保存，选择已保留，请再试一次。");
        return null;
      }
      setFeedback(result);
      if (result.complete) setAward(result.awardedXP);
      return result;
    } catch {
      if (token === generation.current)
        setIssue("这一步还没有保存，选择已保留，请再试一次。");
      return null;
    } finally {
      if (token === generation.current) {
        operating.current = false;
        setBusy(false);
      }
    }
  };
  const hint = async (questionId: string) => {
    if (operating.current || suspended) return false;
    operating.current = true;
    setBusy(true);
    setIssue("");
    const token = generation.current;
    try {
      const saved = await onHint(mode, session.seed, questionId);
      if (token !== generation.current) return false;
      if (!saved) setIssue("提示状态还没有保存，请再试一次。");
      return saved;
    } catch {
      if (token === generation.current)
        setIssue("提示状态还没有保存，请再试一次。");
      return false;
    } finally {
      if (token === generation.current) {
        operating.current = false;
        setBusy(false);
      }
    }
  };
  const restart = async () => {
    if (operating.current || suspended) return;
    operating.current = true;
    setBusy(true);
    setIssue("");
    const token = generation.current;
    try {
      if (!(await onRestart(mode)) && token === generation.current)
        setIssue("新关还没有保存，当前进度已保留。");
    } catch {
      if (token === generation.current)
        setIssue("新关还没有保存，当前进度已保留。");
    } finally {
      if (token === generation.current) {
        operating.current = false;
        setBusy(false);
      }
    }
  };
  const rate = async (wordId: string, remembered: boolean) => {
    if (!onReview || operating.current || suspended) return;
    operating.current = true;
    setReviewBusy(wordId);
    setIssue("");
    const token = generation.current;
    try {
      if (!(await onReview(wordId, remembered)) && token === generation.current)
        setIssue("这次自评还没有保存，可以重试。");
    } catch {
      if (token === generation.current)
        setIssue("这次自评还没有保存，可以重试。");
    } finally {
      if (token === generation.current) {
        operating.current = false;
        setReviewBusy(null);
      }
    }
  };
  const day = localDate();
  const due = summary.words.filter(
    (word) =>
      progress.reviews[word.id] &&
      progress.reviews[word.id].due <= day &&
      !progress.reviewLog[day]?.includes(word.id),
  );
  const fresh = summary.words.filter(
    (word) => !progress.reviews[word.id],
  ).length;
  const viewProps = {
    board,
    session,
    busy: busy || suspended,
    onAnswer: answer,
    onHint: hint,
    notify,
  };
  return (
    <Dialog
      title={`${GAME_TITLES[mode]} · 小游戏`}
      onClose={onClose}
      closeLabel="退出小游戏"
      wide
    >
      <div className={`game-player game-player-${mode}`}>
        <header className="arcade-player-heading">
          <div>
            <span className="small-label">A LITTLE PLAY, A USEFUL PHRASE</span>
            <h2>{GAME_TITLES[mode]}</h2>
          </div>
          <span className="arcade-round-progress">
            <Check size={15} />
            完成 {summary.solved} / {summary.total}
          </span>
        </header>
        {!summary.complete ? (
          <>
            {mode === "match" && <MatchGame key={board.seed} {...viewProps} />}
            {mode === "build" && <BuildGame key={board.seed} {...viewProps} />}
            {mode === "listen" && (
              <ListenGame key={board.seed} {...viewProps} />
            )}
            {feedback && (
              <div
                className={`arcade-feedback ${feedback.correct ? "positive" : "retry"}`}
                role="status"
              >
                <span aria-hidden="true">{feedback.correct ? "✦" : "↻"}</span>
                <p>{feedback.message}</p>
              </div>
            )}
            <footer className="arcade-round-footer">
              <p>已确认的关卡进度会保留，可以随时暂停。</p>
              <button
                className="text-button"
                disabled={busy || suspended}
                onClick={() => void restart()}
              >
                <RotateCcw size={15} />
                换一组题
              </button>
            </footer>
          </>
        ) : (
          <section className="arcade-outcome" aria-label="小游戏结算">
            <div className="arcade-outcome-art" aria-hidden="true">
              {mode === "match" ? "🌷" : mode === "build" ? "🌉" : "📮"}
              <span>✦</span>
            </div>
            <span className="small-label">YOUR SMALL WIN</span>
            <h2>这一小关，完成了。</h2>
            {award !== null && (
              <p className="arcade-award">
                {award > 0
                  ? `+${award} XP`
                  : "今天这个玩法已计过奖励，继续练习不重复加 XP。"}
              </p>
            )}
            {award === null && (
              <p>通关记录已保存。每种玩法每日首次完整通关记一次奖励。</p>
            )}
            <div className="arcade-result-stats">
              <div>
                <strong>
                  {summary.firstTry} / {summary.total}
                </strong>
                <span>一次匹配且未用提示</span>
              </div>
              <div>
                <strong>{summary.mistakes}</strong>
                <span>次调整</span>
              </div>
              <div>
                <strong>{summary.hinted}</strong>
                <span>题使用提示或文字</span>
              </div>
            </div>
            <p className="arcade-quiet">
              这是本关练习记录，不是词汇量、口语或听力等级评分。
            </p>
            {onReview && due.length > 0 && (
              <section className="arcade-self-review" aria-label="主动回忆自评">
                <h3>不看参考，再想起一次。</h3>
                <p>
                  能独立说出含义或例句，再选“能独立想起”。刚用过提示，就如实选“还需提示”；自评后才安排间隔复习。
                </p>
                {due.map((word) => (
                  <article key={word.id}>
                    <h4 lang="en">{word.english}</h4>
                    <button
                      className="text-button"
                      aria-label={`查看参考：${word.english}`}
                      onClick={() =>
                        setReferences((previous) =>
                          previous.includes(word.id)
                            ? previous
                            : [...previous, word.id],
                        )
                      }
                    >
                      查看参考
                    </button>
                    {references.includes(word.id) && (
                      <div className="review-reference">
                        <p>{word.meaning}</p>
                        <p lang="en">{word.example}</p>
                        <small>{word.translation}</small>
                      </div>
                    )}
                    <div className="arcade-review-actions">
                      <button
                        className="secondary-button"
                        aria-label={`还需提示：${word.english}`}
                        disabled={Boolean(reviewBusy) || suspended}
                        onClick={() => void rate(word.id, false)}
                      >
                        还需提示
                      </button>
                      <button
                        className="primary-button"
                        aria-label={`能独立想起：${word.english}`}
                        disabled={Boolean(reviewBusy) || suspended}
                        onClick={() => void rate(word.id, true)}
                      >
                        能独立想起
                      </button>
                    </div>
                  </article>
                ))}
              </section>
            )}
            {fresh > 0 && (
              <p className="arcade-next-note">
                这关还有 {fresh}{" "}
                个初见词句，去课程里把它们用起来，再收进记忆背包。
              </p>
            )}
            <div className="arcade-outcome-actions">
              <button
                className="secondary-button"
                disabled={busy || Boolean(reviewBusy) || suspended}
                onClick={() => void restart()}
              >
                <RotateCcw size={16} />
                再开一关
              </button>
              {onUnit && (
                <button
                  className="secondary-button"
                  onClick={() => onUnit(session.unitId)}
                >
                  学习本关单元
                  <ArrowRight size={16} />
                </button>
              )}
              <button className="primary-button" onClick={onClose}>
                <Sparkles size={16} />
                收好这次小成果
              </button>
            </div>
          </section>
        )}
        {issue && (
          <p className="arcade-save-issue" role="alert">
            {issue}
          </p>
        )}
      </div>
    </Dialog>
  );
}
