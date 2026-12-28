import type { Progress } from "../learning/types";
import { loadLookup } from "../vocab/lookup";
import { parseEpisodeId } from "./catalog";
import { applyPhraseMerges, phraseMerges, type PhraseMerge } from "./senses";
import { episodeReviews } from "./state";
import { loadStory } from "./stories";

/**
 * Words saved from an episode before their meaning in that line was described get it now, in
 * the book and in the waiting sentence. Resolves to the change to make, or null.
 */
export async function settleMeanings(
  progress: Progress,
): Promise<((latest: Progress) => Progress) | null> {
  const found: { id: string; merges: PhraseMerge[] }[] = [];
  for (const [id, entry] of Object.entries(progress.listen?.episodes ?? {})) {
    const reviews = episodeReviews(id, entry).filter(
      ({ kind }) => kind === "word",
    );
    if (!reviews.length) continue;
    const { storyId, n } = parseEpisodeId(id);
    const [story, find] = await Promise.all([loadStory(storyId), loadLookup()]);
    const episode = story.episodes.find((item) => item.n === n)!;
    const merges = phraseMerges(id, episode, reviews, find, progress.vocab);
    if (merges.length) found.push({ id, merges });
  }
  return found.length
    ? (latest) =>
        found.reduce(
          (record, { id, merges }) => applyPhraseMerges(record, id, merges),
          latest,
        )
    : null;
}
