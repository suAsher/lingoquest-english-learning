import { afterEach, expect, it, vi } from "vitest";
import { useState } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import ConversationSession from "./ConversationSession";
import ConversationHome from "./ConversationHome";
import ConversationWeek from "./ConversationWeek";
import {
  applyConversationAction,
  createConversationState,
  getCurrentConversationTurn,
} from "./engine";
import type { ConversationAction, ConversationState } from "./types";
import { playConversationAudio, stopConversationAudio } from "./audio";
import { saveRecording } from "../recordings/storage";
vi.mock("./audio", () => ({
  playConversationAudio: vi.fn(),
  stopConversationAudio: vi.fn(),
}));
vi.mock("../recordings/storage", () => ({
  saveRecording: vi
    .fn()
    .mockResolvedValue({ id: "e8cb55b2-1f0c-42e3-88bc-25946bfc0318" }),
}));
vi.mock("../components/SpeakingRecorder", () => ({
  default: ({
    onSave,
  }: {
    onSave: (blob: Blob, mime: string) => Promise<boolean>;
  }) => (
    <button
      onClick={() =>
        void onSave(new Blob(["voice"], { type: "audio/webm" }), "audio/webm")
      }
    >
      保存本轮测试录音
    </button>
  ),
}));
vi.mock("./SpeechDraft", () => ({
  default: ({ onConfirm }: { onConfirm: (value: string) => void }) => (
    <button onClick={() => onConfirm("transcribed response")}>
      确认测试转写
    </button>
  ),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const first = (kind: "practice" | "baseline" = "baseline") =>
  applyConversationAction(
    createConversationState(),
    { type: "start", scenarioId: "cafe", kind },
    "2026-10-31",
  );
function Harness({
  initial = first(),
  onClose = vi.fn(),
}: {
  initial?: ConversationState;
  onClose?: () => void;
}) {
  const [state, setState] = useState(initial);
  return (
    <ConversationSession
      state={state}
      profileId="default"
      onAction={async (action) => {
        setState((current) =>
          applyConversationAction(current, action, "2026-10-31"),
        );
        return true;
      }}
      onClose={onClose}
      notify={vi.fn()}
    />
  );
}
it("hides held-out references, lets users reveal help and keeps the current partner audible", async () => {
  const state = first();
  const turn = getCurrentConversationTurn(state.active!)!;
  render(<Harness initial={state} />);
  expect(screen.queryByText(turn.choices[0].accepted[0])).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "听对方说" }));
  expect(playConversationAudio).toHaveBeenCalledWith(
    turn.partner,
    expect.any(Function),
  );
  fireEvent.click(screen.getByRole("button", { name: "给我一点提示" }));
  await screen.findByText(turn.focus);
  fireEvent.click(screen.getByRole("button", { name: "看看表达示例" }));
  await screen.findByText(turn.choices[0].accepted[0]);
});
it("saves a typed response, shows one specific feedback and continues using its chosen meaning", async () => {
  const state = first();
  const turn = getCurrentConversationTurn(state.active!)!;
  render(<Harness initial={state} />);
  fireEvent.click(screen.getByRole("button", { name: "安静打字" }));
  const input = await screen.findByLabelText("我的英语回应");
  fireEvent.change(input, { target: { value: turn.choices[0].accepted[0] } });
  await waitFor(() =>
    expect(
      (screen.getByRole("button", { name: "提交回应" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false),
  );
  fireEvent.click(screen.getByRole("button", { name: "提交回应" }));
  await screen.findByRole("region", { name: "本轮反馈" });
  expect(screen.getByText("文字 · 范例核对")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "接着聊" }));
  await screen.findByRole("button", { name: "听对方说" });
  expect(screen.queryByText(turn.partner)).toBeTruthy();
  fireEvent.click(screen.getByText("回看这段对话"));
  await waitFor(() =>
    expect(
      (screen.getByLabelText("我的英语回应") as HTMLTextAreaElement).value,
    ).toBe(""),
  );
  expect(
    within(screen.getByText("回看这段对话").parentElement!).getByText(
      turn.choices[0].accepted[0],
    ),
  ).toBeTruthy();
});
it("requires a spoken self-check and records uncertainty without fabricating automatic success", async () => {
  const state = first();
  const turn = getCurrentConversationTurn(state.active!)!;
  render(<Harness initial={state} />);
  expect(
    screen.queryByRole("button", {
      name: turn.choices[0].labelZh,
    }),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "我说完了，核对意思" }));
  await screen.findByRole("button", {
    name: turn.choices[0].labelZh,
  });
  fireEvent.click(screen.getByRole("button", { name: "还没表达清楚" }));
  await screen.findByRole("region", { name: "本轮反馈" });
  expect(screen.queryByRole("button", { name: "接着聊" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "再说一次" }));
  await screen.findByRole("button", { name: "我说完了，核对意思" });
});
it("keeps failed persistence retryable without discarding the response", async () => {
  const action = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
  const close = vi.fn();
  render(
    <ConversationSession
      state={first()}
      profileId="default"
      onAction={action}
      onClose={close}
      notify={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "安静打字" }));
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "保存并退出对话" }));
  await act(async () => {});
  expect(close).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "重试保存这一步" }));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(action).toHaveBeenCalledTimes(2);
});
it("retains recordings only on explicit save and binds them to this session and turn", async () => {
  const state = first();
  const action = vi.fn().mockResolvedValue(true);
  render(
    <ConversationSession
      state={state}
      profileId="default"
      onAction={action}
      onClose={vi.fn()}
      notify={vi.fn()}
    />,
  );
  expect(saveRecording).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "保存本轮测试录音" }));
  await waitFor(() =>
    expect(action).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "recording",
        sessionId: state.active!.id,
        nodeId: state.active!.nodeId,
        recordingId: "e8cb55b2-1f0c-42e3-88bc-25946bfc0318",
      }),
    ),
  );
  expect(saveRecording).toHaveBeenCalledWith(
    "default",
    expect.objectContaining({
      taskId: `conversation:cafe:baseline:${state.active!.id}:${state.active!.nodeId}`,
    }),
  );
});
it("pauses audio when backgrounded and can resume deliberately", async () => {
  render(<Harness />);
  act(() => window.dispatchEvent(new Event("pagehide")));
  await screen.findByText("声音已暂停，准备好后继续。");
  expect(stopConversationAudio).toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "继续当前对话" }));
  expect(screen.queryByText("声音已暂停，准备好后继续。")).toBeNull();
});
it("offers twelve concrete scenes and resumes an existing conversation", () => {
  const start = vi.fn(),
    resume = vi.fn();
  const { rerender } = render(
    <ConversationHome
      state={createConversationState()}
      onStart={start}
      onResume={resume}
    />,
  );
  const buttons = screen.getAllByRole("button", { name: /开始对话：/ });
  expect(buttons).toHaveLength(12);
  fireEvent.click(buttons[0]);
  expect(start).toHaveBeenCalledWith("cafe", "practice");
  rerender(
    <ConversationHome state={first()} onStart={start} onResume={resume} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "继续这段对话" }));
  expect(resume).toHaveBeenCalled();
});
it("starts a real baseline without claiming a week of learning already happened", () => {
  const start = vi.fn();
  render(
    <ConversationWeek
      state={createConversationState()}
      onStart={start}
      onResume={vi.fn()}
    />,
  );
  expect(screen.getByText(/第1次与第7天/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "留下第一次尝试" }));
  expect(start).toHaveBeenCalledWith("cafe", "baseline");
  expect(screen.queryByText(/提升了/)).toBeNull();
});

