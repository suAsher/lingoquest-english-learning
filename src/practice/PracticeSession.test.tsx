import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import PracticeSession from "./PracticeSession";
import { practiceUnits } from "./content";
import type { PracticeState } from "./types";
import {
  playPracticeAudio,
  playPracticeSequence,
  stopPracticeAudio,
} from "./audio";
import { saveRecording } from "../recordings/storage";

vi.mock("./audio", () => ({
  playPracticeAudio: vi.fn(),
  playPracticeSequence: vi.fn().mockResolvedValue(true),
  stopPracticeAudio: vi.fn(),
}));
vi.mock("../recordings/storage", () => ({
  saveRecording: vi.fn().mockResolvedValue({ id: "sample" }),
}));
vi.mock("../components/SpeakingRecorder", () => ({
  default: ({
    onSave,
  }: {
    onSave: (blob: Blob, mime: string) => Promise<boolean>;
  }) => (
    <button
      onClick={() =>
        void onSave(new Blob(["audio"], { type: "audio/webm" }), "audio/webm")
      }
    >
      保存测试录音
    </button>
  ),
}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function state(
  kind: "listen" | "guided" | "challenge" = "challenge",
): PracticeState {
  const unit = practiceUnits[0],
    turn = kind === "guided" ? unit.guided[0] : unit.challenge[0];
  return {
    sequence: 1,
    attemptSequence: 0,
    attempts: [],
    completed: {},
    reviews: {},
    exposures: {},
    practiceDays: [],
    active: {
      id: 1,
      unitId: unit.id,
      contentVersion: 1,
      mode: "full",
      day: "2026-10-30",
      index: 0,
      complete: false,
      modality: "write",
      hintLevel: kind === "guided" ? 2 : 0,
      subtitles: false,
      draft: "",
      feedback: null,
      steps: [
        {
          id: kind === "listen" ? "listen" : turn.id,
          kind,
          phraseId: turn.phraseId,
          ...(kind === "listen" ? {} : { turn }),
        },
      ],
    },
  };
}
const props = () => ({
  onAction: vi.fn().mockResolvedValue(true),
  onExit: vi.fn(),
  notify: vi.fn(),
  profileId: "default",
});

it("keeps challenge examples hidden until a persisted hint", async () => {
  const p = props(),
    s = state();
  const view = render(<PracticeSession {...p} state={s} />);
  expect(screen.getByRole("dialog", { name: "生活口语练习" })).toBeTruthy();
  expect(screen.queryByText(s.active!.steps[0].turn!.accepted[0])).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "给我一点提示" }));
  await waitFor(() =>
    expect(p.onAction).toHaveBeenCalledWith(
      expect.objectContaining({ type: "hint", level: 1 }),
    ),
  );
  view.rerender(
    <PracticeSession
      {...p}
      state={{ ...s, active: { ...s.active!, hintLevel: 1 } }}
    />,
  );
  expect(screen.getByRole("button", { name: "看看表达示例" })).toBeTruthy();
});

it("persists a draft and sends the actual written response", async () => {
  const p = props();
  render(<PracticeSession {...p} state={state()} />);
  fireEvent.change(screen.getByRole("textbox", { name: "我的英语回应" }), {
    target: { value: "Hello, my name is Lin." },
  });
  await waitFor(() =>
    expect(p.onAction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "draft",
        value: "Hello, my name is Lin.",
      }),
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "提交回应" }));
  await waitFor(() =>
    expect(p.onAction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "submit",
        value: "Hello, my name is Lin.",
      }),
    ),
  );
});

it("restores the saved response on reload", () => {
  const s = state();
  s.active = { ...s.active!, draft: "My name is Mei." };
  render(<PracticeSession {...props()} state={s} />);
  expect(
    (
      screen.getByRole("textbox", {
        name: "我的英语回应",
      }) as HTMLTextAreaElement
    ).value,
  ).toBe("My name is Mei.");
});

it("does not reveal the transcript before the learner requests subtitles", async () => {
  const p = props(),
    s = state("listen");
  render(<PracticeSession {...p} state={s} />);
  expect(screen.queryByText(practiceUnits[0].dialogue[0].en)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "展开对照字幕" }));
  await waitFor(() =>
    expect(p.onAction).toHaveBeenCalledWith(
      expect.objectContaining({ type: "subtitles" }),
    ),
  );
});

