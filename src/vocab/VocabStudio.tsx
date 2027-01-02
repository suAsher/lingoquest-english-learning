import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookA, Search, Star, Volume2 } from "lucide-react";
import { localDate } from "../learning/engine";
import type { Progress } from "../learning/types";
import { baseNote, removeSaved } from "../listen/senses";
import { settleMeanings } from "../listen/settle";
import { playWord, stopVocabAudio } from "./audio";
import { loadLookup } from "./lookup";
import {
  CORE_SIZE,
  DAILY_WORDS,
  MAX_BOOK,
  VOCAB_SIZE,
  bandStats,
  buildSession,
  cardStatus,
  createVocabState,
  moreWords,
  reviewPreview,
  isSavedAs,
  saveToBook,
  savedCount,
  savedMeanings,
  vocabBands,
  type SessionPlan,
  type SessionTally,
} from "./engine";
import { readDaily, writeDaily } from "./minutes";
import Placement from "./Placement";
import {
  clearPlacementDraft,
  loadPlacementDraft,
  placementTotal,
  placementLabel,
  readingOnly,
  savePlacementDraft,
} from "./placement-model";
import { recordPlacement } from "./state";
import type { DailyWords, SavedAs, VocabState, VocabWord } from "./types";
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
  | ({ kind: "done" } & SessionTally);

interface Props {
  progress: Progress;
  update: (change: (latest: Progress) => Progress) => Promise<boolean>;
  notify: (message: string) => void;
  accountId?: string;
  onListen?: () => void;
  startPractice?: boolean;
  startPlacement?: boolean;
}

const PAGE = 40;

