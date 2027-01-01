import { useState } from "react";
import { ArrowRight, Headphones, Bookmark } from "lucide-react";
import { localDate } from "../learning/activity-dates";
import { checkScene } from "../study/directions";
import type { Progress } from "../learning/types";
import KeepAnswer from "../study/KeepAnswer";
import { applyListenEvent } from "../listen/state";
import {
  applyStarterEvent,
  scenes,
  starterLesson,
  type StarterEvent,
} from "../study/starter";
import {
  addDays,
  createVocabState,
  MAX_BOOK,
  isSavedAs,
  saveToBook,
} from "../vocab/engine";

export type ContinueTo = {
  /** A sentence to take apart. With its English, that very English is explained. */
  sentence?: { zh: string; en?: string };
  exercise?: "practice" | "placement";
  passage?: string;
  /** Opens the passage at its wrong questions. */
  retry?: boolean;
  episode?: string;
  /** The weekly task in a new situation, on the growth page. */
  challenge?: true;
  /** The seven workplace tasks, on the growth page. */
  route?: true;
  /** The monthly set, on the growth page. */
  month?: true;
  script?: string;
  /** The learner's own answer, used in place of the sample script. */
  scriptText?: string;
  review?: import("../listen/types").ListenReview;
};
export type SaveStudy = (
  change: (latest: Progress) => Progress,
) => Promise<boolean>;

