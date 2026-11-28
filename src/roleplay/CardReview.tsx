import { useState } from "react";
import { localDate } from "../learning/engine";
import { compareScript } from "../scripts/compare";
import { dueCards, reviewCard } from "./model";
import type { RoleplayApi } from "./api";
import type { CardDeck, CardRecall } from "./types";

/** Recall practice: the learner rates themself; text alignment is only a reference. */
export default function CardReview({
  api,
  deck,
  onDeck,
  onDone,
}: {
  api: RoleplayApi;
  deck: CardDeck;
  onDeck: (deck: CardDeck) => void;
  onDone: () => void;
}) {
  const today = localDate();
  const due = dueCards(deck.cards, today);
  const card = due[0];
  const [answer, setAnswer] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!card)
    return (
      <div className="roleplay-cards">
        <h1>表达卡</h1>
        <p className="script-note">
          今天没有到期的表达卡。共 {deck.cards.length} 张，到期后会出现在这里。
        </p>
        <button type="button" className="secondary-button" onClick={onDone}>
          返回
        </button>
      </div>
    );

  const comparison =
    revealed && answer.trim() ? compareScript(card.en, answer) : null;
  const rate = async (recall: CardRecall) => {
    setSaving(true);
    setError("");
    try {
      const next = await api.saveCards({
        cards: deck.cards.map((item) =>
          item.id === card.id ? reviewCard(item, recall, today) : item,
        ),
        revision: deck.revision,
      });
      onDeck(next);
      setAnswer("");
      setRevealed(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "保存失败，请重试。");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="roleplay-cards">
      <span className="eyebrow">表达卡 · 今天还有 {due.length} 张</span>
      <h1>{card.zh}</h1>
      <label htmlFor="roleplay-card-answer">
        用英文怎么说？先自己想，再核对。
      </label>
      <textarea
        id="roleplay-card-answer"
        lang="en"
        rows={2}
        maxLength={300}
        value={answer}
        disabled={revealed}
        onChange={(event) => setAnswer(event.target.value)}
      />
      {!revealed ? (
        <div className="script-actions">
          <button
            type="button"
            className="primary-button"
            onClick={() => setRevealed(true)}
          >
            查看参考说法
          </button>
        </div>
      ) : (
        <section className="roleplay-card-answer" aria-label="参考说法">
          <p lang="en">
            <strong>{card.en}</strong>
          </p>
          {card.example && (
            <p lang="en" className="script-note">
              {card.example}
            </p>
          )}
          {comparison && (
            <p className="script-note">
              与参考说法相比：相同 {comparison.matchedWords} 词，缺少{" "}
              {comparison.missingWords} 词，不同 {comparison.changedWords} 词。
              意思对、说法不同也可以算想起来，请自己判断。
            </p>
          )}
          <div className="script-actions" role="group" aria-label="自评">
            <button
              type="button"
              disabled={saving}
              onClick={() => void rate("recalled")}
            >
              想起来了
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void rate("partial")}
            >
              部分想起
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void rate("forgot")}
            >
              没想起来
            </button>
          </div>
        </section>
      )}
      {error && (
        <div className="script-error" role="alert">
          <p>{error}</p>
        </div>
      )}
      <button type="button" className="text-button" onClick={onDone}>
        先到这里
      </button>
    </div>
  );
}
