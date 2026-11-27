import { afterEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { useState } from "react";
import {
  createInitialProgress,
  localDate,
  reviewWord,
} from "../learning/engine";
import { learningUnits } from "../path";
import { collectPhrase } from "../learning/experience";
import { startGame, submitGameAnswer, revealGameHint } from "../games/engine";
import { getGameBoard } from "../games/rounds";
import type { GameMode } from "../games/types";
import type { Progress } from "../learning/types";
import GamePlayer from "./GamePlayer";
import ArcadeHub from "./ArcadeHub";
import BuildGame from "./BuildGame";
import ListenGame from "./ListenGame";

vi.mock("./ui", async (original) => ({
  ...(await original<typeof import("./ui")>()),
  speak: vi.fn(),
}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function sample(mode: GameMode = "match") {
  const progress = startGame(createInitialProgress(), mode, {
    unitId: learningUnits[0].id,
  });
  return {
    progress,
    board: getGameBoard(mode, progress.games.sessions[mode]!),
  };
}
function completed(mode: GameMode = "match") {
  let { progress, board } = sample(mode);
  for (const question of board.questions)
    progress = submitGameAnswer(
      progress,
      mode,
      board.seed,
      question.id,
      mode === "build" ? question.sentence : question.id,
    ).progress;
  return { progress, board };
}
const base = () => ({
  notify: vi.fn(),
  onClose: vi.fn(),
  onAnswer: vi.fn(),
  onHint: vi.fn(),
  onRestart: vi.fn(),
});
async function matchFirst(board: ReturnType<typeof getGameBoard>) {
  const question = board.questions[0];
  fireEvent.click(
    screen.getByRole("button", { name: `英文：${question.english}` }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: `含义：${question.meaning}` }),
  );
  await act(async () => {});
}
function Harness({ initial, mode }: { initial: Progress; mode: GameMode }) {
  const [progress, setProgress] = useState(initial);
  return (
    <GamePlayer
      {...base()}
      mode={mode}
      progress={progress}
      onAnswer={async (mode, seed, id, answer) => {
        const result = submitGameAnswer(progress, mode, seed, id, answer);
        setProgress(result.progress);
        return result;
      }}
      onHint={async (mode, seed, id) => {
        setProgress(revealGameHint(progress, mode, seed, id));
        return true;
      }}
      onRestart={async (mode) => {
        setProgress(startGame(progress, mode, { restart: true }));
        return true;
      }}
      onReview={async (id, remembered) => {
        setProgress(reviewWord(progress, id, remembered));
        return true;
      }}
    />
  );
}

describe("game save boundaries and repeat play", () => {
  for (const mode of ["build", "listen"] as const)
    it(`completes all ${mode} questions using the actual saved session`, async () => {
      const { progress, board } = sample(mode);
      render(<Harness mode={mode} initial={progress} />);
      if (mode === "listen") {
        fireEvent.click(screen.getByRole("button", { name: "改用文字提示" }));
        await act(async () => {});
        expect(screen.getByText(/文字辅助模式/)).toBeTruthy();
      }
      for (const question of board.questions) {
        if (mode === "build") {
          for (const token of question.sentence.split(/\s+/)) {
            const available = screen
              .getAllByRole("button", { name: `词块：${token}` })
              .find((node) => !node.hasAttribute("disabled"))!;
            fireEvent.click(available);
          }
          fireEvent.click(screen.getByRole("button", { name: "检查这座桥" }));
        } else
          fireEvent.click(
            screen.getByRole("button", { name: `投递到：${question.meaning}` }),
          );
        await act(async () => {});
      }
      expect(
        screen.getByRole("heading", { name: "这一小关，完成了。" }),
      ).toBeTruthy();
      expect(screen.getByText("+5 XP", { exact: true })).toBeTruthy();
    });
  it("restores a completed run and replays without a second daily game award", async () => {
    const { progress } = completed();
    const next = startGame(progress, "match", { restart: true });
    const board = getGameBoard("match", next.games.sessions.match!);
    render(<Harness mode="match" initial={next} />);
    for (const question of board.questions) {
      fireEvent.click(
        screen.getByRole("button", { name: `英文：${question.english}` }),
      );
      fireEvent.click(
        screen.getByRole("button", { name: `含义：${question.meaning}` }),
      );
      await act(async () => {});
    }
    expect(screen.getByText(/今天这个玩法已计过奖励/)).toBeTruthy();
    expect(screen.queryByText("+5 XP", { exact: true })).toBeNull();
  });
  it("handles thrown answer and hint failures without discarding this round", async () => {
    const { progress, board } = sample();
    render(
      <GamePlayer
        {...base()}
        mode="match"
        progress={progress}
        onAnswer={vi.fn().mockRejectedValue(new Error("quota"))}
        onHint={vi.fn().mockRejectedValue(new Error("quota"))}
      />,
    );
    await matchFirst(board);
    expect(screen.getByRole("alert").textContent).toContain("没有保存");
    fireEvent.click(screen.getByRole("button", { name: "看这组提示" }));
    await act(async () => {});
    expect(screen.getByRole("alert").textContent).toContain(
      "提示状态还没有保存",
    );
    expect(
      screen
        .getByRole("button", { name: `英文：${board.questions[0].english}` })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });
  it("shows a rejected hint and preserves the choice", async () => {
    const { progress, board } = sample();
    const hint = vi.fn().mockResolvedValue(false);
    render(
      <GamePlayer {...base()} mode="match" progress={progress} onHint={hint} />,
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: `英文：${board.questions[0].english}`,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "看这组提示" }));
    await act(async () => {});
    expect(screen.getByRole("alert").textContent).toContain(
      "提示状态还没有保存",
    );
  });
  for (const throws of [false, true])
    it(`keeps the current run when restart ${throws ? "throws" : "returns false"}`, async () => {
      const { progress } = completed();
      const restart = throws
        ? vi.fn().mockRejectedValue(new Error("quota"))
        : vi.fn().mockResolvedValue(false);
      render(
        <GamePlayer
          {...base()}
          mode="match"
          progress={progress}
          onRestart={restart}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: "再开一关" }));
      await act(async () => {});
      expect(screen.getByRole("alert").textContent).toContain("当前进度已保留");
      expect(
        screen.getByRole("heading", { name: "这一小关，完成了。" }),
      ).toBeTruthy();
    });
  it("ignores an old answer promise after another window starts a new seed", async () => {
    const { progress, board } = sample();
    let resolve: (value: {
      correct: boolean;
      complete: boolean;
      awardedXP: number;
      message: string;
    }) => void = () => {};
    const answer = vi.fn(
      () =>
        new Promise<{
          correct: boolean;
          complete: boolean;
          awardedXP: number;
          message: string;
        }>((done) => {
          resolve = done;
        }),
    );
    const props = {
      ...base(),
      mode: "match" as const,
      progress,
      onAnswer: answer,
    };
    const view = render(<GamePlayer {...props} />);
    await matchFirst(board);
    view.rerender(
      <GamePlayer
        {...props}
        progress={startGame(progress, "match", { restart: true })}
      />,
    );
    await act(async () => {
      resolve({
        correct: true,
        complete: true,
        awardedXP: 5,
        message: "旧关已完成",
      });
    });
    expect(screen.queryByText("旧关已完成")).toBeNull();
    expect(screen.queryByText("+5 XP", { exact: true })).toBeNull();
    expect(
      screen
        .getAllByRole("button", { name: /^英文：/ })
        .every((node) => !node.hasAttribute("disabled")),
    ).toBe(true);
  });
  it("ignores a late hint result after a round replacement", async () => {
    const { progress, board } = sample();
    let resolve: (value: boolean) => void = () => {};
    const hint = vi.fn(
      () =>
        new Promise<boolean>((done) => {
          resolve = done;
        }),
    );
    const props = { ...base(), mode: "match" as const, progress, onHint: hint };
    const view = render(<GamePlayer {...props} />);
    fireEvent.click(
      screen.getByRole("button", {
        name: `英文：${board.questions[0].english}`,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "看这组提示" }));
    view.rerender(
      <GamePlayer
        {...props}
        progress={startGame(progress, "match", { restart: true })}
      />,
    );
    await act(async () => {
      resolve(false);
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("connects completed practice to its unit and a clear ending", () => {
    const { progress } = completed();
    const unit = vi.fn();
    const close = vi.fn();
    render(
      <GamePlayer
        {...base()}
        mode="match"
        progress={progress}
        onUnit={unit}
        onClose={close}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "学习本关单元" }));
    expect(unit).toHaveBeenCalledWith(learningUnits[0].id);
    fireEvent.click(screen.getByRole("button", { name: "收好这次小成果" }));
    expect(close).toHaveBeenCalledOnce();
  });
});

describe("explicit memory self review", () => {
  it("removes a due word only after its explicit successful self review", async () => {
    let { progress, board } = completed();
    const word = board.questions[0];
    progress = collectPhrase(progress, word.id);
    render(<Harness initial={progress} mode="match" />);
    fireEvent.click(
      screen.getByRole("button", { name: `能独立想起：${word.english}` }),
    );
    await act(async () => {});
    expect(
      screen.queryByRole("button", { name: `能独立想起：${word.english}` }),
    ).toBeNull();
    expect(
      screen.getByRole("heading", { name: "这一小关，完成了。" }),
    ).toBeTruthy();
  });
  it("does not offer a same-day duplicate rating or a not-yet-due word", () => {
    const { progress, board } = completed();
    const [first, second] = board.questions;
    const saved = {
      ...progress,
      reviews: {
        [first.id]: {
          wordId: first.id,
          due: localDate(),
          interval: 0,
          streak: 0,
        },
        [second.id]: {
          wordId: second.id,
          due: "2099-01-01",
          interval: 1,
          streak: 1,
        },
      },
      reviewLog: { [localDate()]: [first.id] },
    };
    render(
      <GamePlayer
        {...base()}
        mode="match"
        progress={saved}
        onReview={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button", { name: /^能独立想起：/ })).toBeNull();
  });
  it("keeps a failed explicit self review available", async () => {
    let { progress, board } = completed();
    progress = collectPhrase(progress, board.questions[0].id);
    render(
      <GamePlayer
        {...base()}
        mode="match"
        progress={progress}
        onReview={vi.fn().mockRejectedValue(new Error("quota"))}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: `能独立想起：${board.questions[0].english}`,
      }),
    );
    await act(async () => {});
    expect(screen.getByRole("alert").textContent).toContain("自评还没有保存");
    expect(
      screen.getByRole("button", {
        name: `能独立想起：${board.questions[0].english}`,
      }),
    ).toBeTruthy();
  });
});

describe("content edge cases and choice", () => {
  it("stops a spoken parcel as soon as a correct reply advances the question", () => {
    const cancel = vi.fn();
    vi.stubGlobal("speechSynthesis", { cancel });
    const { progress, board } = sample("listen");
    const session = progress.games.sessions.listen!;
    const props = {
      board,
      session,
      busy: false,
      notify: vi.fn(),
      onAnswer: vi.fn(),
      onHint: vi.fn(),
    };
    const view = render(<ListenGame {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "播放词句" }));
    cancel.mockClear();
    const question = board.questions[0];
    const next = {
      ...session,
      results: {
        ...session.results,
        [question.id]: { answer: question.id, mistakes: 0, hinted: false },
      },
    };
    view.rerender(<ListenGame {...props} session={next} />);
    expect(cancel).toHaveBeenCalled();
    const calls = cancel.mock.calls.length;
    view.unmount();
    expect(cancel.mock.calls.length).toBeGreaterThan(calls);
  });
  it("prevents starting a second round while the first start is saving", async () => {
    let resolve: (value: boolean) => void = () => {};
    const start = vi.fn(
      () =>
        new Promise<boolean>((done) => {
          resolve = done;
        }),
    );
    render(
      <ArcadeHub
        progress={createInitialProgress()}
        onStart={start}
        onDaily={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "开始词句寻宝" }));
    expect(
      screen
        .getByRole("button", { name: "开始听音快递" })
        .hasAttribute("disabled"),
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "开始听音快递" }));
    expect(start).toHaveBeenCalledOnce();
    await act(async () => {
      resolve(false);
    });
    expect(screen.getByRole("alert").textContent).toContain("没有开启");
    expect(
      screen
        .getByRole("button", { name: "开始听音快递" })
        .hasAttribute("disabled"),
    ).toBe(false);
  });
  it("makes a rejected game start retryable", async () => {
    const start = vi.fn().mockRejectedValue(new Error("quota"));
    render(
      <ArcadeHub
        progress={createInitialProgress()}
        onStart={start}
        onDaily={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "开始词句寻宝" }));
    await act(async () => {});
    expect(screen.getByRole("alert").textContent).toContain("没有开启");
    expect(
      screen
        .getByRole("button", { name: "开始词句寻宝" })
        .hasAttribute("disabled"),
    ).toBe(false);
  });
  it("does not show an already complete standalone build or listen question", () => {
    for (const mode of ["build", "listen"] as const) {
      const { progress, board } = completed(mode);
      const Component = mode === "build" ? BuildGame : ListenGame;
      const view = render(
        <Component
          board={board}
          session={progress.games.sessions[mode]!}
          busy={false}
          notify={vi.fn()}
          onAnswer={vi.fn()}
          onHint={vi.fn()}
        />,
      );
      expect(view.container.textContent).toBe("");
      view.unmount();
    }
  });
  it("chooses the foundation stage's final unit for a checkpoint recommendation", () => {
    const progress = createInitialProgress();
    const done = learningUnits
      .filter((unit) => unit.day <= 14)
      .flatMap((unit) => [
        `course:${unit.course.id}` as const,
        `scenario:${unit.scenario.id}` as const,
      ]);
    render(
      <ArcadeHub
        progress={{
          ...progress,
          experience: { ...progress.experience, completedActivities: done },
        }}
        onStart={vi.fn()}
        onDaily={vi.fn()}
      />,
    );
    expect(
      (screen.getByLabelText("小游戏学习单元") as HTMLSelectElement).value,
    ).toBe(learningUnits[13].id);
  });
  it("allows practice after all main learning tasks and checkpoints are complete", () => {
    const progress = createInitialProgress();
    const done = [
      ...learningUnits.flatMap((unit) => [
        `course:${unit.course.id}` as const,
        `scenario:${unit.scenario.id}` as const,
      ]),
      ...(["foundation", "sentences", "connected"] as const).map(
        (stage) => `course:checkpoint-${stage}` as const,
      ),
    ];
    render(
      <ArcadeHub
        progress={{
          ...progress,
          experience: { ...progress.experience, completedActivities: done },
        }}
        onStart={vi.fn()}
        onDaily={vi.fn()}
      />,
    );
    expect(
      (screen.getByLabelText("小游戏学习单元") as HTMLSelectElement).value,
    ).toBe(learningUnits[25].id);
  });
  it("shows a genuinely completed mode while allowing another practice round", () => {
    const { progress } = completed();
    render(
      <ArcadeHub progress={progress} onStart={vi.fn()} onDaily={vi.fn()} />,
    );
    expect(screen.getByText(/今日已通关 1 \/ 3 种/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "开始词句寻宝" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "继续词句寻宝" })).toBeNull();
  });
});
