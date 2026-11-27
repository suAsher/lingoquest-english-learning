import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import ConversationHome from "./ConversationHome";
import ConversationWeek from "./ConversationWeek";
import ConversationRecordings from "./ConversationRecordings";
import { getRecording } from "../recordings/storage";
import {
  applyConversationAction,
  createConversationState,
  getCurrentConversationTurn,
} from "./engine";
import type { ConversationState, ConversationKind } from "./types";
vi.mock("../recordings/storage", () => ({ getRecording: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
function completed(
  kind: ConversationKind = "baseline",
  state = createConversationState(),
  day = "2026-10-31",
) {
  let s = applyConversationAction(
    state,
    { type: "start", scenarioId: "cafe", kind },
    day,
  );
  for (let i = 0; i < 6 && !s.active?.complete; i++) {
    const session = s.active!,
      turn = getCurrentConversationTurn(session)!;
    const at = { sessionId: session.id, nodeId: session.nodeId };
    s = applyConversationAction(
      s,
      {
        ...at,
        type: "spoken",
        choiceId: turn.choices[0].id,
        assessment: "met",
      },
      day,
    );
    s = applyConversationAction(s, { ...at, type: "next" }, day);
  }
  return s;
}
it("shows the actual week dates and cannot start a followup early", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-01T12:00:00"));
  render(
    <ConversationWeek
      state={completed()}
      onStart={vi.fn()}
      onResume={vi.fn()}
    />,
  );
  expect(screen.getByText(/2026-11-06 开始第7天回访/)).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "开始第7天的新情境" }),
  ).toBeNull();
  expect(screen.getByRole("region", { name: "第一次尝试" })).toBeTruthy();
});
it("offers the same scene on day7 and shows both honest source summaries after completion", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-06T12:00:00"));
  const initial = completed(),
    start = vi.fn();
  const { rerender } = render(
    <ConversationWeek state={initial} onStart={start} onResume={vi.fn()} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "开始第7天的新情境" }));
  expect(start).toHaveBeenCalledWith("cafe", "followup");
  rerender(
    <ConversationWeek
      state={completed("followup", initial, "2026-11-06")}
      onStart={start}
      onResume={vi.fn()}
    />,
  );
  expect(screen.getByRole("region", { name: "第7天回访" })).toBeTruthy();
  expect(screen.getByText(/两次尝试都已记录/)).toBeTruthy();
  expect(screen.queryByText(/流利度/)).toBeNull();
});
it("resumes the correct in-progress checkpoint and avoids overwriting another ongoing scene", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-06T12:00:00"));
  const resume = vi.fn();
  const baseline = applyConversationAction(
    createConversationState(),
    { type: "start", scenarioId: "cafe", kind: "baseline" },
    "2026-11-06",
  );
  const { rerender } = render(
    <ConversationWeek state={baseline} onStart={vi.fn()} onResume={resume} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "继续第一次尝试" }));
  expect(resume).toHaveBeenCalledOnce();
  const follow = applyConversationAction(
    completed(),
    { type: "start", scenarioId: "cafe", kind: "followup" },
    "2026-11-06",
  );
  rerender(
    <ConversationWeek state={follow} onStart={vi.fn()} onResume={resume} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "继续第7天回访" }));
  expect(resume).toHaveBeenCalledTimes(2);
  const busy = applyConversationAction(
    completed(),
    { type: "start", scenarioId: "directions", kind: "practice" },
    "2026-11-06",
  );
  rerender(
    <ConversationWeek state={busy} onStart={vi.fn()} onResume={resume} />,
  );
  expect(
    (
      screen.getByRole("button", {
        name: "开始第7天的新情境",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
});
it("lets the learner choose the baseline goal and provides a visible week entry", () => {
  const start = vi.fn(),
    week = vi.fn();
  const { unmount } = render(
    <ConversationWeek onStart={start} onResume={vi.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("这周想练的场景"), {
    target: { value: "directions" },
  });
  fireEvent.click(screen.getByRole("button", { name: "留下第一次尝试" }));
  expect(start).toHaveBeenCalledWith("directions", "baseline");
  unmount();
  render(<ConversationHome onStart={start} onResume={vi.fn()} onWeek={week} />);
  fireEvent.click(screen.getByRole("button", { name: "看看一周对照计划" }));
  expect(week).toHaveBeenCalledOnce();
});
const recordingSession = () => ({
  ...completed().active!,
  recordings: [
    { nodeId: "order", recordingId: "e8cb55b2-1f0c-42e3-88bc-25946bfc0318" },
  ],
});
it("handles missing audio without erasing the written week evidence", async () => {
  vi.mocked(getRecording).mockResolvedValue(null);
  render(
    <ConversationRecordings profileId="default" session={recordingSession()} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "回听第 1 段" }));
  await screen.findByText(/当前设备找不到这段录音/);
  expect(getRecording).toHaveBeenCalledWith(
    "default",
    "e8cb55b2-1f0c-42e3-88bc-25946bfc0318",
  );
});
it("stops and releases week replay when a modal suspends it or the profile changes", async () => {
  vi.stubGlobal("URL", {
    createObjectURL: vi.fn().mockReturnValue("blob:sample"),
    revokeObjectURL: vi.fn(),
  });
  const pause = vi
    .spyOn(HTMLMediaElement.prototype, "pause")
    .mockImplementation(() => {});
  vi.mocked(getRecording).mockResolvedValue({
    blob: new Blob(["x"]),
  } as Awaited<ReturnType<typeof getRecording>>);
  const props = { profileId: "default", session: recordingSession() };
  const { rerender, unmount } = render(<ConversationRecordings {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "回听第 1 段" }));
  await screen.findByLabelText("一周对照录音");
  rerender(<ConversationRecordings {...props} suspended />);
  expect(pause).toHaveBeenCalled();
  expect(
    (screen.getByRole("button", { name: "回听第 1 段" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  rerender(<ConversationRecordings {...props} profileId="another" />);
  await waitFor(() =>
    expect(screen.queryByLabelText("一周对照录音")).toBeNull(),
  );
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:sample");
  unmount();
});
it("ignores a late recording read after pagehide and lets a failed load be retried", async () => {
  let release: (
    value: Awaited<ReturnType<typeof getRecording>>,
  ) => void = () => {};
  vi.mocked(getRecording)
    .mockImplementationOnce(
      () =>
        new Promise((done) => {
          release = done;
        }),
    )
    .mockRejectedValueOnce(new Error("IDB unavailable"));
  render(
    <ConversationRecordings profileId="default" session={recordingSession()} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "回听第 1 段" }));
  act(() => window.dispatchEvent(new Event("pagehide")));
  await act(async () => release(null));
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "回听第 1 段" }));
  await screen.findByText(/录音暂时无法读取/);
});

