import type { ShortClip } from "../experience/types";

/** A round is a finite snapshot. Changing watched progress must not reorder it. */
export function buildFeedRound(
  clips: readonly ShortClip[],
  watched: readonly string[],
  round: number,
): ShortClip[] {
  const seen = new Set(watched);
  const rotate = (items: ShortClip[]) => {
    if (!items.length || round <= 0) return items;
    const offset = round % items.length;
    return [...items.slice(offset), ...items.slice(0, offset)];
  };
  return [
    ...rotate(clips.filter((clip) => !seen.has(clip.id))),
    ...rotate(clips.filter((clip) => seen.has(clip.id))),
  ];
}
