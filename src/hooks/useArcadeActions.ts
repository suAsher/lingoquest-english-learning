import { useState } from "react";
import { revealGameHint, startGame, submitGameAnswer } from "../games/engine";
import type { GameFeedback, GameMode, StartGameOptions } from "../games/types";
import { reviewWord } from "../learning/engine";
import type { Progress } from "../learning/types";

interface ArcadeActionsProps {
  progress: Progress;
  update: (change: (latest: Progress) => Progress) => Promise<boolean>;
  notify: (message: string) => void;
}

/** Every game transition uses the current learner's transactional progress. */
export function useArcadeActions({ update, notify }: ArcadeActionsProps) {
  const [mode, setMode] = useState<GameMode | null>(null);
  const stopAudio = () => window.speechSynthesis?.cancel();
  const report = (error: unknown) =>
    notify(
      error instanceof Error ? error.message : "这一步暂时没能保存，请重试。",
    );
  const start = async (next: GameMode, options?: StartGameOptions) => {
    stopAudio();
    try {
      const saved = await update((latest) => startGame(latest, next, options));
      if (saved) setMode(next);
      return saved;
    } catch (error) {
      report(error);
      return false;
    }
  };
  const answer = async (
    game: GameMode,
    seed: number,
    questionId: string,
    value: string,
  ): Promise<GameFeedback | null> => {
    try {
      const receipt: { value: GameFeedback | null } = { value: null };
      const saved = await update((latest) => {
        const result = submitGameAnswer(latest, game, seed, questionId, value);
        receipt.value = {
          correct: result.correct,
          complete: result.complete,
          awardedXP: result.awardedXP,
          message: result.message,
        };
        return result.progress;
      });
      return saved ? receipt.value : null;
    } catch (error) {
      report(error);
      return null;
    }
  };
  const hint = async (game: GameMode, seed: number, questionId: string) => {
    try {
      return await update((latest) =>
        revealGameHint(latest, game, seed, questionId),
      );
    } catch (error) {
      report(error);
      return false;
    }
  };
  const restart = async (game: GameMode) => {
    stopAudio();
    try {
      return await update((latest) =>
        startGame(latest, game, {
          unitId: latest.games.sessions[game]?.unitId,
          restart: true,
        }),
      );
    } catch (error) {
      report(error);
      return false;
    }
  };
  const review = async (wordId: string, remembered: boolean) => {
    try {
      return await update((latest) => reviewWord(latest, wordId, remembered));
    } catch (error) {
      report(error);
      return false;
    }
  };
  return {
    mode,
    start,
    answer,
    hint,
    restart,
    review,
    close: () => {
      stopAudio();
      setMode(null);
    },
  };
}