it("keeps replay exclusive, handles codec errors and cancels hidden-page playback", async () => {
  vi.stubGlobal("URL", {
    createObjectURL: vi
      .fn()
      .mockReturnValueOnce("blob:first")
      .mockReturnValue("blob:second"),
    revokeObjectURL: vi.fn(),
  });
  const pause = vi
    .spyOn(HTMLMediaElement.prototype, "pause")
    .mockImplementation(() => {});
  vi.mocked(getRecording).mockResolvedValue({
    blob: new Blob(["audio"]),
  } as Awaited<ReturnType<typeof getRecording>>);
  const session = recordingSession();
  const { rerender } = render(
    <div className="conversation-week">
      <audio aria-label="另一段" />
      <ConversationRecordings profileId="default" session={session} />
    </div>,
  );
  fireEvent.click(screen.getByRole("button", { name: "回听第 1 段" }));
  const player = await screen.findByLabelText("一周对照录音");
  fireEvent.play(player);
  expect(pause).toHaveBeenCalled();
  fireEvent.error(player);
  await screen.findByText(/当前设备无法播放此格式/);
  fireEvent.click(screen.getByRole("button", { name: "回听第 1 段" }));
  await waitFor(() => expect(player.getAttribute("src")).toBe("blob:second"));
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:first");
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  fireEvent.play(player);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  const calls = vi.mocked(getRecording).mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "回听第 1 段" }));
  expect(getRecording).toHaveBeenCalledTimes(calls);
  rerender(
    <div className="conversation-week">
      <audio aria-label="另一段" />
      <ConversationRecordings profileId="default" session={session} suspended />
    </div>,
  );
  fireEvent.play(screen.getByLabelText("一周对照录音"));
  expect(pause).toHaveBeenCalled();
});