it("lets speaking be self-checked without pretending to recognise speech", async () => {
  const p = props(),
    s = state();
  s.active = { ...s.active!, modality: "speak" };
  render(<PracticeSession {...p} state={s} />);
  expect(screen.getByText(/本轮由你自查/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "我说清楚了" }));
  await waitFor(() =>
    expect(p.onAction).toHaveBeenCalledWith(
      expect.objectContaining({ type: "submit", assessment: "met" }),
    ),
  );
});

it("offers a specific self-check for an unmatched answer", async () => {
  const p = props(),
    s = state();
  s.active = {
    ...s.active!,
    feedback: {
      source: "unverified",
      success: null,
      message: "请对照后自查。",
      needsAssessment: true,
    },
  };
  render(<PracticeSession {...p} state={s} />);
  expect(screen.getByText(s.active!.steps[0].turn!.accepted[0])).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "对照后，意思表达完整" }));
  await waitFor(() =>
    expect(p.onAction).toHaveBeenCalledWith(
      expect.objectContaining({ type: "assess", assessment: "met" }),
    ),
  );
});

it("keeps a failed save visible and does not exit", async () => {
  const p = props();
  p.onAction.mockResolvedValue(false);
  render(<PracticeSession {...p} state={state()} />);
  fireEvent.change(screen.getByRole("textbox", { name: "我的英语回应" }), {
    target: { value: "unsaved" },
  });
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "保存并退出练习" }));
  await act(async () => {});
  expect(p.onExit).not.toHaveBeenCalled();
});

it("serializes fast typing and waits for the final save before exit", async () => {
  const p = props();
  let release: (value: boolean) => void = () => {};
  p.onAction.mockImplementationOnce(
    () =>
      new Promise<boolean>((resolve) => {
        release = resolve;
      }),
  );
  render(<PracticeSession {...p} state={state()} />);
  const input = screen.getByRole("textbox", { name: "我的英语回应" });
  fireEvent.change(input, { target: { value: "My" } });
  fireEvent.change(input, { target: { value: "My name is Lin." } });
  fireEvent.keyDown(document, { key: "Escape" });
  await act(async () => {});
  expect(p.onExit).not.toHaveBeenCalled();
  expect(p.onAction).toHaveBeenCalledTimes(1);
  await act(async () => {
    release(true);
  });
  await waitFor(() => expect(p.onExit).toHaveBeenCalledOnce());
  expect(p.onAction.mock.calls[1][0]).toMatchObject({
    type: "draft",
    value: "My name is Lin.",
  });
});

it("restores focus, traps Tab in both directions and exits with Escape", async () => {
  const opener = document.createElement("button");
  document.body.append(opener);
  opener.focus();
  const p = props(),
    view = render(<PracticeSession {...p} state={state()} />);
  const dialog = screen.getByRole("dialog", { name: "生活口语练习" });
  expect(document.activeElement).toBe(dialog);
  fireEvent.keyDown(document, { key: "Tab" });
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "保存并退出练习" }),
  );
  fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
  expect(document.activeElement).not.toBe(
    screen.getByRole("button", { name: "保存并退出练习" }),
  );
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(p.onExit).toHaveBeenCalled());
  view.unmount();
  expect(document.activeElement).toBe(opener);
  opener.remove();
});

it("pauses on hidden and update events and resumes deliberately", () => {
  render(<PracticeSession {...props()} state={state()} />);
  fireEvent(window, new Event("lingoquest:prepare-update"));
  expect(stopPracticeAudio).toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "继续当前练习" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "继续当前练习" }));
  expect(screen.queryByRole("button", { name: "继续当前练习" })).toBeNull();
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  fireEvent(document, new Event("visibilitychange"));
  expect(screen.getByRole("button", { name: "继续当前练习" })).toBeTruthy();
});

it("makes suspended dialogs inert and ignores Escape", async () => {
  const p = props();
  const view = render(<PracticeSession {...p} state={state()} suspended />);
  expect(
    screen.getByRole("dialog", { name: "生活口语练习" }).hasAttribute("inert"),
  ).toBe(true);
  fireEvent.keyDown(document, { key: "Escape" });
  await act(async () => {});
  expect(p.onExit).not.toHaveBeenCalled();
  view.rerender(<PracticeSession {...p} state={state()} />);
  expect(screen.getByRole("button", { name: "继续当前练习" })).toBeTruthy();
});

