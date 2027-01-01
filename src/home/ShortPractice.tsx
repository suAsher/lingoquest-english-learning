import { useEffect, useRef, useState } from "react";
import { localDate } from "../learning/activity-dates";
import {
  applyEvidence,
  freshAids,
  comesBack,
  evidenceSlot,
  type Aid,
  type Changed,
} from "../learning/evidence";
import { getProfileStorageKey } from "../learning/storage";
import type { Progress } from "../learning/types";
import {
  checkPattern,
  needsFix,
  patternTitle,
  type PatternCheck,
} from "../listen/answers";
import { parseEpisodeId } from "../listen/catalog";
import { applyListenEvent, nextEpisodeId } from "../listen/state";
import { loadStory } from "../listen/stories";
import type { ListenPattern } from "../listen/types";
import { applyFocus, type Cause } from "../study/causes";
import KeepAnswer from "../study/KeepAnswer";
import {
  openShort,
  patternIndex,
  savedShort,
  sentenceChoice,
  SHORT_TITLE,
  wordChoice,
  type ShortChoice,
  type ShortSet,
} from "../study/short";
import { studyToday } from "../study/today";
import {
  addDays,
  answer as answerWord,
  createVocabState,
} from "../vocab/engine";
import { loadWords } from "../vocab/words";
import type { SaveStudy } from "./Starter";

const storageKey = (profile: string) => {
  getProfileStorageKey(profile);
  return `lingoquest.short.v1:${profile}`;
};
/** Today's set on this device. No text is stored. */
export function readShort(profile: string, today: string): ShortSet | null {
  try {
    return savedShort(localStorage.getItem(storageKey(profile)), today);
  } catch {
    return null;
  }
}
function writeShort(profile: string, set: ShortSet) {
  try {
    localStorage.setItem(storageKey(profile), JSON.stringify(set));
  } catch {
    // Only the place is lost. What was answered is in the study record.
  }
}

interface Material {
  set: ShortSet;
  choice: ShortChoice | null;
  pattern: ListenPattern;
  frame: string[];
}
async function prepare(set: ShortSet, progress: Progress): Promise<Material> {
  const { storyId, n } = parseEpisodeId(set.id);
  const story = await loadStory(storyId);
  const pattern = story.episodes.find((item) => item.n === n)!.patterns[
    set.pattern
  ];
  const frame = story.extras!.episodes.find((item) => item.n === n)!.patterns[
    set.pattern
  ].frame;
  const seed = Date.now() % 100_000;
  return {
    set,
    pattern,
    frame,
    choice:
      set.step !== 1
        ? null
        : set.word
          ? wordChoice(
              set.word,
              progress.vocab?.cards[set.word]?.s ?? 0,
              await loadWords(),
              seed,
            )
          : sentenceChoice(story, n, set.pattern, seed),
  };
}

