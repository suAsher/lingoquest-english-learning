import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  BookOpen,
  Check,
  ChevronRight,
  Eye,
  Headphones,
  Mic,
} from "lucide-react";
import {
  allClips as clips,
  allExperiencePhrases as experiencePhrases,
} from "../learning/content-registry";
import ClipPlayer from "./ClipPlayer";
import { buildFeedRound } from "../feed/queue";
import { loadFeedMuted, saveFeedMuted } from "../feed/preferences";
import { getStageForCourse } from "../learning/graded-curriculum";
import DiscoveryStageFilter, {
  type DiscoveryStage,
} from "./DiscoveryStageFilter";
import "../styles/feed-playback.css";
import type {
  ActivityFeedback,
  ActivityId,
  ShortClip,
  Topic,
} from "../experience/types";
import type { Progress, Word } from "../learning/types";
import { practiceUnits } from "../practice/content";

interface FeedProps {
  compact?: boolean;
  onPractice?: (phraseId: string) => void;
  progress: Progress;
  onCollect: (id: string, clipId: string) => Promise<boolean>;
  onAnswer: (
    id: ActivityId,
    answer: string,
  ) => Promise<ActivityFeedback | null>;
  onScenario: (id: string) => void;
  onCourse?: (id: string) => void;
  onSpeak: (phrase: Word) => void;
  onReview: () => void;
  notify: (message: string) => void;
  suspended?: boolean;
  onClipChange?: (clipId: string) => void;
  onWatched?: (clipId: string) => void;
}
const topics: { id: Topic | "all" | "saved"; label: string }[] = [
  { id: "all", label: "为你精选" },
  { id: "life", label: "生活日常" },
  { id: "social", label: "认识朋友" },
  { id: "travel", label: "出门旅行" },
  { id: "saved", label: "我的收藏" },
];

