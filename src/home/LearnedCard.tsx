import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { parseEpisodeId } from "../listen/catalog";
import { loadStory } from "../listen/stories";
import type { GrowthItem } from "../study/growth";
import { itemLine, type Learned } from "../study/learned";

type Line = ReturnType<typeof itemLine>;

/** What can now be said, understood or read, each with its own sentence. */
export default function LearnedCard({
  learned,
  when,
  openItem,
  openText,
}: {
  learned: Learned;
  when: string;
  openItem: (item: GrowthItem) => void;
  openText: (id: string) => void;
}) {
  const [lines, setLines] = useState<Record<string, Line>>({});
  const keys = learned.rows.map(({ key }) => key).join();
  useEffect(() => {
    let active = true;
    void Promise.all(
      learned.rows.map(async ({ key, item }): Promise<[string, Line]> => {
        if (!item?.review) return [key, null];
        const { storyId, n } = parseEpisodeId(item.review.id);
        const story = await loadStory(storyId);
        return [
          key,
          itemLine(item, story.episodes.find((episode) => episode.n === n)!),
        ];
      }),
    )
      .then((found) => {
        if (active) setLines(Object.fromEntries(found));
      })
      .catch(() => {
        // Offline the titles still say where it was.
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys]);
  if (!learned.rows.length) return null;
  const says = learned.rows.some(
    ({ kind }) => kind === "say" || kind === "scene",
  );
  return (
    <section className="lq-card week-part" aria-label="学会了什么">
      <h2>
        {when}，你又{says ? "多会了几句英语" : "多懂了一点英语"}
      </h2>
      <ul className="growth-rows">
        {learned.rows.map(({ kind, key, text, item }) => {
          const line = lines[key];
          const name =
            kind === "say"
              ? `会说：${line?.zh ?? `${item!.title}${item!.label}`}`
              : kind === "hear"
                ? `听懂了：${item!.title}${line?.zh ?? ""}`
                : kind === "scene"
                  ? `自己说清楚：${text}`
                  : text;
          return (
            <li key={key}>
              <button
                type="button"
                disabled={kind === "scene"}
                onClick={() => (item ? openItem(item) : openText(key))}
              >
                <span>
                  <strong>✓ {name}</strong>
                  {line?.en && <span lang="en">{line.en}</span>}
                </span>
                {kind !== "scene" && (
                  <ArrowRight size={18} aria-hidden="true" />
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="lq-note">
        {learned.more > 0 && `还有 ${learned.more} 项也做到了。`}
        都是不看提示、自己做到的。{learned.ahead}
      </p>
    </section>
  );
}