it("allows an unfamiliar written reply to continue only through an explicit assisted meaning check", async () => {
  const initial = first(),
    turn = getCurrentConversationTurn(initial.active!)!;
  render(<Harness initial={initial} />);
  fireEvent.click(screen.getByRole("button", { name: "安静打字" }));
  fireEvent.change(await screen.findByLabelText("我的英语回应"), {
    target: { value: "A different but possibly valid reply" },
  });
  await waitFor(() =>
    expect(
      (screen.getByRole("button", { name: "提交回应" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false),
  );
  fireEvent.click(screen.getByRole("button", { name: "提交回应" }));
  await screen.findByText(/范例无法覆盖所有说法/);
  expect(screen.queryByRole("button", { name: "接着聊" })).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: turn.choices[0].labelZh }),
  );
  await screen.findByText("用户自查");
  expect(screen.getByRole("button", { name: "接着聊" })).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", { name: `听参考：${turn.choices[0].labelZh}` }),
  );
  expect(playConversationAudio).toHaveBeenCalledWith(
    turn.choices[0].accepted[0],
    expect.any(Function),
  );
});
it("labels confirmed transcripts as transcription and does not submit recognition automatically", async () => {
  const action = vi.fn().mockResolvedValue(true);
  render(
    <ConversationSession
      state={first()}
      profileId="default"
      onAction={action}
      onClose={vi.fn()}
      notify={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByText("改用语音转文字（会结束临时录音）"));
  fireEvent.click(screen.getByRole("button", { name: "确认测试转写" }));
  await waitFor(() =>
    expect(action).toHaveBeenCalledWith(
      expect.objectContaining({ type: "draft", value: "transcribed response" }),
    ),
  );
  expect(action.mock.calls.some(([entry]) => entry.type === "submit")).toBe(
    false,
  );
  fireEvent.click(screen.getByRole("button", { name: "核对已确认的转写" }));
  await waitFor(() =>
    expect(action).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "submit",
        value: "transcribed response",
        input: "transcript",
      }),
    ),
  );
});
it.each(["met", "unsure"] as const)(
  "records spoken %s through a deliberate check",
  async (assessment) => {
    const initial = first(),
      turn = getCurrentConversationTurn(initial.active!)!;
    render(<Harness initial={initial} />);
    fireEvent.click(screen.getByRole("button", { name: "我说完了，核对意思" }));
    fireEvent.click(
      screen.getByRole("button", {
        name: assessment === "met" ? turn.choices[0].labelZh : "暂不确定",
      }),
    );
    await screen.findByRole("region", { name: "本轮反馈" });
    expect(screen.getByText("用户自查")).toBeTruthy();
    expect(Boolean(screen.queryByRole("button", { name: "接着聊" }))).toBe(
      assessment === "met",
    );
  },
);
it("retries a failed progress link without storing a second copy of the audio", async () => {
  const action = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
  render(
    <ConversationSession
      state={first()}
      profileId="default"
      onAction={action}
      onClose={vi.fn()}
      notify={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "保存本轮测试录音" }));
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "重试保存这一步" }));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(saveRecording).toHaveBeenCalledTimes(1);
  expect(action).toHaveBeenCalledTimes(2);
});
function finish(kind: "practice" | "baseline" | "followup"): ConversationState {
  let state = first(kind === "practice" ? "practice" : "baseline");
  const complete = () => {
    for (let i = 0; i < 6 && !state.active!.complete; i++) {
      const session = state.active!,
        turn = getCurrentConversationTurn(session)!,
        at = { sessionId: session.id, nodeId: session.nodeId };
      state = applyConversationAction(
        state,
        {
          ...at,
          type: "spoken",
          choiceId: turn.choices[0].id,
          assessment: "met",
        },
        session.day,
      );
      state = applyConversationAction(
        state,
        { ...at, type: "next" },
        session.day,
      );
    }
  };
  complete();
  if (kind === "followup") {
    state = applyConversationAction(
      state,
      { type: "start", scenarioId: "cafe", kind },
      "2026-11-06",
    );
    complete();
  }
  return state;
}
it.each(["practice", "baseline", "followup"] as const)(
  "shows a completed %s session with actual evidence and an exit",
  async (kind) => {
    const close = vi.fn();
    render(<Harness initial={finish(kind)} onClose={close} />);
    expect(screen.getByText("这段交流已经完成。")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "完成，回到今天" }));
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
  },
);
it("supports keyboard focus trapping, exit, and an empty-session recovery", async () => {
  const close = vi.fn();
  const { unmount } = render(
    <ConversationSession
      state={createConversationState()}
      profileId="default"
      onAction={vi.fn()}
      onClose={close}
      notify={vi.fn()}
    />,
  );
  expect(screen.getByText("选一件今天想聊的事")).toBeTruthy();
  fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "回到今天" }),
  );
  fireEvent.keyDown(document, { key: "Tab" });
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "保存并退出对话" }),
  );
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  unmount();
});
it("shows resumed draft guidance and suspends interaction under another modal", () => {
  const state = first();
  const initial = {
    ...state,
    active: { ...state.active!, draft: "saved prior response" },
  };
  const { rerender } = render(
    <ConversationSession
      state={initial}
      profileId="default"
      onAction={vi.fn()}
      onClose={vi.fn()}
      notify={vi.fn()}
    />,
  );
  expect(screen.getByText(/上次的回应草稿已保留/)).toBeTruthy();
  rerender(
    <ConversationSession
      state={initial}
      profileId="default"
      onAction={vi.fn()}
      onClose={vi.fn()}
      notify={vi.fn()}
      suspended
    />,
  );
  expect(
    screen.getByRole("dialog", { hidden: true }).hasAttribute("inert"),
  ).toBe(true);
});

