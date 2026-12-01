import { useMemo, useState } from "react";
import { shuffled } from "./engine";
import { sentenceTokens } from "./placement-model";

/** Tap the words into order. Comparison ignores case and punctuation. */
export default function SentenceBuilder({
  sentence,
  seed,
  disabled = false,
  onSubmit,
}: {
  sentence: string;
  seed: number;
  disabled?: boolean;
  onSubmit: (correct: boolean) => void;
}) {
  const answer = useMemo(() => sentenceTokens(sentence), [sentence]);
  const tokens = useMemo(() => {
    const list = answer.map((text, id) => ({ text, id }));
    let mixed = shuffled(list, seed);
    // A shuffle that lands on the answer would give it away.
    if (mixed.every((token, index) => token.id === index))
      mixed = [...mixed.slice(1), mixed[0]];
    return mixed;
  }, [answer, seed]);
  const [built, setBuilt] = useState<number[]>([]);
  const text = (id: number) => tokens.find((token) => token.id === id)!.text;

  const submit = (skip: boolean) =>
    onSubmit(
      !skip &&
        built.map(text).join(" ").toLowerCase() ===
          answer.join(" ").toLowerCase(),
    );

  return (
    <>
      <div className="vocab-built" lang="en" aria-label="你排的句子">
        {built.length === 0 && (
          <span className="vocab-placeholder">按听到的顺序点下面的词</span>
        )}
        {built.map((id) => (
          <button
            key={id}
            type="button"
            className="vocab-token"
            disabled={disabled}
            onClick={() =>
              setBuilt((list) => list.filter((item) => item !== id))
            }
          >
            {text(id)}
          </button>
        ))}
      </div>
      <div className="vocab-bank" lang="en" role="group" aria-label="可用的词">
        {tokens
          .filter((token) => !built.includes(token.id))
          .map((token) => (
            <button
              key={token.id}
              type="button"
              className="vocab-token"
              disabled={disabled}
              onClick={() => setBuilt((list) => [...list, token.id])}
            >
              {token.text}
            </button>
          ))}
      </div>
      {!disabled && (
        <div className="vocab-actions">
          <button
            type="button"
            className="primary-button"
            disabled={built.length !== tokens.length}
            onClick={() => submit(false)}
          >
            确定
          </button>
          <button type="button" onClick={() => submit(true)}>
            排不出来
          </button>
        </div>
      )}
    </>
  );
}
