import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ScriptRecognition from "./ScriptRecognition";
import { countWords } from "./model";

class Recognition {
  static last: Recognition;
  lang = "";
  continuous = false;
  interimResults = false;
  onresult:
    | ((e: {
        results: Array<{ 0: { transcript: string }; isFinal: boolean }>;
      }) => void)
    | null = null;
  onend: (() => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  abort = vi.fn();
  constructor() {
    Recognition.last = this;
  }
}
const result = (text: string, isFinal = true) => ({
  0: { transcript: text },
  isFinal,
});
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("SpeechRecognition", Recognition);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
function start() {
  fireEvent.click(screen.getByLabelText("我同意使用浏览器语音识别服务"));
  fireEvent.click(screen.getByRole("button", { name: "开始语音转写" }));
  return Recognition.last;
}
it("supports typed comparison without microphone and labels its source honestly", () => {
  vi.stubGlobal("SpeechRecognition", undefined);
  const onConfirm = vi.fn();
  render(<ScriptRecognition onConfirm={onConfirm} />);
  expect(screen.getByText(/当前浏览器不支持/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("核对文字"), {
    target: { value: "Hello team." },
  });
  fireEvent.click(screen.getByRole("button", { name: "核对这段文字" }));
  expect(onConfirm).toHaveBeenCalledWith("Hello team.", "typed");
});
it("requires consent, accumulates only final results without duplicates and submits explicitly", () => {
  const onConfirm = vi.fn(),
    onBeforeStart = vi.fn(),
    onListeningChange = vi.fn();
  render(
    <ScriptRecognition {...{ onConfirm, onBeforeStart, onListeningChange }} />,
  );
  expect(
    screen
      .getByRole("button", { name: "开始语音转写" })
      .hasAttribute("disabled"),
  ).toBe(true);
  const r = start();
  expect(r.continuous).toBe(true);
  expect(r.lang).toBe("en-US");
  expect(onBeforeStart).toHaveBeenCalledOnce();
  expect(onListeningChange).toHaveBeenLastCalledWith(true);
  act(() =>
    r.onresult?.({ results: [result("Hello team."), result("I am", false)] }),
  );
  expect((screen.getByLabelText("核对文字") as HTMLTextAreaElement).value).toBe(
    "Hello team.",
  );
  act(() => {
    r.onresult?.({ results: [result("Hello team."), result("I am new.")] });
    r.onresult?.({ results: [result("Hello team."), result("I am new.")] });
  });
  expect((screen.getByLabelText("核对文字") as HTMLTextAreaElement).value).toBe(
    "Hello team. I am new.",
  );
  expect(
    screen
      .getByRole("button", { name: "核对这段文字" })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(onConfirm).not.toHaveBeenCalled();
  act(() => r.onend?.());
  fireEvent.click(screen.getByRole("button", { name: "核对这段文字" }));
  expect(onConfirm).toHaveBeenCalledWith(
    "Hello team. I am new.",
    "recognition",
  );
  expect(onListeningChange).toHaveBeenLastCalledWith(false);
});
it("preserves text across an ended recognition session, and marks manual edits", () => {
  const onConfirm = vi.fn();
  render(<ScriptRecognition onConfirm={onConfirm} />);
  let r = start();
  act(() => {
    r.onresult?.({ results: [result("Hello.")] });
    r.onend?.();
  });
  fireEvent.click(screen.getByRole("button", { name: "开始语音转写" }));
  r = Recognition.last;
  act(() => {
    r.onresult?.({ results: [result("Good morning.")] });
    r.onend?.();
  });
  expect((screen.getByLabelText("核对文字") as HTMLTextAreaElement).value).toBe(
    "Hello. Good morning.",
  );
  fireEvent.change(screen.getByLabelText("核对文字"), {
    target: { value: "Hello. Good afternoon." },
  });
  fireEvent.click(screen.getByRole("button", { name: "核对这段文字" }));
  expect(onConfirm).toHaveBeenLastCalledWith(
    "Hello. Good afternoon.",
    "edited",
  );
  fireEvent.click(screen.getByRole("button", { name: "清空文字" }));
  expect((screen.getByLabelText("核对文字") as HTMLTextAreaElement).value).toBe(
    "",
  );
});
it("waits for the final result after stop, then times out safely if the browser stays silent", () => {
  render(<ScriptRecognition onConfirm={vi.fn()} />);
  const r = start();
  fireEvent.click(screen.getByRole("button", { name: "结束转写" }));
  expect(r.stop).toHaveBeenCalledOnce();
  act(() => {
    r.onresult?.({ results: [result("Finished.")] });
    r.onend?.();
  });
  expect((screen.getByLabelText("核对文字") as HTMLTextAreaElement).value).toBe(
    "Finished.",
  );
  fireEvent.click(screen.getByRole("button", { name: "开始语音转写" }));
  act(() => vi.advanceTimersByTime(602_100));
  expect(screen.getByRole("button", { name: "开始语音转写" })).toBeTruthy();
});
it("preserves final text on suspension, ignores old callbacks, resets on changed task", () => {
  const onConfirm = vi.fn();
  const { rerender, unmount } = render(
    <ScriptRecognition onConfirm={onConfirm} sessionKey="a" />,
  );
  const r = start();
  const stale = r.onresult;
  act(() => r.onresult?.({ results: [result("Keep this.")] }));
  rerender(
    <ScriptRecognition onConfirm={onConfirm} sessionKey="a" suspended />,
  );
  act(() => stale?.({ results: [result("Stale private data.")] }));
  expect((screen.getByLabelText("核对文字") as HTMLTextAreaElement).value).toBe(
    "Keep this.",
  );
  rerender(<ScriptRecognition onConfirm={onConfirm} sessionKey="b" />);
  expect((screen.getByLabelText("核对文字") as HTMLTextAreaElement).value).toBe(
    "",
  );
  expect(
    (screen.getByLabelText("我同意使用浏览器语音识别服务") as HTMLInputElement)
      .checked,
  ).toBe(false);
  unmount();
  expect(r.abort).toHaveBeenCalled();
});
it("reports permission/no-speech/network errors without confirming empty or partial audio", () => {
  const onConfirm = vi.fn();
  render(<ScriptRecognition onConfirm={onConfirm} />);
  let r = start();
  for (const error of ["not-allowed", "no-speech", "network"]) {
    act(() => r.onerror?.({ error }));
    expect(screen.getByRole("button", { name: "开始语音转写" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "开始语音转写" }));
    r = Recognition.last;
  }
  act(() => {
    r.onresult?.({ results: [result("Not final", false)] });
    r.onend?.();
  });
  expect((screen.getByLabelText("核对文字") as HTMLTextAreaElement).value).toBe(
    "",
  );
  expect(onConfirm).not.toHaveBeenCalled();
});
it("stops hidden/update sessions and enforces text/word bounds", () => {
  render(<ScriptRecognition onConfirm={vi.fn()} />);
  const r = start();
  act(() => r.onresult?.({ results: [result("hello ".repeat(1700))] }));
  expect(
    (screen.getByLabelText("核对文字") as HTMLTextAreaElement).value.split(
      /\s+/,
    ).length,
  ).toBeLessThanOrEqual(1500);
  act(() => r.onend?.());
  fireEvent.click(screen.getByRole("button", { name: "清空文字" }));
  fireEvent.change(screen.getByLabelText("核对文字"), {
    target: { value: "a ".repeat(1501) },
  });
  expect(
    screen
      .getByRole("button", { name: "核对这段文字" })
      .hasAttribute("disabled"),
  ).toBe(true);
  for (const type of ["pagehide", "lingoquest:prepare-update"]) {
    fireEvent.click(screen.getByRole("button", { name: "清空文字" }));
    fireEvent.click(screen.getByRole("button", { name: "开始语音转写" }));
    act(() => window.dispatchEvent(new Event(type)));
    expect(screen.getByRole("button", { name: "开始语音转写" })).toBeTruthy();
  }
});
it("handles failed start/stop and never keeps listening after a hidden tab", () => {
  const onBeforeStart = vi.fn().mockImplementationOnce(() => {
    throw new Error("cannot stop audio");
  });
  render(
    <ScriptRecognition onConfirm={vi.fn()} onBeforeStart={onBeforeStart} />,
  );
  start();
  expect(screen.getByText(/语音转写无法开始/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "开始语音转写" }));
  Recognition.last.stop.mockImplementationOnce(() => {
    throw new Error("ended");
  });
  fireEvent.click(screen.getByRole("button", { name: "结束转写" }));
  expect(screen.getByRole("button", { name: "开始语音转写" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "开始语音转写" }));
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  expect(Recognition.last.abort).toHaveBeenCalled();
  hidden.mockRestore();
});
it("uses the shared expanded-word limit for contractions", () => {
  render(<ScriptRecognition onConfirm={vi.fn()} />);
  const r = start();
  act(() => r.onresult?.({ results: [result("I'm ".repeat(1000))] }));
  const text = (screen.getByLabelText("核对文字") as HTMLTextAreaElement).value;
  expect(countWords(text)).toBeLessThanOrEqual(1500);
  expect(screen.getByText(/已达到 10000 字符或 1500 词上限/)).toBeTruthy();
});
it("keeps ended transcripts dirty until consumed, then makes edits dirty again", () => {
  const onDraftDirtyChange = vi.fn(),
    onConfirm = vi.fn();
  const { unmount } = render(
    <ScriptRecognition {...{ onConfirm, onDraftDirtyChange }} />,
  );
  const r = start();
  act(() => {
    r.onresult?.({ results: [result("Keep this transcript.")] });
    r.onend?.();
  });
  expect(onDraftDirtyChange).toHaveBeenLastCalledWith(true);
  fireEvent.click(screen.getByRole("button", { name: "核对这段文字" }));
  expect(onDraftDirtyChange).toHaveBeenLastCalledWith(false);
  expect((screen.getByLabelText("核对文字") as HTMLTextAreaElement).value).toBe(
    "Keep this transcript.",
  );
  fireEvent.change(screen.getByLabelText("核对文字"), {
    target: { value: "Changed transcript." },
  });
  expect(onDraftDirtyChange).toHaveBeenLastCalledWith(true);
  unmount();
  expect(onDraftDirtyChange).toHaveBeenLastCalledWith(false);
});
it("preserves dirty typed text during suspension and clears the guard only on clear or a new task", () => {
  const onDraftDirtyChange = vi.fn(),
    onConfirm = vi.fn();
  const { rerender } = render(
    <ScriptRecognition {...{ onConfirm, onDraftDirtyChange }} sessionKey="a" />,
  );
  fireEvent.change(screen.getByLabelText("核对文字"), {
    target: { value: "Typed draft." },
  });
  expect(onDraftDirtyChange).toHaveBeenLastCalledWith(true);
  rerender(
    <ScriptRecognition
      {...{ onConfirm, onDraftDirtyChange }}
      sessionKey="a"
      suspended
    />,
  );
  expect(onDraftDirtyChange).toHaveBeenLastCalledWith(true);
  expect((screen.getByLabelText("核对文字") as HTMLTextAreaElement).value).toBe(
    "Typed draft.",
  );
  rerender(
    <ScriptRecognition {...{ onConfirm, onDraftDirtyChange }} sessionKey="a" />,
  );
  fireEvent.click(screen.getByRole("button", { name: "清空文字" }));
  expect(onDraftDirtyChange).toHaveBeenLastCalledWith(false);
  fireEvent.change(screen.getByLabelText("核对文字"), {
    target: { value: "New draft." },
  });
  rerender(
    <ScriptRecognition {...{ onConfirm, onDraftDirtyChange }} sessionKey="b" />,
  );
  expect(onDraftDirtyChange).toHaveBeenLastCalledWith(false);
});
it("keeps rejected comparisons dirty and waits for async consumption", async () => {
  vi.useRealTimers();
  let resolve!: (value: boolean) => void;
  const onConfirm = vi
    .fn()
    .mockReturnValueOnce(false)
    .mockImplementationOnce(
      () =>
        new Promise<boolean>((done) => {
          resolve = done;
        }),
    );
  const onDraftDirtyChange = vi.fn();
  render(<ScriptRecognition {...{ onConfirm, onDraftDirtyChange }} />);
  fireEvent.change(screen.getByLabelText("核对文字"), {
    target: { value: "Not yet consumed." },
  });
  fireEvent.click(screen.getByRole("button", { name: "核对这段文字" }));
  expect(onDraftDirtyChange).toHaveBeenLastCalledWith(true);
  fireEvent.click(screen.getByRole("button", { name: "核对这段文字" }));
  expect(onDraftDirtyChange).toHaveBeenLastCalledWith(true);
  expect(screen.getByLabelText("核对文字").hasAttribute("disabled")).toBe(true);
  await act(async () => resolve(true));
  await waitFor(() =>
    expect(onDraftDirtyChange).toHaveBeenLastCalledWith(false),
  );
});
it("does not let a delayed confirmation clear a new task's draft", async () => {
  let resolve!: (value: boolean) => void;
  const onConfirm = () =>
    new Promise<boolean>((done) => {
      resolve = done;
    });
  const onDraftDirtyChange = vi.fn();
  const { rerender } = render(
    <ScriptRecognition
      {...{ onConfirm, onDraftDirtyChange }}
      sessionKey="old"
    />,
  );
  fireEvent.change(screen.getByLabelText("核对文字"), {
    target: { value: "Old text." },
  });
  fireEvent.click(screen.getByRole("button", { name: "核对这段文字" }));
  rerender(
    <ScriptRecognition
      {...{ onConfirm, onDraftDirtyChange }}
      sessionKey="new"
    />,
  );
  fireEvent.change(screen.getByLabelText("核对文字"), {
    target: { value: "New unsent text." },
  });
  await act(async () => resolve(true));
  expect(onDraftDirtyChange).toHaveBeenLastCalledWith(true);
  expect((screen.getByLabelText("核对文字") as HTMLTextAreaElement).value).toBe(
    "New unsent text.",
  );
});
it("retains retryable text when synchronous or asynchronous confirmation fails", async () => {
  const onConfirm = vi
    .fn()
    .mockImplementationOnce(() => {
      throw new Error("failed");
    })
    .mockRejectedValueOnce(new Error("offline"));
  const onDraftDirtyChange = vi.fn();
  render(<ScriptRecognition {...{ onConfirm, onDraftDirtyChange }} />);
  fireEvent.change(screen.getByLabelText("核对文字"), {
    target: { value: "Keep this." },
  });
  fireEvent.click(screen.getByRole("button", { name: "核对这段文字" }));
  expect(screen.getByText(/文字核对尚未完成/)).toBeTruthy();
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "核对这段文字" })),
  );
  expect(onDraftDirtyChange).toHaveBeenLastCalledWith(true);
  expect(screen.getByLabelText("核对文字").hasAttribute("disabled")).toBe(
    false,
  );
});
