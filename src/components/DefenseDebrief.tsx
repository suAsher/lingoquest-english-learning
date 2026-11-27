import { defenseHeroes } from "../defense/catalog";
import type { DefenseRun, HeroKind } from "../defense/types";
export default function DefenseDebrief({ run }: { run: DefenseRun }) {
  const stats = run.stats;
  const total = Object.values(stats.damageByHero).reduce(
    (sum, value) => sum + value,
    0,
  );
  const worst = stats.leaksByLane.reduce(
    (index, value, i) => (value > stats.leaksByLane[index] ? i : index),
    0,
  );
  const leaks = stats.leaksByLane.reduce((sum, value) => sum + value, 0);
  const casts = Object.values(run.commands).reduce(
    (sum, value) => sum + value,
    0,
  );
  return (
    <section className="defense-debrief" aria-label="本局战斗复盘">
      <span className="defense-eyebrow">WHAT ACTUALLY HAPPENED</span>
      <h2>用这次战况，决定下一次阵容。</h2>
      <div className="defense-debrief-facts">
        <span>
          召唤 <strong>{stats.summons}</strong> 次
        </span>
        <span>
          合成 <strong>{stats.merges}</strong> 次
        </span>
        <span>
          指令 <strong>{casts}</strong> 次
        </span>
      </div>
      {leaks > 0 ? (
        <p>
          第{worst + 1}路漏过 {stats.leaksByLane[worst]}{" "}
          名敌人，是本局压力最大的路线。下次可把控制与主力一起移到这一路。
        </p>
      ) : (
        <p>本局没有敌人抵达城门。可以保留这套布阵，再尝试另一种遗物搭配。</p>
      )}
      <div className="defense-damage-breakdown">
        {total > 0 ? (
          (Object.keys(stats.damageByHero) as HeroKind[]).map((kind) => (
            <div key={kind}>
              <span>{defenseHeroes[kind].name}</span>
              <i>
                <em
                  style={{
                    width: `${(stats.damageByHero[kind] / total) * 100}%`,
                  }}
                />
              </i>
              <strong>{stats.damageByHero[kind]}</strong>
            </div>
          ))
        ) : (
          <p>尚无英雄伤害记录。先召唤并布置英雄，再开始下一次远征。</p>
        )}
      </div>
      {casts === 0 && run.phase === "defeat" && (
        <p>
          这次尚未施放指令。遇到敌群或生命告急时，可以先暂停，再考虑减速或修复。
        </p>
      )}
    </section>
  );
}
