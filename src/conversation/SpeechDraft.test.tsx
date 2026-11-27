import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import SpeechDraft from "./SpeechDraft";

class Recognition {
  static all: Recognition[] = [];
  lang = "";
  continuous = true;
  interimResults = false;
  onresult: ((event: unknown) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  abort = vi.fn();
  constructor() { Recognition.all.push(this); }
}
const confirm = vi.fn();
const notify = vi.fn();
const start = () => {
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "开始语音转写" }));
  return Recognition.all.at(-1)!;
};
const result = (recognizer: Recognition, text: string) => act(() => recognizer.onresult?.({ results: [{ 0: { transcript: text }, isFinal: true }] }));
beforeEach(() => {
  Recognition.all = [];
  vi.clearAllMocks();
  vi.stubGlobal("SpeechRecognition", Recognition);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it("does not start without an explicit consent and user gesture", () => {
  render(<SpeechDraft onConfirm={confirm} />);
  expect(Recognition.all).toHaveLength(0);
  expect((screen.getByRole("button", { name: "开始语音转写" }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText(/浏览器可能将声音发送到在线识别服务/)).toBeTruthy();
  const recognizer = start();
  expect(recognizer.start).toHaveBeenCalledOnce();
  expect(recognizer.lang).toBe("en-US");
  expect(confirm).not.toHaveBeenCalled();
});
it("stops other audio before opening the microphone", () => {
  const beforeStart = vi.fn();
  render(<SpeechDraft onConfirm={confirm} onBeforeStart={beforeStart} />);
  expect(beforeStart).not.toHaveBeenCalled();
  const recognizer = start();
  expect(beforeStart).toHaveBeenCalledOnce();
  expect(beforeStart.mock.invocationCallOrder[0]).toBeLessThan(recognizer.start.mock.invocationCallOrder[0]);
});
it("requires the learner to review and confirm text, including edits", () => {
  render(<SpeechDraft onConfirm={confirm} />);
  const recognizer = start();
  result(recognizer, "I want a tea.");
  expect(confirm).not.toHaveBeenCalled();
  act(() => recognizer.onend?.());
  fireEvent.change(screen.getByLabelText("核对转写文字"), { target: { value: "I'd like tea, please." } });
  fireEvent.click(screen.getByRole("button", { name: "确认并填入回应" }));
  expect(confirm).toHaveBeenCalledWith("I'd like tea, please.");
});
it("offers a usable explanation when recognition is unavailable", () => {
  vi.stubGlobal("SpeechRecognition", undefined);
  render(<SpeechDraft onConfirm={confirm} />);
  expect(screen.getByText(/当前浏览器不支持语音转写/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "开始语音转写" })).toBeNull();
});
it("supports the prefixed browser API and stopping explicitly", () => {
  vi.stubGlobal("SpeechRecognition", undefined);
  vi.stubGlobal("webkitSpeechRecognition", Recognition);
  render(<SpeechDraft onConfirm={confirm} />);
  const recognizer = start();
  fireEvent.click(screen.getByRole("button", { name: "结束转写" }));
  expect(recognizer.stop).toHaveBeenCalledOnce();
});
it("reports permission failure and permits a retry without submitting anything", () => {
  render(<SpeechDraft onConfirm={confirm} notify={notify} />);
  const recognizer = start();
  act(() => recognizer.onerror?.({ error: "not-allowed" }));
  expect(screen.getByRole("status").textContent).toContain("麦克风权限");
  fireEvent.click(screen.getByRole("button", { name: "开始语音转写" }));
  expect(Recognition.all).toHaveLength(2);
  expect(confirm).not.toHaveBeenCalled();
});
it("aborts on suspension and cannot accept late callbacks", () => {
  const view = render(<SpeechDraft onConfirm={confirm} sessionKey="one" />);
  const recognizer = start();
  const lateResult = recognizer.onresult;
  view.rerender(<SpeechDraft onConfirm={confirm} sessionKey="two" suspended />);
  act(() => lateResult?.({ results: [{ 0: { transcript: "old secret" } }] }));
  expect(recognizer.abort).toHaveBeenCalled();
  expect(screen.queryByDisplayValue("old secret")).toBeNull();
  expect(confirm).not.toHaveBeenCalled();
});
it("aborts on pagehide and unmount and handles an abort exception", () => {
  const view = render(<SpeechDraft onConfirm={confirm} />);
  const recognizer = start();
  recognizer.abort.mockImplementation(() => { throw new Error("already closed"); });
  fireEvent(window, new Event("pagehide"));
  expect(screen.getByRole("status").textContent).toContain("已停止");
  view.unmount();
  expect(confirm).not.toHaveBeenCalled();
});
it("handles a synchronous start error and a stalled request", () => {
  vi.useFakeTimers();
  const original = Recognition.prototype.constructor;
  class Throwing extends Recognition { start = vi.fn(() => { throw new Error("not available"); }); }
  vi.stubGlobal("SpeechRecognition", Throwing);
  const view = render(<SpeechDraft onConfirm={confirm} />);
  start();
  expect(screen.getByRole("status").textContent).toContain("无法开始");
  view.unmount();
  vi.stubGlobal("SpeechRecognition", original);
  render(<SpeechDraft onConfirm={confirm} />);
  const recognizer = start();
  act(() => vi.advanceTimersByTime(45000));
  expect(recognizer.abort).toHaveBeenCalled();
  expect(screen.getByRole("status").textContent).toContain("时间已到");
});
it("caps and validates external transcript data", () => {
  render(<SpeechDraft onConfirm={confirm} />);
  const recognizer = start();
  act(() => recognizer.onresult?.({ results: [{ 0: { transcript: 55 } }] }));
  result(recognizer, "a".repeat(700));
  act(() => recognizer.onend?.());
  expect((screen.getByLabelText("核对转写文字") as HTMLTextAreaElement).value).toHaveLength(500);
});
