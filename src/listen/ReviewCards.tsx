import { useEffect, useState } from "react";
import { Volume2 } from "lucide-react";
import { localDate } from "../learning/activity-dates";
import { reviewDetails } from "../study/today";
import { loadLookup } from "../vocab/lookup";
import { loadWords } from "../vocab/words";
import { lineMeanings, savedMeaning, type Meaning } from "./senses";
import type { VocabWord } from "../vocab/types";
import type { ListenEpisode, ListenQuestion, ListenReview } from "./types";
import { useSupport } from "../study/support";

export function Explanation({
  question,
  wrong,
  line,
  scheduled,
  onReplay,
}: {
  question: ListenQuestion;
  wrong: boolean;
  line: number;
  scheduled?: boolean;
  onReplay: (line: number) => void;
}) {
  const english = useSupport() === "en";
  const answer =
    (english && question.optionsEn?.[question.answer]) ||
    question.options[question.answer];
  return (
    <div className="listen-evidence">
      <p className="lq-note">
        {wrong ? `答案是“${answer}”。` : "答对了。"}
        {wrong && scheduled && "这题明天再练。"}
        {question.whyZh}
      </p>
      {wrong && (
        <button
          type="button"
          className="lq-secondary"
          onClick={() => onReplay(line)}
        >
          <Volume2 size={16} aria-hidden="true" />{" "}
          {line < 0 ? "重听整段" : `重听原句 · 第 ${line + 1} 句`}
        </button>
      )}
    </div>
  );
}

export function ReviewList({
  items,
  onOpen,
}: {
  items: ListenReview[];
  onOpen: (item: ListenReview) => void;
}) {
  const [all, setAll] = useState(false);
  const today = localDate();
  return (
    <div className="listen-reviews">
      {(all ? items : items.slice(0, 3)).map((item) => {
        const { source, when } = reviewDetails(item, today);
        return (
          <button
            key={item.id + item.kind + item.index + item.label}
            type="button"
            className="listen-episode"
            onClick={() => onOpen(item)}
          >
            <span>
              <small>
                {when} · {source}
              </small>
              <strong>{item.label}</strong>
            </span>
            <span>再练</span>
          </button>
        );
      })}
      {items.length > 3 && (
        <button
          type="button"
          className="text-button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
        >
          {all ? "收起" : `查看全部 ${items.length} 项`}
        </button>
      )}
    </div>
  );
}

export function WordReview({
  id,
  review,
  episode,
  onLine,
  onResult,
}: {
  id: string;
  review: ListenReview;
  episode: ListenEpisode;
  onLine: (index: number) => void;
  onResult: (ok: boolean) => void;
}) {
  const [word, setWord] = useState<VocabWord | null>(null);
  const [shown, setShown] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void loadWords()
      .then((words) => {
        if (active) setWord(words[review.index - 1]);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [review.index]);
  const index =
    review.line ??
    episode.lines.findIndex((line) =>
      line.en.toLowerCase().includes(review.label.toLowerCase()),
    );
  const line = episode.lines[index];
  const [meaning, setMeaning] = useState<Meaning | null>(null);
  useEffect(() => {
    let active = true;
    if (line)
      void loadLookup()
        .then((find) => {
          if (active)
            setMeaning(
              savedMeaning(
                line.en,
                lineMeanings(id, line.en, episode.glossary),
                review,
                find,
              ),
            );
        })
        .catch(() => {
          // The failed word list is already reported above.
        });
    return () => {
      active = false;
    };
  }, [id, line, episode.glossary, review]);
  return (
    <section className="lq-card" aria-label="生词复习">
      <h2 lang="en">{meaning?.term ?? review.label}</h2>
      <p className="lq-note">先回想这个词在对话中的意思。</p>
      {line && (
        <button
          type="button"
          className="lq-secondary"
          onClick={() => onLine(index)}
        >
          <Volume2 size={16} aria-hidden="true" /> 听原句
        </button>
      )}
      {failed && <p role="alert">词表加载失败。联网后可从小结重新打开。</p>}
      {shown ? (
        <>
          <p className="listen-cue" lang="en">
            {line?.en ?? word?.example}
            <small lang="zh">{line?.zh ?? word?.exampleZh}</small>
          </p>
          <p>{meaning?.zh ?? word?.zh}</p>
          {!meaning && !review.plain && line && (
            <p className="lq-note">这是常见义，请结合上面这句理解。</p>
          )}
          <div className="lq-actions">
            <button
              type="button"
              className="lq-primary"
              onClick={() => onResult(true)}
            >
              想起来了
            </button>
            <button
              type="button"
              className="lq-secondary"
              onClick={() => onResult(false)}
            >
              明天再练
            </button>
          </div>
        </>
      ) : (
        <div className="lq-actions">
          <button
            type="button"
            className="lq-primary"
            disabled={!line && !word}
            onClick={() => setShown(true)}
          >
            对照释义
          </button>
        </div>
      )}
    </section>
  );
}
