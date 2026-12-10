import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Eye,
  Headphones,
  Languages,
  Pause,
  Play,
  Star,
  Volume2,
  X,
} from "lucide-react";
import type { ApiCall } from "../account/api";
import { localDate } from "../learning/engine";
import type { Progress } from "../learning/types";
import PronunciationPractice from "../pronunciation/PronunciationPractice";
import { glossSpans } from "../reader/content";
import { tokenize } from "../reader/text";
import { createVocabState, shuffled, toggleBook } from "../vocab/engine";
import { loadLookup } from "../vocab/lookup";
import type { VocabWord } from "../vocab/types";
import {
  audioUrl,
  checkId,
  episodeId,
  lineAudioUrl,
  listenCatalog,
  parseEpisodeId,
} from "./catalog";
import { PatternStep, SpeakStep } from "./DrillSteps";
import StageCheck from "./StageCheck";
import { loadStory } from "./stories";
import { playLines, stopListening } from "./player";
import {
  applyListenEvent,
  doneCount,
  nextEpisodeId,
  recordCheck,
  type ListenEvent,
} from "./state";
import {
  LISTEN_STEPS,
  type ListenEpisode,
  type ListenLevel,
  type ListenStep,
  type ListenStory,
} from "./types";
import {
  SupportContext,
  SupportSwitch,
  getSupport,
  setSupport,
  useSupport,
} from "../study/support";
import "./listen.css";

const levelLabel = (level: string) =>
  level === "L1" ? "慢速简单" : level === "L3" ? "自然语速" : "正常语速";

const stepLabel: Record<ListenStep, string> = {
  blind: "盲听",
  study: "精听",
  dictation: "听写",
  pattern: "句型",
  speak: "开口",
  summary: "小结",
};
const RATES = [0.8, 1, 1.15] as const;

interface Props {
  progress: Progress;
  update: (change: (latest: Progress) => Progress) => Promise<boolean>;
  api?: ApiCall;
  notify: (message: string) => void;
  suspended?: boolean;
}

export default function ListenStudio(props: Props) {
  return (
    <SupportContext.Provider value={getSupport(props.progress)}>
      <ListenPages {...props} />
    </SupportContext.Provider>
  );
}

