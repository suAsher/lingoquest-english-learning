import { BookOpen, Flag, Sparkles } from "lucide-react";
import {
  defenseHeroes,
  defenseRelics,
  defenseStages,
  defenseDifficulties,
} from "../defense/catalog";
import type { DefenseState } from "../defense/types";
import type { AdventureState } from "../adventure/types";
export default function DefenseJournal({
  state,
  adventure,
}: {
  state: DefenseState;
  adventure?: AdventureState;
}) {
  const reports = adventure?.reports ?? [];
  return (
    <div className="defense-journals">
      <details>
        <summary>
          <BookOpen size={16} />
          远征战报 · {reports.length}次记录
        </summary>
        <section aria-label="远征战报记录">
          {reports.length ? (
            <ol>
              {[...reports].reverse().map((report) => (
                <li key={report.runId}>
                  <Flag size={16} />
                  <div>
                    <strong>
                      {
                        defenseStages.find((stage) => stage.id === report.stage)
                          ?.title
                      }{" "}
                      · {report.outcome === "victory" ? "胜利" : "调整后再来"}
                    </strong>
                    <p>
                      {report.day} ·{" "}
                      {
                        defenseDifficulties.find(
                          (mode) => mode.id === report.difficulty,
                        )?.title
                      }{" "}
                      · {defenseHeroes[report.captain].name}
                    </p>
                    <small>
                      守过 {report.waves}/5 波 · 城门 {report.hp} /{" "}
                      {report.maxHp} · {report.relics.length}件遗物
                    </small>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p>还没有战报。完成一次远征后，这里会保存真实记录。</p>
          )}
        </section>
      </details>
      <details>
        <summary>
          <Sparkles size={16} />
          遗物发现图鉴 · {state.discoveries?.length ?? 0}/{defenseRelics.length}
        </summary>
        <section aria-label="遗物发现记录" className="defense-discovery-grid">
          {defenseRelics.map((relic) => {
            const seen = state.discoveries?.includes(relic.id);
            return (
              <article key={relic.id} className={seen ? "is-found" : ""}>
                <span>{seen ? "✦" : "◇"}</span>
                <strong>{seen ? relic.name : "尚未发现"}</strong>
                {seen && (
                  <>
                    <small>{relic.english}</small>
                    <p>{relic.description}</p>
                  </>
                )}
              </article>
            );
          })}
        </section>
      </details>
    </div>
  );
}
