import { useEffect, useMemo, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useSupport } from "../study/support";
import { shuffled } from "../vocab/engine";
import { questionLine } from "./answers";
import { Explanation } from "./ReviewCards";
import type { ListenCheck, ListenCheckResult, ListenStory } from "./types";

const MAX_PLAYS = 2;

interface Draft {
  seed: number;
  plays: number;
  at: number;
  answers: (number | null)[];
}
/** An attempt left half done, kept in this browser until it is handed in. */
function readDraft(key: string, questions: number): Draft | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null") as Draft;
    return Array.isArray(saved?.answers) &&
      saved.answers.length === questions &&
      saved.plays <= MAX_PLAYS &&
      saved.at < questions
      ? saved
      : null;
  } catch {
    return null;
  }
}

/**
 * A dialogue the learner has not met, heard at most twice with no text. The first
 * attempt is the meaningful one; later attempts are kept but labelled as repeats.
 */
export default function StageCheck({
  story,
  check,
  history,
  spoils,
  playing,
  draftKey,
  onPlay,
  onStop,
  onResult,
  onBack,
}: {
  story: ListenStory;
  check: ListenCheck;
  history: ListenCheckResult[];
  /** The episode before it has not been heard, so the story is not told here. */
  spoils: boolean;
  playing: number | null;
  /** Where an unfinished attempt is kept: the plays used up and the answers settled. */
  draftKey: string;
  onPlay: (focus?: number) => Promise<boolean>;
  onStop: () => void;
  onResult: (result: { plays: number; correct: number; total: number }) => void;
  onBack: () => void;
}) {
  const [draft] = useState(() => readDraft(draftKey, check.questions.length));
  const [plays, setPlays] = useState(draft?.plays ?? 0);
  const [interrupted, setInterrupted] = useState(false);
  const [answers, setAnswers] = useState<(number | null)[]>(
    draft?.answers ?? check.questions.map(() => null),
  );
  // A later question can tell the answer to an earlier one, so each is settled before the next.
  const [at, setAt] = useState(draft?.at ?? 0);
  const [submitted, setSubmitted] = useState(false);
  const [seed] = useState(
    () => draft?.seed ?? Math.floor(Math.random() * 1_000_000),
  );
  useEffect(() => {
    try {
      if (submitted) localStorage.removeItem(draftKey);
      else if (plays)
        localStorage.setItem(
          draftKey,
          JSON.stringify({ seed, plays, at, answers }),
        );
    } catch {
      // The attempt goes on. Only leaving now would start it again.
    }
  }, [draftKey, submitted, seed, plays, at, answers]);
  const orders = useMemo(
    () =>
      check.questions.map((question, index) =>
        shuffled(
          question.options.map((_, option) => option),
          seed + index * 131,
        ),
      ),
    [check, seed],
  );
  const nameOf = (who: string) =>
    story.characters.find((character) => character.id === who)?.name ?? who;
  const correct = check.questions.filter(
    (question, index) => answers[index] === question.answer,
  ).length;
  const first = history.length === 0;
  const english = useSupport() === "en";

  return (
    <div className="lq-page lq-flow listen-studio">
      <button type="button" className="lq-back" onClick={onBack}>
        ← 返回剧集列表
      </button>
      <header className="lq-heading">
        <span className="lq-eyebrow">
          {story.titleZh} · 阶段检查（
          {check.level === "L1"
            ? "慢速"
            : check.level === "L3"
              ? "自然语速"
              : "正常语速"}
          ）
        </span>
        {spoils && !submitted ? (
          <>
            <h1>第 {check.after} 集之后的对话</h1>
            <p>
              你还没听第 {check.after}{" "}
              集。这段对话会讲到后面的剧情，先听完再来更好。现在也可以直接挑战。
            </p>
          </>
        ) : !submitted ? (
          <>
            <h1>第 {check.after} 集之后的新对话</h1>
            <p>一段没听过的对话。听听他们遇到了什么事、后来怎么办。</p>
          </>
        ) : (
          <>
            <h1>{check.titleZh}</h1>
            <p>{(english && check.sceneEn) || check.sceneZh}</p>
          </>
        )}
      </header>

      <section className="lq-card" aria-label="听对话">
        <p className="lq-note">
          这是一段没出现过的新对话：不显示文字，最多听 {MAX_PLAYS} 遍，然后答 4
          道题。它用来看你真正听懂了多少，
          {first ? "第一次的结果最有参考价值。" : "这是重做，结果会标为重做。"}
          中途离开会接着来，不重新计次。
        </p>
        <div className="listen-player">
          <button
            type="button"
            className="listen-play"
            aria-label={playing === null ? "播放对话" : "停止"}
            disabled={playing === null && (plays >= MAX_PLAYS || submitted)}
            onClick={() => {
              if (playing !== null) return onStop();
              setInterrupted(false);
              void onPlay().then((ok) => {
                if (ok) setPlays((value) => value + 1);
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
          <strong role="status">
            {playing !== null
              ? `第 ${playing + 1} / ${check.lines.length} 句`
              : plays === 0
                ? "点击播放"
                : `已听 ${plays}/${MAX_PLAYS} 遍`}
          </strong>
        </div>
      </section>

      <section className="lq-card listen-questions" aria-label="检查题">
        {check.questions.map((question, qi) => (
          <div key={qi} hidden={!submitted && qi > at}>
            <fieldset
              className="lq-question"
              disabled={submitted || plays === 0 || qi < at}
            >
              <legend>
                {qi + 1}. {(english && question.promptEn) || question.promptZh}
              </legend>
              {[...orders[qi], -1].map((oi) => (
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
                    name={`check-${qi}`}
                    checked={answers[qi] === oi}
                    onChange={() =>
                      setAnswers((list) =>
                        list.map((value, index) => (index === qi ? oi : value)),
                      )
                    }
                  />
                  {oi < 0
                    ? "没听懂"
                    : (english && question.optionsEn?.[oi]) ||
                      question.options[oi]}
                </label>
              ))}
            </fieldset>
            {submitted && (
              <Explanation
                question={question}
                wrong={answers[qi] !== question.answer}
                line={questionLine(check, question)}
                onReplay={(line) => void onPlay(line)}
              />
            )}
          </div>
        ))}
        {plays === 0 && (
          <p className="lq-note">
            {interrupted ? "刚才没听完，请重新播放。" : "完整听一遍，再回答。"}
          </p>
        )}
        {!submitted ? (
          at + 1 < check.questions.length ? (
            <div className="lq-actions">
              <button
                type="button"
                className="lq-primary"
                disabled={plays === 0 || answers[at] === null}
                onClick={() => setAt(at + 1)}
              >
                下一题
              </button>
              <p className="lq-note">进入下一题后，这一题不能再改。</p>
            </div>
          ) : (
            <div className="lq-actions">
              <button
                type="button"
                className="lq-primary"
                disabled={
                  plays === 0 || answers.some((value) => value === null)
                }
                onClick={() => {
                  onStop();
                  setSubmitted(true);
                  onResult({ plays, correct, total: check.questions.length });
                }}
              >
                提交
              </button>
            </div>
          )
        ) : (
          <>
            <ul className="lq-stats">
              <li>
                <strong>
                  {correct}/{check.questions.length}
                </strong>
                <span>{first ? "第一次听，答对" : "重做，答对"}</span>
              </li>
              {history[0] && (
                <li>
                  <strong>
                    {history[0].correct}/{history[0].total}
                  </strong>
                  <span>第一次（{history[0].at.slice(0, 10)}）</span>
                </li>
              )}
            </ul>
            <p className="lq-note">
              4
              道题的样本很小，答对几道不等于某个等级；它的用处是和你自己以前比。
            </p>
            <h2>对话原文</h2>
            <ol className="listen-transcript">
              {check.lines.map((line, index) => (
                <li key={index}>
                  <small>{nameOf(line.who)}</small>
                  <p lang="en">{line.en}</p>
                  <p className="listen-zh">{line.zh}</p>
                </li>
              ))}
            </ol>
            <div className="lq-actions">
              <button type="button" className="lq-primary" onClick={onBack}>
                返回剧集列表
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
