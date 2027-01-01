import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { BookOpen, Pause, Play, Repeat, Volume2, X } from "lucide-react";
import { ReportLink } from "../account/report-problem";
import type { ApiCall } from "../account/api";
import type { Progress } from "../learning/types";
import {
  playPracticeSequence,
  registerNarration,
  stopPracticeAudio,
} from "../practice/audio";
import { speak } from "../components/ui";
import { curriculumStages } from "../curriculum/stages";
import narration from "./audio-manifest.json";
import { countMarks } from "./align";
import {
  findPassage,
  isSchoolText,
  passageWords,
  readerPassages,
} from "./content";
import ReaderCheck, { type SegmentResult } from "./ReaderCheck";
import ReaderText, { markKey, markLabel, type WordPick } from "./ReaderText";
import {
  applyReaderEvent,
  currentPassageId,
  readingMark,
  wrongQuestions,
  type ReaderEvent,
} from "./state";
import { tokenize } from "./text";
import {
  READER_STEPS,
  type ReaderCheckRecord,
  type ReaderPassage,
  type ReaderStep,
  type WordMark,
} from "./types";
import {
  applyEvidence,
  evidenceSlot,
  justShown,
  newAids,
  type EvidenceEvent,
} from "../learning/evidence";
import { loadReaderDraft, saveReaderDraft } from "./draft";
import { helpedQuestions } from "./help";
import { optionOrder } from "./order";
import { getSupport } from "../study/support";
import { loadLookup } from "../vocab/lookup";
import type { VocabWord } from "../vocab/types";
import "./reader.css";

const narrationEntries = narration.entries as { text: string; url: string }[];
registerNarration(narrationEntries);

const stepLabel: Record<ReaderStep, string> = {
  preview: "预读",
  read: "精读",
  questions: "理解",
  check: "朗读校验",
  summary: "小结",
};

interface Props {
  progress: Progress;
  update: (change: (latest: Progress) => Progress) => Promise<boolean>;
  api?: ApiCall;
  notify: (message: string) => void;
  suspended?: boolean;
  initialPassage?: string | null;
  /** Starts with the questions that were answered wrong. */
  initialRetry?: boolean;
  /** Keeps unchecked answers of several learners in one browser apart. */
  accountId?: string;
}

/** School texts have a shelf of their own: they are twice as long as the hardest others. */
const shelves = [
  ...curriculumStages.map(({ id, title }) => ({ id: id as string, title })),
  { id: "school", title: "校园中长文" },
];
const shelfOf = (passage: ReaderPassage) =>
  isSchoolText(passage.id) ? "school" : passage.stage;

