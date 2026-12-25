import { useMemo, useState } from "react";
import { shuffled } from "./engine";
import { sentenceTokens } from "./placement-model";
import WordBoard from "./WordBoard";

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
      <WordBoard
        tokens={tokens}
        built={built}
        placeholder="按听到的顺序点下面的词"
        disabled={disabled}
        onChange={setBuilt}
      />
      {!disabled && (
        <div className="lq-actions">
          <button
            type="button"
            className="primary-button"
            disabled={built.length !== tokens.length}
            onClick={() => submit(false)}
          >
            确定
          </button>
          <button
            type="button"
            disabled={built.length === tokens.length}
            onClick={() => submit(true)}
          >
            排不出来
          </button>
        </div>
      )}
    </>
  );
}