it("shows an unfamiliar reply as a check rather than a proven failure, without repeating its focus", async () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole("button", { name: "安静打字" }));
  fireEvent.change(await screen.findByLabelText("我的英语回应"), {
    target: { value: "Another possible response" },
  });
  await waitFor(() =>
    expect(
      (screen.getByRole("button", { name: "提交回应" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false),
  );
  fireEvent.click(screen.getByRole("button", { name: "提交回应" }));
  await screen.findByRole("heading", { name: "对照一下这一点。" });
  const focus = getCurrentConversationTurn(first().active!)!.focus;
  expect(screen.getAllByText(focus, { exact: false })).toHaveLength(1);
});
it("keeps alternate guided phrasings behind an explicit expansion", () => {
  const state = first("practice"),
    turn = getCurrentConversationTurn(state.active!)!;
  render(<Harness initial={state} />);
  const alternate = screen.getByText(turn.choices[0].accepted[1]);
  expect(alternate.closest("details")?.open).toBe(false);
  expect(screen.getAllByText("更多说法")).toHaveLength(turn.choices.length);
});

it("switches capture modes explicitly so local recording and browser transcription never compete", () => {
  render(<Harness />);
  expect(screen.getByRole("button", { name: "保存本轮测试录音" })).toBeTruthy();
  fireEvent.click(screen.getByText("改用语音转文字（会结束临时录音）"));
  expect(screen.queryByRole("button", { name: "保存本轮测试录音" })).toBeNull();
  expect(screen.getByRole("button", { name: "确认测试转写" })).toBeTruthy();
  fireEvent.click(screen.getByText("改用语音转文字（会结束临时录音）"));
  expect(screen.getByRole("button", { name: "保存本轮测试录音" })).toBeTruthy();
});