function ListenPages({
  progress,
  update,
  api,
  notify,
  suspended = false,
}: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  // The list is long (9 series): show one level at a time if wanted, and fold the series you
  // are not working on. The series of your next episode starts unfolded.
  const [level, setLevel] = useState<"all" | ListenLevel>("all");
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const upcoming = nextEpisodeId(progress.listen);
    return new Set(upcoming ? [parseEpisodeId(upcoming).storyId] : []);
  });
  const [openCheck, setOpenCheck] = useState<{
    storyId: string;
    after: number;
  } | null>(null);
  const dispatch = useCallback(
    (event: ListenEvent) =>
      void update((latest) => ({
        ...latest,
        listen: applyListenEvent(latest.listen, event),
      })),
    [update],
  );
  useEffect(() => {
    window.scrollTo?.({ top: 0, behavior: "instant" });
  }, [openId, openCheck]);
  useEffect(() => stopListening, []);

  if (openCheck)
    return (
      <CheckLoader
        key={`${openCheck.storyId}-${openCheck.after}`}
        storyId={openCheck.storyId}
        after={openCheck.after}
        progress={progress}
        update={update}
        notify={notify}
        onBack={() => {
          stopListening();
          setOpenCheck(null);
        }}
      />
    );
  if (openId)
    return (
      <EpisodeLoader
        key={openId}
        id={openId}
        progress={progress}
        update={update}
        dispatch={dispatch}
        api={api}
        notify={notify}
        suspended={suspended}
        onBack={() => {
          stopListening();
          setOpenId(null);
        }}
        onOpen={(id) => {
          stopListening();
          dispatch({ type: "open", id });
          setOpenId(id);
        }}
      />
    );

  const state = progress.listen;
  const next = nextEpisodeId(state);
  const nextInfo = next ? parseEpisodeId(next) : null;
  const nextStory = listenCatalog.find(
    (story) => story.id === nextInfo?.storyId,
  );
  const nextEpisode = nextStory?.episodes.find(
    (item) => item.n === nextInfo?.n,
  );
  const open = (id: string) => {
    dispatch({ type: "open", id });
    setOpenId(id);
  };

  return (
    <div className="lq-page listen-studio">
      <header className="lq-heading">
        <span className="lq-eyebrow">
          <Headphones size={14} aria-hidden="true" /> Listening
        </span>
        <h1>听力剧集</h1>
        <p>
          {listenCatalog.length} 条故事线、
          {listenCatalog.reduce(
            (sum, story) => sum + story.episodes.length,
            0,
          )}{" "}
          集连续对话。每集先不看字听，再逐句精听、听写，然后练句型和开口。
        </p>
      </header>
      <section className="lq-card" aria-label="题目和提示用什么语言">
        <SupportSwitch
          progress={progress}
          onChange={(value) =>
            void update((latest) => setSupport(latest, value))
          }
        />
      </section>

      {next && nextStory && nextEpisode && (
        <button type="button" className="lq-hero" onClick={() => open(next)}>
          <span className="lq-hero-icon">
            <Play size={22} aria-hidden="true" />
          </span>
          <span>
            <small>
              {state?.episodes[next] ? "继续" : "下一集"} · {nextStory.titleZh}
            </small>
            <strong>
              第 {nextEpisode.n} 集 {nextEpisode.titleZh}
            </strong>
          </span>
        </button>
      )}

      <div
        className="lq-chips listen-level-filter"
        role="group"
        aria-label="按语速筛选"
      >
        {(
          [
            ["all", "全部"],
            ["L1", levelLabel("L1")],
            ["L2", levelLabel("L2")],
            ["L3", levelLabel("L3")],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={level === value}
            className={level === value ? "is-current" : undefined}
            onClick={() => setLevel(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {listenCatalog
        .filter(
          (story) =>
            level === "all" ||
            story.episodes.some((episode) => episode.level === level),
        )
        .map((story) => {
          // A level filter always shows the matching episodes.
          const isOpen = level !== "all" || expanded.has(story.id);
          const episodes = story.episodes.filter(
            (episode) => level === "all" || episode.level === level,
          );
          return (
            <section
              key={story.id}
              className="lq-card"
              aria-labelledby={`story-${story.id}`}
            >
              <div className="listen-story-head">
                <div>
                  <h2 id={`story-${story.id}`}>{story.titleZh}</h2>
                  <p>{story.introZh}</p>
                </div>
                <span className="lq-pill">
                  {doneCount(state, story.id)}/{story.episodes.length}
                </span>
              </div>
              {level === "all" && (
                <button
                  type="button"
                  className="text-button listen-story-toggle"
                  aria-expanded={isOpen}
                  aria-controls={`episodes-${story.id}`}
                  onClick={() =>
                    setExpanded((current) => {
                      const next = new Set(current);
                      if (next.has(story.id)) next.delete(story.id);
                      else next.add(story.id);
                      return next;
                    })
                  }
                >
                  {isOpen ? "收起" : `展开 ${story.episodes.length} 集`}
                </button>
              )}
              {isOpen && (
                <>
                  <ol className="listen-episodes" id={`episodes-${story.id}`}>
                    {episodes.map((episode) => {
                      const id = episodeId(story.id, episode.n);
                      const entry = state?.episodes[id];
                      return (
                        <li key={id}>
                          <button
                            type="button"
                            className={`listen-episode${entry?.done ? " is-done" : entry ? " is-open" : ""}`}
                            onClick={() => open(id)}
                          >
                            <span className="listen-episode-n">
                              {entry?.done ? (
                                <Check size={16} aria-hidden="true" />
                              ) : (
                                episode.n
                              )}
                            </span>
                            <span>
                              <strong>{episode.titleZh}</strong>
                              <small>
                                {levelLabel(episode.level)} · {episode.lines} 句
                                {entry?.done
                                  ? " · 已完成"
                                  : entry
                                    ? ` · 进行到${stepLabel[entry.step]}`
                                    : ""}
                              </small>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                  {story.checks.length > 0 && (
                    <div className="listen-checks">
                      <strong>阶段检查</strong>
                      <small>没听过的新对话，只听不看</small>
                      <div className="lq-chips">
                        {story.checks.map((check) => {
                          const first =
                            state?.checks?.[
                              checkId(story.id, check.after)
                            ]?.[0];
                          return (
                            <button
                              key={check.after}
                              type="button"
                              onClick={() =>
                                setOpenCheck({
                                  storyId: story.id,
                                  after: check.after,
                                })
                              }
                            >
                              听完第 {check.after} 集后
                              {first
                                ? ` · 首次 ${first.correct}/${first.total}`
                                : ""}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          );
        })}
      <p className="lq-note">
        对话为原创内容；声音是合成配音，每个角色固定一种口音（美、英、澳、爱尔兰、南非、印度）。合成音比真人整齐，真实对话会更快、更含糊。
      </p>
    </div>
  );
}

function CheckLoader({
  storyId,
  after,
  progress,
  update,
  notify,
  onBack,
}: {
  storyId: string;
  after: number;
  progress: Progress;
  update: Props["update"];
  notify: (message: string) => void;
  onBack: () => void;
}) {
  const [story, setStory] = useState<ListenStory | null>(null);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState<number | null>(null);
  // Attempts made before this visit: the result screen compares against the first of them.
  const [history] = useState(
    () => progress.listen?.checks?.[checkId(storyId, after)] ?? [],
  );
  useEffect(() => {
    let alive = true;
    loadStory(storyId)
      .then((value) => alive && setStory(value))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [storyId]);
  const check = story?.extras?.checks.find((item) => item.after === after);
  if (failed || (story && !check))
    return (
      <div className="lq-page listen-studio">
        <button type="button" className="lq-back" onClick={onBack}>
          ← 返回剧集列表
        </button>
        <p className="lq-alert" role="alert">
          阶段检查没有加载成功，请检查网络后重试。
        </p>
      </div>
    );
  if (!story || !check)
    return (
      <div className="lq-page listen-studio">
        <p className="lq-note" role="status">
          正在加载…
        </p>
      </div>
    );
  return (
    <StageCheck
      story={story}
      check={check}
      history={history}
      playing={playing}
      onPlay={() =>
        playLines(
          check.lines.map((line, index) => ({
            url: audioUrl(storyId, `c${after}-${index}`),
            text: line.en,
          })),
          { notify, onLine: (index) => setPlaying(index < 0 ? null : index) },
        )
      }
      onStop={() => {
        stopListening();
        setPlaying(null);
      }}
      onResult={(result) =>
        void update((latest) => ({
          ...latest,
          listen: recordCheck(latest.listen, checkId(storyId, after), result),
        }))
      }
      onBack={onBack}
    />
  );
}

function EpisodeLoader(
  props: Omit<EpisodeProps, "story" | "episode"> & { id: string },
) {
  const { storyId, n } = parseEpisodeId(props.id);
  const [story, setStory] = useState<ListenStory | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    loadStory(storyId)
      .then((value) => alive && setStory(value))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [storyId]);
  const episode = story?.episodes.find((item) => item.n === n);
  if (failed || (story && !episode))
    return (
      <div className="lq-page listen-studio">
        <button type="button" className="lq-back" onClick={props.onBack}>
          ← 返回剧集列表
        </button>
        <p className="lq-alert" role="alert">
          这一集没有加载成功，请检查网络后重试。
        </p>
      </div>
    );
  if (!story || !episode)
    return (
      <div className="lq-page listen-studio">
        <p className="lq-note" role="status">
          正在加载这一集…
        </p>
      </div>
    );
  return <EpisodeView {...props} story={story} episode={episode} />;
}

interface EpisodeProps {
  id: string;
  story: ListenStory;
  episode: ListenEpisode;
  progress: Progress;
  update: Props["update"];
  dispatch: (event: ListenEvent) => void;
  api?: ApiCall;
  notify: (message: string) => void;
  suspended: boolean;
  onBack: () => void;
  onOpen: (id: string) => void;
}

function EpisodeView({
  id,
  story,
  episode,
  progress,
  update,
  dispatch,
  api,
  notify,
  suspended,
  onBack,
  onOpen,
}: EpisodeProps) {
  const entry = progress.listen?.episodes[id];
  const [step, setStepState] = useState<ListenStep>(entry?.step ?? "blind");
  const [rate, setRate] = useState<(typeof RATES)[number]>(
    episode.level === "L1" ? 1 : 1,
  );
  const [playing, setPlaying] = useState<number | null>(null);
  const items = useMemo(
    () =>
      episode.lines.map((line, index) => ({
        url: lineAudioUrl(story.id, episode.n, index),
        text: line.en,
      })),
    [episode, story.id],
  );
  const nameOf = (who: string) =>
    story.characters.find((character) => character.id === who)?.name ?? who;

  const stop = () => {
    stopListening();
    setPlaying(null);
  };
  const play = (indexes: number[], playRate: number = rate) =>
    playLines(
      indexes.map((index) => items[index]),
      {
        rate: playRate,
        notify,
        onLine: (position) =>
          setPlaying(position < 0 ? null : indexes[position]),
      },
    );
  const playClip = (name: string, text: string, slow = false) =>
    void playLines([{ url: audioUrl(story.id, name), text }], {
      rate: slow ? 0.8 : 1,
      notify,
    });
  const english = useSupport() === "en";
  const extra = story.extras?.episodes.find((item) => item.n === episode.n);
  const [speakDone, setSpeakDone] = useState(false);
  const stepsNav = useRef<HTMLElement | null>(null);
  // Keep the current step visible in the horizontally scrolling step bar (no page jump).
  useEffect(() => {
    const nav = stepsNav.current;
    const current = nav?.querySelector<HTMLElement>(".is-current");
    if (nav && current)
      nav.scrollLeft =
        current.offsetLeft - nav.clientWidth / 2 + current.clientWidth / 2;
  }, [step]);
  useEffect(() => {
    if (suspended) stop();
  }, [suspended]);

  const setStep = (next: ListenStep) => {
    stop();
    setStepState(next);
    dispatch({ type: "step", id, step: next });
    window.scrollTo?.({ top: 0, behavior: "instant" });
  };

  const speed = (
    <div className="lq-chips" role="group" aria-label="播放速度">
      {RATES.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={rate === value}
          className={rate === value ? "is-current" : undefined}
          onClick={() => setRate(value)}
        >
          {value === 1 ? "正常" : value < 1 ? "慢速 0.8×" : "加快 1.15×"}
        </button>
      ))}
    </div>
  );

  const order = listenCatalog.flatMap((item) =>
    item.episodes.map((value) => episodeId(item.id, value.n)),
  );
  const following = story.episodes.find((item) => item.n === episode.n + 1)
    ? episodeId(story.id, episode.n + 1)
    : order.find(
        (item) => !progress.listen?.episodes[item]?.done && item !== id,
      );

  return (
    <div className="lq-page lq-flow listen-studio">
      <button type="button" className="lq-back" onClick={onBack}>
        ← 返回剧集列表
      </button>
      <header className="lq-heading">
        <span className="lq-eyebrow">
          {story.titleZh} · 第 {episode.n} 集
        </span>
        <h1 lang={english ? "en" : undefined}>
          {english ? episode.titleEn : episode.titleZh}
        </h1>
        <p lang={english && episode.sceneEn ? "en" : undefined}>
          {(english && episode.sceneEn) || episode.sceneZh}
        </p>
      </header>
      <nav className="lq-steps" aria-label="学习步骤" ref={stepsNav}>
        {LISTEN_STEPS.map((item, index) => (
          <button
            key={item}
            type="button"
            aria-current={item === step ? "step" : undefined}
            className={item === step ? "is-current" : undefined}
            onClick={() => setStep(item)}
          >
            <span>{index + 1}</span>
            {stepLabel[item]}
          </button>
        ))}
      </nav>

      {step === "blind" && (
        <BlindStep
          episode={episode}
          first={!entry?.blind}
          playing={playing}
          speed={speed}
          onPlay={() => play(episode.lines.map((_, index) => index))}
          onStop={stop}
          onAnswered={(plays, correct) =>
            dispatch({
              type: "blind",
              id,
              plays,
              answered: episode.questions.length,
              correct,
            })
          }
          onNext={() => setStep("study")}
        />
      )}

      {step === "study" && (
        <StudyStep
          episode={episode}
          nameOf={nameOf}
          playing={playing}
          speed={speed}
          progress={progress}
          onPlay={(indexes) => void play(indexes)}
          onStop={stop}
          onAid={(aid) => dispatch({ type: "aid", id, aid })}
          onStar={(rank) =>
            void update((latest) => ({
              ...latest,
              vocab: toggleBook(latest.vocab ?? createVocabState(), rank),
            }))
          }
          onNext={() => setStep("dictation")}
        />
      )}

      {step === "dictation" && (
        <DictationStep
          key={id}
          episode={episode}
          onPlay={(index, slow) => void play([index], slow ? 0.8 : rate)}
          onFinish={(firstTry, shown) => {
            dispatch({
              type: "dictation",
              id,
              total: episode.dictation.length,
              firstTry,
              shown,
            });
            setStep(extra ? "pattern" : "speak");
          }}
        />
      )}

      {step === "pattern" &&
        (extra ? (
          <PatternStep
            key={id}
            episode={episode}
            extra={extra}
            repeat={Boolean(entry?.pattern)}
            sessionKey={id}
            notify={notify}
            onPlay={playClip}
            onStop={stop}
            onFinish={(items, firstTry) => {
              dispatch({ type: "pattern", id, items, firstTry });
              setStep("speak");
            }}
          />
        ) : (
          <p className="lq-note">这一集还没有句型练习。</p>
        ))}

      {step === "speak" && extra && !speakDone && (
        <SpeakStep
          key={id}
          episode={episode}
          extra={extra}
          sessionKey={id}
          notify={notify}
          shadow={null}
          onPlay={playClip}
          onStop={stop}
          onFinish={(result) => {
            dispatch({ type: "speak", id, ...result });
            setSpeakDone(true);
          }}
        />
      )}

      {step === "speak" && (speakDone || !extra) && (
        <ShadowStep
          sessionKey={id}
          episode={episode}
          api={api}
          suspended={suspended}
          onListen={(text, slow) => {
            const index = episode.lines.findIndex((line) => line.en === text);
            if (index >= 0) void play([index], slow ? 0.8 : 1);
          }}
          onStop={stop}
          onNext={() => setStep("summary")}
        />
      )}

      {step === "summary" && (
        <section className="lq-card" aria-label="小结">
          <h2>这一集的记录</h2>
          <ul className="lq-stats">
            <li>
              <strong>
                {entry?.blind
                  ? `${entry.blind.correct}/${entry.blind.answered}`
                  : "—"}
              </strong>
              <span>第一次盲听答对</span>
            </li>
            <li>
              <strong>
                {entry?.dictation
                  ? `${entry.dictation.firstTry}/${entry.dictation.total}`
                  : "—"}
              </strong>
              <span>听写一次写对</span>
            </li>
            <li>
              <strong>{entry?.reveals ?? 0}</strong>
              <span>看文字 / 中文的次数</span>
            </li>
            <li>
              <strong>
                {entry?.pattern
                  ? `${entry.pattern.firstTry}/${entry.pattern.items}`
                  : "—"}
              </strong>
              <span>句型练习一次做对</span>
            </li>
            <li>
              <strong>
                {entry?.speak
                  ? `${entry.speak.keywordHits}/${entry.speak.keywordTotal}`
                  : "—"}
              </strong>
              <span>开口用到的关键词</span>
            </li>
          </ul>
          <p className="lq-note">
            盲听成绩只记第一次——听过、看过文字之后再答对，不能说明听力。
          </p>
          <h2>这一集的三个句型</h2>
          <ul className="listen-patterns">
            {episode.patterns.map((pattern) => (
              <li key={pattern.en}>
                <strong lang="en">{pattern.en}</strong>
                <span>{pattern.zh}</span>
                <ul>
                  {pattern.examples.map((example) => (
                    <li key={example.en}>
                      <span lang="en">{example.en}</span>
                      <small>{example.zh}</small>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <div className="lq-actions">
            {!entry?.done ? (
              <button
                type="button"
                className="lq-primary"
                onClick={() => dispatch({ type: "done", id, day: localDate() })}
              >
                完成这一集
              </button>
            ) : following ? (
              <button
                type="button"
                className="lq-primary"
                onClick={() => onOpen(following)}
              >
                下一集
              </button>
            ) : null}
            <button
              type="button"
              className="lq-secondary"
              onClick={() => setStep("blind")}
            >
              再听一遍
            </button>
            <button type="button" className="lq-secondary" onClick={onBack}>
              返回列表
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

function BlindStep({
  episode,
  first,
  playing,
  speed,
  onPlay,
  onStop,
  onAnswered,
  onNext,
}: {
  episode: ListenEpisode;
  first: boolean;
  playing: number | null;
  speed: React.ReactNode;
  onPlay: () => Promise<boolean>;
  onStop: () => void;
  onAnswered: (plays: number, correct: number) => void;
  onNext: () => void;
}) {
  const [plays, setPlays] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>(
    episode.questions.map(() => null),
  );
  const [submitted, setSubmitted] = useState(false);
  const english = useSupport() === "en";
  // Shuffle once per visit so the position of the right answer carries no information.
  const [seed] = useState(() => Math.floor(Math.random() * 1_000_000));
  const orders = useMemo(
    () =>
      episode.questions.map((question, index) =>
        shuffled(
          question.options.map((_, option) => option),
          seed + index * 97,
        ),
      ),
    [episode, seed],
  );
  return (
    <>
      <section className="lq-card listen-blind" aria-label="盲听">
        <p className="lq-note">
          先不看文字，完整听一两遍，抓住大意就好，不用每个词都听清。
        </p>
        <div className="listen-player">
          <button
            type="button"
            className="listen-play"
            aria-label={playing === null ? "播放整段" : "停止"}
            onClick={() => {
              if (playing !== null) return onStop();
              setPlays((value) => value + 1);
              void onPlay();
            }}
          >
            {playing === null ? (
              <Play size={30} aria-hidden="true" />
            ) : (
              <Pause size={30} aria-hidden="true" />
            )}
          </button>
          <div>
            <strong role="status">
              {playing === null
                ? plays
                  ? `已听 ${plays} 遍`
                  : "点击播放"
                : `第 ${playing + 1} / ${episode.lines.length} 句`}
            </strong>
            {speed}
          </div>
        </div>
      </section>

      <section className="lq-card" aria-label="大意题">
        {episode.questions.map((question, qi) => (
          <fieldset
            key={qi}
            className="lq-question"
            disabled={submitted || plays === 0}
          >
            <legend>
              {qi + 1}. {(english && question.promptEn) || question.promptZh}
            </legend>
            {[...orders[qi], -1].map((oi) => {
              const option =
                oi < 0
                  ? "没听懂"
                  : (english && question.optionsEn?.[oi]) ||
                    question.options[oi];
              return (
                <label
                  key={oi}
                  className={
                    submitted && oi === question.answer
                      ? "is-right"
                      : submitted && answers[qi] === oi
                        ? "is-wrong"
                        : undefined
                  }
                >
                  <input
                    type="radio"
                    name={`blind-${qi}`}
                    checked={answers[qi] === oi}
                    onChange={() =>
                      setAnswers((list) =>
                        list.map((value, index) => (index === qi ? oi : value)),
                      )
                    }
                  />
                  {option}
                </label>
              );
            })}
            {submitted && <p className="lq-note">{question.whyZh}</p>}
          </fieldset>
        ))}
        {plays === 0 && <p className="lq-note">先听一遍，再回答。</p>}
        {!first && !submitted && (
          <p className="lq-note">
            这一集以前听过，这次的答案不再计入盲听记录。
          </p>
        )}
        <div className="lq-actions">
          {!submitted ? (
            <button
              type="button"
              className="lq-primary"
              disabled={plays === 0 || answers.some((value) => value === null)}
              onClick={() => {
                setSubmitted(true);
                onAnswered(
                  plays,
                  episode.questions.filter(
                    (question, index) => answers[index] === question.answer,
                  ).length,
                );
              }}
            >
              核对答案
            </button>
          ) : (
            <button type="button" className="lq-primary" onClick={onNext}>
              进入精听
            </button>
          )}
        </div>
      </section>
    </>
  );
}

function StudyStep({
  episode,
  nameOf,
  playing,
  speed,
  progress,
  onPlay,
  onStop,
  onAid,
  onStar,
  onNext,
}: {
  episode: ListenEpisode;
  nameOf: (who: string) => string;
  playing: number | null;
  speed: React.ReactNode;
  progress: Progress;
  onPlay: (indexes: number[]) => void;
  onStop: () => void;
  onAid: (aid: "reveal" | "lookup") => void;
  onStar: (rank: number) => void;
  onNext: () => void;
}) {
  const [shown, setShown] = useState<Set<number>>(new Set());
  const [translated, setTranslated] = useState<Set<number>>(new Set());
  const [pick, setPick] = useState<{
    text: string;
    gloss: string | null;
    word: VocabWord | null;
  } | null>(null);
  const english = useSupport() === "en";
  const [sheetZh, setSheetZh] = useState(false);
  const lookup = useRef<((text: string) => VocabWord | null) | null>(null);
  useEffect(() => {
    void loadLookup().then((find) => (lookup.current = find));
  }, []);

  const reveal = (index: number) => {
    if (shown.has(index)) return;
    setShown((previous) => new Set(previous).add(index));
    onAid("reveal");
  };
  const all = episode.lines.map((_, index) => index);

  return (
    <>
      <section className="lq-card" aria-label="精听">
        <p className="lq-note">
          一句一句听。先听，听不出再点“看文字”；还不懂再点“译”。点单词可以查意思。
        </p>
        <div className="listen-toolbar">
          {playing === null ? (
            <button
              type="button"
              className="lq-secondary"
              onClick={() => onPlay(all)}
            >
              <Play size={15} aria-hidden="true" /> 连续播放
            </button>
          ) : (
            <button type="button" className="lq-secondary" onClick={onStop}>
              <Pause size={15} aria-hidden="true" /> 停止
            </button>
          )}
          {speed}
          <button
            type="button"
            className="lq-secondary"
            onClick={() => {
              if (shown.size < all.length) onAid("reveal");
              setShown(new Set(all));
            }}
          >
            <Eye size={15} aria-hidden="true" /> 全部显示
          </button>
        </div>
        <ol className="listen-lines">
          {episode.lines.map((line, index) => {
            const spans = glossSpans(line.en, episode.glossary);
            const tokens = tokenize(line.en);
            const parts: React.ReactNode[] = [];
            let cursor = 0;
            tokens.forEach((token, ti) => {
              if (token.start > cursor)
                parts.push(line.en.slice(cursor, token.start));
              const span = spans.find(
                (item) => ti >= item.start && ti < item.end,
              );
              parts.push(
                <span
                  key={ti}
                  className={`listen-word${span ? " has-gloss" : ""}`}
                  onClick={() => {
                    onAid("lookup");
                    setSheetZh(false);
                    setPick({
                      text: span ? span.entry.term : token.text,
                      gloss: span ? span.entry.zh : null,
                      word: lookup.current?.(token.text) ?? null,
                    });
                  }}
                >
                  {token.text}
                </span>,
              );
              cursor = token.end;
            });
            if (cursor < line.en.length) parts.push(line.en.slice(cursor));
            return (
              <li
                key={index}
                className={playing === index ? "is-playing" : undefined}
              >
                <button
                  type="button"
                  className="listen-line-play"
                  aria-label={`播放第 ${index + 1} 句`}
                  onClick={() => onPlay([index])}
                >
                  <Volume2 size={18} aria-hidden="true" />
                </button>
                <div>
                  <small>{nameOf(line.who)}</small>
                  {shown.has(index) ? (
                    <p lang="en">{parts}</p>
                  ) : (
                    <button
                      type="button"
                      className="listen-hidden"
                      onClick={() => reveal(index)}
                    >
                      看文字
                    </button>
                  )}
                  {translated.has(index) && (
                    <p className="listen-zh">{line.zh}</p>
                  )}
                </div>
                {shown.has(index) && !translated.has(index) && (
                  <button
                    type="button"
                    className="listen-line-play"
                    aria-label={`显示第 ${index + 1} 句中文`}
                    onClick={() => {
                      setTranslated((previous) => new Set(previous).add(index));
                      onAid("reveal");
                    }}
                  >
                    <Languages size={17} aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ol>
        <div className="lq-actions">
          <button type="button" className="lq-primary" onClick={onNext}>
            去听写
          </button>
        </div>
      </section>
      {pick && (
        <aside className="lq-sheet" aria-label="释义" aria-live="polite">
          <div>
            <strong lang="en">{pick.text}</strong>
            {pick.word &&
              pick.word.word.toLowerCase() !== pick.text.toLowerCase() && (
                <small lang="en">原形 {pick.word.word}</small>
              )}
            {english && pick.word?.def && !sheetZh ? (
              <>
                <span lang="en">{pick.word.def}</span>
                <button
                  type="button"
                  className="lq-back"
                  onClick={() => setSheetZh(true)}
                >
                  看中文
                </button>
              </>
            ) : (
              <span>
                {pick.gloss ??
                  pick.word?.zh ??
                  "不在核心词汇和学术词里，本集词表也没有收录。"}
              </span>
            )}
          </div>
          <div className="lq-sheet-actions">
            {pick.word && (
              <button
                type="button"
                className="lq-secondary"
                aria-pressed={(progress.vocab?.book ?? []).includes(
                  pick.word.rank,
                )}
                onClick={() => onStar(pick.word!.rank)}
              >
                <Star
                  size={15}
                  aria-hidden="true"
                  fill={
                    (progress.vocab?.book ?? []).includes(pick.word.rank)
                      ? "currentColor"
                      : "none"
                  }
                />
                {(progress.vocab?.book ?? []).includes(pick.word.rank)
                  ? "已在生词本"
                  : "加入生词本"}
              </button>
            )}
            <button
              type="button"
              className="lq-icon"
              aria-label="关闭释义"
              onClick={() => setPick(null)}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </aside>
      )}
    </>
  );
}

const clean = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/[.,!?]/g, "");

function DictationStep({
  episode,
  onPlay,
  onFinish,
}: {
  episode: ListenEpisode;
  onPlay: (line: number, slow: boolean) => void;
  onFinish: (firstTry: number, shown: number) => void;
}) {
  const [index, setIndex] = useState(0);
  const [values, setValues] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const tries = useRef(0);
  const tally = useRef({ firstTry: 0, shown: 0 });
  const item = episode.dictation[index];
  const line = episode.lines[item.line];

  useEffect(() => {
    onPlay(item.line, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const tokens = tokenize(line.en);
  const correct = (word: string) => clean(values[word] ?? "") === clean(word);
  const allRight = item.blanks.every(correct);
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  tokens.forEach((token, ti) => {
    if (token.start > cursor) parts.push(line.en.slice(cursor, token.start));
    if (item.blanks.includes(token.text))
      parts.push(
        revealed ? (
          <strong key={ti}>{token.text}</strong>
        ) : (
          <input
            key={ti}
            className={`listen-blank${checked ? (correct(token.text) ? " is-right" : " is-wrong") : ""}`}
            style={{ width: `${Math.max(4, token.text.length + 2)}ch` }}
            aria-label={`第 ${item.blanks.indexOf(token.text) + 1} 个空`}
            value={values[token.text] ?? ""}
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            lang="en"
            disabled={checked && allRight}
            onChange={(event) => {
              setChecked(false);
              setValues((previous) => ({
                ...previous,
                [token.text]: event.target.value,
              }));
            }}
          />
        ),
      );
    else parts.push(token.text);
    cursor = token.end;
  });
  if (cursor < line.en.length) parts.push(line.en.slice(cursor));

  const done = (checked && allRight) || revealed;
  const next = () => {
    if (index + 1 < episode.dictation.length) {
      setIndex(index + 1);
      setValues({});
      setChecked(false);
      setRevealed(false);
      tries.current = 0;
    } else onFinish(tally.current.firstTry, tally.current.shown);
  };

  return (
    <section className="lq-card" aria-label="听写">
      <p className="lq-note">
        听这一句，把空着的词写出来（{index + 1}/{episode.dictation.length}）。
      </p>
      <div className="listen-toolbar">
        <button
          type="button"
          className="lq-secondary"
          onClick={() => onPlay(item.line, false)}
        >
          <Volume2 size={15} aria-hidden="true" /> 再听一遍
        </button>
        <button
          type="button"
          className="lq-secondary"
          onClick={() => onPlay(item.line, true)}
        >
          慢速
        </button>
      </div>
      <p className="listen-dictation" lang="en">
        {parts}
      </p>
      {done && <p className="listen-zh">{line.zh}</p>}
      {checked && !allRight && !revealed && (
        <p className="lq-note" role="status">
          标橙色的还不对，再听一遍试试。
        </p>
      )}
      <div className="lq-actions">
        {!done ? (
          <>
            <button
              type="button"
              className="lq-primary"
              disabled={item.blanks.some(
                (word) => !(values[word] ?? "").trim(),
              )}
              onClick={() => {
                tries.current += 1;
                setChecked(true);
                if (item.blanks.every(correct) && tries.current === 1)
                  tally.current.firstTry += 1;
              }}
            >
              检查
            </button>
            <button
              type="button"
              className="lq-secondary"
              onClick={() => {
                tally.current.shown += 1;
                setRevealed(true);
              }}
            >
              看答案
            </button>
          </>
        ) : (
          <button type="button" className="lq-primary" onClick={next}>
            {index + 1 < episode.dictation.length ? "下一句" : "去练句型"}
          </button>
        )}
      </div>
    </section>
  );
}

function ShadowStep({
  sessionKey,
  episode,
  api,
  suspended,
  onListen,
  onStop,
  onNext,
}: {
  sessionKey: string;
  episode: ListenEpisode;
  api?: ApiCall;
  suspended: boolean;
  onListen: (text: string, slow: boolean) => void;
  onStop: () => void;
  onNext: () => void;
}) {
  const [current, setCurrent] = useState(0);
  const lines = episode.dictation.map((item) => episode.lines[item.line]);
  const line = lines[current];
  return (
    <section className="lq-card" aria-label="跟读">
      <p className="lq-note">
        可选：挑刚才听写的句子跟读，先听，再尽量用同样的节奏说出来。
      </p>
      <div className="lq-chips" role="group" aria-label="选择句子">
        {lines.map((_, index) => (
          <button
            key={index}
            type="button"
            aria-pressed={current === index}
            className={current === index ? "is-current" : undefined}
            onClick={() => setCurrent(index)}
          >
            第 {index + 1} 句
          </button>
        ))}
      </div>
      <p className="listen-shadow-line" lang="en">
        {line.en}
      </p>
      <p className="listen-zh">{line.zh}</p>
      {api ? (
        <PronunciationPractice
          referenceText={line.en}
          kind="sentence"
          sessionKey={`listen:${sessionKey}:${current}`}
          api={api}
          suspended={suspended}
          onListen={onListen}
          onBeforeRecord={onStop}
        />
      ) : (
        <>
          <div className="listen-toolbar">
            <button
              type="button"
              className="lq-secondary"
              onClick={() => onListen(line.en, false)}
            >
              <Volume2 size={15} aria-hidden="true" /> 听这一句
            </button>
            <button
              type="button"
              className="lq-secondary"
              onClick={() => onListen(line.en, true)}
            >
              慢速
            </button>
          </div>
          <p className="lq-note">
            登录后可以用跟读校验检查读音。现在可以先自己跟着说几遍。
          </p>
        </>
      )}
      <div className="lq-actions">
        <button type="button" className="lq-primary" onClick={onNext}>
          看小结
        </button>
      </div>
    </section>
  );
}