export default function VocabStudio({
  progress,
  update,
  notify,
  accountId,
  onListen,
  startPractice,
  startPlacement,
}: Props) {
  const [words, setWords] = useState<VocabWord[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [daily, setDaily] = useState<DailyWords>(readDaily);
  const state = progress.vocab ?? createVocabState();
  const support = getSupport(progress);
  const today = localDate();
  const plan = useMemo(
    () => buildSession(state, today, daily),
    [state, today, daily],
  );
  const [view, setView] = useState<View>(() => {
    const seed = Date.now() % 1_000_000;
    if (startPlacement)
      return {
        kind: "placement",
        seed: loadPlacementDraft(accountId)?.seed ?? seed,
      };
    if (startPractice && (plan.fresh.length || plan.reviews.length))
      return { kind: "session", plan, seed };
    return { kind: "home" };
  });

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

  /** Goes on after today's share. Tomorrow's reviews grow with it, which the note says. */
  const more = moreWords(state, daily);
  const learnMore = () =>
    setView({ kind: "session", plan: more, seed: Date.now() % 1_000_000 });

  const change = useCallback(
    (apply: (current: VocabState) => VocabState) => {
      return update((latest) => ({
        ...latest,
        vocab: apply(latest.vocab ?? createVocabState()),
      })).then((saved) => {
        if (!saved) notify("这一步没有保存成功，请检查网络或存储空间后重试。");
        return saved;
      });
    },
    [update, notify],
  );

  /** Entries saved before their meaning in the episode was known get it when the book opens. */
  const settleBook = () =>
    void settleMeanings(progress)
      .then((apply) => apply && update(apply))
      .catch(() => {
        // Offline they keep the common meaning until the next visit.
      });

  /** A star is about the plain word. Rows of the word book name their own meaning. */
  const onStar = (rank: number, as?: SavedAs | null) => {
    const adding = !isSavedAs(state, rank, as);
    if (adding && saveToBook(state, rank, as) === state)
      return notify("生词本已满，请先整理收藏。");
    void update((latest) => {
      const vocab = latest.vocab ?? createVocabState();
      if (isSavedAs(vocab, rank, as) === adding) return latest;
      return adding
        ? { ...latest, vocab: saveToBook(vocab, rank, as, today) }
        : removeSaved(latest, rank, as);
    }).then((ok) => {
      if (!ok) notify("生词本没有保存成功，请重试。");
      else if (adding) notify("已加入生词本，明天复习。");
    });
  };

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
          key={accountId}
          accountId={accountId}
          words={words}
          seed={view.seed}
          notify={notify}
          onCancel={() => setView({ kind: "home" })}
          onFinish={async (result) => {
            if (!(await change((current) => recordPlacement(current, result))))
              return false;
            // The listening half stays ready for a time when sound can be played.
            const saved = loadPlacementDraft(accountId);
            if (saved && readingOnly(saved))
              savePlacementDraft({ ...saved, audio: true }, accountId);
            else clearPlacementDraft(accountId);
            const nextPlan = buildSession(
              recordPlacement(state, result),
              today,
              daily,
            );
            setView(
              nextPlan.fresh.length || nextPlan.reviews.length
                ? {
                    kind: "session",
                    plan: nextPlan,
                    seed: Date.now() % 1_000_000,
                  }
                : { kind: "home" },
            );
            return true;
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
          onStar={onStar}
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
              <strong>{view.known}</strong>
              <span>自评已会，待验证</span>
            </li>
            <li>
              <strong>
                {view.answered ? `${view.correct}/${view.answered}` : "—"}
              </strong>
              <span>首轮答对</span>
            </li>
            <li>
              <strong>
                {view.retries ? `${view.recovered}/${view.retries}` : "—"}
              </strong>
              <span>重练答对</span>
            </li>
          </ul>
          {view.missed.length > 0 && (
            <p>
              首轮没答对的 {view.missed.length}{" "}
              个词已全部重练答对。重练不改变首轮成绩。
            </p>
          )}
          {view.missed.length > 0 && (
            <ul className="vocab-corrections">
              {view.missed.map((rank) => (
                <li key={rank}>
                  <button
                    type="button"
                    className="vocab-icon"
                    aria-label={`听 ${words[rank - 1].word}`}
                    onClick={() => playWord(words[rank - 1], notify)}
                  >
                    <Volume2 size={16} aria-hidden="true" />
                  </button>
                  <strong lang="en">{words[rank - 1].word}</strong>{" "}
                  {support === "en" ? words[rank - 1].def : words[rank - 1].zh}
                </li>
              ))}
            </ul>
          )}
          <p className="script-note">{reviewPreview(state, today)}</p>
          <div className="lq-actions">
            {plan.reviews.length > 0 && (
              <button
                type="button"
                className="primary-button"
                onClick={() =>
                  setView({
                    kind: "session",
                    plan,
                    seed: Date.now() % 1_000_000,
                  })
                }
              >
                继续复习
              </button>
            )}
            {!plan.reviews.length && more.fresh.length > 0 && (
              <button
                type="button"
                className="primary-button"
                onClick={learnMore}
              >
                再学 {more.fresh.length} 个新词
              </button>
            )}
            {onListen && (
              <button type="button" onClick={onListen}>
                去练听力
              </button>
            )}
            <button
              type="button"
              className={
                onListen || plan.reviews.length ? undefined : "primary-button"
              }
              onClick={() => setView({ kind: "home" })}
            >
              {onListen ? "返回词汇" : "好的"}
            </button>
          </div>
        </section>
      </div>
    );

  const placement = state.placements.at(-1);
  const placementDraft = loadPlacementDraft(accountId);
  const waiting =
    placementDraft?.audio === true && !placementDraft.sound.length;
  const stats = bandStats(state);
  const sessionSize = plan.reviews.length + plan.fresh.length;
  const todayLog = state.log[today];
  const preview = reviewPreview(state, today);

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
          <h2>
            {placementDraft.phase === "result"
              ? "定级结果待确认"
              : waiting
                ? "还可以补测听力"
                : "定级测试还没做完"}
          </h2>
          <p>
            {waiting
              ? "文字部分已完成。方便放声音时，再测听得懂多少。"
              : `${placementLabel(placementDraft)}，进度保存在当前浏览器。`}
          </p>
          <div className="lq-actions">
            <button
              type="button"
              className="primary-button"
              onClick={() =>
                setView({ kind: "placement", seed: placementDraft.seed })
              }
            >
              {placementDraft.phase === "result"
                ? "查看定级结果"
                : waiting
                  ? "开始补测"
                  : "继续定级"}
            </button>
          </div>
        </section>
      )}
      {!placement && !placementDraft && (
        <section className="vocab-card vocab-callout">
          <h2>先花 8 分钟定级</h2>
          <p>
            共 {placementTotal}{" "}
            题，可分次完成，不方便听时能先做文字题。测一测你听得出、看得懂多少词，找到适合你的起点。也可以直接练今天的词。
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
        <div className="vocab-minutes" role="group" aria-label="每天新词">
          <span>每天新词</span>
          {DAILY_WORDS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={daily === value}
              className={daily === value ? "is-current" : undefined}
              onClick={() => {
                setDaily(value);
                writeDaily(value);
              }}
            >
              {value} 个
            </button>
          ))}
        </div>
        <p>
          到期复习 <strong>{plan.reviews.length}</strong> 个
          {plan.priority.total > 0 &&
            `（含 ${plan.priority.total} 个错词或收藏词，同日优先）`}
          {plan.remainingDue > 0 &&
            `（另有 ${plan.remainingDue} 个留到下一组）`}
          ，新词 <strong>{plan.fresh.length}</strong> 个。
          {todayLog &&
            ` 今天已学新词 ${todayLog.n} 个，自评已会 ${todayLog.k ?? 0} 个${todayLog.r ? `，首轮答对 ${todayLog.c}/${todayLog.r} 题` : ""}。`}
        </p>
        <div className="lq-actions">
          {sessionSize > 0 ? (
            <button
              type="button"
              className="primary-button"
              onClick={() =>
                setView({ kind: "session", plan, seed: Date.now() % 1_000_000 })
              }
            >
              开始（{sessionSize} 项）
            </button>
          ) : (
            <button
              type="button"
              className="primary-button"
              disabled={!more.fresh.length}
              onClick={learnMore}
            >
              {more.fresh.length
                ? `今天的份量已完成，再学 ${more.fresh.length} 个`
                : "词表已全部学过"}
            </button>
          )}
        </div>
        {preview && (
          <p className="script-note">
            {preview}
            {!sessionSize && onListen && (
              <button type="button" className="text-button" onClick={onListen}>
                去练听力
              </button>
            )}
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
          {stats.map(({ band, total, learning, solid, pending }) => (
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
                aria-label={`稳定 ${solid}，学习中 ${learning}，待验证 ${pending}，共 ${total}`}
              >
                <span
                  className="is-solid"
                  style={{ width: `${(solid / total) * 100}%` }}
                />
                <span
                  className="is-learning"
                  style={{ width: `${(learning / total) * 100}%` }}
                />
                <span
                  className="is-pending"
                  style={{ width: `${(pending / total) * 100}%` }}
                />
              </div>
              <small>
                稳定 {solid} · 学习中 {learning} · 待验证 {pending} · 共 {total}
              </small>
            </li>
          ))}
        </ul>
        <p className="script-note">
          “稳定”表示经过多次复习或通过了两周后的抽查。自评已会的词在抽查前单列为“待验证”。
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
          {!placementDraft && (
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
          )}
        </section>
      )}

      <WordBrowser
        words={words}
        state={state}
        notify={notify}
        support={support}
        onStar={onStar}
        onBook={settleBook}
      />

      <p className="script-note">
        词表：New General Service List 1.2 与 New Academic Word List
        1.2（Browne, Culligan &amp; Phillips），CC BY-SA
        4.0。释义、音标和例句为本应用编写；示范音为合成配音，美式发音。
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
  onBook,
}: {
  words: VocabWord[];
  state: VocabState;
  notify: (message: string) => void;
  support: Support;
  onStar: (rank: number, as?: SavedAs | null) => void;
  onBook: () => void;
}) {
  const [filter, setFilter] = useState<string>("L0");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);

  const list = useMemo(() => {
    const text = query.trim().toLowerCase();
    const plain = (word: VocabWord) => ({ word, as: null });
    if (text)
      return words
        .filter(
          (word) =>
            word.word.toLowerCase().startsWith(text) || word.zh.includes(text),
        )
        .map(plain);
    // A phrase saved from an episode has a row of its own, with the meaning it had there.
    if (filter === "book")
      return state.book.flatMap((rank) =>
        savedMeanings(state, rank).map((as) => ({ word: words[rank - 1], as })),
      );
    const band = vocabBands.find((item) => item.id === filter)!;
    return words.slice(band.from - 1, band.to).map(plain);
  }, [words, state, filter, query]);
  useEffect(() => setPage(0), [filter, query]);
  // A word the list lacks is filed under another one of its sentence, which is not worth showing.
  const [find, setFind] = useState<((text: string) => VocabWord | null) | null>(
    null,
  );
  // What a word saved from a text meant in its sentence.
  const latestState = useRef(state);
  latestState.current = state;
  const [met, setMet] = useState<
    ((rank: number, word: string) => { zh: string } | null) | null
  >(null);
  useEffect(() => {
    let alive = true;
    void Promise.all([loadLookup(), import("../reader/met")])
      .then(([lookup, { meaningMet }]) => {
        if (!alive) return;
        setMet(
          () => (rank: number, word: string) =>
            meaningMet(latestState.current, rank, word, lookup),
        );
        setFind(() => lookup);
      })
      .catch(() => {
        // Without it the listed word is shown, as before.
      });
    return () => {
      alive = false;
    };
  }, []);
  const isPart = (term: string, rank: number) =>
    !find || term.split(/\s+/).some((part) => find(part)?.rank === rank);

  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const shown = list.slice(page * PAGE, page * PAGE + PAGE);

  return (
    <section className="vocab-card" aria-labelledby="vocab-browse">
      <h2 id="vocab-browse">词表</h2>
      <p className="script-note">
        在词表或练习卡上点星标加入生词本，明天会安排复习。重复到期的词只练一次。
      </p>
      <div className="vocab-filters">
        <div role="group" aria-label="筛选">
          {[
            ...vocabBands.map((band) => [band.id, `${band.id} ${band.title}`]),
            ["book", `生词本 · ${savedCount(state)}`],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id && !query}
              className={filter === id && !query ? "is-current" : undefined}
              onClick={() => {
                setQuery("");
                setFilter(id);
                if (id === "book") onBook();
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
          {shown.map(({ word, as }) => {
            const name = as?.term ?? word.word;
            const starred = isSavedAs(state, word.rank, as);
            return (
              <li key={word.rank + name}>
                <button
                  type="button"
                  className="vocab-icon"
                  aria-label={`听 ${word.word}`}
                  onClick={() => playWord(word, notify)}
                >
                  <Volume2 size={16} aria-hidden="true" />
                </button>
                <span className="vocab-list-word">
                  <strong lang="en">{name}</strong>
                  <small lang="en">
                    {as
                      ? isPart(as.term, word.rank)
                        ? baseNote(as.term, word.word).text ||
                          `单词 ${word.word}`
                        : "按原句收藏"
                      : `/${word.ipa}/`}
                  </small>
                </span>
                <span className="vocab-list-zh">
                  {as ? (
                    as.zh
                  ) : support === "en" && word.def ? (
                    <span lang="en">{word.def}</span>
                  ) : (
                    (filter === "book" && met?.(word.rank, word.word)?.zh) ||
                    word.zh
                  )}
                </span>
                <small className="vocab-list-status">
                  {cardStatus(state.cards[word.rank])}
                </small>
                <button
                  type="button"
                  className="vocab-star"
                  aria-pressed={starred}
                  aria-label={
                    starred ? `把 ${name} 移出生词本` : `把 ${name} 加入生词本`
                  }
                  onClick={() => onStar(word.rank, as)}
                >
                  <Star
                    size={16}
                    aria-hidden="true"
                    fill={starred ? "currentColor" : "none"}
                  />
                </button>
              </li>
            );
          })}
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
