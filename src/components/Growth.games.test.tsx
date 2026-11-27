import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Growth from "./Growth";
import { createInitialProgress } from "../learning/engine";
import { startGame, submitGameAnswer } from "../games/engine";
import { getGameBoard } from "../games/rounds";
afterEach(cleanup);
it("recognizes a verified game as the first learning practice", () => {
  let progress = startGame(createInitialProgress(), "match");
  const session = progress.games.sessions.match!;
  for (const q of getGameBoard("match", session).questions)
    progress = submitGameAnswer(
      progress,
      "match",
      session.seed,
      q.id,
      q.id,
    ).progress;
  render(<Growth progress={progress} update={vi.fn()} notify={vi.fn()} />);
  expect(
    screen.getByText("第一颗种子").closest(".badge-card")?.className,
  ).toContain("earned");
});
