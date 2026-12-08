import { useState } from "react";
import { CheckCircle2, Circle } from "lucide-react";
import { localDate } from "../learning/engine";
import { comparable, createCard, MAX_CARDS } from "./model";
import { findScenario } from "./scenarios";
import type { RoleplayApi } from "./api";
import type { RoleplaySession, SuggestionCategory } from "./types";

const categoryLabel: Record<SuggestionCategory, string> = {
  grammar: "语法",
  word_choice: "用词",
  naturalness: "更自然",
  politeness: "语气礼貌",
  missing_info: "缺少信息",
};

export default function RoleplayDebrief({
  api,
  session,
  onAgain,
  onBack,
}: {
  api: RoleplayApi;
  session: RoleplaySession;
  onAgain: () => void;
  onBack: () => void;
}) {
  const scenario = findScenario(session.scenarioId)!;
  const debrief = session.debrief;
  const [selected, setSelected] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  if (!debrief) return null;

  const save = async () => {
    setSaving(true);
    setMessage("");
    try {
      const deck = await api.cards();
      const known = new Set(deck.cards.map((card) => comparable(card.en)));
      const additions = selected
        .map((index) => debrief.expressions[index])
        .filter((item) => item && !known.has(comparable(item.en)))
        .map((item) =>
          createCard(
            item,
            { scenarioId: session.scenarioId, sessionId: session.id },
            localDate(),
            crypto.randomUUID(),
          ),
        );
      if (deck.cards.length + additions.length > MAX_CARDS)
        throw new Error(`表达卡最多 ${MAX_CARDS} 张，请先复习或删除旧卡。`);
      if (additions.length)
        await api.saveCards({
          cards: [...deck.cards, ...additions],
          revision: deck.revision,
        });
      setSelected([]);
      setMessage(
        additions.length
          ? `已加入 ${additions.length} 张表达卡，明天开始复习。`
          : "选中的表达已经在表达卡里了。",
      );
    } catch (reason) {
      setMessage(
        reason instanceof Error ? reason.message : "保存失败，请稍后重试。",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="roleplay-debrief">
      <header className="roleplay-brief">
        <span className="eyebrow">对练复盘 · {scenario.titleZh}</span>
        <h1>
          这次的建议 <span className="roleplay-ai-tag">AI 生成</span>
        </h1>
        <p className="roleplay-caution" role="note">
          以下是 AI
          的建议，可能不准确，请结合自己的判断。只保留了能在你原话里找到依据的内容；这里没有分数。
        </p>
      </header>

      {debrief.summaryZh && (
        <p className="roleplay-summary">{debrief.summaryZh}</p>
      )}

      <section aria-labelledby="roleplay-objectives-title">
        <h2 id="roleplay-objectives-title">沟通任务</h2>
        <ul className="roleplay-objectives is-result">
          {scenario.objectives.map((objective) => {
            const result = debrief.objectives.find(
              (item) => item.id === objective.id,
            );
            return (
              <li
                key={objective.id}
                className={result?.met ? "is-met" : undefined}
              >
                {result?.met ? (
                  <CheckCircle2 size={16} aria-hidden="true" />
                ) : (
                  <Circle size={16} aria-hidden="true" />
                )}
                <span>{objective.zh}</span>
                {result?.met && result.evidence ? (
                  <q lang="en">{result.evidence}</q>
                ) : (
                  <small>这次没有找到明确依据，下次可以试着说出来</small>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="roleplay-suggestions-title">
        <h2 id="roleplay-suggestions-title">可以说得更好</h2>
        {debrief.suggestions.length ? (
          <ol className="roleplay-suggestions">
            {debrief.suggestions.map((item, index) => (
              <li key={index}>
                <span className="roleplay-tag">
                  {categoryLabel[item.category]}
                </span>
                <p>
                  <del lang="en">{item.original}</del>
                </p>
                <p>
                  <ins lang="en">{item.better}</ins>
                </p>
                <small>{item.whyZh}</small>
              </li>
            ))}
          </ol>
        ) : (
          <p className="script-note">这次没有需要特别修改的句子。</p>
        )}
      </section>

      <section aria-labelledby="roleplay-expressions-title">
        <h2 id="roleplay-expressions-title">值得记住的表达</h2>
        {debrief.expressions.length ? (
          <>
            <ul className="roleplay-expressions">
              {debrief.expressions.map((item, index) => (
                <li key={item.en}>
                  <label>
                    <input
                      type="checkbox"
                      checked={selected.includes(index)}
                      onChange={(event) =>
                        setSelected((current) =>
                          event.target.checked
                            ? [...current, index]
                            : current.filter((value) => value !== index),
                        )
                      }
                    />
                    <span>
                      <strong lang="en">{item.en}</strong>
                      <span>{item.zh}</span>
                      {item.example && <small lang="en">{item.example}</small>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="script-actions">
              <button
                type="button"
                className="primary-button"
                disabled={!selected.length || saving}
                onClick={() => void save()}
              >
                {saving ? "正在保存…" : "加入表达卡"}
              </button>
              {message && (
                <span role="status" className="script-note">
                  {message}
                </span>
              )}
            </div>
          </>
        ) : (
          <p className="script-note">这次没有生成可用的表达。</p>
        )}
      </section>

      <div className="script-actions">
        <button type="button" className="secondary-button" onClick={onAgain}>
          再练一次这个场景
        </button>
        <button type="button" className="text-button" onClick={onBack}>
          返回场景列表
        </button>
      </div>
    </div>
  );
}