export default function ReaderStudio({
  progress,
  update,
  api,
  notify,
  suspended = false,
  initialPassage = null,
  initialRetry = false,
  accountId = "default",
}: Props) {
  const [openId, setOpenId] = useState<string | null>(initialPassage);
  const dispatch = useCallback(
    (event: ReaderEvent) =>
      update((latest) => ({
        ...latest,
        reader: applyReaderEvent(latest.reader, event),
      })),
    [update],
  );
  /** Keeps the first try at each question, with the help seen before it. */
  const note = useCallback(
    (events: EvidenceEvent[]) => {
      if (!events.length) return;
      const now = new Date().toISOString();
      void update((latest) => ({
        ...latest,
        evidence: events.reduce(
          (state, event) => applyEvidence(state, event, now),
          latest.evidence,
        ),
      }));
    },
    [update],
  );
  useEffect(() => {
    window.scrollTo?.({ top: 0, behavior: "instant" });
  }, [openId]);
  useEffect(() => stopPracticeAudio, []);

  const passage = openId ? findPassage(openId) : undefined;
  if (passage)
    return (
      <PassageView
        key={passage.id}
        passage={passage}
        progress={progress}
        dispatch={dispatch}
        note={note}
        accountId={accountId}
        startWrong={initialRetry && passage.id === initialPassage}
        api={api}
        notify={notify}
        suspended={suspended}
        onBack={() => {
          stopPracticeAudio();
          setOpenId(null);
        }}
      />
    );

  const state = progress.reader;
  const current = currentPassageId(state);
  return (
    <div className="lq-page reader-studio">
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            <BookOpen size={14} aria-hidden="true" /> Graded reading
          </span>
          <h1>分级朗读</h1>
          <p>先看意群和释义，再做理解题。安静精读不用开麦，朗读校验可选。</p>
        </div>
      </div>
      {current && (
        <button
          type="button"
          className="practice-review-preview"
          onClick={() => {
            void dispatch({ type: "open", id: current });
            setOpenId(current);
          }}
        >
          <BookOpen size={25} aria-hidden="true" />
          <span>
            <strong>继续读《{findPassage(current)?.titleZh}》</strong>
            <small>
              上次读到「{stepLabel[state!.passages[current].step]}」。
            </small>
          </span>
        </button>
      )}
      {shelves.map((stage) => (
        <section key={stage.id} aria-labelledby={`reader-stage-${stage.id}`}>
          <h2 id={`reader-stage-${stage.id}`}>{stage.title}</h2>
          <ul className="reader-list">
            {readerPassages
              .filter((item) => shelfOf(item) === stage.id)
              .map((item) => {
                const entry = state?.passages[item.id];
                const { todo, done, aloud } = readingMark(item.id, entry);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="reader-card"
                      onClick={() => {
                        void dispatch({ type: "open", id: item.id });
                        setOpenId(item.id);
                      }}
                    >
                      <strong>{item.titleZh}</strong>
                      <span lang="en">{item.titleEn}</span>
                      <small>
                        {passageWords(item)} 词 · {item.checkSegments.length}{" "}
                        段朗读 ·{" "}
                        {!entry
                          ? "未开始"
                          : [done, todo, aloud].filter(Boolean).join(" · ") ||
                            `读到「${stepLabel[entry.step]}」`}
                      </small>
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
      <p className="script-note">
        短文为原创内容，示范音是合成配音，不是真人录音。阶段描述的是材料难度，不代表你的水平。
      </p>
    </div>
  );
}

function PassageView({
  passage,
  progress,
  dispatch,
  note,
  accountId,
  startWrong,
  api,
  notify,
  suspended,
  onBack,
}: {
  passage: ReaderPassage;
  progress: Progress;
  dispatch: (event: ReaderEvent) => Promise<boolean>;
  note: (events: EvidenceEvent[]) => void;
  accountId: string;
  startWrong: boolean;
  api?: ApiCall;
  notify: (message: string) => void;
  suspended: boolean;
  onBack: () => void;
}) {
  const entry = progress.reader?.passages[passage.id];
  /** Questions being done again when this text was left: they go on, before any old answer shows. */
  const [left] = useState(() => {
    const draft = entry?.choices ? loadReaderDraft(accountId, passage) : null;
    if (!draft || !entry?.choices) return null;
    const open = draft.retry
      ? wrongQuestions(passage.id, entry)
      : passage.questions.map((_, i) => i);
    return open.some((i) => draft.choices[i] !== null)
      ? {
          retry: draft.retry ? open : null,
          choices: entry.choices.map((choice, i) =>
            open.includes(i) ? draft.choices[i] : choice,
          ),
        }
      : null;
  });
  const [step, setStepState] = useState<ReaderStep>(
    left ? "questions" : (entry?.step ?? "preview"),
  );
  const [showChunks, setShowChunks] = useState(true);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [pick, setPick] = useState<WordPick | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const [slow, setSlow] = useState(false);
  const [segment, setSegment] = useState(0);
  const [results, setResults] = useState<Record<number, SegmentResult>>({});
  const [answers, setAnswers] = useState<(number | null)[]>(() => {
    if (left) return left.choices;
    if (entry?.choices) return entry.choices;
    const draft = loadReaderDraft(accountId, passage);
    return draft && !draft.retry
      ? draft.choices
      : passage.questions.map(() => null);
  });
  const [submitted, setSubmitted] = useState(Boolean(entry?.choices) && !left);
  /** Question numbers shown while correcting earlier mistakes. */
  const [retry, setRetry] = useState<number[] | null>(left?.retry ?? null);
  const wrong = wrongQuestions(passage.id, entry);
  const finished = Boolean(entry?.checks.length || entry?.quietDays?.length);
  const redoWrong = () => {
    stop();
    setRetry(wrong);
    setOrders(orderNow(false));
    const draft = loadReaderDraft(accountId, passage);
    setAnswers(
      (entry?.choices ?? []).map((choice, i) =>
        wrong.includes(i) ? (draft?.retry ? draft.choices[i] : null) : choice,
      ),
    );
    setSubmitted(false);
    // The passage stays finished in the record while its mistakes are corrected.
    setStepState("questions");
    window.scrollTo?.({ top: 0, behavior: "instant" });
  };
  useEffect(() => {
    if (startWrong && wrong.length && !left?.retry) redoWrong();
    // Only when the passage is opened this way.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Sentences read in translation before the answers were handed in.
  const seen = useRef<number[]>(
    loadReaderDraft(accountId, passage)?.seen ?? [],
  );
  const noteHelp = (questions: number[]) =>
    note(
      newAids(
        progress.evidence,
        passage.id,
        questions.map((i) => evidenceSlot("reader", i)),
        "translation",
        true,
      ),
    );
  /** How often a question has been answered decides the order of its options. */
  const orderNow = (checked: boolean) =>
    passage.questions.map((_, i) =>
      optionOrder(
        passage,
        i,
        (progress.evidence?.items[passage.id]?.[evidenceSlot("reader", i)]
          ?.tries ?? 0) - Number(checked),
      ),
    );
  const [orders, setOrders] = useState(() =>
    orderNow(Boolean(entry?.choices) && !left),
  );
  // Opened again, the results say how it went. The answers wait until they are asked for.
  const [explained, setExplained] = useState(entry?.step !== "summary");
  // The right answers are on the screen. Doing the questions again now proves nothing.
  const answersShown =
    submitted &&
    Boolean(entry?.choices) &&
    (step === "questions" ||
      (step === "summary" && Boolean(entry?.pendingAloud) && explained));
  useEffect(() => {
    if (!answersShown) return;
    setExplained(true);
    note(
      passage.questions.map((_, i) => ({
        type: "shown",
        id: passage.id,
        slot: evidenceSlot("reader", i),
      })),
    );
    // Once each time they come up: saving the note must not ask for another one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answersShown]);
  const again = () => {
    setRetry(null);
    setOrders(orderNow(false));
    setSubmitted(false);
    setAnswers(passage.questions.map(() => null));
    setStepState("questions");
  };
  /** A translation helps the questions answered from that sentence, not the whole text. */
  const translated = (sentence: number) => {
    seen.current = [...new Set([...seen.current, sentence])];
    if (!submitted) {
      saveReaderDraft(accountId, passage.id, {
        choices: answers,
        retry: retry !== null,
        seen: seen.current,
      });
      noteHelp(
        helpedQuestions(passage, [sentence]).filter((q) => answers[q] === null),
      );
    }
    void dispatch({ type: "aid", id: passage.id, aid: "translation" });
  };
  const quiet = async () => {
    if (await dispatch({ type: "quiet", id: passage.id })) {
      stop();
      setStepState("summary");
      window.scrollTo?.({ top: 0, behavior: "instant" });
    }
  };
  const playToken = useRef(0);
  const english = getSupport(progress) === "en";

  const setStep = (next: ReaderStep) => {
    stop();
    setPick(null);
    // Looking something up in the text does not widen the set of questions being corrected.
    if (submitted || !["read", "questions"].includes(next)) setRetry(null);
    setStepState(next);
    void dispatch({ type: "step", id: passage.id, step: next });
    window.scrollTo?.({ top: 0, behavior: "instant" });
  };

  const stop = () => {
    playToken.current += 1;
    stopPracticeAudio();
    setPlaying(null);
  };
  const play = async (indexes: number[], loop = false) => {
    const token = ++playToken.current;
    do {
      for (const index of indexes) {
        if (token !== playToken.current) return;
        setPlaying(index);
        const ok = await playPracticeSequence(
          [passage.sentences[index].en],
          notify,
          slow,
        );
        if (!ok || token !== playToken.current) {
          if (token === playToken.current) setPlaying(null);
          return;
        }
      }
    } while (loop && token === playToken.current);
    if (token === playToken.current) setPlaying(null);
  };
  useEffect(() => {
    if (suspended) stop();
  }, [suspended]);

  const listen = (text: string, slowly: boolean) => {
    stop();
    const known = narrationEntries.some(
      (item) => item.text.toLowerCase() === text.toLowerCase(),
    );
    if (known || passage.sentences.some((s) => s.en === text))
      void playPracticeSequence([text], notify, slowly);
    else speak(text, notify, slowly);
  };

  const marks = useMemo(() => {
    const map: Record<string, WordMark> = {};
    for (const [index, result] of Object.entries(results)) {
      let cursor = 0;
      for (const si of passage.checkSegments[Number(index)]) {
        const count = tokenize(passage.sentences[si].en).length;
        for (let ti = 0; ti < count; ti++) {
          const mark = result.marks[cursor++];
          if (mark && mark !== "text-ok") map[markKey(si, ti)] = mark;
        }
      }
    }
    return map;
  }, [results, passage]);

  const flagged = useMemo(() => {
    const words = new Map<string, WordMark>();
    for (const [key, mark] of Object.entries(marks)) {
      if (!["review", "omitted", "text-changed", "text-missing"].includes(mark))
        continue;
      const [si, ti] = key.split(":").map(Number);
      const word = tokenize(passage.sentences[si].en)[ti].text;
      if (!words.has(word.toLowerCase())) words.set(word.toLowerCase(), mark);
    }
    return [...words.entries()].map(([word, mark]) => ({ word, mark }));
  }, [marks, passage]);

  const finishCheck = async () => {
    const values = Object.values(results);
    const source = values.some((r) => r.source === "phoneme")
      ? "phoneme"
      : values.some((r) => r.source === "transcript")
        ? "transcript"
        : "self";
    const used = Object.entries(results).filter(([, r]) => r.source === source);
    const words = used.reduce(
      (sum, [index]) =>
        sum +
        passage.checkSegments[Number(index)].reduce(
          (n, si) => n + tokenize(passage.sentences[si].en).length,
          0,
        ),
      0,
    );
    const counts = countMarks(used.flatMap(([, r]) => r.marks));
    const saved = await dispatch({
      type: "check",
      id: passage.id,
      record: {
        source,
        segments: used.length,
        words,
        matched: counts.matched,
        review: counts.review,
        omitted: counts.omitted,
        uncertain: counts.uncertain,
      },
    });
    if (saved) setStep("summary");
  };

  const segmentSet = new Set(passage.checkSegments[segment]);
  const highlight = playing !== null ? new Set([playing]) : undefined;

  return (
    <div className="lq-page reader-studio">
      <button type="button" className="text-button" onClick={onBack}>
        ← 返回文章列表
      </button>
      <header className="reader-head">
        <h1>{passage.titleZh}</h1>
        <p lang="en">
          {passage.titleEn} · 第 {READER_STEPS.indexOf(step) + 1}/
          {READER_STEPS.length} 步
        </p>
      </header>
      <nav className="lq-steps" aria-label="阅读步骤">
        {READER_STEPS.map((item, index) => (
          <button
            key={item}
            type="button"
            aria-current={item === step ? "step" : undefined}
            className={item === step ? "is-current" : undefined}
            disabled={
              item === "summary" &&
              !entry?.pendingAloud &&
              !entry?.checks.length &&
              step !== "summary"
            }
            title={
              item === "summary" &&
              !entry?.pendingAloud &&
              !entry?.checks.length
                ? "先完成理解题或朗读，再看小结"
                : undefined
            }
            onClick={() => setStep(item)}
          >
            <span>{index + 1}</span>
            {stepLabel[item]}
          </button>
        ))}
      </nav>

      {step === "preview" && (
        <section aria-label="预读">
          <p className="script-note">
            点喇叭听关键词。做完理解题可以安静结束，朗读校验需要麦克风，可以不做。
          </p>
          <ul className="reader-glossary">
            {passage.preview.map((term) => {
              const gloss = passage.glossary.find((g) => g.term === term)!;
              return (
                <li key={term}>
                  <button
                    type="button"
                    className="reader-inline-button"
                    aria-label={`听 ${term}`}
                    onClick={() => listen(term, false)}
                  >
                    <Volume2 size={16} aria-hidden="true" />
                  </button>
                  <strong lang="en">{term}</strong>
                  <span>{gloss.zh}</span>
                </li>
              );
            })}
          </ul>
          <div className="lq-actions">
            <button
              type="button"
              className="primary-button"
              onClick={() => setStep("read")}
            >
              开始精读
            </button>
          </div>
        </section>
      )}

      {(step === "read" || step === "check") && (
        <div className="reader-toolbar">
          <label>
            <input
              type="checkbox"
              checked={showChunks}
              onChange={(event) => setShowChunks(event.target.checked)}
            />
            意群断句
          </label>
          {step === "read" && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={slow}
                  onChange={(event) => setSlow(event.target.checked)}
                />
                慢速
              </label>
              {playing === null ? (
                <button
                  type="button"
                  onClick={() =>
                    void play(passage.sentences.map((_, index) => index))
                  }
                >
                  <Play size={15} aria-hidden="true" /> 全文连播
                </button>
              ) : (
                <>
                  <button type="button" onClick={stop}>
                    <Pause size={15} aria-hidden="true" /> 停止
                  </button>
                  <button
                    type="button"
                    onClick={() => void play([playing], true)}
                  >
                    <Repeat size={15} aria-hidden="true" /> 循环这一句
                  </button>
                </>
              )}
            </>
          )}
        </div>
      )}

      {(step === "read" || step === "check") && (
        <>
          <ReaderText
            passage={passage}
            showChunks={showChunks}
            revealed={step === "read" ? revealed : new Set()}
            marks={marks}
            highlight={step === "read" ? highlight : undefined}
            only={step === "check" ? segmentSet : undefined}
            onWord={(next) => {
              setPick(next);
              if (step === "read")
                void dispatch({ type: "aid", id: passage.id, aid: "lookup" });
            }}
            onPlay={step === "read" ? (index) => void play([index]) : undefined}
            onTranslate={
              step === "read"
                ? (index) => {
                    setRevealed((previous) => {
                      const next = new Set(previous);
                      if (next.has(index)) next.delete(index);
                      else {
                        next.add(index);
                        translated(index);
                      }
                      return next;
                    });
                  }
                : undefined
            }
          />
          {pick && (
            <WordCard
              pick={pick}
              english={english}
              onListen={listen}
              onClose={() => setPick(null)}
            />
          )}
          {step === "check" && <MarkLegend marks={marks} />}
        </>
      )}

      {step === "read" && (
        <>
          <details className="reader-word-list">
            <summary>本文词表（{passage.glossary.length}）</summary>
            <ul className="reader-glossary">
              {passage.glossary.map((gloss) => (
                <li key={gloss.term}>
                  <button
                    type="button"
                    className="reader-inline-button"
                    aria-label={`听 ${gloss.term}`}
                    onClick={() => listen(gloss.term, false)}
                  >
                    <Volume2 size={16} aria-hidden="true" />
                  </button>
                  <strong lang="en">{gloss.term}</strong>
                  <span>{gloss.zh}</span>
                </li>
              ))}
            </ul>
          </details>
          <div className="lq-actions">
            <button
              type="button"
              className="primary-button"
              onClick={() => setStep("questions")}
            >
              {retry && !submitted
                ? `回到错题 · ${retry.length} 题`
                : `读懂了，做 ${passage.questions.length} 道题`}
            </button>
          </div>
        </>
      )}

      {step === "questions" && (
        <section aria-label="理解题" className="reader-questions">
          {retry && !submitted && (
            <p className="script-note">
              {left ? "上次没做完，选过的还在。" : ""}
              只列出上次答错的题。拿不准时可以先回到“精读”。
            </p>
          )}
          {left && !retry && !submitted && (
            <p className="script-note">上次重做到一半，选过的还在。</p>
          )}
          {passage.questions.map((question, qi) => (
            <fieldset key={qi} hidden={retry !== null && !retry.includes(qi)}>
              <legend>
                {qi + 1}. {question.promptZh}
              </legend>
              {orders[qi].map((oi) => (
                <label
                  key={oi}
                  className={
                    submitted && oi === question.answer
                      ? "is-answer"
                      : submitted && answers[qi] === oi
                        ? "is-wrong"
                        : undefined
                  }
                >
                  <input
                    type="radio"
                    name={`q${qi}`}
                    checked={answers[qi] === oi}
                    disabled={submitted}
                    onChange={() => {
                      const choices = answers.map((value, index) =>
                        index === qi ? oi : value,
                      );
                      if (helpedQuestions(passage, seen.current).includes(qi))
                        noteHelp([qi]);
                      setAnswers(choices);
                      saveReaderDraft(accountId, passage.id, {
                        choices,
                        retry: retry !== null,
                        seen: seen.current,
                      });
                    }}
                  />
                  {question.options[oi]}
                </label>
              ))}
              {submitted && (
                <p className="script-note">
                  {answers[qi] === question.answer
                    ? "✓ 选对了。"
                    : "再看看原文："}
                  {question.whyZh}
                </p>
              )}
              {submitted && (
                <ReportLink
                  where={`阅读 · 《${passage.titleZh}》第 ${qi + 1} 题`}
                />
              )}
            </fieldset>
          ))}
          <div className="lq-actions">
            {!submitted ? (
              <>
                <button
                  type="button"
                  className="primary-button"
                  disabled={answers.some((a) => a === null)}
                  onClick={() => {
                    setSubmitted(true);
                    seen.current = [];
                    saveReaderDraft(accountId, passage.id, null);
                    // Right answers left alone during a correction are not another try.
                    note(
                      passage.questions.flatMap(
                        (question, i): EvidenceEvent[] =>
                          retry && !retry.includes(i)
                            ? []
                            : [
                                {
                                  type: "answer",
                                  id: passage.id,
                                  slot: evidenceSlot("reader", i),
                                  ok: answers[i] === question.answer,
                                  again: Boolean(entry?.questions),
                                },
                              ],
                      ),
                    );
                    void dispatch({
                      type: "questions",
                      id: passage.id,
                      answered: passage.questions.length,
                      choices: answers as number[],
                      correct: passage.questions.filter(
                        (question, index) => answers[index] === question.answer,
                      ).length,
                    });
                  }}
                >
                  核对答案
                </button>
                {left && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        // What was chosen since waits until the questions are opened again.
                        setOrders(orderNow(true));
                        setAnswers(entry?.choices ?? []);
                        setSubmitted(true);
                        setRetry(null);
                        setStep("summary");
                      }}
                    >
                      看上次的结果
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        saveReaderDraft(accountId, passage.id, null);
                        if (retry) redoWrong();
                        else again();
                      }}
                    >
                      清掉选过的，重新开始
                    </button>
                  </>
                )}
              </>
            ) : (
              <>
                {retry && finished ? (
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => setStep("summary")}
                  >
                    看小结
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="primary-button"
                      onClick={() => setStep("check")}
                    >
                      开始朗读校验
                    </button>
                    <button
                      type="button"
                      disabled={!entry?.questions}
                      onClick={() => void quiet()}
                    >
                      完成精读，不朗读
                    </button>
                  </>
                )}
                {wrong.length > 0 && (
                  <button type="button" onClick={redoWrong}>
                    只练错题 · {wrong.length} 题
                  </button>
                )}
                <button type="button" onClick={again}>
                  重做理解题
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {step === "check" && (
        <ReaderCheck
          passage={passage}
          segment={segment}
          results={results}
          api={api}
          suspended={suspended}
          notify={notify}
          onSegment={(next) => {
            setPick(null);
            setSegment(next);
          }}
          onResult={(index, result) =>
            setResults((previous) => ({ ...previous, [index]: result }))
          }
          onListen={listen}
          onBeforeRecord={stop}
          onFinish={() => void finishCheck()}
        />
      )}

      {step === "check" &&
        entry?.questions?.answered === passage.questions.length &&
        !Object.keys(results).length && (
          <button
            className="text-button"
            type="button"
            onClick={() => void quiet()}
          >
            现在不方便开口，保存精读小结
          </button>
        )}
      {step === "summary" && entry?.pendingAloud && (
        <section className="lq-card" aria-label="精读小结">
          <h2>精读完成</h2>
          <p>
            理解题答对 {entry.questions?.correct}/{entry.questions?.answered}
            {entry.firstQuestions &&
              `，首次 ${entry.firstQuestions.correct}/${entry.firstQuestions.answered}`}
            。已计入学习日。朗读可选，随时可以回来练。
          </p>
          {passage.questions.map((q, i) => (
            <p key={i}>
              {entry.choices &&
                (q.answer === entry.choices[i] ? "✓ " : "再看看 · ")}
              {q.promptZh} {explained && q.whyZh}
            </p>
          ))}
          {!explained && (
            <p className="script-note">
              {justShown(
                progress.evidence,
                passage.id,
                passage.questions.map((_, i) => evidenceSlot("reader", i)),
              )
                ? "答案先不显示。你刚看过答案，现在重做可以巩固；隔天不看答案再做对，才算记住。"
                : "答案先不显示。现在重做，答对才算真的记住；看过答案再做，会记成“看过答案后答对”。"}
            </p>
          )}
          <div className="lq-actions">
            {wrong.length > 0 && (
              <button
                type="button"
                className="primary-button"
                onClick={redoWrong}
              >
                只练错题 · {wrong.length} 题
              </button>
            )}
            <button
              type="button"
              className={wrong.length ? undefined : "primary-button"}
              onClick={() => setStep("check")}
            >
              朗读练习，可选
            </button>
            {!explained && (
              <>
                <button type="button" onClick={again}>
                  不看答案，重做理解题
                </button>
                <button type="button" onClick={() => setExplained(true)}>
                  看答案和解析
                </button>
              </>
            )}
            <button type="button" onClick={onBack}>
              选下一篇
            </button>
          </div>
        </section>
      )}
      {step === "summary" && !entry?.pendingAloud && wrong.length > 0 && (
        <div className="lq-actions">
          <button type="button" className="primary-button" onClick={redoWrong}>
            只练错题 · {wrong.length} 题
          </button>
        </div>
      )}
      {step === "summary" && !entry?.pendingAloud && (
        <Summary
          marked={
            Object.keys(marks).length > 0 ? (
              <>
                <ReaderText
                  passage={passage}
                  showChunks={false}
                  revealed={new Set()}
                  marks={marks}
                  onWord={setPick}
                />
                {pick && (
                  <WordCard
                    pick={pick}
                    english={english}
                    onListen={listen}
                    onClose={() => setPick(null)}
                  />
                )}
                <MarkLegend marks={marks} />
              </>
            ) : null
          }
          passage={passage}
          checks={entry?.checks ?? []}
          flagged={flagged}
          questions={entry?.questions ?? null}
          selfSmooth={entry?.selfSmooth ?? null}
          onListen={listen}
          onSelfSmooth={(value) =>
            void dispatch({ type: "self-smooth", id: passage.id, value })
          }
          onAgain={() => {
            setResults({});
            setSegment(0);
            setStep("check");
          }}
          onBack={onBack}
        />
      )}
    </div>
  );
}

function WordCard({
  pick,
  english,
  onListen,
  onClose,
}: {
  pick: WordPick;
  /** English-first: show the simple English definition, Chinese on request. */
  english: boolean;
  onListen: (text: string, slow: boolean) => void;
  onClose: () => void;
}) {
  const term = pick.gloss?.term ?? pick.word;
  // Words outside the passage glossary fall back to the core and academic word lists.
  const [entry, setEntry] = useState<VocabWord | null>(null);
  const [showZh, setShowZh] = useState(false);
  useEffect(() => {
    let alive = true;
    setEntry(null);
    setShowZh(false);
    void loadLookup().then((find) => alive && setEntry(find(pick.word)));
    return () => {
      alive = false;
    };
  }, [pick.word, pick.sentence, pick.token]);
  const zh = pick.gloss?.zh ?? entry?.zh ?? "本文和核心词表都没有收录这个词";
  return (
    <aside className="reader-word-card" aria-live="polite" aria-label="释义">
      <div>
        <strong lang="en">{term}</strong>
        {english && entry?.def && !pick.gloss && !showZh ? (
          <>
            <span lang="en">{entry.def}</span>
            <button
              type="button"
              className="text-button"
              onClick={() => setShowZh(true)}
            >
              看中文
            </button>
          </>
        ) : (
          <span>{zh}</span>
        )}
        {pick.mark && markLabel[pick.mark] && (
          <small className={`reader-mark-tag mark-${pick.mark}`}>
            {markLabel[pick.mark]}
          </small>
        )}
      </div>
      <div className="reader-word-actions">
        <button type="button" onClick={() => onListen(pick.word, false)}>
          <Volume2 size={15} aria-hidden="true" /> 听 {pick.word}
        </button>
        <button type="button" onClick={() => onListen(pick.word, true)}>
          慢速
        </button>
        {pick.gloss &&
          pick.gloss.term.toLowerCase() !== pick.word.toLowerCase() && (
            <button
              type="button"
              onClick={() => onListen(pick.gloss!.term, false)}
            >
              听整个短语
            </button>
          )}
        <button type="button" aria-label="关闭释义" onClick={onClose}>
          <X size={15} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}

/** Explains only the kinds of marks on screen, so a transcript check never shows "读音匹配". */
function MarkLegend({ marks }: { marks: Readonly<Record<string, WordMark>> }) {
  const present = new Set(Object.values(marks));
  const kinds = (Object.keys(markLabel) as WordMark[]).filter((kind) =>
    present.has(kind),
  );
  if (!kinds.length) return null;
  return (
    <ul className="reader-legend" aria-label="标记说明">
      {kinds.map((kind) => (
        <li key={kind}>
          <span className={`reader-word mark-${kind}`}>word</span>{" "}
          {markLabel[kind]}
        </li>
      ))}
      <li>没有标记：暂无法判断，或这段还没读</li>
    </ul>
  );
}

function Summary({
  marked,
  passage,
  checks,
  flagged,
  questions,
  selfSmooth,
  onListen,
  onSelfSmooth,
  onAgain,
  onBack,
}: {
  marked: ReactNode;
  passage: ReaderPassage;
  checks: ReaderCheckRecord[];
  flagged: { word: string; mark: WordMark }[];
  questions: { answered: number; correct: number } | null;
  selfSmooth: string | null;
  onListen: (text: string, slow: boolean) => void;
  onSelfSmooth: (value: boolean) => void;
  onAgain: () => void;
  onBack: () => void;
}) {
  const latest = checks.at(-1);
  const first = latest
    ? checks.find((check) => check.source === latest.source)
    : undefined;
  const sourceText = {
    phoneme: "跟读校验（音素对比）",
    transcript: "识别文字对照（不判断读音）",
    self: "录音回听（自查）",
  };
  return (
    <section className="reader-summary" aria-label="小结">
      {latest ? (
        <>
          <h2>这次朗读</h2>
          <p>
            方式：{sourceText[latest.source]} · 读了 {latest.segments}/
            {passage.checkSegments.length} 段，共 {latest.words} 词。
          </p>
          {latest.source !== "self" && (
            <ul className="reader-counts">
              {latest.source === "phoneme" && (
                <li>
                  <strong>{latest.matched}</strong> 读音匹配
                </li>
              )}
              <li>
                <strong>{latest.review}</strong>{" "}
                {latest.source === "phoneme" ? "可能读错" : "识别成别的词"}
              </li>
              <li>
                <strong>{latest.omitted}</strong>{" "}
                {latest.source === "phoneme" ? "可能漏读" : "识别文字里没有"}
              </li>
              {latest.source === "phoneme" && (
                <li>
                  <strong>{latest.uncertain}</strong> 暂无法判断
                </li>
              )}
            </ul>
          )}
          {first && first !== latest && latest.source !== "self" && (
            <p className="script-note">
              和这篇第一次同方式朗读（{first.at.slice(0, 10)}
              ）相比：标出的问题词从 {first.review + first.omitted} 个变为{" "}
              {latest.review + latest.omitted} 个。读的段数不同时不能直接比较。
            </p>
          )}
        </>
      ) : (
        <p className="script-note">
          还没有朗读记录。可以回到“朗读校验”读一遍。
        </p>
      )}

      {marked}

      {flagged.length > 0 && (
        <>
          <h2>这次标出的词</h2>
          <ul className="reader-flagged">
            {flagged.map(({ word, mark }) => (
              <li key={word}>
                <button type="button" onClick={() => onListen(word, false)}>
                  <Volume2 size={15} aria-hidden="true" />{" "}
                  <span lang="en">{word}</span>
                </button>
                <small className={`reader-mark-tag mark-${mark}`}>
                  {markLabel[mark]}
                </small>
              </li>
            ))}
          </ul>
          <p className="script-note">
            这些是提示，不是判决：短词、连读、口音都可能让判断出错，觉得自己读得对就不必改。
          </p>
        </>
      )}

      {questions && (
        <p>
          理解题：选对 {questions.correct}/{questions.answered}。
        </p>
      )}

      <label className="reader-self-check">
        <input
          type="checkbox"
          checked={Boolean(selfSmooth)}
          onChange={(event) => onSelfSmooth(event.target.checked)}
        />
        我自己觉得这篇读顺了（自评，只给你自己参考）
      </label>

      <div className="lq-actions">
        <button type="button" className="primary-button" onClick={onAgain}>
          再朗读一遍
        </button>
        <button type="button" onClick={onBack}>
          选下一篇
        </button>
      </div>
    </section>
  );
}
