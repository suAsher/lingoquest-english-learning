import { useCallback, useEffect, useMemo, useState } from "react";
import { BookA, Search, Star, Volume2 } from "lucide-react";
import { localDate } from "../learning/engine";
import type { Progress } from "../learning/types";
import { playWord, stopVocabAudio } from "./audio";
import {
  CORE_SIZE,
  VOCAB_SIZE,
  bandStats,
  buildSession,
  createVocabState,
  toggleBook,
  vocabBands,
  type SessionPlan,
} from "./engine";
import { readMinutes, writeMinutes } from "./minutes";
import Placement, { draftAnswered, loadPlacementDraft } from "./Placement";
import { recordPlacement } from "./state";
import type { MinutesChoice, VocabState, VocabWord } from "./types";
import VocabSession from "./VocabSession";
import { loadWords } from "./words";
import "./vocab.css";
import {
  SupportSwitch,
  getSupport,
  setSupport,
  type Support,
} from "../study/support";

type View =
  | { kind: "home" }
  | { kind: "session"; plan: SessionPlan; seed: number }
  | { kind: "placement"; seed: number }
  | { kind: "done"; fresh: number; reviews: number; correct: number };

interface Props {
  progress: Progress;
  update: (change: (latest: Progress) => Progress) => Promise<boolean>;
  notify: (message: string) => void;
}

const PAGE = 40;

