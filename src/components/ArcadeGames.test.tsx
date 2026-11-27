import { afterEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { useState } from "react";
import { createInitialProgress } from "../learning/engine";
import { learningUnits } from "../path";
import { startGame, submitGameAnswer, revealGameHint } from "../games/engine";
import { getGameBoard } from "../games/rounds";
import type { GameBoard, GameMode, GameSession } from "../games/types";
import type { Progress } from "../learning/types";
import ArcadeHub from "./ArcadeHub";
import GamePlayer from "./GamePlayer";
import MatchGame from "./MatchGame";
import BuildGame from "./BuildGame";
import ListenGame from "./ListenGame";
import { speak } from "./ui";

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
  const session = progress.games.sessions[mode]!;
  return { progress, session, board: getGameBoard(mode, session) };
}
const feedback = (correct = true) => ({
  correct,
  complete: false,
  awardedXP: 0,
  message: correct ? "配好了" : "再试一次",
});

describe("three distinct arcade interactions", () => {
  it("lets matching choose any English tile and meaning, retaining selection after save failure", async () => {
    const { board, session } = sample();
    const answer = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(feedback());
    render(
      <MatchGame
        board={board}
        session={session}
        busy={false}
        onAnswer={answer}
        onHint={vi.fn()}
        notify={vi.fn()}
      />,
    );
    const question = board.questions[2];
    fireEvent.click(
      screen.getByRole("button", { name: `英文：${question.english}` }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: `含义：${question.meaning}` }),
    );
    await act(async () => {});
    expect(answer).toHaveBeenLastCalledWith(question.id, question.id);
    expect(
      screen
        .getByRole("button", { name: `英文：${question.english}` })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(
      screen.getByRole("button", { name: `含义：${question.meaning}` }),
    );
    await act(async () => {});
    expect(
      screen
        .getByRole("button", { name: `英文：${question.english}` })
        .getAttribute("aria-pressed"),
    ).toBe("false");
  });
  it("provides a hint for the selected word and disables solved pairs", async () => {
    const { board, session } = sample();
    const question = board.questions[0];
    const updated = {
      ...session,
      results: {
        ...session.results,
        [question.id]: { answer: question.id, mistakes: 0, hinted: false },
      },
    };
    const hint = vi.fn().mockResolvedValue(true);
    render(
      <MatchGame
        board={board}
        session={updated}
        busy={false}
        onAnswer={vi.fn()}
        onHint={hint}
        notify={vi.fn()}
      />,
    );
    expect(
      screen
        .getByRole("button", { name: `英文：${question.english}` })
        .hasAttribute("disabled"),
    ).toBe(true);
    const next = board.questions[1];
    fireEvent.click(
      screen.getByRole("button", { name: `英文：${next.english}` }),
    );
    fireEvent.click(screen.getByRole("button", { name: "看这组提示" }));
    await act(async () => {});
    expect(hint).toHaveBeenCalledWith(next.id);
  });
  it("stops matching speech when selecting a different English tile", () => {
    const cancel = vi.fn();
    vi.stubGlobal("speechSynthesis", { cancel });
    const { board, session } = sample();
    const view = render(
      <MatchGame
        board={board}
        session={session}
        busy={false}
        onAnswer={vi.fn()}
        onHint={vi.fn()}
        notify={vi.fn()}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: `英文：${board.questions[0].english}`,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "听这个词句" }));
    cancel.mockClear();
    fireEvent.click(
      screen.getByRole("button", {
        name: `英文：${board.questions[1].english}`,
      }),
    );
    expect(cancel).toHaveBeenCalled();
    const calls = cancel.mock.calls.length;
    view.unmount();
    expect(cancel.mock.calls.length).toBeGreaterThan(calls);
  });
  it("keeps duplicate bridge tokens independent, supports undo and keeps an unsaved answer", async () => {
    const { board, session } = sample("build");
    const question = {
      ...board.questions[0],
      sentence: "I know that that works.",
      tokens: [
        { id: "a", text: "that" },
        { id: "b", text: "I" },
        { id: "c", text: "that" },
        { id: "d", text: "know" },
        { id: "e", text: "works." },
      ],
    };
    const bridge = { ...board, questions: [question] };
    const answer = vi.fn().mockResolvedValue(null);
    render(
      <BuildGame
        board={bridge}
        session={session}
        busy={false}
        onAnswer={answer}
        onHint={vi.fn()}
        notify={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "词块：I" }));
    fireEvent.click(screen.getByRole("button", { name: "词块：know" }));
    fireEvent.click(screen.getAllByRole("button", { name: "词块：that" })[0]);
    fireEvent.click(screen.getAllByRole("button", { name: "词块：that" })[1]);
    fireEvent.click(screen.getByRole("button", { name: "词块：works." }));
    fireEvent.click(screen.getByRole("button", { name: "撤回最后一块" }));
    expect(
      screen
        .getByRole("button", { name: "词块：works." })
        .hasAttribute("disabled"),
    ).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "词块：works." }));
    fireEvent.click(screen.getByRole("button", { name: "检查这座桥" }));
    await act(async () => {});
    expect(answer).toHaveBeenCalledWith(question.id, "I know that that works.");
    expect(screen.getByLabelText("已经搭出的句子").textContent).toContain(
      "I know that that works.",
    );
    fireEvent.click(screen.getByRole("button", { name: "重新排词" }));
    expect(
      screen
        .getByRole("button", { name: "检查这座桥" })
        .hasAttribute("disabled"),
    ).toBe(true);
  });
  it("offers replay and slow speech, and only reveals text through a saved hint", async () => {
    const { board, session } = sample("listen");
    const hint = vi.fn().mockResolvedValue(false);
    const answer = vi.fn().mockResolvedValue(feedback());
    const notify = vi.fn();
    const view = render(
      <ListenGame
        board={board}
        session={session}
        busy={false}
        onAnswer={answer}
        onHint={hint}
        notify={notify}
      />,
    );
    const question = board.questions[0];
    expect(screen.queryByText(question.english, { exact: true })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "播放词句" }));
    expect(speak).toHaveBeenLastCalledWith(question.english, notify);
    fireEvent.click(screen.getByRole("button", { name: "慢速重听" }));
    expect(speak).toHaveBeenLastCalledWith(question.english, notify, true);
    fireEvent.click(screen.getByRole("button", { name: "改用文字提示" }));
    await act(async () => {});
    expect(hint).toHaveBeenCalledWith(question.id);
    expect(screen.queryByText(question.english, { exact: true })).toBeNull();
    const hinted = {
      ...session,
      results: {
        ...session.results,
        [question.id]: { answer: null, mistakes: 0, hinted: true },
      },
    };
    view.rerender(
      <ListenGame
        board={board}
        session={hinted}
        busy={false}
        onAnswer={answer}
        onHint={hint}
        notify={notify}
      />,
    );
    expect(screen.getByText(question.english, { exact: true })).toBeTruthy();
    expect(screen.getByText(/文字辅助模式/)).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: `投递到：${question.meaning}` }),
    );
    await act(async () => {});
    expect(answer).toHaveBeenCalledWith(question.id, question.id);
  });
});

