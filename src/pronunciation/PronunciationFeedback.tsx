import type { PronunciationResult, PronunciationWord } from "./types";
import { resultSummary, wordIssue } from "./result";

export default function PronunciationFeedback({
  result,
  disabled,
  onListen,
  onRetry,
}: {
  result: PronunciationResult;
  disabled: boolean;
  onListen: (word: string, slow: boolean) => void;
  onRetry: (word: string) => void;
}) {
  if (result.provider === "local")
    return (
      <LocalFeedback
        result={result}
        disabled={disabled}
        onListen={onListen}
        onRetry={onRetry}
      />
    );
  const summary = resultSummary(result);
  return (
    <section className="pronunciation-feedback" aria-label="发音校验结果">
      <h4>{summary}</h4>
      {summary === "暂无法判断" ? (
        <p>这次声音或评测信息不足，请在安静的地方再读一次。</p>
      ) : (
        <>
          <dl className="pronunciation-scores">
            <div>
              <dt>发音准确度</dt>
              <dd>{result.scores.accuracy} / 100</dd>
            </div>
            {result.kind === "sentence" &&
              result.scores.completeness !== null && (
                <div>
                  <dt>完整度</dt>
                  <dd>{result.scores.completeness} / 100</dd>
                </div>
              )}
            {result.kind === "sentence" && result.scores.fluency !== null && (
              <div>
                <dt>连贯性</dt>
                <dd>{result.scores.fluency} / 100</dd>
              </div>
            )}
          </dl>
          {result.recognizedText && (
            <p>
              识别到的内容：<span lang="en">{result.recognizedText}</span>
            </p>
          )}
          <p>
            先练标出的词，再放回原句。低分表示建议重练，不是对口语能力的定论。
          </p>
          <ul className="pronunciation-words">
            {result.words.map((word, index) => (
              <li key={`${index}:${word.word}`}>
                <div>
                  <strong lang="en">{word.word}</strong>
                  <span>
                    {word.errorType === "None" &&
                    word.accuracy !== null &&
                    word.accuracy < 80
                      ? "建议再练这个词"
                      : wordIssue[word.errorType]}
                  </span>
                  {word.accuracy !== null && (
                    <small>词准确度 {word.accuracy}</small>
                  )}
                </div>
                {word.errorType !== "Insertion" && word.phonemes.length > 0 && (
                  <p className="pronunciation-phonemes">
                    音素参考：
                    {word.phonemes.map((phoneme, n) => (
                      <span
                        key={n}
                        className={
                          phoneme.accuracy !== null && phoneme.accuracy < 80
                            ? "needs-practice"
                            : ""
                        }
                      >
                        {phoneme.phoneme} {phoneme.accuracy ?? "未返回分数"}
                      </span>
                    ))}
                  </p>
                )}
                {word.errorType === "Insertion" ? (
                  <p>原句中没有这个词，重读时略过。</p>
                ) : (
                  <div className="pronunciation-actions">
                    <button
                      disabled={disabled}
                      onClick={() => onListen(word.word, true)}
                      aria-label={`慢速听 ${word.word}`}
                    >
                      听这个词
                    </button>
                    <button
                      disabled={disabled}
                      onClick={() => onRetry(word.word)}
                      aria-label={`重练 ${word.word}`}
                    >
                      重练这个词
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="pronunciation-note">
        来源：Azure Speech ·
        美式英语。分数仅供本次练习参考，不等于考试成绩；姓名、公司名和缩写可能判断不准。结果只保留在当前练习。
      </p>
    </section>
  );
}

function localWordLabel(word: PronunciationWord): string {
  if (word.errorType === "Insertion") return "可能多读";
  if (word.errorType === "Omission") return "可能漏读，补上这个词";
  if (
    word.errorType === "Unknown" ||
    !word.comparison ||
    word.comparison.status === "uncertain"
  )
    return "这个词暂无法判断";
  return word.errorType === "Mispronunciation" ||
    word.comparison.status === "review"
    ? "读音可能有差异"
    : "读音匹配";
}

function LocalFeedback({
  result,
  disabled,
  onListen,
  onRetry,
}: {
  result: PronunciationResult;
  disabled: boolean;
  onListen: (word: string, slow: boolean) => void;
  onRetry: (word: string) => void;
}) {
  const summary = resultSummary(result);
  return (
    <section
      className="pronunciation-feedback pronunciation-local-feedback"
      aria-label="发音校验结果"
    >
      <h4>{summary}</h4>
      {summary === "本次暂无法判断" ? (
        <p>
          模型暂时无法可靠判断。先对照示范，也可以重新读一次；姓名、缩写和口音可能影响结果。
        </p>
      ) : summary === "本次读音匹配" ? (
        <p>本次声音与参考读音匹配，可以再连贯读一遍。</p>
      ) : (
        <p>先听标出的词，再单独跟读，最后回到原句。</p>
      )}
      {result.recognizedText && (
        <p>
          辅助转写（可能听错）：<span lang="en">{result.recognizedText}</span>
        </p>
      )}
      {result.status === "assessed" && result.words.length > 0 && (
        <ul className="pronunciation-words">
          {result.words.map((word, index) => (
            <li key={`${index}:${word.word}`}>
              <div>
                <strong lang="en">{word.word}</strong>
                <span>{localWordLabel(word)}</span>
              </div>
              {word.errorType === "Insertion" ? (
                <p>原句中没有这个词，重读时略过。</p>
              ) : (
                <>
                  {word.comparison && (
                    <dl className="pronunciation-sound-comparison">
                      <div>
                        <dt>参考读音</dt>
                        <dd>
                          {word.comparison.expected.length
                            ? word.comparison.expected.join(" · ")
                            : "暂无可靠参考"}
                        </dd>
                      </div>
                      <div>
                        <dt>模型听到的声音</dt>
                        <dd>
                          {word.comparison.heard.length
                            ? word.comparison.heard.join(" · ")
                            : "这次没有听清"}
                        </dd>
                      </div>
                    </dl>
                  )}
                  <div className="pronunciation-actions">
                    <button
                      disabled={disabled}
                      onClick={() => onListen(word.word, true)}
                      aria-label={`慢速听 ${word.word}`}
                    >
                      听这个词
                    </button>
                    <button
                      disabled={disabled}
                      onClick={() => onRetry(word.word)}
                      aria-label={`重练 ${word.word}`}
                    >
                      重练这个词
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="pronunciation-note">
        来源：本站声音识别与参考读音比对。模型可能听错，差异提示用于重练，不是专业发音评级或考试成绩。姓名、公司名和缩写需另行确认。录音用于本次校验，不保存为历史录音。
      </p>
    </section>
  );
}
