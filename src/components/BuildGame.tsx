import { useState } from "react";
import { CornerUpLeft, Lightbulb, RotateCcw } from "lucide-react";
import type { GameViewProps } from "./GamePlayer";

export default function BuildGame({
  board,
  session,
  busy,
  onAnswer,
  onHint,
}: GameViewProps) {
  const question = board.questions.find(
    (item) => !session.results[item.id]?.answer,
  );
  const [selection, setSelection] = useState<{ key: string; ids: string[] }>({
    key: "",
    ids: [],
  });
  if (!question) return null;
  const selectionKey = `${board.seed}:${question.id}`;
  // A confirmed answer can replace the question in the same render. Scope the
  // unfinished arrangement to its question before looking up any token IDs.
  const selected = selection.key === selectionKey ? selection.ids : [];
  const setSelected = (ids: string[]) =>
    setSelection({ key: selectionKey, ids });
  const sentence = selected
    .map((id) => question.tokens.find((token) => token.id === id)!.text)
    .join(" ");
  const solved = board.questions.filter((item) =>
    Boolean(session.results[item.id]?.answer),
  ).length;
  return (
    <section className="build-game" aria-label="句子拼桥关卡">
      <div
        className="arcade-bridge"
        aria-label={`已搭好${solved}段桥，共${board.questions.length}段`}
      >
        <span className="bridge-bank" aria-hidden="true">
          🏡
        </span>
        {board.questions.map((item) => (
          <span
            key={item.id}
            className={`bridge-span ${session.results[item.id]?.answer ? "built" : ""}`}
            aria-hidden="true"
          >
            {session.results[item.id]?.answer ? "✓" : "·"}
          </span>
        ))}
        <span className="bridge-bank" aria-hidden="true">
          🌳
        </span>
      </div>
      <h2>把一句话，搭成走得通的桥。</h2>
      <p className="arcade-instruction">
        按中文意思排列词块。这关核对目标句顺序，其他表达未作判断。
      </p>
      <p className="bridge-translation">{question.translation}</p>
      <output
        className={`bridge-sentence ${selected.length ? "has-words" : ""}`}
        aria-label="已经搭出的句子"
        lang="en"
      >
        {sentence || "点下面的词块，开始搭桥。"}
      </output>
      <div className="arcade-token-bank" role="group" aria-label="搭桥词块">
        {question.tokens.map((token) => (
          <button
            key={token.id}
            aria-label={`词块：${token.text}`}
            disabled={busy || selected.includes(token.id)}
            onClick={() => setSelected([...selected, token.id])}
          >
            {token.text}
          </button>
        ))}
      </div>
      <div className="arcade-helper-row">
        <button
          className="text-button"
          disabled={busy || !selected.length}
          onClick={() => setSelected(selected.slice(0, -1))}
        >
          <CornerUpLeft size={16} />
          撤回最后一块
        </button>
        <button
          className="text-button"
          disabled={busy || !selected.length}
          onClick={() => setSelected([])}
        >
          <RotateCcw size={16} />
          重新排词
        </button>
        <button
          className="text-button"
          disabled={busy}
          onClick={() => void onHint(question.id)}
        >
          <Lightbulb size={16} />
          看目标句提示
        </button>
      </div>
      {session.results[question.id]?.hinted && (
        <div className="arcade-hint" role="note">
          <span>目标句提示</span>
          <p lang="en">{question.sentence}</p>
        </div>
      )}
      <button
        className="primary-button arcade-submit"
        disabled={busy || selected.length !== question.tokens.length}
        onClick={() => void onAnswer(question.id, sentence)}
      >
        检查这座桥
      </button>
    </section>
  );
}
