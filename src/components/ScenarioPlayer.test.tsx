import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import ScenarioPlayer from "./ScenarioPlayer";
import { createInitialProgress } from "../learning/engine";
import type { Scenario, ExperienceState } from "../experience/types";
import { scenarios } from "../experience/content";
import { restartActivity, submitActivityAnswer } from "../learning/experience";
import type { Progress } from "../learning/types";

const scenario: Scenario = {
  id: "practice-cafe",
  title: "咖啡馆的小勇气",
  subtitle: "点一杯喜欢的饮品",
  location: "街角咖啡馆",
  emoji: "☕",
  minutes: 2,
  phraseIds: [],
  steps: [
    {
      id: "order",
      character: "店员 Maya",
      line: "What would you like?",
      translation: "你想要点什么？",
      prompt: "礼貌地要一杯咖啡",
      options: [
        {
          text: "Goodbye.",
          correct: false,
          reply: "Leaving already?",
          explanation: "Goodbye 是告别，点单可以说 A coffee, please.",
        },
        {
          text: "A coffee, please.",
          correct: true,
          reply: "Of course!",
          explanation: "饮品后面加 please，简短也很礼貌。",
        },
      ],
    },
    {
      id: "thanks",
      character: "店员 Maya",
      line: "Here is your coffee.",
      translation: "这是你的咖啡。",
      prompt: "用英语表达感谢",
      acceptedAnswers: ["Thank you!", "Thanks!"],
      options: [
        {
          text: "Thank you!",
          correct: true,
          reply: "You are welcome!",
          explanation: "Thank you! 表达感谢。",
        },
      ],
    },
  ],
};

const emptyExperience = (): ExperienceState => ({
  savedPhraseIds: [],
  completedActivities: [],
  activityLog: {},
  sessions: {},
  lastClipId: null,
  watchedClipIds: [],
});
function Harness({ resume = 0 }: { resume?: number }) {
  const [progress, setProgress] = useState(() => ({
    ...createInitialProgress(),
    experience: {
      ...emptyExperience(),
      sessions: {
        "scenario:practice-cafe": {
          index: resume,
          answers: resume ? ["A coffee, please."] : [],
          mistakes: 0,
        },
      },
    },
  }));
  return (
    <ScenarioPlayer
      scenario={scenario}
      progress={progress}
      onClose={() => {}}
      notify={() => {}}
      onRestart={async () => {
        setProgress((p) => ({
          ...p,
          experience: {
            ...p.experience,
            sessions: {
              "scenario:practice-cafe": { index: 0, answers: [], mistakes: 0 },
            },
          },
        }));
        return true;
      }}
      onAnswer={async (_id, answer) => {
        const session = progress.experience.sessions["scenario:practice-cafe"];
        const step = scenario.steps[session.index];
        const correct =
          step.acceptedAnswers?.includes(answer) ??
          step.options.some(
            (option) => option.correct && option.text === answer,
          );
        const option = step.options.find((option) => option.text === answer);
        const nextIndex = correct ? session.index + 1 : session.index;
        setProgress({
          ...progress,
          experience: {
            ...progress.experience,
            sessions: {
              "scenario:practice-cafe": {
                index: nextIndex,
                answers: correct
                  ? [...session.answers, answer]
                  : session.answers,
                mistakes: session.mistakes + (correct ? 0 : 1),
              },
            },
          },
        });
        return {
          correct,
          complete: nextIndex === scenario.steps.length,
          awardedXP: nextIndex === scenario.steps.length ? 20 : 0,
          feedback: option?.explanation ?? "Thank you! 表达感谢。",
        };
      }}
    />
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
describe("guided scenario experience", () => {
  it("keeps the current scene visible after checking, then accepts a typed reply", async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "A coffee, please." }));
    fireEvent.click(screen.getByRole("button", { name: "确认回应" }));
    await waitFor(() =>
      expect(
        screen.getByText("饮品后面加 please，简短也很礼貌。"),
      ).toBeTruthy(),
    );
    expect(screen.getByText("What would you like?")).toBeTruthy();
    expect(screen.queryByText("Here is your coffee.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "继续对话" }));
    fireEvent.change(screen.getByLabelText("用英语回应"), {
      target: { value: "Thank you!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "确认回应" }));
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "这段对话，你做到了。" }),
      ).toBeTruthy(),
    );
    expect(screen.getByText("+20 XP", { exact: true })).toBeTruthy();
  });

  it("explains an incorrect answer without advancing or removing a life", async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Goodbye." }));
    fireEvent.click(screen.getByRole("button", { name: "确认回应" }));
    await waitFor(() =>
      expect(
        screen.getByText("Goodbye 是告别，点单可以说 A coffee, please."),
      ).toBeTruthy(),
    );
    expect(screen.getByText("What would you like?")).toBeTruthy();
    expect(screen.getByRole("button", { name: "再试一次" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "再试一次" }));
    expect(
      screen.getByRole("button", { name: "确认回应" }).hasAttribute("disabled"),
    ).toBe(true);
  });

  it("resumes at the last saved turn and can show the Chinese hint", () => {
    render(<Harness resume={1} />);
    expect(
      screen.getByText(
        "本轮只核对有限示例；未匹配不等于英语错误。可以点参考表达练习，再到自主表达中说自己的内容。",
      ),
    ).toBeTruthy();
    expect(screen.getByText("Here is your coffee.")).toBeTruthy();
    expect(screen.queryByText("What would you like?")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "看看中文提示" }));
    expect(screen.getByText("这是你的咖啡。")).toBeTruthy();
  });

  it("keeps a typed reply when its save was rejected", async () => {
    const progress = {
      ...createInitialProgress(),
      experience: {
        ...emptyExperience(),
        sessions: {
          "scenario:practice-cafe": {
            index: 1,
            answers: ["A coffee, please."],
            mistakes: 0,
          },
        },
      },
    };
    render(
      <ScenarioPlayer
        scenario={scenario}
        progress={progress}
        onClose={() => {}}
        notify={() => {}}
        onRestart={async () => true}
        onAnswer={async () => null}
      />,
    );
    fireEvent.change(screen.getByLabelText("用英语回应"), {
      target: { value: "Thanks!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "确认回应" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("内容已保留"),
    );
    expect(
      (screen.getByLabelText("用英语回应") as HTMLInputElement).value,
    ).toBe("Thanks!");
    expect(screen.getByText("Here is your coffee.")).toBeTruthy();
  });

  it("offers recovery instead of advancing a scene after an external rollback", async () => {
    const started = {
      ...createInitialProgress(),
      experience: {
        ...emptyExperience(),
        sessions: {
          "scenario:practice-cafe": {
            index: 1,
            answers: ["A coffee, please."],
            mistakes: 0,
          },
        },
      },
    };
    const props = {
      scenario,
      onClose: () => {},
      notify: () => {},
      onRestart: async () => true,
      onAnswer: async () => null,
    };
    const { rerender } = render(
      <ScenarioPlayer {...props} progress={started} />,
    );
    rerender(<ScenarioPlayer {...props} progress={createInitialProgress()} />);
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "学习记录刚刚更新了" }),
      ).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole("button", { name: "同步最新进度" }));
    expect(screen.getByText("What would you like?")).toBeTruthy();
    expect(screen.queryByText("Here is your coffee.")).toBeNull();
  });
});

