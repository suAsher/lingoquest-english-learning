import type { ListenStory } from "./types";

const loaders = import.meta.glob<{ default: ListenStory }>("./data/*.json");
const cache = new Map<string, Promise<ListenStory>>();

/** Each storyline is its own chunk. */
export function loadStory(storyId: string): Promise<ListenStory> {
  const loader = loaders[`./data/${storyId}.json`];
  if (!loader) return Promise.reject(new Error("unknown story"));
  if (!cache.has(storyId))
    cache.set(
      storyId,
      loader().then((module) => module.default),
    );
  return cache.get(storyId)!;
}
