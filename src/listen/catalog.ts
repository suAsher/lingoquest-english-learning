/** Pure catalog helpers: also bundled into the API's progress validator, so no Vite-only APIs here. */
// The attribute lets plain Node (Playwright specs import app modules) load this file too.
import catalog from "./catalog.json" with { type: "json" };
import type { ListenCatalogStory } from "./types";

export const listenCatalog = catalog as ListenCatalogStory[];

export const episodeId = (storyId: string, n: number) => `${storyId}-${n}`;
export const lineAudioUrl = (storyId: string, n: number, line: number) =>
  `/media/listen/${storyId}/${n}-${line}.m4a`;

const ids = new Set(
  listenCatalog.flatMap((story) =>
    story.episodes.map((episode) => episodeId(story.id, episode.n)),
  ),
);
export const isEpisodeId = (value: unknown): value is string =>
  typeof value === "string" && ids.has(value);

export const checkId = (storyId: string, after: number) =>
  `${storyId}-c${after}`;
const checkIds = new Set(
  listenCatalog.flatMap((story) =>
    (story.checks ?? []).map((check) => checkId(story.id, check.after)),
  ),
);
export const isCheckId = (value: unknown): value is string =>
  typeof value === "string" && checkIds.has(value);
export const audioUrl = (storyId: string, name: string) =>
  `/media/listen/${storyId}/${name}.m4a`;

export function parseEpisodeId(id: string): { storyId: string; n: number } {
  const cut = id.lastIndexOf("-");
  return { storyId: id.slice(0, cut), n: Number(id.slice(cut + 1)) };
}