function RealScenarioHarness() {
  const [progress, setProgress] = useState<Progress>(createInitialProgress);
  const [open, setOpen] = useState(true);
  return (
    <>
      <output aria-label="累计经验">{progress.xp}</output>
      <output aria-label="收藏表达数量">
        {Object.keys(progress.reviews).length}
      </output>
      <button onClick={() => setOpen(true)}>重新打开情景</button>
      {open && (
        <ScenarioPlayer
          scenario={scenarios[0]}
          progress={progress}
          onClose={() => setOpen(false)}
          notify={() => {}}
          onAnswer={async (id, answer) => {
            const result = submitActivityAnswer(progress, id, answer);
            setProgress(result.progress);
            return result;
          }}
          onRestart={async (id) => {
            setProgress(restartActivity(progress, id));
            return true;
          }}
        />
      )}
    </>
  );
}

async function completeRealCafe() {
  for (const [index, step] of scenarios[0].steps.entries()) {
    if (step.acceptedAnswers)
      fireEvent.change(screen.getByLabelText("用英语回应"), {
        target: { value: step.acceptedAnswers[1] },
      });
    else
      fireEvent.click(
        screen.getByRole("button", {
          name: step.options.find((option) => option.correct)!.text,
        }),
      );
    fireEvent.click(screen.getByRole("button", { name: "确认回应" }));
    if (index < scenarios[0].steps.length - 1) {
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "继续对话" })).toBeTruthy(),
      );
      fireEvent.click(screen.getByRole("button", { name: "继续对话" }));
    }
  }
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "这段对话，你做到了。" }),
    ).toBeTruthy(),
  );
}

it("real cafe dialogue accepts a natural alternative and replay cannot duplicate its reward", async () => {
  render(<RealScenarioHarness />);
  await completeRealCafe();
  expect(screen.getByText("+20 XP", { exact: true })).toBeTruthy();
  expect(screen.getByLabelText("累计经验").textContent).toBe("20");
  expect(screen.getByLabelText("收藏表达数量").textContent).toBe(
    String(scenarios[0].phraseIds.length),
  );
  fireEvent.click(screen.getByRole("button", { name: "再练一次" }));
  await waitFor(() =>
    expect(screen.getByText(scenarios[0].steps[0].line)).toBeTruthy(),
  );
  await completeRealCafe();
  expect(screen.getByText("+0 XP", { exact: true })).toBeTruthy();
  expect(screen.getByLabelText("累计经验").textContent).toBe("20");
});