export default function VocabStudio({ progress, update, notify }: Props) {
  const [words, setWords] = useState<VocabWord[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<View>({ kind: "home" });
  const [minutes, setMinutes] = useState<MinutesChoice>(readMinutes);
  const state = progress.vocab ?? createVocabState();
  const support = getSupport(progress);
  const today = localDate();

  useEffect(() => {
    let alive = true;
    loadWords()
      .then((list) => alive && setWords(list))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      stopVocabAudio();
    };
  }, []);
  useEffect(() => {
    window.scrollTo?.({ top: 0, behavior: "instant" });
  }, [view.kind]);

  const change = useCallback(
    (apply: (current: VocabState) => VocabState) => {
      void update((latest) => ({
        ...latest,
        vocab: apply(latest.vocab ?? createVocabState()),
      })).then((saved) => {
        if (!saved) notify("这一步没有保存成功，请检查网络或存储空间后重试。");
      });
    },
    [update, notify],
  );

  const plan = useMemo(
    () => buildSession(state, today, minutes),
    [state, today, minutes],
  );

  if (failed)
    return (
      <div className="lq-page vocab-studio">
        <p className="script-error" role="alert">
          词表没有加载成功，请检查网络后刷新页面。
        </p>
      </div>
    );
  if (!words)
    return (
      <div className="lq-page vocab-studio">
        <p className="script-note" role="status">
          正在加载词表…
        </p>
      </div>
    );

  if (view.kind === "placement")
    return (
      <div className="lq-page lq-flow vocab-studio">
        <Placement
          words={words}
          seed={view.seed}
          notify={notify}
          onCancel={() => setView({ kind: "home" })}
          onFinish={(result) => {
            change((current) => recordPlacement(current, result));
            setView({ kind: "home" });
          }}
        />
      </div>
    );

  if (view.kind === "session")
    return (
      <div className="lq-page lq-flow vocab-studio">
        <button
          type="button"
          className="text-button"
          onClick={() => setView({ kind: "home" })}
        >
          ← 先到这里，返回
        </button>
        <VocabSession
          words={words}
          state={state}
          plan={view.plan}
          today={today}
          seed={view.seed}
          support={support}
          change={change}
          notify={notify}
          onDone={(summary) => setView({ kind: "done", ...summary })}
        />
      </div>
    );

  if (view.kind === "done")
    return (
      <div className="lq-page vocab-studio">
        <section className="vocab-card" aria-label="本次小结">
          <h2>这一组完成了</h2>
          <ul className="vocab-result">
            <li>
              <strong>{view.fresh}</strong>
              <span>新学的词</span>
            </li>
            <li>
              <strong>
                {view.correct}/{view.reviews}
              </strong>
              <span>练习答对</span>
            </li>
          </ul>
          <p className="script-note">
            答错的词明天会再出现；答对的会隔 2、4、7、15、30、60
            天各复习一次，每次换一种方式（看词、听音、听句填词、看义选词、听句排词）。
          </p>
          <div className="lq-actions">
            <button
              type="button"
              className="primary-button"
              onClick={() => setView({ kind: "home" })}
            >
              好的
            </button>
          </div>
        </section>
      </div>
    );

  const placement = state.placements.at(-1);
  const placementDraft = loadPlacementDraft();
  const stats = bandStats(state);
  const sessionSize = plan.reviews.length + plan.fresh.length;
  const todayLog = state.log[today];

  return (
    <div className="lq-page vocab-studio">
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            <BookA size={14} aria-hidden="true" /> Core vocabulary
          </span>
          <h1>核心词汇</h1>
          <p>
            英语里最常用的 {CORE_SIZE} 个词，覆盖日常英语约 92%；学完后还有{" "}
            {VOCAB_SIZE - CORE_SIZE}{" "}
            个学术词，为读文章和雅思打底。按使用频率学，先听声音再看文字，每个词都放在句子里。
          </p>
        </div>
      </div>

      {placementDraft && (
        <section className="vocab-card vocab-callout">
          <h2>定级测试还没做完</h2>
          <p>
            已经答了 {draftAnswered(placementDraft)}{" "}
            题，可以从刚才停下的地方继续。
          </p>
          <div className="lq-actions">
            <button
              type="button"
              className="primary-button"
              onClick={() =>
                setView({ kind: "placement", seed: placementDraft.seed })
              }
            >
              继续定级
            </button>
          </div>
        </section>
      )}
      {!placement && !placementDraft && (
        <section className="vocab-card vocab-callout">
          <h2>先花 8 分钟定级</h2>
          <p>
            测一下你听得出多少、看得懂多少，然后从合适的位置开始，不用从 the、be
            学起。
          </p>
          <div className="lq-actions">
            <button
              type="button"
              className="primary-button"
              onClick={() =>
                setView({ kind: "placement", seed: Date.now() % 1_000_000 })
              }
            >
              开始定级
            </button>
          </div>
        </section>
      )}

      <section className="vocab-card" aria-labelledby="vocab-today">
        <h2 id="vocab-today">今天的词</h2>
        <div className="vocab-minutes" role="group" aria-label="今天的时长">
          {([5, 10, 20] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={minutes === value}
              className={minutes === value ? "is-current" : undefined}
              onClick={() => {
                setMinutes(value);
                writeMinutes(value);
              }}
            >
              {value} 分钟
            </button>
          ))}
        </div>
        <p>
          到期复习 <strong>{plan.reviews.length}</strong> 个
          {plan.remainingDue > 0 &&
            `（另有 ${plan.remainingDue} 个留到下一组）`}
          ，新词 <strong>{plan.fresh.length}</strong> 个。
          {todayLog &&
            ` 今天已学新词 ${todayLog.n} 个，练习 ${todayLog.r} 次。`}
        </p>
        <div className="lq-actions">
          <button
            type="button"
            className="primary-button"
            disabled={sessionSize === 0}
            onClick={() =>
              setView({ kind: "session", plan, seed: Date.now() % 1_000_000 })
            }
          >
            {sessionSize === 0
              ? "今天的份量已完成"
              : `开始（${sessionSize} 项）`}
          </button>
        </div>
        {sessionSize === 0 && (
          <p className="script-note">
            想多学可以换成更长的时长；也可以去读一篇分级朗读，把学过的词放回文章里。
          </p>
        )}
      </section>

      <section className="vocab-card" aria-labelledby="vocab-support">
        <h2 id="vocab-support">释义和提示用什么语言</h2>
        <SupportSwitch
          progress={progress}
          onChange={(value) =>
            void update((latest) => setSupport(latest, value))
          }
        />
      </section>

      <section className="vocab-card" aria-labelledby="vocab-bands">
        <h2 id="vocab-bands">{vocabBands.length} 个阶段</h2>
        <ul className="vocab-bands">
          {stats.map(({ band, total, learning, solid }) => (
            <li key={band.id}>
              <div>
                <strong>
                  {band.id} {band.title}
                </strong>
                <small>
                  第 {band.from}–{band.to} 词 · {band.goal}
                </small>
              </div>
              <div
                className="vocab-bar"
                role="img"
                aria-label={`稳定 ${solid}，学习中 ${learning}，共 ${total}`}
              >
                <span
                  className="is-solid"
                  style={{ width: `${(solid / total) * 100}%` }}
                />
                <span
                  className="is-learning"
                  style={{ width: `${(learning / total) * 100}%` }}
                />
              </div>
              <small>
                稳定 {solid} · 学习中 {learning} · 共 {total}
              </small>
            </li>
          ))}
        </ul>
        <p className="script-note">
          “稳定”指在本应用里隔了两周以上仍答对的词，不等于你的总词汇量。
        </p>
      </section>

      {placement && (
        <section className="vocab-card" aria-labelledby="vocab-placement">
          <h2 id="vocab-placement">最近一次定级</h2>
          <p>
            {placement.at.slice(0, 10)}：听得出约 {placement.heard}，看得懂约{" "}
            {placement.seen}（最常用 {CORE_SIZE} 词里）；听一段话{" "}
            {placement.listening.correct}/{placement.listening.answered}，排句子{" "}
            {placement.sentences.correct}/{placement.sentences.answered}。
          </p>
          <div className="lq-actions">
            <button
              type="button"
              onClick={() =>
                setView({ kind: "placement", seed: Date.now() % 1_000_000 })
              }
            >
              重新定级
            </button>
          </div>
        </section>
      )}

      <WordBrowser
        words={words}
        state={state}
        notify={notify}
        support={support}
        onStar={(rank) => change((current) => toggleBook(current, rank))}
      />

      <p className="script-note">
        词表：New General Service List 1.2 与 New Academic Word List
        1.2（Browne, Culligan &amp; Phillips），CC BY-SA
        4.0。释义、音标和例句为本应用编写；示范音为合成配音，口音在美式、英式、澳式之间轮换。
      </p>
    </div>
  );
}

