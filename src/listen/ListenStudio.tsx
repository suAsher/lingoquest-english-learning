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
import { ReportLink } from "../account/report-problem";
import type { ApiCall } from "../account/api";
import { localDate } from "../learning/engine";
import type { Progress } from "../learning/types";
import PronunciationPractice from "../pronunciation/PronunciationPractice";
import { findPassage } from "../reader/content";
import DiscussStep from "./DiscussStep";
import { discussionFor } from "./discuss";
import {
  applyPhraseMerges,
  lineMeanings,
  phraseMerges,
  removeSaved,
  savable,
  wordCard,
  type Meaning,
} from "./senses";
import {
  applyEvidence,
  comesBack,
  drillResult,
  drillText,
  evidenceSlot,
  newAids,
  type Aid,
  type EvidenceEvent,
} from "../learning/evidence";
import { dictationCause, endingReason, spellingHint } from "./spelling";
import { applyFocus } from "../study/causes";
import { scenes } from "../study/starter";
import { tokenize } from "../reader/text";
import {
  addDays,
  createVocabState,
  shuffled,
  isSavedAs,
  saveToBook,
} from "../vocab/engine";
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
import { PatternStep, SpeakStep, type OnTry } from "./DrillSteps";
import { questionLine } from "./answers";
import { Explanation, ReviewList, WordReview } from "./ReviewCards";
import StageCheck from "./StageCheck";
import { loadStory } from "./stories";
import { playLines, stopListening } from "./player";
import {
  applyListenEvent,
  canFinishEpisode,
  checkSpoils,
  doneCount,
  listenReviews,
  nextEpisodeId,
  episodeReviews,
  recordCheck,
  type ListenEvent,
} from "./state";
import {
  LISTEN_STEPS,
  type ListenEpisode,
  type ListenLevel,
  type ListenReview,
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
const reviewLabel = (item: ListenReview) =>
  item.kind === "word" ? "生词" : stepLabel[item.kind];
const reviewStep = (item: ListenReview) =>
  item.kind === "word" ? "study" : item.kind;

interface Props {
  /** Whose kept answers new ones join. */
  profileId?: string;
  progress: Progress;
  update: (change: (latest: Progress) => Progress) => Promise<boolean>;
  api?: ApiCall;
  notify: (message: string) => void;
  suspended?: boolean;
  initialReview?: ListenReview;
  initialEpisode?: string;
  onReadNext?: (id: string) => void;
  onScriptNext?: (id: string) => void;
}

const withCourse = (events: ListenEvent[], id: string): ListenEvent[] =>
  events.flatMap((event) =>
    event.type === "blind" && event.id === id
      ? [event, { type: "open", id, course: true } as const]
      : [event],
  );

export default function ListenStudio(props: Props) {
  return (
    <SupportContext.Provider value={getSupport(props.progress)}>
      <ListenPages {...props} />
    </SupportContext.Provider>
  );
}

function ListenPages({
  profileId,
  progress,
  update,
  api,
  notify,
  initialReview,
  initialEpisode,
  onReadNext,
  onScriptNext,
  suspended = false,
}: Props) {
  const [openId, setOpenId] = useState<string | null>(
    initialReview?.id ?? initialEpisode ?? null,
  );
  const [target, setTarget] = useState(initialReview);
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
  /** Opened from the list here. Really listening to it makes its series the one to follow. */
  const chosen = useRef("");
  const dispatch = useCallback(
    (...events: ListenEvent[]) =>
      void update((latest) => ({
        ...latest,
        listen: withCourse(events, chosen.current).reduce(
          (state, event) => applyListenEvent(state, event),
          latest.listen,
        ),
      })),
    [update],
  );
  useEffect(() => {
    window.scrollTo?.({ top: 0, behavior: "instant" });
  }, [openId, openCheck]);
  useEffect(() => stopListening, []);
  const opened = useRef(false);
  useEffect(() => {
    if (!opened.current && initialEpisode && !initialReview) {
      opened.current = true;
      dispatch({ type: "open", id: initialEpisode });
    }
  }, [dispatch, initialEpisode, initialReview]);

  if (openCheck)
    return (
      <CheckLoader
        key={`${openCheck.storyId}-${openCheck.after}`}
        storyId={openCheck.storyId}
        after={openCheck.after}
        profileId={profileId}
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
        profileId={profileId}
        progress={progress}
        update={update}
        dispatch={dispatch}
        api={api}
        notify={notify}
        suspended={suspended}
        initialReview={target}
        onReadNext={onReadNext}
        onScriptNext={onScriptNext}
        onBack={() => {
          stopListening();
          setTarget(undefined);
          setOpenId(null);
        }}
        onOpen={(id) => {
          stopListening();
          setTarget(undefined);
          dispatch({ type: "open", id });
          setOpenId(id);
        }}
      />
    );

  const state = progress.listen;
  const due = listenReviews(state, localDate());
  const favorites = listenCatalog.flatMap((story) =>
    story.episodes.flatMap((episode) => {
      const id = episodeId(story.id, episode.n);
      return state?.episodes[id]?.favorite
        ? [{ id, title: story.titleZh + " · " + episode.titleZh }]
        : [];
    }),
  );
  const next = nextEpisodeId(state);
  const nextInfo = next ? parseEpisodeId(next) : null;
  const nextStory = listenCatalog.find(
    (story) => story.id === nextInfo?.storyId,
  );
  const nextEpisode = nextStory?.episodes.find(
    (item) => item.n === nextInfo?.n,
  );
  const open = (id: string) => {
    chosen.current = id;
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

      {due.length > 0 && (
        <section className="lq-card">
          <h2>今天再练 · {due.length} 项</h2>
          <ReviewList
            items={due}
            onOpen={(item) => {
              setTarget(item);
              setOpenId(item.id);
            }}
          />
        </section>
      )}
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

      {favorites.length > 0 && (
        <details className="lq-card">
          <summary>收藏的剧集 · {favorites.length} 集</summary>
          <div className="lq-chips">
            {favorites.map((item) => (
              <button type="button" key={item.id} onClick={() => open(item.id)}>
                {item.title}
              </button>
            ))}
          </div>
        </details>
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
                                  : entry?.skipped
                                    ? " · 已跳过"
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
        对话为原创内容；声音是合成配音，每个角色固定一种声音，以美音为主，一位角色用英音。合成音比真人整齐，真实对话会更快、更含糊。
      </p>
    </div>
  );
}

function CheckLoader({
  storyId,
  after,
  profileId,
  progress,
  update,
  notify,
  onBack,
}: {
  storyId: string;
  after: number;
  profileId?: string;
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
  // Decided on entry, so that the result of this visit does not change the heading twice.
  const [spoils] = useState(() => checkSpoils(progress.listen, storyId, after));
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
      spoils={spoils}
      draftKey={`lingoquest.check.${profileId ?? ""}.${checkId(storyId, after)}`}
      playing={playing}
      onPlay={(focus = -1) =>
        playLines(
          check.lines
            .map((line, index) => ({
              url: audioUrl(storyId, `c${after}-${index}`),
              text: line.en,
            }))
            .filter((_, index) => focus < 0 || index === focus),
          {
            notify,
            onLine: (index) =>
              setPlaying(index < 0 ? null : focus < 0 ? index : focus),
          },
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
  profileId?: string;
  story: ListenStory;
  episode: ListenEpisode;
  progress: Progress;
  update: Props["update"];
  dispatch: (...events: ListenEvent[]) => void;
  initialReview?: ListenReview;
  onReadNext?: Props["onReadNext"];
  onScriptNext?: Props["onScriptNext"];
  api?: ApiCall;
  notify: (message: string) => void;
  suspended: boolean;
  onBack: () => void;
  onOpen: (id: string) => void;
}

function EpisodeView({
  id,
  profileId,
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
  initialReview,
  onReadNext,
  onScriptNext,
}: EpisodeProps) {
  const entry = progress.listen?.episodes[id];
  const scene = scenes.find((item) => item.id + "-1" === id);
  const reading = scene && findPassage(scene.reader);
  const queue = episodeReviews(id, entry).sort((a, b) =>
    a.due.localeCompare(b.due),
  );
  const [review, setReview] = useState(initialReview);
  // Words saved one by one from a phrase become that phrase the next time the episode opens.
  useEffect(() => {
    let active = true;
    void loadLookup()
      .then((find) => {
        const merges = phraseMerges(
          id,
          episode,
          episodeReviews(id, entry),
          find,
          progress.vocab,
        );
        if (!active || !merges.length) return;
        void update((latest) => applyPhraseMerges(latest, id, merges));
        setReview((current) => {
          const merge = merges.find(
            (item) =>
              current?.kind === "word" &&
              item.from === current.index &&
              item.label === current.label,
          );
          return merge && current
            ? { ...current, index: merge.to, label: merge.term }
            : current;
        });
      })
      .catch(() => {
        // Offline the entries simply stay apart until the next visit.
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const [step, setStepState] = useState<ListenStep>(
    review ? reviewStep(review) : (entry?.step ?? "blind"),
  );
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
  const [discussing, setDiscussing] = useState(false);
  const discussion = discussionFor(id);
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
    setReview(undefined);
    setSpeakDone(false);
    setDiscussing(false);
    setStepState(next);
    dispatch({ type: "step", id, step: next });
    window.scrollTo?.({ top: 0, behavior: "instant" });
  };

  const reviewEvent = (
    kind: ListenReview["kind"],
    index: number,
    label: string,
    ok: boolean,
  ): ListenEvent => {
    const day = localDate();
    return ok
      ? { type: "reviewed", id, kind, index, day }
      : {
          type: "review",
          id,
          kind,
          index,
          label,
          day,
          due: addDays(day, 1),
          ...(review?.line !== undefined ? { line: review.line } : {}),
        };
  };
  /** The first round, and what has been put right since. The numbers of every other page. */
  const drillNote = (
    name: string,
    kind: "dictation" | "pattern",
    total: number,
  ) => {
    const result = drillResult(progress.evidence, id, kind, total);
    return result ? `${name}：${drillText(result)}` : `${name}第一次答对`;
  };

  /** Keeps the first try at each question, with the help seen before it. */
  const note = (events: EvidenceEvent[]) => {
    if (!events.length) return;
    const now = new Date().toISOString();
    void update((latest) => ({
      ...latest,
      evidence: events.reduce(
        (state, event) => applyEvidence(state, event, now),
        latest.evidence,
      ),
    }));
  };
  /** Whether the answer just given still has to be managed alone. */
  const again = useRef(false);
  /** References read on this visit, before their sentence was judged. */
  const read = useRef(new Set<string>());
  const peek = (index: number, aid: Aid, variant?: number) => {
    const slot = evidenceSlot("pattern", index, variant);
    read.current.add(slot);
    note([{ type: "aid", id, slot, aid }]);
  };
  const tried =
    (kind: "dictation" | "pattern" | "speak"): OnTry =>
    (index, ok, { variant, cause, ...more } = {}) => {
      const slot = evidenceSlot(kind, index, variant);
      const event: EvidenceEvent = {
        type: "answer",
        id,
        slot,
        ok,
        again: Boolean(review || entry?.[kind]),
        // Read and judged on one visit. What was read on an earlier one still counts as help.
        ...(read.current.delete(slot) ? { own: true } : {}),
        ...more,
        // Its English had just been read on the page it was opened from.
        ...(review?.seen && kind !== "speak"
          ? { aids: [...new Set<Aid>([...(more.aids ?? []), "answer"])] }
          : {}),
      };
      note([event]);
      // What was not managed alone comes back tomorrow, whichever way the answer was reached.
      again.current = comesBack(
        applyEvidence(progress.evidence, event).items[id]?.[slot],
      );
      if (!cause) return;
      const now = new Date().toISOString();
      const key = `${id}:${evidenceSlot(kind, index, variant)}`;
      void update((latest) => ({
        ...latest,
        focus: applyFocus(latest.focus, { type: "mistake", key, cause }, now),
      }));
    };
  const result =
    (kind: ListenReview["kind"]) =>
    (index: number, label: string, right: boolean) => {
      const ok = right && !(kind !== "blind" && again.current);
      if (
        !ok ||
        entry?.reviews?.some(
          (item) => item.kind === kind && item.index === index,
        )
      ) {
        dispatch(reviewEvent(kind, index, label, ok));
      }
    };
  const reviewItem = (item?: ListenReview) => {
    stop();
    setSpeakDone(false);
    setReview(item);
    setStepState(item ? reviewStep(item) : "summary");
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
      <div className="listen-navigation">
        <button type="button" className="lq-back" onClick={onBack}>
          ← 返回剧集列表
        </button>
        <button
          type="button"
          className="lq-back"
          aria-pressed={Boolean(entry?.favorite)}
          onClick={() =>
            dispatch({ type: "favorite", id, value: !entry?.favorite })
          }
        >
          <Star
            size={16}
            aria-hidden="true"
            fill={entry?.favorite ? "currentColor" : "none"}
          />
          {entry?.favorite ? "已收藏本集" : "收藏本集"}
        </button>
        {!entry?.done && !review && (
          <button
            type="button"
            className="lq-back"
            onClick={() => {
              dispatch({ type: "skip", id, day: localDate() });
              onBack();
            }}
          >
            暂时跳过
          </button>
        )}
      </div>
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

      {review && (
        <div className="listen-reviewed">
          <strong>{reviewLabel(review)} · 单项复习</strong>
          <button
            type="button"
            className="lq-back"
            onClick={() => reviewItem()}
          >
            回到小结
          </button>
        </div>
      )}

      {step === "blind" && (
        <BlindStep
          key={review ? "review" : "all"}
          reviewIndex={review?.index}
          episode={episode}
          first={!canFinishEpisode(entry)}
          playing={playing}
          speed={speed}
          onPlay={(line) =>
            play(line < 0 ? episode.lines.map((_, index) => index) : [line])
          }
          onReplay={(line) =>
            void play(
              line < 0 ? episode.lines.map((_, index) => index) : [line],
              0.8,
            )
          }
          onStop={stop}
          onAnswered={(plays, wrong) => {
            note(
              episode.questions.flatMap((_, i): EvidenceEvent[] =>
                review && i !== review.index
                  ? []
                  : [
                      {
                        type: "answer",
                        id,
                        slot: evidenceSlot("blind", i),
                        ok: !wrong.includes(i),
                        again: Boolean(entry?.blind),
                        ...(review?.seen ? { aids: ["text"] } : {}),
                      },
                    ],
              ),
            );
            if (review) {
              result("blind")(
                review.index,
                episode.questions[review.index].promptZh,
                wrong.length === 0,
              );
              return;
            }
            dispatch(
              {
                type: "blind",
                id,
                plays,
                day: localDate(),
                answered: episode.questions.length,
                correct: episode.questions.length - wrong.length,
              },
              ...episode.questions.map((q, i) =>
                reviewEvent("blind", i, q.promptZh, !wrong.includes(i)),
              ),
            );
          }}
          onNext={() => (review ? reviewItem() : setStep("study"))}
        />
      )}

      {review?.kind === "word" && (
        <WordReview
          id={id}
          episode={episode}
          review={review}
          onLine={(index) => void play([index])}
          onResult={(ok) => {
            const { kind, index, label, plain } = review;
            dispatch(
              ok
                ? {
                    type: "reviewed",
                    id,
                    kind,
                    index,
                    label,
                    ...(plain ? { plain } : {}),
                    day: localDate(),
                  }
                : {
                    ...review,
                    type: "review",
                    day: localDate(),
                    due: addDays(localDate(), 1),
                  },
            );
            reviewItem();
          }}
        />
      )}
      {step === "study" && !review && (
        <StudyStep
          id={id}
          reviews={queue}
          episode={episode}
          nameOf={nameOf}
          playing={playing}
          speed={speed}
          progress={progress}
          onPlay={(indexes) => void play(indexes)}
          onStop={stop}
          onAid={(aid) => {
            dispatch({ type: "aid", id, aid });
            // Reading the transcript first is help for questions not answered yet.
            if (aid === "reveal")
              note(newAids(progress.evidence, id, ["b0", "b1"], "text"));
          }}
          onStar={(word, line, meaning, plain) => {
            const index = word.rank;
            const held = progress.vocab ?? createVocabState();
            if (
              !isSavedAs(held, index, meaning) &&
              saveToBook(held, index, meaning) === held
            ) {
              notify("生词本已满，整理后再收藏。");
              return;
            }
            const due = addDays(localDate(), 1);
            void update((latest) => {
              const before = latest.vocab ?? createVocabState();
              if (isSavedAs(before, index, meaning))
                return removeSaved(latest, index, meaning);
              return {
                ...latest,
                vocab: saveToBook(
                  before,
                  index,
                  meaning,
                  undefined,
                  `${id}:${line}`,
                ),
                listen: applyListenEvent(latest.listen, {
                  type: "review",
                  kind: "word",
                  id,
                  index,
                  line,
                  label: meaning?.term ?? word.word,
                  due,
                  ...(plain ? { plain } : {}),
                }),
              };
            });
          }}
          onNext={() => setStep("dictation")}
        />
      )}

      {step === "dictation" && (
        <DictationStep
          key={review ? "review" : "all"}
          reviewIndex={review?.index}
          onResult={result("dictation")}
          onTry={tried("dictation")}
          episode={episode}
          onPlay={(index, slow) => void play([index], slow ? 0.8 : rate)}
          onFinish={(firstTry, shown) => {
            if (review) return reviewItem();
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
            key={review ? "review" : "all"}
            profileId={profileId}
            review={review}
            onResult={result("pattern")}
            onTry={tried("pattern")}
            onPeek={peek}
            episode={episode}
            extra={extra}
            repeat={Boolean(entry?.pattern)}
            sessionKey={id}
            notify={notify}
            onPlay={playClip}
            onStop={stop}
            onFinish={(items, firstTry, self) => {
              if (review) return reviewItem();
              dispatch({ type: "pattern", id, items, firstTry, self });
              setStep("speak");
            }}
          />
        ) : (
          <p className="lq-note">这一集还没有句型练习。</p>
        ))}

      {step === "speak" && extra && !speakDone && (
        <SpeakStep
          key={review ? "review" : "all"}
          review={review}
          onResult={result("speak")}
          onTry={tried("speak")}
          episode={episode}
          extra={extra}
          sessionKey={id}
          notify={notify}
          shadow={null}
          onPlay={playClip}
          onStop={stop}
          onFinish={(result) => {
            if (review) return reviewItem();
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

      {step === "summary" && discussing && discussion && (
        <DiscussStep
          discussion={discussion}
          evidence={episode.lines[discussion.challenge.line]}
          onPlay={() => void play([discussion.challenge.line])}
          onClose={() => {
            stop();
            setDiscussing(false);
          }}
        />
      )}
      {step === "summary" && !discussing && (
        <section className="lq-card listen-summary" aria-label="小结">
          <h2>{entry?.done ? "这集已完成" : "这一集的记录"}</h2>
          {!entry?.done && !canFinishEpisode(entry) && (
            <p className="lq-note">
              还没有提交盲听答案。完整听一遍并回答两道大意题，就能完成本集。没听清也可以选“没听懂”。
            </p>
          )}
          <ul className="lq-stats">
            {entry?.blind && (
              <li>
                <strong>
                  {entry.blind.correct}/{entry.blind.answered}
                </strong>
                <span>第一次盲听答对</span>
              </li>
            )}
            {entry?.dictation && (
              <li>
                <strong>
                  {entry.dictation.firstTry}/{entry.dictation.total}
                </strong>
                <span>
                  {drillNote("听写", "dictation", entry.dictation.total)}
                </span>
              </li>
            )}
            {entry?.pattern && (
              <li>
                <strong>
                  {entry.pattern.firstTry}/{entry.pattern.items}
                  {entry.pattern.self
                    ? `，自己判断会了 ${entry.pattern.self} 题`
                    : ""}
                </strong>
                <span>{drillNote("句型", "pattern", entry.pattern.items)}</span>
              </li>
            )}
            {entry?.speak && (
              <li>
                <strong>{entry.speak.selfOk} 题</strong>
                <span>自评能独立说出</span>
              </li>
            )}
          </ul>
          {entry?.blind && (
            <p className="lq-note">盲听只记录第一次的结果，重练不会改写它。</p>
          )}
          {Boolean(entry?.reveals || entry?.lookups) && (
            <p className="lq-note">
              精听时看了 {entry?.reveals} 次文字或译文，查了 {entry?.lookups}{" "}
              次词。
            </p>
          )}
          <div className="lq-actions">
            {!entry?.done && canFinishEpisode(entry) ? (
              <button
                type="button"
                className="lq-primary"
                onClick={() => dispatch({ type: "done", id, day: localDate() })}
              >
                完成这一集
              </button>
            ) : entry?.done && following ? (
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
              className={
                entry?.done || canFinishEpisode(entry)
                  ? "lq-secondary"
                  : "lq-primary"
              }
              onClick={() => setStep("blind")}
            >
              {entry?.done || canFinishEpisode(entry)
                ? "再听一遍"
                : "去盲听答题"}
            </button>
            <button type="button" className="lq-secondary" onClick={onBack}>
              返回列表
            </button>
          </div>
          {queue.length > 0 && (
            <>
              <h2>留给下次练 · {queue.length} 项</h2>
              <p className="lq-note">
                到期后会在首页提醒。现在点任意一项也能单独练。
              </p>
              <ReviewList items={queue} onOpen={reviewItem} />
            </>
          )}
          {(entry?.done || canFinishEpisode(entry)) && (
            <>
              <h2>换你来说</h2>
              <p className="listen-cue">
                {scene?.cue ?? "挑一个句型，换成自己今天会用到的一句话。"}
              </p>
              <div className="lq-actions">
                <button
                  type="button"
                  className="lq-secondary"
                  onClick={() => setStep("speak")}
                >
                  练开口回答
                </button>
                {discussion && (
                  <button
                    type="button"
                    className="lq-secondary"
                    onClick={() => setDiscussing(true)}
                  >
                    追问 · 说出你的理由
                  </button>
                )}
                {onReadNext && (
                  <button
                    type="button"
                    className="lq-secondary"
                    onClick={() => onReadNext(id)}
                  >
                    {reading ? `去朗读《${reading.titleZh}》` : "去分级朗读"}
                  </button>
                )}
                {scene && onScriptNext && (
                  <button
                    type="button"
                    className="lq-secondary"
                    onClick={() => onScriptNext(id)}
                  >
                    用这个场景练讲稿
                  </button>
                )}
              </div>
            </>
          )}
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
        </section>
      )}
    </div>
  );
}

function BlindStep({
  episode,
  reviewIndex,
  first,
  playing,
  speed,
  onPlay,
  onReplay,
  onStop,
  onAnswered,
  onNext,
}: {
  episode: ListenEpisode;
  reviewIndex?: number;
  first: boolean;
  playing: number | null;
  speed: React.ReactNode;
  onPlay: (line: number) => Promise<boolean>;
  onReplay: (line: number) => void;
  onStop: () => void;
  onAnswered: (plays: number, wrong: number[]) => void;
  onNext: () => void;
}) {
  const [plays, setPlays] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>(
    episode.questions.map(() => null),
  );
  const [submitted, setSubmitted] = useState(false);
  const [interrupted, setInterrupted] = useState(false);
  const english = useSupport() === "en";
  // Shuffle once per visit so the position of the right answer carries no information.
  const [seed] = useState(() => Math.floor(Math.random() * 1_000_000));
  const indices =
    reviewIndex === undefined
      ? episode.questions.map((_, index) => index)
      : [reviewIndex];
  const focus =
    reviewIndex === undefined
      ? -1
      : questionLine(episode, episode.questions[reviewIndex]);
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
          {focus < 0
            ? "先不看文字，完整听一两遍，抓住大意就好，不用每个词都听清。"
            : "再听一次原句，看看这次能不能听清关键细节。"}
        </p>
        <div className="listen-player">
          <button
            type="button"
            className="listen-play"
            aria-label={
              playing === null ? (focus < 0 ? "播放整段" : "播放原句") : "停止"
            }
            onClick={() => {
              if (playing !== null) return onStop();
              setInterrupted(false);
              void onPlay(focus).then((completed) => {
                if (completed) setPlays((value) => value + 1);
                else setInterrupted(true);
              });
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

      <section className="lq-card listen-questions" aria-label="大意题">
        {indices.map((qi) => {
          const question = episode.questions[qi];
          const wrong = answers[qi] !== question.answer;
          const line = questionLine(episode, question);
          return (
            <div key={qi}>
              <fieldset
                className="lq-question"
                disabled={submitted || plays === 0}
              >
                <legend>
                  {qi + 1}.{" "}
                  {(english && question.promptEn) || question.promptZh}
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
                            list.map((value, index) =>
                              index === qi ? oi : value,
                            ),
                          )
                        }
                      />
                      {option}
                    </label>
                  );
                })}
              </fieldset>
              {submitted && (
                <Explanation
                  question={question}
                  wrong={wrong}
                  line={line}
                  scheduled
                  onReplay={onReplay}
                />
              )}
              {submitted && (
                <ReportLink
                  where={`听力 · 第 ${episode.n} 集《${episode.titleZh}》第 ${qi + 1} 题`}
                />
              )}
            </div>
          );
        })}
        {plays === 0 && (
          <p className="lq-note" role="status">
            {interrupted
              ? "刚才没听完，请重新完整播放一遍。"
              : focus < 0
                ? "听完整段后再回答。"
                : "听完这句话后再回答。"}
          </p>
        )}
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
              disabled={
                plays === 0 || indices.some((qi) => answers[qi] === null)
              }
              onClick={() => {
                onStop();
                setSubmitted(true);
                onAnswered(
                  plays,
                  indices.filter(
                    (qi) => answers[qi] !== episode.questions[qi].answer,
                  ),
                );
              }}
            >
              核对答案
            </button>
          ) : (
            <button type="button" className="lq-primary" onClick={onNext}>
              {reviewIndex === undefined ? "进入精听" : "返回小结"}
            </button>
          )}
        </div>
      </section>
    </>
  );
}

function StudyStep({
  id,
  reviews,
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
  id: string;
  episode: ListenEpisode;
  reviews: ListenReview[];
  nameOf: (who: string) => string;
  playing: number | null;
  speed: React.ReactNode;
  progress: Progress;
  onPlay: (indexes: number[]) => void;
  onStop: () => void;
  onAid: (aid: "reveal" | "lookup") => void;
  onStar: (
    word: VocabWord,
    line: number,
    meaning: Meaning | null,
    /** The single word was chosen although the line uses a phrase. */
    plain?: true,
  ) => void;
  onNext: () => void;
}) {
  const [shown, setShown] = useState<Set<number>>(new Set());
  const [translated, setTranslated] = useState<Set<number>>(new Set());
  const [selection, setPick] = useState<{
    line: number;
    /** The tapped token of that line. */
    at: number;
    token: string;
  } | null>(null);
  const english = useSupport() === "en";
  const [sheetZh, setSheetZh] = useState(false);
  const [lookup, setLookup] = useState<
    ((text: string) => VocabWord | null) | null
  >(null);
  const [lookupFailed, setLookupFailed] = useState(false);
  const meanings = useMemo(
    () =>
      episode.lines.map((line) => lineMeanings(id, line.en, episode.glossary)),
    [id, episode],
  );
  const opened = (selection: { line: number; at: number; token: string }) => {
    const meaning = meanings[selection.line].get(selection.at) ?? null;
    const target =
      lookup &&
      savable(
        episode.lines[selection.line].en,
        meanings[selection.line],
        selection.at,
        lookup,
      );
    // Next to the phrase, the very word that was tapped can be kept.
    const single =
      lookup && meaning
        ? savable(
            episode.lines[selection.line].en,
            new Map(),
            selection.at,
            lookup,
          )
        : null;
    /** Files the reminder. The listed word, unless only the sentence can be kept. */
    const hook = target?.word ?? null;
    const word = target?.loose ? null : hook;
    return {
      ...selection,
      meaning,
      word,
      card: wordCard(
        episode.lines[selection.line].en,
        selection.at,
        meaning,
        word,
      ),
      hook,
      as: target?.as ?? null,
      isName: Boolean(lookup && !target),
      text: meaning?.term ?? selection.token,
      starred: Boolean(
        hook && isSavedAs(progress.vocab, hook.rank, target?.as),
      ),
      /** Offers the single word next to the phrase it belongs to. */
      inPhrase: Boolean(word && meaning && /\s/.test(meaning.term)),
      single,
      wordStarred: Boolean(
        single && isSavedAs(progress.vocab, single.word.rank, single.as),
      ),
    };
  };
  const pick = selection && opened(selection);
  useEffect(() => {
    let active = true;
    void loadLookup()
      .then((find) => {
        if (active) setLookup(() => find);
      })
      .catch(() => {
        if (active) setLookupFailed(true);
      });
    return () => {
      active = false;
    };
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
            const tokens = tokenize(line.en);
            const parts: React.ReactNode[] = [];
            let cursor = 0;
            tokens.forEach((token, ti) => {
              if (token.start > cursor)
                parts.push(line.en.slice(cursor, token.start));
              const phrase = meanings[index].get(ti);
              parts.push(
                <button
                  type="button"
                  key={ti}
                  className={`listen-word${phrase ? " has-gloss" : ""}`}
                  onClick={() => {
                    onAid("lookup");
                    setSheetZh(false);
                    setPick({
                      line: index,
                      at: ti,
                      token: token.text,
                    });
                  }}
                >
                  {token.text}
                </button>,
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
            {/\s/.test(pick.text)
              ? pick.word && (
                  <small lang="en">{`单词 ${pick.word.word}，单独用时常见：${pick.word.zh}`}</small>
                )
              : pick.card?.ipa && (
                  <small lang="en">
                    {`${pick.card.root ? `原形 ${pick.card.root} ` : ""}/${pick.card.ipa}/${pick.card.pos ? `，${pick.card.pos}` : ""}`}
                  </small>
                )}
            {english && pick.word?.def && !pick.meaning && !sheetZh ? (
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
                {pick.meaning?.zh ??
                  pick.word?.zh ??
                  (lookupFailed
                    ? "词表加载失败，请联网后重新进入精听。"
                    : lookup
                      ? "不在核心词汇和学术词里，本集词表也没有收录。"
                      : "正在查词…")}
              </span>
            )}
            {!pick.meaning && (
              <small>
                {pick.word ? "这是常见义，请结合本句：" : "本句："}
                {episode.lines[pick.line].zh}
              </small>
            )}
            {pick.isName && <small>这是名字，不用收藏。</small>}
            {pick.hook &&
              pick.starred &&
              reviews.some(
                (item) =>
                  item.kind === "word" && item.index === pick.hook?.rank,
              ) && <small>已加入本集复习清单</small>}
          </div>
          <div className="lq-sheet-actions">
            {pick.hook && (
              <button
                type="button"
                className="lq-secondary"
                aria-pressed={pick.starred}
                onClick={() => onStar(pick.hook!, pick.line, pick.as)}
              >
                <Star
                  size={15}
                  aria-hidden="true"
                  fill={pick.starred ? "currentColor" : "none"}
                />
                {pick.starred
                  ? "已在生词本"
                  : pick.inPhrase
                    ? `收藏短语 ${pick.text}`
                    : "加入生词本"}
              </button>
            )}
            {pick.single && pick.inPhrase && (
              <button
                type="button"
                className="lq-secondary"
                aria-pressed={pick.wordStarred}
                onClick={() =>
                  onStar(
                    pick.single!.word,
                    pick.line,
                    pick.single!.as,
                    pick.single!.as ? undefined : true,
                  )
                }
              >
                {pick.wordStarred ? "已收藏单词 " : "只收藏单词 "}
                {pick.single.as?.term ?? pick.single.word.word}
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
  reviewIndex,
  onResult,
  onTry,
  onPlay,
  onFinish,
}: {
  episode: ListenEpisode;
  reviewIndex?: number;
  onResult: (index: number, label: string, ok: boolean) => void;
  onTry: OnTry;
  onPlay: (line: number, slow: boolean) => void;
  onFinish: (firstTry: number, shown: number) => void;
}) {
  const [index, setIndex] = useState(reviewIndex ?? 0);
  const [values, setValues] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const tries = useRef(0);
  const tally = useRef({ firstTry: 0, shown: 0 });
  const item = episode.dictation[index];
  const line = episode.lines[item.line];
  const label = `第 ${item.line + 1} 句 · ${line.zh}`;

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
            aria-invalid={checked && !correct(token.text)}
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
    if (reviewIndex === undefined && index + 1 < episode.dictation.length) {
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
          第{" "}
          {item.blanks
            .flatMap((word, i) => (correct(word) ? [] : [i + 1]))
            .join("、")}{" "}
          个空还不对。
          {item.blanks.map(
            (word) =>
              !correct(word) &&
              (spellingHint(clean(word), clean(values[word])) ?? "") +
                endingReason(clean(word), clean(values[word]), line.en),
          )}
          {item.blanks.every(
            (word) =>
              correct(word) || spellingHint(clean(word), clean(values[word])),
          )
            ? "改好再检查，"
            : "试试慢速重听，"}
          这句已加入明天的练习。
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
                onTry(index, allRight, {
                  cause: dictationCause(
                    item.blanks.map(clean).join(" "),
                    item.blanks.map((word) => clean(values[word])).join(" "),
                  ),
                });
                if (tries.current === 1) {
                  if (allRight) tally.current.firstTry += 1;
                  onResult(index, label, allRight);
                }
              }}
            >
              检查
            </button>
            <button
              type="button"
              className="lq-secondary"
              onClick={() => {
                tally.current.shown += 1;
                onTry(index, false, { aids: ["answer"] });
                if (tries.current === 0) onResult(index, label, false);
                setRevealed(true);
              }}
            >
              看答案
            </button>
          </>
        ) : (
          <button type="button" className="lq-primary" onClick={next}>
            {reviewIndex !== undefined
              ? "返回小结"
              : index + 1 < episode.dictation.length
                ? "下一句"
                : "去练句型"}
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