it("shows errors for rejected saves and can retry the current response", async () => {
  const p = props();
  p.onAction.mockRejectedValueOnce(new Error("quota"));
  render(<PracticeSession {...p} state={state()} />);
  fireEvent.change(screen.getByRole("textbox", { name: "我的英语回应" }), {
    target: { value: "My response" },
  });
  await screen.findByRole("alert");
  expect(p.notify).toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "重试保存这一步" }));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(p.onAction).toHaveBeenLastCalledWith(
    expect.objectContaining({ value: "My response" }),
  );
});

it("keeps pure-listening submission disabled when playback could not complete", async () => {
  const p = props();
  vi.mocked(playPracticeSequence).mockResolvedValueOnce(false);
  render(<PracticeSession {...p} state={state("listen")} />);
  fireEvent.click(screen.getByRole("button", { name: "播放完整对话" }));
  fireEvent.click(
    screen.getByRole("radio", { name: practiceUnits[0].listen.answer }),
  );
  await act(async () => {});
  expect(
    (screen.getByRole("button", { name: "提交理解" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "展开对照字幕" }));
  await waitFor(() =>
    expect(p.onAction).toHaveBeenCalledWith(
      expect.objectContaining({ type: "subtitles" }),
    ),
  );
});

it("plays slow dialogue, allows comprehension response and plays individual lines", async () => {
  const p = props(),
    s = state("listen");
  s.active = { ...s.active!, subtitles: true };
  Object.defineProperty(window, "speechSynthesis", {
    configurable: true,
    value: { cancel: vi.fn() },
  });
  render(<PracticeSession {...p} state={s} />);
  fireEvent.click(screen.getByRole("button", { name: "放慢一点" }));
  fireEvent.click(screen.getByRole("button", { name: "播放完整对话" }));
  expect(playPracticeSequence).toHaveBeenCalledWith(
    practiceUnits[0].dialogue.map((line) => line.en),
    p.notify,
    true,
  );
  fireEvent.click(screen.getByRole("button", { name: "听第 1 句" }));
  expect(playPracticeAudio).toHaveBeenCalledWith(
    practiceUnits[0].dialogue[0].en,
    p.notify,
    true,
  );
  fireEvent.click(
    screen.getByRole("radio", { name: practiceUnits[0].listen.answer }),
  );
  fireEvent.click(screen.getByRole("button", { name: "提交理解" }));
  await waitFor(() =>
    expect(p.onAction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "submit",
        value: practiceUnits[0].listen.answer,
      }),
    ),
  );
});

it("shows guided models, can play them and can change response modality", async () => {
  const p = props(),
    s = state("guided");
  render(<PracticeSession {...p} state={s} />);
  fireEvent.click(screen.getByRole("button", { name: "听示例" }));
  expect(playPracticeAudio).toHaveBeenCalledWith(
    s.active!.steps[0].turn!.accepted[0],
    p.notify,
  );
  fireEvent.click(screen.getByRole("button", { name: "听对方说" }));
  expect(playPracticeAudio).toHaveBeenCalledWith(
    s.active!.steps[0].turn!.partner,
    p.notify,
  );
  fireEvent.click(screen.getByRole("button", { name: "开口练习" }));
  await waitFor(() =>
    expect(p.onAction).toHaveBeenCalledWith(
      expect.objectContaining({ type: "modality", value: "speak" }),
    ),
  );
});

it("saves a selected spoken sample with its profile and task", async () => {
  const p = props(),
    s = state();
  s.active = { ...s.active!, modality: "speak" };
  render(<PracticeSession {...p} state={s} />);
  fireEvent.click(screen.getByRole("button", { name: "保存测试录音" }));
  await waitFor(() =>
    expect(saveRecording).toHaveBeenCalledWith(
      "default",
      expect.objectContaining({
        taskId: s.active!.steps[0].id,
        mime: "audio/webm",
      }),
    ),
  );
  expect(p.onAction).not.toHaveBeenCalled();
});

