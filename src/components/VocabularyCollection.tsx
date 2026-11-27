import { useState } from "react";
import { Search, Volume2 } from "lucide-react";
import { allWords } from "../learning/catalog";
import { getVocabularyStats, isWordCard } from "../learning/learning-path";
import { getDueWords } from "../learning/engine";
import type { Progress, Word } from "../learning/types";
import type { ApiCall } from "../account/api";
import PronunciationPractice from "../pronunciation/PronunciationPractice";
import { targetKind } from "../pronunciation/result";
import useScriptPlayback from "../scripts/useScriptPlayback";
import { Dialog, speak } from "./ui";

export default function VocabularyCollection({
  progress,
  notify,
  api,
  suspended = false,
}: {
  progress: Progress;
  notify: (message: string) => void;
  api?: ApiCall;
  suspended?: boolean;
}) {
  const [selected, setSelected] = useState<Word | null>(null);
  const playback = useScriptPlayback({
    sentences: selected ? [selected.english] : [],
    sessionKey: selected?.id,
    suspended,
  });
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "word" | "expression">("all");
  const stats = getVocabularyStats(progress);
  const due = new Set(getDueWords(progress).map((word) => word.id));
  const needle = query.normalize("NFKC").trim().toLowerCase();
  const words = allWords
    .filter((word) => progress.reviews[word.id])
    .filter(
      (word) =>
        filter === "all" ||
        (filter === "word" ? isWordCard(word) : !isWordCard(word)),
    )
    .filter((word) =>
      [word.english, word.meaning, word.example, word.translation]
        .join(" ")
        .normalize("NFKC")
        .toLowerCase()
        .includes(needle),
    );
  return (
    <>
      <section className="vocabulary-evidence" aria-label="词句学习记录">
        <div>
          <strong>{stats.collectedEntries}</strong>
          <span>已收集词句</span>
        </div>
        <div>
          <strong>{stats.distinctWords}</strong>
          <span>单词卡（去重）</span>
        </div>
        <div>
          <strong>{stats.phrases}</strong>
          <span>表达卡</span>
        </div>
        <div>
          <strong>{stats.familiarEntries}</strong>
          <span>连续自评记住</span>
        </div>
        <p>
          这里只统计应用内学习记录，不是完整词汇量测试。“连续自评记住”指连续至少
          3 次选择记得，不代表已能熟练运用。
        </p>
      </section>
      <div className="vocabulary-tools">
        <label className="vocabulary-search">
          <Search size={17} />
          <input
            aria-label="搜索已收集词句"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索英文、中文或例句"
          />
        </label>
        <div className="vocabulary-filters" role="group" aria-label="词句类型">
          {(
            [
              { id: "all", label: "全部" },
              { id: "word", label: "单词" },
              { id: "expression", label: "表达" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      {words.length ? (
        <div className="word-collection">
          {words.map((word) => (
            <article className="word-card" key={word.id}>
              <div>
                <span className="word-phonetic">{word.phonetic}</span>
                <button
                  className="icon-button"
                  aria-label={`朗读 ${word.english}`}
                  onClick={() => speak(word.english, notify)}
                >
                  <Volume2 size={18} />
                </button>
              </div>
              <h3>{word.english}</h3>
              <p>{word.meaning}</p>
              <blockquote>{word.example}</blockquote>
              <small>{word.translation}</small>
              <button
                className="text-button"
                aria-label={`跟读校验 ${word.english}`}
                disabled={suspended}
                onClick={() => setSelected(word)}
              >
                跟读校验
              </button>
              <span className={`word-due ${due.has(word.id) ? "due" : ""}`}>
                {due.has(word.id)
                  ? "今天温习"
                  : `下次相遇 ${progress.reviews[word.id].due}`}
              </span>
            </article>
          ))}
        </div>
      ) : (
        <p className="vocabulary-empty" role="status">
          没有匹配的已收集词句。
        </p>
      )}
      {selected && (
        <Dialog
          title="词句跟读校验"
          onClose={() => {
            playback.stop();
            setSelected(null);
          }}
        >
          <PronunciationPractice
            key={selected.id}
            referenceText={selected.english}
            kind={targetKind(selected.english)}
            sessionKey={`vocabulary:${selected.id}`}
            api={api}
            suspended={suspended || playback.playing}
            onListen={playback.playText}
            onBeforeRecord={playback.stop}
          />
          {playback.playing && (
            <button onClick={playback.stop}>停止示范</button>
          )}
          {playback.error && <p role="alert">{playback.error}</p>}
          {playback.notice && <p role="status">{playback.notice}</p>}
        </Dialog>
      )}
    </>
  );
}
