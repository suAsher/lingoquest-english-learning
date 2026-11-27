import { Fragment } from "react";
import { extractPracticeWords, type PracticeWord } from "./word-practice-model";
import { getWordGuide, wordDictionaryUrl } from "./word-pronunciation";

export type WordListening = "word" | "slow" | "loop" | "context";

export function ScriptWordText({
  text,
  selectedStart,
  disabled,
  onSelect,
}: {
  text: string;
  selectedStart?: number;
  disabled: boolean;
  onSelect: (word: PracticeWord) => void;
}) {
  const words = extractPracticeWords(text);
  return (
    <>
      {words.map((word, index) => (
        <Fragment key={word.start}>
          {text.slice(index ? words[index - 1].end : 0, word.start)}
          <button
            type="button"
            className="script-word-button"
            aria-label={`练习单词：${word.text}`}
            aria-pressed={selectedStart === word.start}
            disabled={disabled}
            onClick={() => onSelect(word)}
          >
            {word.text}
          </button>
        </Fragment>
      ))}
      {text.slice(words.at(-1)?.end ?? 0)}
    </>
  );
}

export default function ScriptWordPractice({
  word,
  disabled,
  onListen,
  onClose,
  onStop,
}: {
  word: PracticeWord;
  disabled: boolean;
  onListen: (kind: WordListening) => void;
  onClose: () => void;
  onStop: () => void;
}) {
  const guide = getWordGuide(word.text);
  return (
    <section className="script-word-practice" aria-label="单词跟读">
      <div className="script-word-heading">
        <h3 lang="en">{word.text}</h3>
        <button type="button" disabled={disabled} onClick={onClose}>
          返回整句练习
        </button>
      </div>
      {guide ? (
        <>
          <p>{guide.meaning}</p>
          <p>
            美式音标参考：<span lang="en">{guide.ipa}</span>
          </p>
          <p className="script-note">
            示范口音随所选声音，音标以美式读音为参考。
          </p>
          <p>重音提示（大写部分重读）：{guide.stress}</p>
          <p>{guide.tip}</p>
          {guide.formNote && <p>{guide.formNote}</p>}
        </>
      ) : (
        <p>
          这个词暂无人工校对的发音提示，可以先听示范，再查词典读音。姓名、公司名和缩写请确认实际读法。
        </p>
      )}
      <a
        href={guide?.sourceUrl ?? wordDictionaryUrl(word.text)}
        target="_blank"
        rel="noopener noreferrer"
      >
        查词典读音
      </a>
      <p className="script-note">
        听示范 → 停下来自己读 → 录音回听或转写核对 → 放回原句练习。
      </p>
      <div className="script-actions">
        <button
          type="button"
          className="primary-button"
          disabled={disabled}
          onClick={() => onListen("word")}
        >
          听这个词
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onListen("slow")}
        >
          慢速听词
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onListen("loop")}
        >
          循环这个词
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onListen("context")}
        >
          放回原句听
        </button>
        <button type="button" onClick={onStop}>
          停止示范
        </button>
      </div>
      <p className="script-note">
        下方跟读和核对只针对这个词。单词核对结果仅在本次练习显示，不计入整句或全文记录。
      </p>
    </section>
  );
}