it("records uncertain spoken responses without a success claim", async () => {
  const p = props(),
    s = state();
  s.active = { ...s.active!, modality: "speak" };
  render(<PracticeSession {...p} state={s} />);
  fireEvent.click(screen.getByRole("button", { name: "暂不确定" }));
  await waitFor(() =>
    expect(p.onAction).toHaveBeenCalledWith(
      expect.objectContaining({ type: "submit", assessment: "unsure" }),
    ),
  );
});

it("lets the learner retry a difficult feedback step or continue", async () => {
  const p = props(),
    s = state();
  s.active = {
    ...s.active!,
    feedback: {
      source: "self",
      success: false,
      needsAssessment: false,
      message: "需要再练",
    },
  };
  render(<PracticeSession {...p} state={s} />);
  expect(
    screen.getByText(s.active!.steps[0].turn!.omission.reason),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "再试一次" }));
  await waitFor(() =>
    expect(p.onAction).toHaveBeenCalledWith(
      expect.objectContaining({ type: "retry" }),
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "继续练习" }));
  await waitFor(() =>
    expect(p.onAction).toHaveBeenCalledWith(
      expect.objectContaining({ type: "next" }),
    ),
  );
});

it("shows complete-session evidence and a clear return action", async () => {
  const p = props(),
    s = state();
  s.active = { ...s.active!, complete: true, mode: "quick" };
  s.attempts = [
    {
      id: 1,
      sessionId: 1,
      unitId: s.active.unitId,
      contentVersion: 1,
      stepId: s.active.steps[0].id,
      phraseId: s.active.steps[0].phraseId,
      kind: "challenge",
      day: "2026-10-30",
      modality: "speak",
      hints: 0,
      source: "self",
      success: true,
      response: "",
      retained: false,
    },
  ];
  render(<PracticeSession {...p} state={s} />);
  expect(screen.getByText("2 分钟小练习")).toBeTruthy();
  expect(screen.getByText("用户自评")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "完成，回到今天" }));
  await waitFor(() => expect(p.onExit).toHaveBeenCalled());
});

it("handles an absent session without claiming learning progress", async () => {
  const p = props();
  render(<PracticeSession {...p} />);
  fireEvent.click(screen.getByRole("button", { name: "回到今天" }));
  await waitFor(() => expect(p.onExit).toHaveBeenCalled());
});

it("links a finished quick review directly to the new daily goal", () => {
  const s = state();
  s.active = { ...s.active!, complete: true, mode: "review" };
  const onContinue = vi.fn();
  render(<PracticeSession {...props()} state={s} onContinue={onContinue} />);
  fireEvent.click(screen.getByRole("button", { name: "继续今天的新目标" }));
  expect(onContinue).toHaveBeenCalledOnce();
});

it("persists a second-level hint and can return to quiet writing", async () => {
  const p = props(),
    s = state();
  s.active = { ...s.active!, hintLevel: 1, modality: "speak" };
  render(<PracticeSession {...p} state={s} />);
  fireEvent.click(screen.getByRole("button", { name: "看看表达示例" }));
  await waitFor(() =>
    expect(p.onAction).toHaveBeenCalledWith(
      expect.objectContaining({ type: "hint", level: 2 }),
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "安静打字" }));
  await waitFor(() =>
    expect(p.onAction).toHaveBeenCalledWith(
      expect.objectContaining({ type: "modality", value: "write" }),
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "还需要练" }));
  await waitFor(() =>
    expect(p.onAction).toHaveBeenCalledWith(
      expect.objectContaining({ type: "submit", assessment: "retry" }),
    ),
  );
});

it("offers uncertainty and retry self-checks after unmatched text", async () => {
  const p = props(),
    s = state();
  s.active = {
    ...s.active!,
    feedback: {
      source: "unverified",
      success: null,
      message: "请对照",
      needsAssessment: true,
    },
  };
  render(<PracticeSession {...p} state={s} />);
  fireEvent.click(screen.getByRole("button", { name: "暂不确定" }));
  await waitFor(() =>
    expect(p.onAction).toHaveBeenCalledWith(
      expect.objectContaining({ type: "assess", assessment: "unsure" }),
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "还需要练" }));
  await waitFor(() =>
    expect(p.onAction).toHaveBeenCalledWith(
      expect.objectContaining({ type: "assess", assessment: "retry" }),
    ),
  );
});