export default function Starter({
  progress,
  profileId,
  id,
  update,
  open,
  select,
  close,
}: {
  progress: Progress;
  /** Whose kept answers new ones join. */
  profileId?: string;
  id: string;
  update: SaveStudy;
  open: (target: ContinueTo) => void;
  select: (id: string) => void;
  close: () => void;
}) {
  const [visible, setVisible] = useState(false);
  /** Played or read. The meaning alone would give the answer away. */
  const [met, setMet] = useState("");
  const [reveal, setReveal] = useState(false);
  const [answer, setAnswer] = useState("");
  const [check, setCheck] = useState<string | null>(null);
  /** Changed since it was compared. */
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const today = localDate();
  const base = starterLesson(progress.starter, today, id);
  // The same scene once more with nothing shown. It changes no record and no first result.
  const [again, setAgain] = useState<{
    phase: "listen" | "answer" | "recall";
    choice: number;
  } | null>(null);
  const [compare, setCompare] = useState<{
    before: string;
    now: string;
  } | null>(null);
  const [before, setBefore] = useState("");
  const item = again ? { ...base, ...again } : base;
  const restart = () => {
    setBefore(answer.trim());
    setCompare(null);
    setAnswer("");
    setReveal(false);
    setCheck(null);
    setVisible(false);
    setAgain({ phase: base.due ? "listen" : "recall", choice: -1 });
  };
  const recall = item.phase === "recall";
  const saved = isSavedAs(progress.vocab, item.rank);
  const save = async (change: (latest: Progress) => Progress) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (!(await update(change))) setError("练习尚未保存，请重试。");
    } catch {
      setError("练习尚未保存，请重试。");
    } finally {
      setBusy(false);
    }
  };
  const act = (event: StarterEvent) =>
    save((latest) => ({
      ...latest,
      starter: applyStarterEvent(latest.starter, event),
    }));
  const bookmark = () =>
    save((latest) => {
      const vocab = latest.vocab ?? createVocabState();
      if (isSavedAs(vocab, item.rank)) return latest;
      const changed = saveToBook(vocab, item.rank);
      if (changed === vocab) return latest;
      return {
        ...latest,
        vocab: changed,
        listen: applyListenEvent(latest.listen, {
          type: "review",
          id: item.episode,
          kind: "word",
          index: item.rank,
          label: item.word,
          line: item.line,
          due: addDays(today, 1),
        }),
      };
    });
  return (
    <div className="lq-page lq-home">
      <button className="text-button" type="button" onClick={close}>
        ← 回到今天
      </button>
      <header className="lq-heading">
        <span className="lq-eyebrow">{item.label}</span>
        <h1>{item.title}</h1>
      </header>
      <div className="scene-switch" aria-label="选择情景">
        {scenes.map((scene) => (
          <button
            type="button"
            key={scene.id}
            disabled={busy}
            aria-pressed={id === scene.id}
            onClick={() => select(scene.id)}
          >
            {scene.title}
          </button>
        ))}
      </div>
      <section className="lq-card scene-card" aria-live="polite">
        {item.phase === "listen" && (
          <>
            <h2>
              <Headphones size={18} /> 听一句 · {item.question}
            </h2>
            <audio
              controls
              src={item.audio}
              preload="none"
              aria-label="播放情景原句"
              onEnded={() => setMet(item.id)}
              onError={() => setVisible(true)}
            />
            <button
              className="text-button"
              onClick={() => {
                setVisible(!visible);
                setMet(item.id);
              }}
            >
              {visible ? "收起原句" : "不方便听？看原句"}
            </button>
            {visible && <strong lang="en">{item.phrase}</strong>}
            {met !== item.id && !visible && (
              <small>先听完一句，再选。不方便听，可以看原句。</small>
            )}
            {item.options.map((opt, choice) => (
              <button
                key={opt}
                disabled={busy || (met !== item.id && !visible)}
                onClick={() =>
                  again
                    ? setAgain({ phase: "answer", choice })
                    : void act({ id, day: today, type: "choose", choice })
                }
              >
                {opt}
              </button>
            ))}
          </>
        )}
        {item.phase === "answer" && (
          <>
            <small>
              {item.choice === item.answer
                ? "✓ 理解正确"
                : "你选了「" +
                  item.options[item.choice] +
                  "」，再看看原句。"}{" "}
              {item.options[item.answer]}。
            </small>
            <strong lang="en">{item.phrase}</strong>
            <div className="scene-word">
              <span>
                {item.word} · {item.meaning}
              </span>
              <button
                className="text-button"
                disabled={
                  saved ||
                  busy ||
                  (progress.vocab?.book.length ?? 0) >= MAX_BOOK
                }
                onClick={() => void bookmark()}
              >
                <Bookmark size={15} />
                {saved
                  ? "已收藏"
                  : (progress.vocab?.book.length ?? 0) >= MAX_BOOK
                    ? "生词本已满"
                    : "收藏，明天练"}
              </button>
            </div>
          </>
        )}
        {(item.phase === "answer" || recall) && (
          <>
            <h2>{recall ? "换个角色" : "轮到你了"}</h2>
            <p>{recall ? item.swap : item.cue}</p>
            <textarea
              aria-label="我的回答"
              value={answer}
              onChange={(e) => {
                setAnswer(e.target.value);
                // What was said about the old sentence no longer holds for the new one.
                if (reveal) {
                  setCheck(null);
                  setStale(Boolean(e.target.value.trim()));
                }
              }}
              maxLength={400}
              placeholder="开口说，或在这里用英文回答"
            />
            <small>
              自己对照表达，不录音。输入只在当前页显示，除非你选择保留。
            </small>
            {!reveal ? (
              <button
                className="primary-button"
                onClick={() => {
                  setCheck(checkScene(item, recall, answer));
                  setStale(false);
                  setReveal(true);
                }}
              >
                看看一种说法
              </button>
            ) : (
              <>
                {stale && (
                  <button
                    type="button"
                    onClick={() => {
                      setCheck(checkScene(item, recall, answer));
                      setStale(false);
                    }}
                  >
                    重新核对
                  </button>
                )}
                {check && (
                  <p role="alert">
                    {check}{" "}
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => {
                        setReveal(false);
                        setCheck(null);
                      }}
                    >
                      改一改再核对
                    </button>
                  </p>
                )}
                <strong lang="en">{recall ? item.reply : item.model}</strong>
                <p>{recall ? item.tip : item.hint}</p>
                <button
                  className="primary-button"
                  disabled={busy}
                  onClick={() => {
                    if (again) {
                      setCompare({ before, now: answer.trim() });
                      return setAgain(null);
                    }
                    void act({
                      id,
                      day: today,
                      type: recall ? "recall" : "finish",
                    });
                  }}
                >
                  我已练过，查看小结
                </button>
              </>
            )}
          </>
        )}
        {item.phase === "summary" && (
          <>
            <h2>{item.due ? "情景练习完成" : "换位练习完成"}</h2>
            <strong lang="en">{item.due ? item.model : item.reply}</strong>
            <p>
              {item.due
                ? item.due.slice(5) + " 回来换个角色，不看提示再说一次。"
                : "两种角色都练过了，可以换成自己的说法。"}
            </p>
            {compare && (
              <div className="scene-compare">
                <small>上次</small>
                <p>{compare.before || "没有写下来"}</p>
                <small>这次</small>
                <p>{compare.now || "开口说的，没有写下来"}</p>
              </div>
            )}
            <small>
              {compare
                ? "重练不改变第一次的记录，也不重复打卡。"
                : "已计入学习日。热身和每天的三步分开记录。"}
            </small>
            {answer.trim() && profileId && (
              <KeepAnswer
                key={item.due + answer}
                profile={profileId}
                entry={{
                  title: `情景练习 · ${item.title}`,
                  prompt: item.due ? item.cue : item.swap,
                  answer,
                  sample: item.due ? item.model : item.reply,
                }}
              />
            )}
            {answer.trim() && (
              <button
                className="primary-button"
                onClick={() => open({ script: id, scriptText: answer.trim() })}
              >
                用我的回答写讲稿 <ArrowRight size={16} />
              </button>
            )}
            <button
              className={answer.trim() ? undefined : "primary-button"}
              onClick={() => open({ script: id })}
            >
              {answer.trim() ? "看范文，写讲稿" : "改成我的讲稿"}{" "}
              <ArrowRight size={16} />
            </button>
            <button type="button" onClick={restart}>
              再练一次，不看答案
            </button>
            <button onClick={() => open({ episode: item.episode })}>
              听完整一集
            </button>
            <button onClick={() => open({ passage: item.reader })}>
              读《{item.readerTitle}》
            </button>
            <button className="text-button" onClick={close}>
              回到今天的三步
            </button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
    </div>
  );
}
