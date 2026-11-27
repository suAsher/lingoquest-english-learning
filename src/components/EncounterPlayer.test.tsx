import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { adventureEncounters } from "../adventure/content";
import { applyAdventureAction } from "../adventure/engine";
import type { AdventureAction } from "../adventure/types";
import type { Progress } from "../learning/types";
import EncounterPlayer from "./EncounterPlayer";
import { speak } from "./ui";

vi.mock("./ui", async (original) => ({
  ...(await original<typeof import("./ui")>()),
  speak: vi.fn(),
}));
const cancel = vi.fn();
beforeEach(() => vi.stubGlobal("speechSynthesis", { cancel }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function setup(
  options: {
    refuse?: boolean;
    initial?: Progress;
    suspended?: boolean;
    reviewAttemptId?: string;
    context?: { runId: number; campWave: 3 | 5; stage: number };
  } = {},
) {
  let current = options.initial ?? createInitialProgress();
  const close = vi.fn(),
    notify = vi.fn();
  const action = vi.fn(async (next: AdventureAction) => {
    if (options.refuse) return null;
    const result = applyAdventureAction(current, next);
    current = result.progress;
    return {
      accepted: result.accepted,
      complete: result.complete,
      message: result.message,
    };
  });
  function Harness() {
    const [progress, update] = useState(current);
    return (
      <EncounterPlayer
        progress={progress}
        onAction={async (next) => {
          const result = await action(next);
          update(current);
          return result;
        }}
        onClose={close}
        notify={notify}
        suspended={options.suspended}
        context={options.context}
        reviewAttemptId={options.reviewAttemptId}
      />
    );
  }
  return {
    ...render(<Harness />),
    Harness,
    action,
    close,
    notify,
    read: () => current,
  };
}
async function begin() {
  const encounter = adventureEncounters[0];
  fireEvent.click(
    screen.getByRole("button", {
      name: `选择补给意图：${encounter.intents[0].title}`,
    }),
  );
  await screen.findByRole("textbox", { name: "用英语回应" });
  return encounter.intents[0];
}
async function answer(value: string) {
  fireEvent.change(screen.getByRole("textbox", { name: "用英语回应" }), {
    target: { value },
  });
  fireEvent.click(screen.getByRole("button", { name: "回应这句话" }));
  await act(async () => {});
}
describe("a saved real-life encounter", () => {
  it("offers eight topics and three meaningful intents without forcing one correct reward", () => {
    setup();
    expect(screen.getByRole("dialog", { name: "营地生活对话" })).toBeTruthy();
    expect(
      screen.getAllByRole("button", { name: /选择生活任务：/ }),
    ).toHaveLength(8);
    expect(
      screen.getAllByRole("button", { name: /选择补给意图：/ }),
    ).toHaveLength(3);
    expect(screen.getByText(/所有意图都可以选择/)).toBeTruthy();
  });
  it("persists two typed turns, keeps exact output and makes review and speaking explicit", async () => {
    const s = setup();
    const intent = await begin();
    await answer(intent.steps[0].example);
    await waitFor(() =>
      expect(
        s.read().adventure.attempts[s.read().adventure.activeAttemptId!].step,
      ).toBe(1),
    );
    expect(screen.getByText(intent.steps[1].npc)).toBeTruthy();
    await answer(intent.steps[1].example);
    await screen.findByRole("heading", { name: "这两句，已经用进生活。" });
    expect(screen.getByText(intent.steps[0].example)).toBeTruthy();
    expect(screen.getByText(intent.steps[1].example)).toBeTruthy();
    expect(s.read().reviews).toEqual({});
    fireEvent.click(screen.getByRole("button", { name: "把这两句加入复习" }));
    await waitFor(() =>
      expect(s.read().experience.savedPhraseIds).toContain(
        intent.steps[0].phraseId,
      ),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "我已换成自己的信息说过" }),
    );
    await waitFor(() =>
      expect(
        s.read().adventure.attempts[s.read().adventure.activeAttemptId!]
          .spokenOn,
      ).toBeTruthy(),
    );
    expect(s.read().xp).toBe(0);
  });
  it("labels finite matching honestly and allows a hinted self-check without inventing an AI score", async () => {
    const s = setup();
    await begin();
    await answer("I have a different sentence.");
    expect(screen.getByRole("textbox", { name: "用英语回应" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "查看参考回应" }));
    await screen.findByRole("region", { name: "参考回应" });
    fireEvent.click(
      screen.getByRole("button", { name: "我已对照参考，自查后继续" }),
    );
    await waitFor(() =>
      expect(
        s.read().adventure.attempts[s.read().adventure.activeAttemptId!].step,
      ).toBe(1),
    );
    expect(
      s.read().adventure.attempts[s.read().adventure.activeAttemptId!]
        .selfChecked,
    ).toBe(true);
    expect(screen.getByText(/按有限示例核对/)).toBeTruthy();
  });
  it("does not open a new attempt or show pretend saved progress after persistence fails", async () => {
    const s = setup({ refuse: true });
    fireEvent.click(
      screen.getAllByRole("button", { name: /选择补给意图：/ })[0],
    );
    await screen.findByRole("alert");
    expect(s.read().adventure.activeAttemptId).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
  it("resumes a saved turn and hides the reference until a hint is actually saved", async () => {
    const intent = adventureEncounters[0].intents[0];
    let progress = applyAdventureAction(createInitialProgress(), {
      type: "start",
      encounterId: adventureEncounters[0].id,
      intentId: intent.id,
    }).progress;
    const id = progress.adventure.activeAttemptId!;
    progress = applyAdventureAction(progress, {
      type: "answer",
      attemptId: id,
      value: intent.steps[0].example,
    }).progress;
    setup({ initial: progress, refuse: true });
    expect(screen.getByText(intent.steps[1].npc)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "查看参考回应" }));
    await screen.findByRole("alert");
    expect(screen.queryByRole("region", { name: "参考回应" })).toBeNull();
  });
  it("supports optional listening, language scaffolding, safe close and empty-input controls", async () => {
    const s = setup();
    const intent = await begin();
    expect(
      screen
        .getByRole("button", { name: "回应这句话" })
        .hasAttribute("disabled"),
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "听对方说话" }));
    expect(speak).toHaveBeenCalledWith(intent.steps[0].npc, s.notify);
    fireEvent.click(screen.getByLabelText("显示中文表达目标"));
    expect(screen.queryByText(intent.steps[0].goal)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "退出营地对话" }));
    expect(s.close).toHaveBeenCalledOnce();
  });
  it("supports an honest assisted practice using the saved reference and its audio", async () => {
    const s = setup();
    const intent = await begin();
    fireEvent.click(screen.getByRole("button", { name: "查看参考回应" }));
    await screen.findByRole("region", { name: "参考回应" });
    fireEvent.click(screen.getByRole("button", { name: "听参考回应" }));
    expect(speak).toHaveBeenCalledWith(intent.steps[0].example, s.notify);
    fireEvent.click(screen.getByRole("button", { name: "用参考句练一次" }));
    expect(
      (
        screen.getByRole("textbox", {
          name: "用英语回应",
        }) as HTMLTextAreaElement
      ).value,
    ).toBe(intent.steps[0].example);
    fireEvent.click(screen.getByRole("button", { name: "回应这句话" }));
    await waitFor(() =>
      expect(
        s.read().adventure.attempts[s.read().adventure.activeAttemptId!].step,
      ).toBe(1),
    );
    expect(
      s.read().adventure.attempts[s.read().adventure.activeAttemptId!]
        .hintedSteps,
    ).toContain(0);
  });
  it("opens a new recommendation on a later visit instead of trapping the learner on yesterday's completed task", () => {
    const encounter = adventureEncounters[0],
      intent = encounter.intents[0];
    let progress = applyAdventureAction(createInitialProgress(), {
      type: "start",
      encounterId: encounter.id,
      intentId: intent.id,
    }).progress;
    const id = progress.adventure.activeAttemptId!;
    for (const step of intent.steps)
      progress = applyAdventureAction(progress, {
        type: "answer",
        attemptId: id,
        value: step.example,
      }).progress;
    setup({ initial: progress });
    expect(screen.getByRole("group", { name: "生活任务主题" })).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: "这两句，已经用进生活。" }),
    ).toBeNull();
  });
  it("can choose another topic after completion and creates a distinct saved attempt", async () => {
    const s = setup();
    const intent = await begin();
    for (const step of intent.steps) await answer(step.example);
    await screen.findByRole("heading", { name: "这两句，已经用进生活。" });
    fireEvent.click(screen.getByRole("button", { name: "再选一个生活任务" }));
    const next = adventureEncounters[1];
    fireEvent.click(
      screen.getByRole("button", { name: `选择生活任务：${next.title}` }),
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: `选择补给意图：${next.intents[1].title}`,
      }),
    );
    await screen.findByRole("textbox", { name: "用英语回应" });
    expect(Object.values(s.read().adventure.attempts)).toHaveLength(2);
  });
  it("explicitly reopens saved completed output without sending an answer or rewarding again", () => {
    const encounter = adventureEncounters[0],
      intent = encounter.intents[0];
    let progress = applyAdventureAction(createInitialProgress(), {
      type: "start",
      encounterId: encounter.id,
      intentId: intent.id,
    }).progress;
    const id = progress.adventure.activeAttemptId!;
    for (const step of intent.steps)
      progress = applyAdventureAction(progress, {
        type: "answer",
        attemptId: id,
        value: step.example,
      }).progress;
    const s = setup({ initial: progress, reviewAttemptId: id });
    expect(
      screen.getByRole("heading", { name: "这两句，已经用进生活。" }),
    ).toBeTruthy();
    expect(s.action).not.toHaveBeenCalled();
    expect(s.read()).toEqual(progress);
    fireEvent.click(screen.getByRole("button", { name: "复听第1句" }));
    expect(speak).toHaveBeenCalledWith(intent.steps[0].example, s.notify);
  });
  it("returns a completed camp conversation to the expedition instead of starting against a stale camp", () => {
    const encounter = adventureEncounters[0],
      intent = encounter.intents[1];
    let progress = applyAdventureAction(createInitialProgress(), {
      type: "start",
      encounterId: encounter.id,
      intentId: intent.id,
    }).progress;
    const id = progress.adventure.activeAttemptId!;
    for (const step of intent.steps)
      progress = applyAdventureAction(progress, {
        type: "answer",
        attemptId: id,
        value: step.example,
      }).progress;
    progress = {
      ...progress,
      adventure: {
        ...progress.adventure,
        attempts: {
          ...progress.adventure.attempts,
          [id]: {
            ...progress.adventure.attempts[id],
            runId: 1,
            campWave: 3,
            rewardClaimed: true,
          },
        },
      },
    };
    const s = setup({
      initial: progress,
      context: { runId: 1, campWave: 3, stage: 1 },
    });
    expect(screen.getByText(/修复25生命/)).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "再选一个生活任务" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "返回远征" }));
    expect(s.close).toHaveBeenCalledOnce();
    expect(s.action).not.toHaveBeenCalled();
  });
  it("binds a camp choice to its exact expedition and stops duplicate submissions", async () => {
    const s = setup({
      refuse: true,
      context: { runId: 4, campWave: 3, stage: 2 },
    });
    expect(screen.queryByRole("group", { name: "生活任务主题" })).toBeNull();
    const encounter = adventureEncounters[1];
    const button = screen.getByRole("button", {
      name: `选择补给意图：${encounter.intents[0].title}`,
    });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(s.action).toHaveBeenCalledOnce();
    expect(s.action).toHaveBeenCalledWith({
      type: "start",
      encounterId: encounter.id,
      intentId: encounter.intents[0].id,
      runId: 4,
      campWave: 3,
    });
    await screen.findByRole("alert");
  });
  it("cancels spoken prompts when hidden or suspended, and keeps the reply controls disabled under another modal", async () => {
    const options = { suspended: false };
    const s = setup(options);
    await begin();
    fireEvent.click(screen.getByRole("button", { name: "听对方说话" }));
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    fireEvent(document, new Event("visibilitychange"));
    expect(cancel).toHaveBeenCalled();
    hidden.mockReturnValue(false);
    options.suspended = true;
    s.rerender(<s.Harness />);
    expect(
      screen
        .getByRole("textbox", { name: "用英语回应" })
        .hasAttribute("disabled"),
    ).toBe(true);
  });
});