function WordBrowser({
  words,
  state,
  notify,
  support,
  onStar,
}: {
  words: VocabWord[];
  state: VocabState;
  notify: (message: string) => void;
  support: Support;
  onStar: (rank: number) => void;
}) {
  const [filter, setFilter] = useState<string>("L0");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);

  const list = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (text)
      return words.filter(
        (word) =>
          word.word.toLowerCase().startsWith(text) || word.zh.includes(text),
      );
    if (filter === "book") return state.book.map((rank) => words[rank - 1]);
    const band = vocabBands.find((item) => item.id === filter)!;
    return words.slice(band.from - 1, band.to);
  }, [words, state.book, filter, query]);
  useEffect(() => setPage(0), [filter, query]);

  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const shown = list.slice(page * PAGE, page * PAGE + PAGE);
  const status = (rank: number) => {
    const card = state.cards[rank];
    return !card ? "未学" : card.s >= 5 ? "稳定" : "学习中";
  };

  return (
    <section className="vocab-card" aria-labelledby="vocab-browse">
      <h2 id="vocab-browse">词表</h2>
      <div className="vocab-filters">
        <div role="group" aria-label="筛选">
          {[
            ...vocabBands.map((band) => [band.id, `${band.id} ${band.title}`]),
            ["book", `生词本 · ${state.book.length}`],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id && !query}
              className={filter === id && !query ? "is-current" : undefined}
              onClick={() => {
                setQuery("");
                setFilter(id);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="vocab-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            value={query}
            placeholder="查英文或中文"
            aria-label="查词"
            maxLength={30}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>
      {shown.length === 0 ? (
        <p className="script-note">
          {filter === "book" && !query
            ? "生词本还是空的。练习时点星标就会收到这里。"
            : "词库里没有找到这个词。"}
        </p>
      ) : (
        <ul className="vocab-list">
          {shown.map((word) => (
            <li key={word.rank}>
              <button
                type="button"
                className="vocab-icon"
                aria-label={`听 ${word.word}`}
                onClick={() => playWord(word, notify)}
              >
                <Volume2 size={16} aria-hidden="true" />
              </button>
              <span className="vocab-list-word">
                <strong lang="en">{word.word}</strong>
                <small lang="en">/{word.ipa}/</small>
              </span>
              <span className="vocab-list-zh">
                {support === "en" && word.def ? (
                  <span lang="en">{word.def}</span>
                ) : (
                  word.zh
                )}
              </span>
              <small className="vocab-list-status">{status(word.rank)}</small>
              <button
                type="button"
                className="vocab-star"
                aria-pressed={state.book.includes(word.rank)}
                aria-label={
                  state.book.includes(word.rank)
                    ? `把 ${word.word} 移出生词本`
                    : `把 ${word.word} 加入生词本`
                }
                onClick={() => onStar(word.rank)}
              >
                <Star
                  size={16}
                  aria-hidden="true"
                  fill={
                    state.book.includes(word.rank) ? "currentColor" : "none"
                  }
                />
              </button>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <div className="vocab-pager">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            上一页
          </button>
          <span>
            {page + 1} / {pages}
          </span>
          <button
            type="button"
            disabled={page >= pages - 1}
            onClick={() => setPage(page + 1)}
          >
            下一页
          </button>
        </div>
      )}
    </section>
  );
}