function Harness({
  initial,
  mode = "match",
}: {
  initial: Progress;
  mode?: GameMode;
}) {
  const [progress, setProgress] = useState(initial);
  return (
    <GamePlayer
      mode={mode}
      progress={progress}
      notify={vi.fn()}
      onClose={vi.fn()}
      onAnswer={async (mode, seed, qid, answer) => {
        const result = submitGameAnswer(progress, mode, seed, qid, answer);
        setProgress(result.progress);
        return result;
      }}
      onHint={async (mode, seed, qid) => {
        setProgress(revealGameHint(progress, mode, seed, qid));
        return true;
      }}
      onRestart={async (mode) => {
        setProgress(startGame(progress, mode, { restart: true }));
        return true;
      }}
      onUnit={vi.fn()}
    />
  );
}

describe("saved game player and learning-oriented results", () => {
  it("completes a real matching board, reports five XP, then starts a different board", async () => {
    const { progress, board } = sample();
    render(<Harness initial={progress} />);
    for (const question of board.questions) {
      fireEvent.click(
        screen.getByRole("button", { name: `英文：${question.english}` }),
      );
      fireEvent.click(
        screen.getByRole("button", { name: `含义：${question.meaning}` }),
      );
      await act(async () => {});
    }
    expect(
      screen.getByRole("heading", { name: "这一小关，完成了。" }),
    ).toBeTruthy();
    expect(screen.getByText("+5 XP", { exact: true })).toBeTruthy();
    expect(screen.getByText(/去课程里把它们用起来/)).toBeTruthy();
    expect(screen.queryByText(/已经掌握/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "再开一关" }));
    await act(async () => {});
    expect(
      screen.queryByRole("heading", { name: "这一小关，完成了。" }),
    ).toBeNull();
    expect(screen.getAllByRole("button", { name: /^英文：/ })).toHaveLength(4);
  });
  it("keeps save failures visible and prevents duplicate submissions while busy", async () => {
    const { progress, board } = sample();
    let resolve: (value: null) => void = () => {};
    const answer = vi.fn(
      () =>
        new Promise<null>((done) => {
          resolve = done;
        }),
    );
    render(
      <GamePlayer
        mode="match"
        progress={progress}
        notify={vi.fn()}
        onClose={vi.fn()}
        onAnswer={answer}
        onHint={vi.fn()}
        onRestart={vi.fn()}
      />,
    );
    const question = board.questions[0];
    fireEvent.click(
      screen.getByRole("button", { name: `英文：${question.english}` }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: `含义：${question.meaning}` }),
    );
    expect(
      screen
        .getByRole("button", { name: `含义：${question.meaning}` })
        .hasAttribute("disabled"),
    ).toBe(true);
    await act(async () => {
      resolve(null);
    });
    expect(screen.getByRole("alert").textContent).toContain("没有保存");
    expect(
      screen
        .getByRole("button", { name: `英文：${question.english}` })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });
  it("stops speech on hiding, suspension, round replacement and unmount", () => {
    const cancel = vi.fn();
    vi.stubGlobal("speechSynthesis", { cancel });
    const first = sample("listen");
    const props = {
      mode: "listen" as const,
      progress: first.progress,
      notify: vi.fn(),
      onClose: vi.fn(),
      onAnswer: vi.fn(),
      onHint: vi.fn(),
      onRestart: vi.fn(),
    };
    const view = render(<GamePlayer {...props} />);
    cancel.mockClear();
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    fireEvent(document, new Event("visibilitychange"));
    expect(cancel).toHaveBeenCalled();
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    view.rerender(<GamePlayer {...props} suspended />);
    expect(
      screen.getByRole("button", { name: "播放词句" }).hasAttribute("disabled"),
    ).toBe(true);
    view.rerender(
      <GamePlayer
        {...props}
        progress={startGame(first.progress, "listen", { restart: true })}
      />,
    );
    const count = cancel.mock.calls.length;
    view.unmount();
    expect(cancel.mock.calls.length).toBeGreaterThan(count);
  });
  it("shows recovery when the requested saved session is missing", () => {
    render(
      <GamePlayer
        mode="match"
        progress={createInitialProgress()}
        notify={vi.fn()}
        onClose={vi.fn()}
        onAnswer={vi.fn()}
        onHint={vi.fn()}
        onRestart={vi.fn()}
      />,
    );
    expect(screen.getByText(/没有找到这关/)).toBeTruthy();
  });
  it("only offers explicit self review for learned due words and retains failed ratings", async () => {
    let { progress, board } = sample();
    for (const question of board.questions)
      progress = submitGameAnswer(
        progress,
        "match",
        board.seed,
        question.id,
        question.id,
      ).progress;
    const wordId = board.questions[0].id;
    progress = {
      ...progress,
      reviews: {
        [wordId]: { wordId, due: "2020-01-01", interval: 0, streak: 0 },
      },
    };
    const review = vi.fn().mockResolvedValue(false);
    render(
      <GamePlayer
        mode="match"
        progress={progress}
        notify={vi.fn()}
        onClose={vi.fn()}
        onAnswer={vi.fn()}
        onHint={vi.fn()}
        onRestart={vi.fn()}
        onReview={review}
      />,
    );
    expect(
      screen.getAllByRole("button", { name: /^能独立想起：/ }),
    ).toHaveLength(1);
    fireEvent.click(
      screen.getByRole("button", {
        name: `查看参考：${board.questions[0].english}`,
      }),
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: `还需提示：${board.questions[0].english}`,
      }),
    );
    await act(async () => {});
    expect(review).toHaveBeenCalledWith(wordId, false);
    expect(screen.getByRole("alert").textContent).toContain("自评还没有保存");
  });
});

