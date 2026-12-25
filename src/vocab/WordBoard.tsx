interface Token {
  id: number;
  text: string;
}

/**
 * Words to tap into order. A used word keeps its slot and the finished sentence already has its
 * height, so no word or button moves under the finger.
 */
export default function WordBoard({
  tokens,
  built,
  placeholder,
  disabled = false,
  onChange,
}: {
  /** In the shuffled order shown below the sentence. */
  tokens: Token[];
  built: number[];
  placeholder: string;
  disabled?: boolean;
  onChange: (built: number[]) => void;
}) {
  const text = (id: number) => tokens.find((token) => token.id === id)!.text;
  const answer = [...tokens].sort((a, b) => a.id - b.id);
  return (
    <>
      <div className="vocab-built">
        <div className="vocab-row is-ghost" aria-hidden="true">
          {answer.map((token) => (
            <span key={token.id} className="vocab-token">
              {token.text}
            </span>
          ))}
        </div>
        <div className="vocab-row" lang="en" aria-label="你排的句子">
          {built.length === 0 && (
            <span className="vocab-placeholder" lang="zh">
              {placeholder}
            </span>
          )}
          {built.map((id) => (
            <button
              key={id}
              type="button"
              className="vocab-token"
              disabled={disabled}
              onClick={() => onChange(built.filter((item) => item !== id))}
            >
              {text(id)}
            </button>
          ))}
        </div>
      </div>
      <div className="vocab-bank" lang="en" role="group" aria-label="可用的词">
        {tokens.map((token) => {
          const used = built.includes(token.id);
          return (
            <button
              key={token.id}
              type="button"
              className={`vocab-token${used ? " is-used" : ""}`}
              disabled={disabled || used}
              aria-hidden={used || undefined}
              onClick={() => onChange([...built, token.id])}
            >
              {token.text}
            </button>
          );
        })}
      </div>
    </>
  );
}
