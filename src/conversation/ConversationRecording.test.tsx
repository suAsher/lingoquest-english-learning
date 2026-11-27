import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import ConversationSession from "./ConversationSession";
import { applyConversationAction, createConversationState } from "./engine";
import { saveRecording } from "../recordings/storage";

const recordingId = "e8cb55b2-1f0c-42e3-88bc-25946bfc0318";
vi.mock("./audio", () => ({
  playConversationAudio: vi.fn(),
  stopConversationAudio: vi.fn(),
}));
vi.mock("../recordings/storage", () => ({ saveRecording: vi.fn() }));
vi.mock("../components/SpeakingRecorder", () => ({
  default: ({
    onSave,
  }: {
    onSave: (blob: Blob, mime: string) => Promise<boolean>;
  }) => {
    const [message, setMessage] = useState("");
    const [blob] = useState(() => new Blob(["voice"], { type: "audio/webm" }));
    return (
      <section aria-label="测试录音控件">
        <button
          onClick={async () => {
            try {
              setMessage(
                (await onSave(blob, "audio/webm"))
                  ? "录音保存成功"
                  : "录音尚未保存",
              );
            } catch (error) {
              setMessage(
                error instanceof Error ? error.message : "录音保存失败",
              );
            }
          }}
        >
          保存本轮测试录音
        </button>
        {message && <p role="status">{message}</p>}
      </section>
    );
  },
}));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function setup(onAction = vi.fn().mockResolvedValue(true)) {
  const onClose = vi.fn();
  render(
    <ConversationSession
      state={applyConversationAction(
        createConversationState(),
        { type: "start", scenarioId: "cafe", kind: "baseline" },
        "2026-11-06",
      )}
      profileId="default"
      onAction={onAction}
      onClose={onClose}
      notify={vi.fn()}
    />,
  );
  return { onAction, onClose };
}

it.each(["本机录音库空间已满", "本机录音库暂时不可用"])(
  "keeps conversation actions and exit usable when optional audio fails: %s",
  async (message) => {
    vi.mocked(saveRecording).mockRejectedValueOnce(new Error(message));
    const { onAction, onClose } = setup();
    fireEvent.click(screen.getByRole("button", { name: "保存本轮测试录音" }));
    await screen.findByText(message);
    expect(screen.queryByRole("button", { name: "重试保存这一步" })).toBeNull();
    expect(onAction).not.toHaveBeenCalled();
    expect(
      (screen.getByRole("button", { name: "安静打字" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "安静打字" }));
    await waitFor(() =>
      expect(onAction).toHaveBeenCalledWith(
        expect.objectContaining({ type: "modality", value: "write" }),
      ),
    );
    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: "保存并退出对话",
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole("button", { name: "保存并退出对话" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  },
);

it("still waits for pending optional audio before update, then allows continuation after its failure", async () => {
  let rejectAudio: (error: Error) => void = () => {};
  vi.mocked(saveRecording).mockImplementationOnce(
    () =>
      new Promise((_, reject) => {
        rejectAudio = reject;
      }),
  );
  const { onAction, onClose } = setup();
  fireEvent.click(screen.getByRole("button", { name: "保存本轮测试录音" }));
  await waitFor(() => expect(saveRecording).toHaveBeenCalledOnce());
  const waits: Promise<boolean>[] = [];
  act(() =>
    window.dispatchEvent(
      new CustomEvent("lingoquest:prepare-update", {
        detail: {
          waitUntil: (promise: Promise<boolean>) => waits.push(promise),
        },
      }),
    ),
  );
  let settled = false;
  void waits[0].then(() => {
    settled = true;
  });
  await act(async () => {});
  expect(settled).toBe(false);
  await act(async () => rejectAudio(new Error("本机录音库空间已满")));
  expect(await waits[0]).toBe(true);
  expect(onAction).not.toHaveBeenCalled();
  await screen.findByText("本机录音库空间已满");
  fireEvent.click(screen.getByRole("button", { name: "继续当前对话" }));
  fireEvent.click(screen.getByRole("button", { name: "保存并退出对话" }));
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
});

it("can retry audio storage, while a failed required reference still blocks exit and reuses the same audio", async () => {
  vi.mocked(saveRecording)
    .mockRejectedValueOnce(new Error("本机录音库暂时不可用"))
    .mockResolvedValueOnce({ id: recordingId } as Awaited<
      ReturnType<typeof saveRecording>
    >);
  const onAction = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
  const { onClose } = setup(onAction);
  fireEvent.click(screen.getByRole("button", { name: "保存本轮测试录音" }));
  await screen.findByText("本机录音库暂时不可用");
  fireEvent.click(screen.getByRole("button", { name: "保存本轮测试录音" }));
  await screen.findByRole("button", { name: "重试保存这一步" });
  fireEvent.click(screen.getByRole("button", { name: "保存并退出对话" }));
  await act(async () => {});
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "重试保存这一步" }));
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "重试保存这一步" })).toBeNull(),
  );
  expect(saveRecording).toHaveBeenCalledTimes(2);
  expect(onAction).toHaveBeenCalledTimes(2);
  expect(onAction.mock.calls[0][0]).toEqual(onAction.mock.calls[1][0]);
  expect(onAction.mock.calls[1][0].recordingId).toBe(recordingId);
  fireEvent.click(screen.getByRole("button", { name: "保存并退出对话" }));
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
});

it("does not let an optional recording write clear an earlier required progress failure", async () => {
  const onAction = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
  setup(onAction);
  fireEvent.click(screen.getByRole("button", { name: "安静打字" }));
  await screen.findByRole("button", { name: "重试保存这一步" });
  fireEvent.click(screen.getByRole("button", { name: "保存本轮测试录音" }));
  await screen.findByText("录音尚未保存");
  expect(saveRecording).not.toHaveBeenCalled();
  expect(onAction).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "重试保存这一步" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "重试保存这一步" }));
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "重试保存这一步" })).toBeNull(),
  );
  expect(onAction.mock.calls[1][0]).toEqual(onAction.mock.calls[0][0]);
});