/** Two small steps without sound. The three parts of the day keep their own rules. */
export default function ShortPractice({
  progress,
  profileId,
  update,
  close,
}: {
  progress: Progress;
  profileId: string;
  update: SaveStudy;
  close: () => void;
}) {
  const today = localDate();
  const [material, setMaterial] = useState<Material | null>(null);
  const [step, setStep] = useState<ShortSet["step"]>(1);
  const [picked, setPicked] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [given, setGiven] = useState("");
  const [result, setResult] = useState<PatternCheck | null>(null);
  // What the app can name as off is changed first. The reference waits for a tap.
  const [open, setOpen] = useState(false);
  /** The sentence waits with everything else that is due tomorrow. */
  const [later, setLater] = useState(false);
  const [unfinished, setUnfinished] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const start = async (saved: ShortSet | null) => {
    setError("");
    try {
      const set = openShort(
        progress,
        today,
        nextEpisodeId(progress.listen),
        saved,
      );
      const loaded = await prepare(set, progress);
      writeShort(profileId, set);
      setMaterial(loaded);
      setStep(set.step);
      setPicked(null);
      setText("");
      setResult(null);
      setUnfinished("");
    } catch {
      setError("练习没有加载成功，请检查网络后重试。");
    }
  };
  useEffect(() => {
    void start(readShort(profileId, today));
    // Chosen once. Saving an answer must not change the open set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const move = (to: ShortSet["step"]) => {
    if (!material) return;
    const set = { ...material.set, step: to };
    writeShort(profileId, set);
    setMaterial({ ...material, set });
  };
  const save = async (change: (latest: Progress) => Progress) => {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      if (await update(change)) return true;
    } catch {
      // Reported below. The page stays where it is.
    } finally {
      setBusy(false);
    }
    setError("没有保存成功，请再试一次。");
    return false;
  };
  const pick = async (id: number) => {
    if (!material?.choice || picked !== null) return;
    const { word } = material.set;
    const right = id === material.choice.answer;
    if (
      word &&
      !(await save((latest) => ({
        ...latest,
        vocab: answerWord(
          latest.vocab ?? createVocabState(),
          word,
          right,
          today,
        ),
      })))
    )
      return;
    move(2);
    setPicked(id);
  };
  /** The same question as in the pattern drills, so it is recorded in the same place. */
  const record = (
    ok: boolean | null,
    {
      cause,
      ...more
    }: {
      self?: boolean;
      aids?: Aid[];
      cause?: Cause;
      changed?: Changed;
    } = {},
  ) => {
    const now = new Date().toISOString();
    const { id, pattern } = material!.set;
    const slot = evidenceSlot("pattern", patternIndex(pattern));
    const aids: Aid[] = [...new Set([...seen.current, ...(more.aids ?? [])])];
    const event = {
      type: "answer" as const,
      id,
      slot,
      ok,
      own: true,
      ...more,
      aids,
    };
    // The same rule as in the pattern drills, however the sentence was reached.
    const back = comesBack(
      applyEvidence(progress.evidence, event, now).items[id]?.[slot],
    );
    if (back) setLater(true);
    seen.current = [];
    const label = material!.pattern.examples[1].zh.slice(0, 180);
    return save((latest) => ({
      ...latest,
      evidence: applyEvidence(latest.evidence, event, now),
      ...(back
        ? {
            listen: applyListenEvent(latest.listen, {
              type: "review",
              id,
              kind: "pattern",
              index: patternIndex(pattern),
              label,
              day: today,
              due: addDays(today, 1),
            }),
          }
        : {}),
      ...(cause
        ? {
            focus: applyFocus(
              latest.focus,
              { type: "mistake", key: `${id}:${slot}`, cause },
              now,
            ),
          }
        : {}),
    }));
  };
  /** Told what was wrong with this sentence, so getting it right is no proof yet. */
  const hinted = useRef(false);
  /** The reference, or what was off, was on the screen before the sentence was written. */
  const seen = useRef<Aid[]>([]);
  const opened = material && `${material.set.id}:${material.set.pattern}`;
  useEffect(() => {
    hinted.current = false;
    setLater(false);
    if (!material) return;
    const { id, pattern } = material.set;
    const slot = evidenceSlot("pattern", patternIndex(pattern));
    seen.current = freshAids(progress.evidence?.items[id]?.[slot]).filter(
      (aid) => aid === "answer" || aid === "hint",
    );
    // Only when another sentence opens. Moving on a step must not forget the hint.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened]);
  /** Read before it was judged: leaving now must not hide that. */
  const peek = (aid: Aid) => {
    const { id, pattern } = material!.set;
    const slot = evidenceSlot("pattern", patternIndex(pattern));
    void save((latest) => ({
      ...latest,
      evidence: applyEvidence(latest.evidence, {
        type: "aid",
        id,
        slot,
        aid,
      }),
    }));
  };
  const check = async (answer: string) => {
    if (!material || result) return;
    const outcome: PatternCheck = answer
      ? checkPattern(
          "translate",
          material.frame,
          material.pattern.examples[1].en,
          answer,
          "",
          material.pattern.en,
        )
      : { outcome: "wrong", message: "没关系，看看参考说法。" };
    if (outcome.outcome === "incomplete") return setUnfinished(outcome.message);
    setUnfinished("");
    // Another wording can be just as good, so the learner decides before it is saved.
    if (
      outcome.outcome !== "self" &&
      !(await record(
        outcome.outcome === "match",
        answer
          ? {
              cause: outcome.cause,
              ...(hinted.current ? { aids: ["hint"] } : {}),
            }
          : { aids: ["answer"] },
      ))
    )
      return;
    setGiven(answer);
    setOpen(!answer || !needsFix(outcome));
    setResult(outcome);
    if (outcome.outcome === "self") peek(needsFix(outcome) ? "hint" : "answer");
  };
  /** Back to the same sentence, with the learner's words still in the box. */
  const revise = async () => {
    if (
      result?.outcome === "self" &&
      !(await record(null, { self: false, changed: "told" }))
    )
      return;
    // Changed after reading the reference is not the same as changed after a hint.
    if (open) seen.current = ["answer"];
    hinted.current = true;
    setResult(null);
  };
  const doubt = Boolean(given && result && needsFix(result));
  const finish = async (self?: boolean) => {
    if (self !== undefined && !(await record(null, { self }))) return;
    move(3);
    setStep(3);
    window.scrollTo?.({ top: 0, behavior: "instant" });
  };

  const first = material?.set.word ? "复习一个词" : "看懂一句话";
  const choice = material?.choice;
  const pattern = material?.pattern;
  return (
    <div className="lq-page lq-home">
      <button type="button" className="text-button" onClick={close}>
        ← 回到今天
      </button>
      <header className="lq-heading">
        <h1>{SHORT_TITLE}</h1>
        {step !== 3 && (
          <p>不用出声，也不用听。随时可以离开，今天回来会接着做。</p>
        )}
      </header>
      {error && (
        <p role="alert">
          {error}
          {!material && (
            <button
              type="button"
              className="text-button"
              onClick={() => void start(readShort(profileId, today))}
            >
              重试
            </button>
          )}
        </p>
      )}
      {!material && !error && <p className="lq-note">正在准备练习…</p>}

      {step === 1 && choice && (
        <section className="lq-card short-step" aria-label="第一步">
          <small>第 1 / 2 步 · {first}</small>
          <h2>{choice.prompt}</h2>
          <p lang="en" className="short-sentence">
            {choice.text.map((part, i) =>
              part.hit ? (
                <mark key={i}>{part.text}</mark>
              ) : (
                <span key={i}>{part.text}</span>
              ),
            )}
          </p>
          <div className="short-options" role="group" aria-label="选项">
            {choice.options.map(({ id, text: label }) => (
              <button
                key={id}
                type="button"
                disabled={busy || picked !== null}
                className={
                  picked === null
                    ? undefined
                    : id === choice.answer
                      ? "is-right"
                      : id === picked
                        ? "is-wrong"
                        : undefined
                }
                onClick={() => void pick(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {picked !== null && (
            <>
              <p role="status">
                {picked === choice.answer
                  ? "答对了。"
                  : `正确的是：${choice.options.find(({ id }) => id === choice.answer)!.text}`}
              </p>
              <div className="lq-actions">
                <button
                  type="button"
                  className="lq-primary"
                  onClick={() => setStep(2)}
                >
                  下一步：写一句话
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {step === 2 && pattern && (
        <section className="lq-card short-step" aria-label="第二步">
          <small>第 2 / 2 步 · 写一句话</small>
          <h2 lang="en">
            {patternTitle(pattern.en, material!.frame, pattern.examples[1].en)}
          </h2>
          <p>{pattern.zh}</p>
          <p className="short-example">
            <span lang="en">{pattern.examples[0].en}</span>
            <small>{pattern.examples[0].zh}</small>
          </p>
          <p>
            用这个句型说：<strong>{pattern.examples[1].zh}</strong>
          </p>
          {!result ? (
            <>
              <textarea
                aria-label="我写的句子"
                lang="en"
                rows={2}
                maxLength={300}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="用英文写下这句话"
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setUnfinished("");
                }}
              />
              {unfinished && <p role="status">{unfinished}</p>}
              <div className="lq-actions">
                <button
                  type="button"
                  className="lq-primary"
                  disabled={busy || !/[A-Za-z]/.test(text)}
                  onClick={() => void check(text.trim())}
                >
                  核对
                </button>
                <button
                  type="button"
                  className="lq-secondary"
                  disabled={busy}
                  onClick={() => void check("")}
                >
                  写不出来，看参考
                </button>
              </div>
            </>
          ) : (
            <>
              {given && (
                <strong lang="en" className="short-own">
                  {given}
                </strong>
              )}
              <p role="status">{result.message}</p>
              {open && (
                <>
                  <small>参考说法</small>
                  <p lang="en">{pattern.examples[1].en}</p>
                </>
              )}
              {given && open && (
                <KeepAnswer
                  profile={profileId}
                  entry={{
                    title: `句型 · ${pattern.en}`,
                    prompt: pattern.examples[1].zh,
                    answer: given,
                    sample: pattern.examples[1].en,
                  }}
                />
              )}
              <div className="lq-actions">
                {doubt && (!open || result.outcome === "self") ? (
                  <>
                    <button
                      type="button"
                      className="lq-primary"
                      disabled={busy}
                      onClick={() => void revise()}
                    >
                      修改后再试
                    </button>
                    {!open ? (
                      <button
                        type="button"
                        className="lq-secondary"
                        onClick={() => {
                          setOpen(true);
                          if (result.outcome === "self") peek("answer");
                        }}
                      >
                        看参考说法
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="lq-secondary"
                          disabled={busy}
                          onClick={() => void finish(false)}
                        >
                          还要再练
                        </button>
                        <button
                          type="button"
                          className="lq-secondary"
                          disabled={busy}
                          onClick={() => void finish(true)}
                        >
                          我的意思也对
                        </button>
                      </>
                    )}
                  </>
                ) : result.outcome === "self" ? (
                  <>
                    <button
                      type="button"
                      className="lq-primary"
                      disabled={busy}
                      onClick={() => void finish(true)}
                    >
                      意思对，算会了
                    </button>
                    <button
                      type="button"
                      className="lq-secondary"
                      disabled={busy}
                      onClick={() => void finish(false)}
                    >
                      还要再练
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="lq-primary"
                    onClick={() => void finish()}
                  >
                    完成短练
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      )}

      {step === 3 && (
        <section className="lq-card short-step" aria-label="完成">
          <h2>{later ? "这句明天再独立写一次" : "短练已完成"}</h2>
          <p>
            {later
              ? `「${pattern?.examples[1].zh}」已放进待练，明天会出现在「今天」。`
              : `${first}，又写了一句话。`}
          </p>
          <p className="lq-note">
            今天的三步仍按实际完成算，现在是{" "}
            {studyToday(progress, today, 10).finished} / 3。
          </p>
          <div className="lq-actions">
            <button type="button" className="lq-primary" onClick={close}>
              回到今天
            </button>
            <button
              type="button"
              className="lq-secondary"
              onClick={() => void start(null)}
            >
              再来一组
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
