import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Coins,
  Heart,
  MessageCircle,
  Sparkles,
  Zap,
} from "lucide-react";
import { adventureEncounters } from "../adventure/content";
import EncounterPortrait from "../adventure/EncounterPortrait";
import {
  getActiveEncounter,
  getRecommendedEncounter,
} from "../adventure/engine";
import type {
  AdventureAction,
  AdventureFeedback,
  LearningEncounter,
} from "../adventure/types";
import type { Progress } from "../learning/types";
import EncounterConversation from "./EncounterConversation";
import EncounterResults from "./EncounterResults";
import { Dialog } from "./ui";
import "../styles/encounter.css";

export interface EncounterPlayerProps {
  progress: Progress;
  onAction: (action: AdventureAction) => Promise<AdventureFeedback | null>;
  onClose: () => void;
  notify: (message: string) => void;
  suspended?: boolean;
  context?: { runId: number; campWave: 3 | 5; stage: number };
  reviewAttemptId?: string;
}
export default function EncounterPlayer(props: EncounterPlayerProps) {
  const context = props.context;
  const recommended = context
    ? (adventureEncounters.find((item) => item.stage === context.stage) ??
      adventureEncounters[0])
    : getRecommendedEncounter(props.progress);
  const [selectedId, select] = useState(recommended.id);
  const [choosing, choose] = useState(false);
  const [startedHere, setStartedHere] = useState(false);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState("");
  const [feedback, setFeedback] = useState("");
  const working = useRef(false),
    mounted = useRef(true);
  const active = getActiveEncounter(props.progress);
  const resumedId = useRef(
    active && !active.attempt.completedOn ? active.attempt.id : null,
  );
  const relevant =
    active &&
    (!context ||
      (active.attempt.runId === context.runId &&
        active.attempt.campWave === context.campWave)) &&
    (!active.attempt.completedOn ||
      startedHere ||
      active.attempt.id === resumedId.current ||
      active.attempt.id === props.reviewAttemptId ||
      Boolean(context))
      ? active
      : null;
  const encounter =
    adventureEncounters.find((item) => item.id === selectedId) ?? recommended;
  const stop = () => window.speechSynthesis?.cancel();
  useEffect(() => {
    mounted.current = true;
    const hidden = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      mounted.current = false;
      stop();
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);
  useEffect(() => {
    if (props.suspended) stop();
  }, [props.suspended]);
  useEffect(() => {
    stop();
    setFeedback("");
  }, [relevant?.attempt.id, relevant?.attempt.step]);
  const action = async (next: AdventureAction) => {
    if (working.current || props.suspended) return null;
    working.current = true;
    setBusy(true);
    setIssue("");
    try {
      const result = await props.onAction(next);
      if (!result)
        throw new Error("这一步还没有保存，请重试。原来的对话仍保留着。");
      if (mounted.current) {
        setFeedback(
          next.type === "hint" && result.accepted
            ? "参考已显示，这一轮会记录为辅助练习。"
            : result.message,
        );
        if (result.accepted && next.type === "start") {
          choose(false);
          setStartedHere(true);
        }
      }
      return result;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "这一步没有保存，请重试。";
      if (mounted.current) {
        setIssue(message);
        props.notify(message);
      }
      return null;
    } finally {
      working.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const start = (item: LearningEncounter, intentId: string) =>
    void action({
      type: "start",
      encounterId: item.id,
      intentId,
      ...(context ? { runId: context.runId, campWave: context.campWave } : {}),
    });
  return (
    <Dialog
      title="营地生活对话"
      closeLabel="退出营地对话"
      closeDisabled={busy}
      wide
      onClose={() => {
        if (!working.current) {
          stop();
          props.onClose();
        }
      }}
    >
      <div className="encounter-player">
        <header className="enc-heading">
          <span className="small-label">
            <MessageCircle size={14} /> WORDS FOR THE WAY
          </span>
          <h1>让一句英语，帮你继续旅程。</h1>
          <p>
            {context
              ? "巡逻暂歇，来营地补给。先说明你的需求，再接住对方的一句回应。"
              : "点餐、问路、求助与安排生活。练过的真实句子，会留在你的表达记录里。"}
          </p>
        </header>
        {issue && (
          <p className="enc-alert" role="alert">
            {issue}
          </p>
        )}
        {feedback && !issue && (
          <p className="enc-feedback" role="status">
            {feedback}
          </p>
        )}
        {relevant && !choosing ? (
          relevant.attempt.completedOn ? (
            <EncounterResults
              progress={props.progress}
              active={relevant}
              busy={busy || Boolean(props.suspended)}
              onAction={action}
              onAnother={() => {
                choose(true);
                stop();
              }}
              onReturn={
                context
                  ? () => {
                      stop();
                      props.onClose();
                    }
                  : undefined
              }
              notify={props.notify}
              suspended={props.suspended}
            />
          ) : (
            <EncounterConversation
              key={`${relevant.attempt.id}:${relevant.attempt.step}`}
              active={relevant}
              busy={busy || Boolean(props.suspended)}
              onAction={action}
              notify={props.notify}
            />
          )
        ) : (
          <>
            {!context && (
              <div
                className="enc-topic-picker"
                role="group"
                aria-label="生活任务主题"
              >
                {adventureEncounters.map((item) => (
                  <button
                    key={item.id}
                    aria-label={`选择生活任务：${item.title}`}
                    aria-pressed={encounter.id === item.id}
                    disabled={busy || props.suspended}
                    onClick={() => select(item.id)}
                  >
                    {item.title}
                  </button>
                ))}
              </div>
            )}
            <section className="enc-scene">
              <div className="enc-character" aria-hidden="true">
                <EncounterPortrait
                  stage={encounter.stage}
                  className="enc-npc-portrait"
                />
                <Sparkles size={15} />
              </div>
              <div>
                <span className="small-label">
                  CAMP {String(encounter.stage).padStart(2, "0")}
                </span>
                <h2>{encounter.title}</h2>
                <strong>{encounter.npc}</strong>
                <p>{encounter.scene}</p>
              </div>
            </section>
            <div className="enc-choice-heading">
              <h2>先选你真正需要的补给。</h2>
              <p>
                所有意图都可以选择，表达的需求不同，营地补给也不同。独立练习时只保存表达，不发战斗奖励。
              </p>
            </div>
            <div className="enc-intent-grid">
              {encounter.intents.map((intent) => {
                const Icon =
                  intent.reward === "coins"
                    ? Coins
                    : intent.reward === "repair"
                      ? Heart
                      : Zap;
                return (
                  <button
                    key={intent.id}
                    aria-label={`选择补给意图：${intent.title}`}
                    disabled={busy || props.suspended}
                    onClick={() => start(encounter, intent.id)}
                  >
                    <Icon size={23} />
                    <strong>{intent.title}</strong>
                    <span>用两轮真实回应，把需求说明白。</span>
                    <ArrowRight size={17} />
                  </button>
                );
              })}
            </div>
          </>
        )}
        <p className="enc-honest-note">
          按有限示例核对，未匹配不代表你的英语错误。可以查看参考后自行确认；这里不提供AI语法或口语评分。
        </p>
      </div>
    </Dialog>
  );
}
