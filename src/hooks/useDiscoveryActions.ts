import type { Progress } from "../learning/types";
import { allClips as clips } from "../learning/content-registry";
import {
  collectPhrase,
  markClipWatched,
  setLastClip,
} from "../learning/experience";
import { exposePracticePhrase } from "../practice/bridge";

/** Feed operations share the same persistence and exposure semantics in both entry points. */
export function useDiscoveryActions({
  update,
  notify,
}: {
  update: (change: (latest: Progress) => Progress) => Promise<boolean>;
  notify: (message: string) => void;
}) {
  return {
    onWatched: (id: string) => {
      void update((latest) => {
        const watched = markClipWatched(latest, id);
        const phraseId = clips.find((clip) => clip.id === id)?.phraseId;
        return phraseId ? exposePracticePhrase(watched, phraseId) : watched;
      }).catch(() => notify("观看记录暂时未能保存，可以继续学习。"));
    },
    onClipChange: (id: string) => {
      void update((latest) => setLastClip(latest, id)).catch(() =>
        notify("短片位置暂时没有保存，可以继续观看。"),
      );
    },
    onCollect: async (id: string, clipId: string) => {
      try {
        const saved = await update((latest) =>
          exposePracticePhrase(
            setLastClip(collectPhrase(latest, id), clipId),
            id,
          ),
        );
        if (saved) notify("这句表达已放进记忆背包，之后会在合适的时候温习。");
        return saved;
      } catch (error) {
        notify((error as Error).message);
        return false;
      }
    },
  };
}
