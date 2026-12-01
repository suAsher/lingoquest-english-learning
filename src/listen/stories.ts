import type { ListenExtras, ListenStory } from "./types";

const loaders = import.meta.glob<{ default: ListenStory }>("./data/*.json");
const extraLoaders = import.meta.glob<{ default: ListenExtras }>(
  "./extras/*.json",
);
const cache = new Map<string, Promise<ListenStory>>();

/** Each storyline (dialogues plus its drills and checks) loads on demand. */
export function loadStory(storyId: string): Promise<ListenStory> {
  const loader = loaders[`./data/${storyId}.json`];
  if (!loader) return Promise.reject(new Error("unknown story"));
  if (!cache.has(storyId)) {
    const extra = extraLoaders[`./extras/${storyId}.json`];
    cache.set(
      storyId,
      Promise.all([loader(), extra ? extra() : null]).then(
        ([story, extras]) => ({
          ...story.default,
          ...(extras ? { extras: extras.default } : {}),
        }),
      ),
    );
  }
  return cache.get(storyId)!;
}