export default function ShortFeed(props: FeedProps) {
  const [topic, setTopic] = useState<Topic | "all" | "saved">("all");
  const [stage, setStage] = useState<DiscoveryStage>("all");
  const [roundClips, setRoundClips] = useState(() =>
    buildFeedRound(clips, props.progress.experience.watchedClipIds ?? [], 0),
  );
  const [round, setRound] = useState(0);
  const [roundSeen, setRoundSeen] = useState(
    () => new Set(props.progress.experience.watchedClipIds ?? []),
  );
  const [viewedHere, setViewedHere] = useState<string[]>([]);
  const [continuous, setContinuous] = useState(true);
  const [pauseRequest, setPauseRequest] = useState(0);
  const [roundFinished, setRoundFinished] = useState(false);
  const watched = new Set([
    ...(props.progress.experience.watchedClipIds ?? []),
    ...viewedHere,
  ]);
  const initial = roundClips.findIndex(
    (c) => c.id === props.progress.experience.lastClipId,
  );
  const [index, setIndex] = useState(Math.max(0, initial));
  const [muted, setMuted] = useState(loadFeedMuted);
  const [speed, setSpeed] = useState(1);
  const [captions, setCaptions] = useState<"both" | "en" | "off">("both");
  const scroll = useRef<HTMLDivElement>(null);
  const items = roundClips.filter(
    (clip) =>
      (stage === "all" || getStageForCourse(clip.courseId).id === stage) &&
      (topic === "all" ||
        (topic === "saved"
          ? props.progress.experience.savedPhraseIds.includes(clip.phraseId)
          : clip.topic === topic)),
  );
  const reviewing =
    items.length > 0 && items.every((clip) => roundSeen.has(clip.id));
  const allVisibleWatched =
    items.length > 0 && items.every((clip) => watched.has(clip.id));
  const active = items[Math.min(index, Math.max(0, items.length - 1))];
  const visibleClipIds = items.map((clip) => clip.id).join("|");
  useLayoutEffect(() => {
    if (index < items.length || index === 0) return;
    const next = Math.max(0, items.length - 1);
    setIndex(next);
    scroll.current?.scrollTo?.({ top: next * scroll.current.clientHeight });
  }, [index, items.length]);
  const lastVisible = useRef(active?.id);
  const remember = useRef(props.onClipChange);
  remember.current = props.onClipChange;
  useEffect(() => {
    if (!active || lastVisible.current === active.id) return;
    lastVisible.current = active.id;
    const timer = setTimeout(() => remember.current?.(active.id), 350);
    return () => clearTimeout(timer);
  }, [active?.id]);
  useLayoutEffect(() => {
    if (scroll.current && initial > 0)
      scroll.current.scrollTop = initial * scroll.current.clientHeight;
  }, []);
  const go = (next: number) => {
    const safe = Math.max(0, Math.min(items.length - 1, next));
    setIndex(safe);
    setRoundFinished(false);
    scroll.current?.scrollTo?.({
      top: safe * scroll.current.clientHeight,
      behavior: "smooth",
    });
  };
  useEffect(() => {
    if (!scroll.current || typeof IntersectionObserver === "undefined") return;
    let observing = true;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!observing) return;
        const visible = entries
          .filter(
            (entry) => entry.isIntersecting && entry.intersectionRatio > 0.6,
          )
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible)
          setIndex(Number((visible.target as HTMLElement).dataset.index));
      },
      { root: scroll.current, threshold: [0.6] },
    );
    scroll.current
      .querySelectorAll(".feed-snap-item")
      .forEach((element) => observer.observe(element));
    return () => {
      observing = false;
      observer.disconnect();
    };
  }, [topic, stage, visibleClipIds, round]);
  const nextRound = () => {
    setRoundClips(buildFeedRound(clips, [...watched], round + 1));
    setRound(round + 1);
    setRoundSeen(new Set(watched));
    setIndex(0);
    setRoundFinished(false);
    scroll.current?.scrollTo?.({ top: 0 });
  };
  const finishClip = () => {
    if (!active || props.suspended || document.hidden) return;
    setViewedHere((previous) =>
      previous.includes(active.id) ? previous : [...previous, active.id],
    );
    try {
      props.onWatched?.(active.id);
    } catch {
      props.notify("看过记录暂时没有保存，可以继续播放。");
    }
    if (index < items.length - 1 && continuous) go(index + 1);
    else if (index === items.length - 1) setRoundFinished(true);
  };
  const pauseForPractice = () => {
    const video = scroll.current?.querySelector("video");
    const shouldNotify = continuous || (video && !video.paused);
    // Pause within the interaction; the request also cancels pending autoplay.
    video?.pause();
    setPauseRequest((previous) => previous + 1);
    setContinuous(false);
    if (shouldNotify) props.notify("已暂停短片和连续播放，可以安心完成练习。");
  };
  const filters = (
    <>
      <DiscoveryStageFilter
        label="短片学习阶段"
        selected={stage}
        onChange={(value) => {
          setStage(value);
          setRoundSeen(new Set(watched));
          setIndex(0);
          setRoundFinished(false);
          scroll.current?.scrollTo?.({ top: 0 });
        }}
      />
      <div className="interest-chips" aria-label="短片主题">
        {topics.map((item) => (
          <button
            key={item.id}
            aria-pressed={topic === item.id}
            onClick={() => {
              setTopic(item.id);
              setRoundSeen(new Set(watched));
              setIndex(0);
              setRoundFinished(false);
              scroll.current?.scrollTo?.({ top: 0 });
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="feed-library-summary">
        <span>
          视频库 {clips.length} 条 · 约{" "}
          {Math.round(clips.reduce((sum, clip) => sum + clip.seconds, 0) / 60)}{" "}
          分钟 · 已看 {watched.size} 条
        </span>
        {stage !== "all" && <span>当前阶段 {items.length} 条</span>}
        <button
          aria-pressed={continuous}
          onClick={() => setContinuous(!continuous)}
        >
          连续播放{continuous ? "已开" : "已关"}
        </button>
        <span>
          {reviewing ? `复习轮 ${round + 1}` : `发现轮 ${round + 1} · 优先未看`}
        </span>
      </div>
    </>
  );
  return (
    <section
      className={`short-feed ${props.compact ? "short-feed-compact" : ""}`}
    >
      {props.compact ? (
        <details className="discovery-filters">
          <summary>主题与学习阶段</summary>
          {filters}
        </details>
      ) : (
        filters
      )}
      {!active ? (
        <div className="feed-empty">
          <Bookmark size={35} />
          <h3>
            {topic === "saved"
              ? "把喜欢的表达，留给未来的自己。"
              : "这个组合暂时没有短片。"}
          </h3>
          <p>
            {topic === "saved"
              ? "遇见想用的一句，点收藏就会进入记忆背包。"
              : "换一个学习阶段或生活主题，继续发现。"}
          </p>
          <button
            className="secondary-button"
            onClick={() => {
              setTopic("all");
              setStage("all");
              setIndex(0);
            }}
          >
            去发现一句
          </button>
        </div>
      ) : (
        <>
          <div className="shorts-layout">
            <div className="shorts-stage">
              <div
                className="feed-scroll"
                ref={scroll}
                role="region"
                aria-label="英语短片内容流"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget) return;
                  if (event.key === "ArrowDown" || event.key === "PageDown") {
                    event.preventDefault();
                    go(index + 1);
                  }
                  if (event.key === "ArrowUp" || event.key === "PageUp") {
                    event.preventDefault();
                    go(index - 1);
                  }
                }}
              >
                {items.map((clip, i) => (
                  <div
                    className="feed-snap-item"
                    data-index={i}
                    key={clip.id}
                    aria-hidden="true"
                    style={{ backgroundColor: clip.color }}
                  >
                    <img
                      src={clip.posterSrc}
                      alt=""
                      loading={Math.abs(i - index) <= 1 ? "eager" : "lazy"}
                    />
                  </div>
                ))}
                <div
                  className="feed-playback-layer"
                  style={{ top: `${index * 100}%` }}
                >
                  <ClipPlayer
                    clip={active}
                    active={!props.suspended}
                    muted={muted}
                    speed={speed}
                    captions={captions}
                    onMute={() => {
                      const next = !muted;
                      setMuted(next);
                      if (!saveFeedMuted(next))
                        props.notify(
                          "声音设置暂时没有保存，本次仍按你的选择播放。",
                        );
                    }}
                    onCaption={() =>
                      setCaptions(
                        captions === "both"
                          ? "en"
                          : captions === "en"
                            ? "off"
                            : "both",
                      )
                    }
                    onSpeed={() => setSpeed(speed === 1 ? 0.75 : 1)}
                    notify={props.notify}
                    onEnded={finishClip}
                    pauseRequest={pauseRequest}
                  />
                </div>
              </div>
              <div className="feed-bottom-bar">
                <span>
                  <span className="live-dot" />
                  原创情景动画 · 合成配音
                </span>
                <span>
                  {String(index + 1).padStart(2, "0")} /{" "}
                  {String(items.length).padStart(2, "0")}
                </span>
              </div>
            </div>
            <div className="shorts-controls">
              <button
                aria-label="上一条短片"
                disabled={index === 0}
                onClick={() => go(index - 1)}
              >
                <ArrowUp size={19} />
              </button>
              <span>
                向上滑
                <br />
                发现下一句
              </span>
              <button
                aria-label="下一条短片"
                disabled={index >= items.length - 1}
                onClick={() => go(index + 1)}
              >
                <ArrowDown size={19} />
              </button>
            </div>
            <div
              className="short-companion"
              onFocusCapture={pauseForPractice}
              onPointerDownCapture={pauseForPractice}
            >
              <div className="content-label">
                <Headphones size={14} /> THIS LITTLE MOMENT
              </div>
              <h2>{active.title}</h2>
              <p>{active.subtitle}</p>
              <div className="clip-expression" key={`expression:${active.id}`}>
                <span className="content-label">这个词句，下次就用上</span>
                <h3>
                  {
                    experiencePhrases.find(
                      (phrase) => phrase.id === active.phraseId,
                    )?.english
                  }
                </h3>
                <p>
                  {
                    experiencePhrases.find(
                      (phrase) => phrase.id === active.phraseId,
                    )?.meaning
                  }
                </p>
                <div className="expression-actions">
                  {props.onPractice &&
                    practiceUnits.some((unit) =>
                      unit.expressions.some(
                        (expression) => expression.phraseId === active.phraseId,
                      ),
                    ) && (
                      <button
                        className="mini-action"
                        onClick={() => props.onPractice?.(active.phraseId)}
                      >
                        <Mic size={15} />
                        用这句练一次
                      </button>
                    )}
                  <CollectButton
                    clip={active}
                    progress={props.progress}
                    onCollect={props.onCollect}
                  />
                  <button
                    className="mini-action"
                    onClick={() => {
                      const phrase = experiencePhrases.find(
                        (p) => p.id === active.phraseId,
                      );
                      if (phrase) props.onSpeak(phrase);
                    }}
                  >
                    <Mic size={15} />
                    跟读这句
                  </button>
                  {props.onCourse && (
                    <button
                      className="mini-action"
                      onClick={() => props.onCourse?.(active.courseId)}
                    >
                      <BookOpen size={15} />
                      学习对应课程
                    </button>
                  )}
                </div>
              </div>
              <QuickChallenge
                key={`challenge:${active.id}`}
                clip={active}
                progress={props.progress}
                onAnswer={props.onAnswer}
                onScenario={props.onScenario}
              />
              {index === items.length - 1 && (
                <div className="feed-end-note feed-round-end">
                  <Check size={15} />
                  <p>
                    {roundFinished ? "本轮已播放完。" : "已到本轮最后一条。"}
                    当前是有限视频库，下一轮会优先未看的内容；已看内容会作为复习。
                  </p>
                  <button className="secondary-button" onClick={nextRound}>
                    {allVisibleWatched ? "开始复习轮" : "换一轮，优先未看"}
                  </button>
                </div>
              )}
            </div>
          </div>
          <p className="feed-learning-note">
            <Eye size={14} />
            看过不等于会说，试着用一句。
            <button onClick={props.onReview}>
              打开记忆背包 <ChevronRight size={14} />
            </button>
          </p>
        </>
      )}
    </section>
  );
}

function CollectButton({
  clip,
  progress,
  onCollect,
}: {
  clip: ShortClip;
  progress: Progress;
  onCollect: FeedProps["onCollect"];
}) {
  const [busy, setBusy] = useState(false);
  const saved = progress.experience.savedPhraseIds.includes(clip.phraseId);
  return (
    <button
      className={`mini-action ${saved ? "collected" : ""}`}
      disabled={saved || busy}
      aria-label={saved ? "表达已加入背包" : "收藏这句表达"}
      onClick={async () => {
        setBusy(true);
        try {
          await onCollect(clip.phraseId, clip.id);
        } finally {
          setBusy(false);
        }
      }}
    >
      <Bookmark size={15} fill={saved ? "currentColor" : "none"} />
      {saved ? "已放进背包" : "收藏表达"}
    </button>
  );
}

function QuickChallenge({
  clip,
  progress,
  onAnswer,
  onScenario,
}: {
  clip: ShortClip;
  progress: Progress;
  onAnswer: FeedProps["onAnswer"];
  onScenario: FeedProps["onScenario"];
}) {
  const [answer, setAnswer] = useState(""),
    [busy, setBusy] = useState(false),
    [feedback, setFeedback] = useState<ActivityFeedback | null>(null);
  const done =
    (progress.experience.sessions[`clip:${clip.id}`]?.index ?? 0) > 0;
  return (
    <section className="quick-challenge">
      <div className="content-label">
        <span className="challenge-dot" />
        30 秒，试着用一下
      </div>
      <h3>{clip.challenge.prompt}</h3>
      {!done && (
        <div className="quick-options">
          {clip.challenge.options.map((option) => (
            <button
              key={option}
              aria-pressed={answer === option}
              disabled={busy}
              onClick={() => {
                setAnswer(option);
                setFeedback(null);
              }}
            >
              {option}
            </button>
          ))}
        </div>
      )}
      {feedback && (
        <p
          className={`quick-feedback ${feedback.correct ? "good" : ""}`}
          role="status"
        >
          {feedback.feedback}
          {feedback.awardedXP > 0 && <strong> +{feedback.awardedXP} XP</strong>}
        </p>
      )}
      {done ? (
        <>
          <p className="quick-done">
            <Check size={14} />
            这一句已练习，现在去生活里用。
          </p>
          <button
            className="primary-button"
            onClick={() => onScenario(clip.scenarioId)}
          >
            进入相关情景
            <ChevronRight size={16} />
          </button>
        </>
      ) : (
        <button
          className="primary-button"
          disabled={!answer || busy}
          onClick={async () => {
            setBusy(true);
            try {
              const result = await onAnswer(`clip:${clip.id}`, answer);
              if (result) setFeedback(result);
            } finally {
              setBusy(false);
            }
          }}
        >
          检查我的理解
          <ChevronRight size={16} />
        </button>
      )}
    </section>
  );
}
