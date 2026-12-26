import { ArrowRight, BriefcaseBusiness, Check } from "lucide-react";
import type { Progress } from "../learning/types";
import { mapReport } from "../study/map";
import type { ContinueTo } from "./Starter";

/** Every place can be visited. A break takes nothing away. */
export default function MapPage({
  progress,
  placeId,
  go,
  open,
  onRoute,
  back,
}: {
  progress: Progress;
  placeId?: string;
  go: (placeId?: string) => void;
  open: (target: ContinueTo) => void;
  onRoute: () => void;
  back: () => void;
}) {
  const { places, abilities, badge } = mapReport(progress);
  const place = places.find((item) => item.id === placeId);
  if (place)
    return (
      <div className="lq-page growth-page">
        <button type="button" className="lq-back" onClick={() => go()}>
          ← 漫游地图
        </button>
        <header className="lq-heading">
          <h1>{place.title}</h1>
          <p>
            听过 {place.heard}/{place.total} 集，第一次就独立听懂 {place.alone}{" "}
            集
          </p>
        </header>
        {place.next && (
          <div className="lq-actions">
            <button
              type="button"
              className="lq-primary"
              onClick={() => open({ episode: place.next! })}
            >
              {place.heard ? "接着往下走" : "从第一集开始"}
            </button>
          </div>
        )}
        <ul className="lq-card growth-rows map-episodes">
          {place.episodes.map((item) => (
            <li key={item.id}>
              <button type="button" onClick={() => open({ episode: item.id })}>
                <span>
                  <strong>
                    {item.n}. {item.title}
                  </strong>
                  <small>{item.text}</small>
                </span>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  return (
    <div className="lq-page growth-page">
      <button type="button" className="lq-back" onClick={back}>
        ← 我的成长
      </button>
      <header className="lq-heading">
        <h1>漫游地图</h1>
        <p>每个地方是一套剧集，都可以直接去。隔一阵再来，走过的不会消失。</p>
      </header>
      <button type="button" className="lq-card map-badge" onClick={onRoute}>
        <i
          className={badge.earned ? "is-earned" : undefined}
          aria-hidden="true"
        >
          {badge.earned ? <Check size={22} /> : <BriefcaseBusiness size={20} />}
        </i>
        <span>
          <strong>
            {badge.earned ? "职场路线 · 参与纪念章" : "职场路线纪念章"}
          </strong>
          <small>{badge.text}</small>
        </span>
        <ArrowRight size={18} aria-hidden="true" />
      </button>
      {abilities.length > 0 && (
        <section className="lq-card" aria-label="独立做到的事">
          <small>独立做到的事</small>
          {abilities.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </section>
      )}
      <ol className="map-trail" aria-label="地点">
        {places.map((item) => (
          <li
            key={item.id}
            className={
              item.left === 0 ? "is-full" : item.heard ? "is-some" : undefined
            }
          >
            <button
              type="button"
              className="lq-card"
              onClick={() => go(item.id)}
            >
              <strong>{item.title}</strong>
              <span className="map-bar" aria-hidden="true">
                <i style={{ width: `${(item.heard * 100) / item.total}%` }} />
              </span>
              <small>
                听过 {item.heard}/{item.total} · 独立听懂 {item.alone} · 还没听{" "}
                {item.left}
              </small>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
