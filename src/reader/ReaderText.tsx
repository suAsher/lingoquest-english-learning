import type { MouseEvent, ReactNode } from "react";
import { Languages, Volume2 } from "lucide-react";
import { glossSpans } from "./content";
import { tokenize } from "./text";
import type { ReaderGlossEntry, ReaderPassage, WordMark } from "./types";

export const markLabel: Partial<Record<WordMark, string>> = {
  matched: "读音匹配",
  review: "可能读错",
  omitted: "可能漏读",
  "text-missing": "识别文字里没有",
  "text-changed": "识别成了别的词",
};

export interface WordPick {
  sentence: number;
  token: number;
  word: string;
  gloss: ReaderGlossEntry | null;
  mark: WordMark | null;
}

interface Props {
  passage: ReaderPassage;
  showChunks: boolean;
  revealed: ReadonlySet<number>;
  marks?: Readonly<Record<string, WordMark>>;
  highlight?: ReadonlySet<number>;
  /** Show only these sentences (the part being read aloud). */
  only?: ReadonlySet<number>;
  onWord: (pick: WordPick) => void;
  onTranslate?: (sentence: number) => void;
  onPlay?: (sentence: number) => void;
}

export const markKey = (sentence: number, token: number) =>
  `${sentence}:${token}`;

/** Renders the passage with sense groups, glossary underlines and read-aloud marks. */
export default function ReaderText({
  passage,
  showChunks,
  revealed,
  marks = {},
  highlight,
  only,
  onWord,
  onTranslate,
  onPlay,
}: Props) {
  const spans = passage.sentences.map((sentence) =>
    glossSpans(sentence.en, passage.glossary),
  );
  const glossAt = (sentence: number, token: number) =>
    spans[sentence].find((span) => token >= span.start && token < span.end)
      ?.entry ?? null;

  // One delegated handler: words are not individual buttons (the word list covers keyboards).
  const click = (event: MouseEvent<HTMLElement>) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-token]",
    );
    if (!target) return;
    const sentence = Number(target.dataset.sentence),
      token = Number(target.dataset.token);
    onWord({
      sentence,
      token,
      word: target.textContent ?? "",
      gloss: glossAt(sentence, token),
      mark: marks[markKey(sentence, token)] ?? null,
    });
  };

  return (
    <article
      className={`reader-text${showChunks ? " show-chunks" : ""}`}
      lang="en"
      onClick={click}
    >
      {passage.sentences.map((sentence, si) => {
        if (only && !only.has(si)) return null;
        let tokenIndex = 0;
        return (
          <div
            key={si}
            className={`reader-sentence${highlight?.has(si) ? " is-active" : ""}`}
          >
            <p>
              {sentence.chunks.map((chunk, ci) => {
                const parts: ReactNode[] = [];
                let cursor = 0;
                for (const token of tokenize(chunk)) {
                  if (token.start > cursor)
                    parts.push(chunk.slice(cursor, token.start));
                  const ti = tokenIndex++;
                  const mark = marks[markKey(si, ti)];
                  const gloss = glossAt(si, ti);
                  parts.push(
                    <span
                      key={ti}
                      data-sentence={si}
                      data-token={ti}
                      className={`reader-word${gloss ? " has-gloss" : ""}${mark ? ` mark-${mark}` : ""}`}
                      title={mark ? markLabel[mark] : undefined}
                    >
                      {token.text}
                    </span>,
                  );
                  cursor = token.end;
                }
                if (cursor < chunk.length) parts.push(chunk.slice(cursor));
                return (
                  <span key={ci} className="reader-chunk">
                    {parts}
                    {ci < sentence.chunks.length - 1 &&
                      (showChunks ? (
                        <span className="reader-bar" aria-hidden="true">
                          {" "}
                          |{" "}
                        </span>
                      ) : (
                        " "
                      ))}
                  </span>
                );
              })}
              {onPlay && (
                <button
                  type="button"
                  className="reader-inline-button"
                  aria-label={`播放第 ${si + 1} 句`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onPlay(si);
                  }}
                >
                  <Volume2 size={15} aria-hidden="true" />
                </button>
              )}
              {onTranslate && (
                <button
                  type="button"
                  className="reader-inline-button"
                  aria-label={`显示第 ${si + 1} 句中文`}
                  aria-pressed={revealed.has(si)}
                  onClick={(event) => {
                    event.stopPropagation();
                    onTranslate(si);
                  }}
                >
                  <Languages size={15} aria-hidden="true" />
                </button>
              )}
            </p>
            {revealed.has(si) && (
              <p className="reader-zh" lang="zh-CN">
                {sentence.zh}
              </p>
            )}
          </div>
        );
      })}
    </article>
  );
}