describe("arcade choice and resume", () => {
  it("shows three distinct modes and starts the selected curriculum unit", () => {
    const start = vi.fn();
    const daily = vi.fn();
    render(
      <ArcadeHub
        progress={createInitialProgress()}
        onStart={start}
        onDaily={daily}
      />,
    );
    expect(
      screen.getAllByRole("button", {
        name: /^开始(词句寻宝|句子拼桥|听音快递)$/,
      }),
    ).toHaveLength(3);
    fireEvent.change(screen.getByLabelText("小游戏学习单元"), {
      target: { value: learningUnits[20].id },
    });
    fireEvent.click(screen.getByRole("button", { name: "开始听音快递" }));
    expect(start).toHaveBeenCalledWith("listen", {
      unitId: learningUnits[20].id,
      restart: true,
    });
    fireEvent.click(screen.getByRole("button", { name: "查看我的今日路线" }));
    expect(daily).toHaveBeenCalledOnce();
  });
  it("distinguishes continuing a saved round from replacing it", () => {
    const { progress } = sample();
    const start = vi.fn();
    render(<ArcadeHub progress={progress} onStart={start} onDaily={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "继续词句寻宝" }));
    expect(start).toHaveBeenLastCalledWith("match", { restart: false });
    fireEvent.click(
      screen.getByRole("button", { name: "在所选单元开新关：词句寻宝" }),
    );
    expect(start).toHaveBeenLastCalledWith("match", {
      unitId: learningUnits[0].id,
      restart: true,
    });
  });
});
