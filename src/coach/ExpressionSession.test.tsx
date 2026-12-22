import { afterEach, expect, it, vi } from "vitest";
import { useState } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import ExpressionSession from "./ExpressionSession";
import { applyCoachAction, createCoachState } from "./engine";
import { getCoachTask } from "./content";
import type { CoachAction, CoachState } from "./types";
import {
  playConversationAudio,
  stopConversationAudio,
} from "../conversation/audio";
vi.mock("../conversation/audio", () => ({
  playConversationAudio: vi.fn(),
  stopConversationAudio: vi.fn(),
}));
vi.mock("../components/SpeakingRecorder", () => ({
  default: ({
    onBeforeRecord,
    suspended,
  }: {
    onBeforeRecord: () => void;
    suspended: boolean;
  }) => (
    <button disabled={suspended} onClick={onBeforeRecord}>
      测试录音
    </button>
  ),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const first = () =>
  applyCoachAction(
    createCoachState(),
    { type: "start", expressionId: "request" },
    "2026-11-06",
  );
function Harness({
  initial = first(),
  fail,
  onClose = vi.fn(),
  onState,
}: {
  initial?: CoachState;
  fail?: (a: CoachAction) => boolean;
  onClose?: () => void;
  onState?: (s: CoachState) => void;
}) {
  const [state, setState] = useState(initial);
  return (
    <ExpressionSession
      state={state}
      onClose={onClose}
      notify={vi.fn()}
      onAction={async (action) => {
        if (fail?.(action)) return false;
        setState((before) => {
          const next = applyCoachAction(before, action, "2026-11-06");
          onState?.(next);
          return next;
        });
        return true;
      }}
    />
  );
}
async function write(value: string) {
  // Let the queued modality change and its draft reset finish before typing.
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "安静打字" }));
  });
  const input = await screen.findByRole("textbox", { name: "我的英语回应" });
  fireEvent.change(input, { target: { value } });
  expect((input as HTMLTextAreaElement).value).toBe(value);
  await waitFor(() =>
    expect(
      (screen.getByRole("button", { name: "提交回应" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false),
  );
  fireEvent.click(screen.getByRole("button", { name: "提交回应" }));
}
it("keeps reference hidden, records a real typed answer, then completes explicitly", async () => {
  const initial = first(),
    task = getCoachTask(initial.active!.taskId)!;
  let current = initial;
  render(
    <Harness
      initial={initial}
      onState={(s) => {
        current = s;
      }}
    />,
  );
  expect(screen.queryByText(task.accepted[0], { exact: true })).toBeNull();
  await write(task.accepted[0]);
  await screen.findByRole("region", { name: "表达反馈" });
  expect(current.active!.feedback?.source).toBe("text");
  fireEvent.click(screen.getByRole("button", { name: "完成这次练习" }));
  await screen.findByText("这次表达已经留下。");
  expect(current.active!.complete).toBe(true);
});
it("unknown wording stays pending and needs an explicit self-check", async () => {
  let current = first();
  render(
    <Harness
      onState={(s) => {
        current = s;
      }}
    />,
  );
  await write("A wholly different answer.");
  await screen.findByText("这次先对照意思。");
  expect(screen.queryByRole("button", { name: "完成这次练习" })).toBeNull();
  expect(current.active!.feedback?.status).toBe("unverified");
  fireEvent.click(screen.getByRole("button", { name: "对照后，我表达清楚了" }));
  await waitFor(() => expect(current.active!.feedback?.source).toBe("self"));
  expect(screen.getByText("自查记录")).toBeTruthy();
});
it("reveals help in stages and stops sample audio before recording", async () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole("button", { name: "测试录音" }));
  expect(stopConversationAudio).toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "给我一点提示" }));
  await screen.findByRole("button", { name: "看看表达示例" });
  fireEvent.click(screen.getByRole("button", { name: "看看表达示例" }));
  await screen.findByRole("button", { name: "听表达示例" });
  fireEvent.click(screen.getByRole("button", { name: "听表达示例" }));
  expect(playConversationAudio).toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "我说完了，核对意思" }));
  fireEvent.click(screen.getByRole("button", { name: "我表达清楚了" }));
  await screen.findByRole("button", { name: "完成这次练习" });
  expect(screen.getByText(/使用过提示/)).toBeTruthy();
});
it("retains failed response, blocks exit and retries exact work", async () => {
  let fail = true;
  const close = vi.fn();
  render(<Harness onClose={close} fail={(a) => a.type === "submit" && fail} />);
  const expected = getCoachTask(first().active!.taskId)!.accepted[0];
  await write(expected);
  await screen.findByRole("alert");
  expect(
    (
      screen.getByRole("textbox", {
        name: "我的英语回应",
      }) as HTMLTextAreaElement
    ).value,
  ).toBe(expected);
  fireEvent.click(screen.getByRole("button", { name: "保存并退出表达练习" }));
  await act(async () => {});
  expect(close).not.toHaveBeenCalled();
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "重试保存这一步" }));
  await screen.findByRole("region", { name: "表达反馈" });
  expect(screen.queryByRole("alert")).toBeNull();
});
it("suspends controls on update and resumes without losing the current task", async () => {
  render(<Harness />);
  const waitUntil = vi.fn();
  act(() =>
    window.dispatchEvent(
      new CustomEvent("lingoquest:prepare-update", { detail: { waitUntil } }),
    ),
  );
  expect(waitUntil).toHaveBeenCalledOnce();
  expect(
    (screen.getByRole("button", { name: "听对方说" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "继续当前表达" }));
  expect(
    (screen.getByRole("button", { name: "听对方说" }) as HTMLButtonElement)
      .disabled,
  ).toBe(false);
});
it("shows an empty state with a working exit and stops on unmount", () => {
  const close = vi.fn();
  const view = render(
    <ExpressionSession onAction={vi.fn()} onClose={close} notify={vi.fn()} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "回到今天" }));
  view.unmount();
  expect(stopConversationAudio).toHaveBeenCalled();
});
it("handles unsure speech, lets the learner retry with honest help and exits after completion", async () => {
  const close = vi.fn();
  let current = first();
  render(
    <Harness
      onClose={close}
      onState={(s) => {
        current = s;
      }}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "听对方说" }));
  expect(playConversationAudio).toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "我说完了，核对意思" }));
  fireEvent.click(screen.getByRole("button", { name: "我还不确定" }));
  await screen.findByText("这次先对照意思。");
  fireEvent.click(screen.getByRole("button", { name: "听参考表达" }));
  fireEvent.click(screen.getByRole("button", { name: "再练一次" }));
  await screen.findByRole("button", { name: "我说完了，核对意思" });
  fireEvent.click(screen.getByRole("button", { name: "我说完了，核对意思" }));
  fireEvent.click(screen.getByRole("button", { name: "我需要重练" }));
  await screen.findByText("再试着说清楚这一点。");
  expect(screen.queryByRole("button", { name: "完成这次练习" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "再练一次" }));
  await screen.findByRole("button", { name: "我说完了，核对意思" });
  fireEvent.click(screen.getByRole("button", { name: "我说完了，核对意思" }));
  fireEvent.click(screen.getByRole("button", { name: "我表达清楚了" }));
  await screen.findByRole("button", { name: "完成这次练习" });
  fireEvent.click(screen.getByRole("button", { name: "完成这次练习" }));
  await screen.findByText("这次表达已经留下。");
  expect(current.active?.feedback).toMatchObject({
    source: "self",
    hints: 2,
    retries: 2,
  });
  fireEvent.click(screen.getByRole("button", { name: "完成，回到今天" }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
});
it("suspends its dialog and restores a persisted quiet draft", async () => {
  const initial = first();
  initial.active = {
    ...initial.active!,
    modality: "write",
    draft: "My saved reply",
  };
  const props = {
    state: initial,
    onAction: vi.fn().mockResolvedValue(true),
    onClose: vi.fn(),
    notify: vi.fn(),
  };
  const view = render(<ExpressionSession {...props} />);
  expect(
    (
      screen.getByRole("textbox", {
        name: "我的英语回应",
      }) as HTMLTextAreaElement
    ).value,
  ).toBe("My saved reply");
  fireEvent.click(screen.getByRole("button", { name: "开口练习" }));
  await waitFor(() =>
    expect(props.onAction).toHaveBeenCalledWith({
      type: "modality",
      value: "speak",
      sessionId: initial.active!.id,
    }),
  );
  view.rerender(<ExpressionSession {...props} suspended />);
  expect(
    view.container.querySelector("[role=dialog]")?.hasAttribute("inert"),
  ).toBe(true);
});
it("waits for the real action promise before allowing Escape to close", async () => {
  let resolve: (value: boolean) => void = () => {};
  const pending = new Promise<boolean>((r) => {
    resolve = r;
  });
  const close = vi.fn();
  render(
    <ExpressionSession
      state={first()}
      onAction={() => pending}
      onClose={close}
      notify={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "给我一点提示" }));
  fireEvent.keyDown(document, { key: "Escape" });
  await act(async () => {});
  expect(close).not.toHaveBeenCalled();
  await act(async () => resolve(true));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
});
it("shows one concrete focus after uncertainty without repeating the same explanation", async () => {
  const focus = getCoachTask(first().active!.taskId)!.focus;
  render(<Harness />);
  fireEvent.click(screen.getByRole("button", { name: "我说完了，核对意思" }));
  fireEvent.click(screen.getByRole("button", { name: "我还不确定" }));
  await screen.findByRole("region", { name: "表达反馈" });
  expect(
    screen.getAllByText(
      (_, element) =>
        element?.tagName === "P" && element.textContent!.includes(focus),
    ),
  ).toHaveLength(1);
});