it("distinguishes checked response from self-report consequences", async () => {
  const p = props(),
    s = state();
  s.active = {
    ...s.active!,
    feedback: {
      source: "answer",
      success: true,
      message: "回应已核对",
      needsAssessment: false,
    },
  };
  const view = render(<PracticeSession {...p} state={s} />);
  expect(screen.getByText("本题核对")).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", {
      name: `听参考：${s.active.steps[0].turn!.accepted[0]}`,
    }),
  );
  expect(playPracticeAudio).toHaveBeenCalledWith(
    s.active.steps[0].turn!.accepted[0],
    p.notify,
  );
  view.rerender(
    <PracticeSession
      {...p}
      state={{
        ...s,
        active: {
          ...s.active,
          feedback: { ...s.active.feedback!, source: "self" },
        },
      }}
    />,
  );
  expect(screen.getByText(/^按你的确认，/)).toBeTruthy();
});

it.each(["听懂了需要的信息", practiceUnits[0].listen.explanation])(
  "shows comprehension explanation once when feedback is %s",
  (message) => {
    const s = state("listen");
    s.active = {
      ...s.active!,
      feedback: {
        source: "answer",
        success: true,
        message,
        needsAssessment: false,
      },
    };
    render(<PracticeSession {...props()} state={s} />);
    expect(
      screen.getAllByText(practiceUnits[0].listen.explanation),
    ).toHaveLength(1);
    expect(screen.getByRole("status").textContent).toBe(message);
    expect(screen.queryByText("两种参考表达")).toBeNull();
  },
);

it("stops a playing dialogue and avoids enabling completion for cancelled playback", async () => {
  let resolve: (value: boolean) => void = () => {};
  vi.mocked(playPracticeSequence).mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  render(<PracticeSession {...props()} state={state("listen")} />);
  fireEvent.click(screen.getByRole("button", { name: "播放完整对话" }));
  fireEvent.click(screen.getByRole("button", { name: "停止播放" }));
  expect(stopPracticeAudio).toHaveBeenCalled();
  await act(async () => resolve(false));
  expect(screen.queryByRole("button", { name: "停止播放" })).toBeNull();
});

it("finishes pending saves safely even when the component is removed", async () => {
  const p = props();
  let release: (value: boolean) => void = () => {};
  p.onAction.mockImplementationOnce(
    () =>
      new Promise<boolean>((resolve) => {
        release = resolve;
      }),
  );
  const view = render(<PracticeSession {...p} state={state()} />);
  fireEvent.change(screen.getByRole("textbox", { name: "我的英语回应" }), {
    target: { value: "saved in order" },
  });
  await act(async () => {});
  view.unmount();
  await act(async () => release(true));
  expect(p.onExit).not.toHaveBeenCalled();
});

it("does not report stale save errors after the session unmounts", async () => {
  const p = props();
  let reject: (error: Error) => void = () => {};
  p.onAction.mockImplementationOnce(
    () =>
      new Promise<boolean>((_, fail) => {
        reject = fail;
      }),
  );
  const view = render(<PracticeSession {...p} state={state()} />);
  fireEvent.change(screen.getByRole("textbox", { name: "我的英语回应" }), {
    target: { value: "pending" },
  });
  await act(async () => {});
  view.unmount();
  await act(async () => reject(new Error("quota")));
  expect(p.notify).not.toHaveBeenCalled();
});

it("allows normal Tab movement inside the modal and wraps from its last control", () => {
  render(<PracticeSession {...props()} state={state("guided")} />);
  const first = screen.getByRole("button", { name: "保存并退出练习" });
  const hint = screen.getByRole("button", { name: "听示例" });
  hint.focus();
  fireEvent.keyDown(document, { key: "Tab" });
  expect(document.activeElement).toBe(hint);
  fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
  expect(document.activeElement).toBe(hint);
  const area = screen.getByRole("textbox", { name: "我的英语回应" });
  area.focus();
  fireEvent.keyDown(document, { key: "Tab" });
  expect(document.activeElement).toBe(first);
  fireEvent(document, new Event("visibilitychange"));
  expect(screen.queryByRole("button", { name: "继续当前练习" })).toBeNull();
});
