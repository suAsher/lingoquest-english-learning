import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PronunciationResult } from "./types";
import PronunciationPractice from "./PronunciationPractice";
import { ApiError } from "../account/api";

const capture = vi.hoisted(() => ({
  props: null as any,
  start: vi.fn(),
  finish: vi.fn(),
  cancel: vi.fn(),
  phase: "idle",
  error: "",
  supported: true,
}));
vi.mock("./usePronunciationCapture", () => ({
  usePronunciationCapture: (props: any) => {
    capture.props = props;
    return { ...capture, elapsed: 2 };
  },
}));
const capabilities = {
  enabled: true,
  reason: null,
  provider: "azure",
  locale: "en-US",
  maxSeconds: 30,
  maxReferenceChars: 500,
  maxWords: 60,
  consentVersion: "azure-pronunciation-v1",
};
const result = (
  id: string,
  text = "Hello",
  kind: "word" | "sentence" = "word",
): PronunciationResult => ({
  id,
  provider: "azure",
  locale: "en-US",
  referenceText: text,
  recognizedText: text,
  kind,
  status: "assessed",
  scores: { accuracy: 92, fluency: 90, completeness: 100, pronunciation: 94 },
  words: [
    {
      word: text,
      accuracy: 92,
      errorType: "None",
      phonemes: [{ phoneme: "h", accuracy: 95 }],
    },
  ],
});
const props = () => ({
  referenceText: "Hello",
  kind: "word" as const,
  sessionKey: "one",
  onListen: vi.fn(),
  onBeforeRecord: vi.fn(),
  onBusyChange: vi.fn(),
});
function apiMock() {
  return vi.fn(async (path: string, options?: any) =>
    path.endsWith("capabilities")
      ? capabilities
      : result(
          options.body.requestId,
          options.body.referenceText,
          options.body.kind,
        ),
  );
}
async function consentAndStart() {
  await screen.findByLabelText(/同意将本次录音/);
  fireEvent.click(screen.getByLabelText(/同意将本次录音/));
  fireEvent.click(screen.getByRole("button", { name: "开始跟读" }));
}
beforeEach(() => {
  vi.clearAllMocks();
  capture.phase = "idle";
  capture.error = "";
  capture.supported = true;
});
afterEach(cleanup);

it("requires login or an enabled real service before capturing", async () => {
  const p = props();
  const view = render(<PronunciationPractice {...p} />);
  expect(screen.getByText(/登录后/)).toBeTruthy();
  expect(capture.start).not.toHaveBeenCalled();
  view.rerender(
    <PronunciationPractice
      {...p}
      api={vi.fn(async () => ({
        ...capabilities,
        enabled: false,
        reason: "not_configured",
      }))}
    />,
  );
  await screen.findByText(/尚未启用/);
  expect(screen.queryByRole("button", { name: "开始跟读" })).toBeNull();
  expect(screen.queryByText(/本次较清楚/)).toBeNull();
});
it("requires consent and sends only captured audio, preserving the exact target and actual result", async () => {
  const p = props(),
    api = apiMock();
  render(<PronunciationPractice {...p} api={api} />);
  const start = await screen.findByRole("button", { name: "开始跟读" });
  expect((start as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "听示范" }));
  expect(p.onListen).toHaveBeenCalledWith("Hello", false);
  await consentAndStart();
  expect(capture.start).toHaveBeenCalledOnce();
  expect(api).toHaveBeenCalledTimes(1);
  await act(() => capture.props.onCaptured("test-audio"));
  expect(api.mock.calls[1][1].body).toMatchObject({
    referenceText: "Hello",
    kind: "word",
    audioBase64: "test-audio",
    consentVersion: "azure-pronunciation-v1",
  });
  await screen.findByText("本次较清楚");
  expect(screen.getByText("92 / 100")).toBeTruthy();
  expect(screen.queryByText("连贯性")).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
  await act(() => capture.props.onCaptured("duplicate"));
  expect(api).toHaveBeenCalledTimes(2);
});
it("shows uncertain recognition without inventing a zero score or success", async () => {
  const api = vi.fn(async (path: string, options?: any) =>
    path.endsWith("capabilities")
      ? capabilities
      : {
          ...result(options.body.requestId),
          status: "unrecognized",
          recognizedText: "",
          words: [],
          scores: {
            accuracy: null,
            pronunciation: null,
            completeness: null,
            fluency: null,
          },
        },
  );
  render(<PronunciationPractice {...props()} api={api} />);
  await consentAndStart();
  await act(() => capture.props.onCaptured("silence"));
  await screen.findByText("暂无法判断");
  expect(screen.queryByText("0 / 100")).toBeNull();
  expect(screen.queryByText("本次较清楚")).toBeNull();
});
it("rejects a result for another attempt or text and does not expose raw errors", async () => {
  const api = vi.fn(async (path: string) =>
    path.endsWith("capabilities")
      ? capabilities
      : result("wrong-id", "secret other target"),
  );
  render(<PronunciationPractice {...props()} api={api} />);
  await consentAndStart();
  await act(() => capture.props.onCaptured("audio"));
  await screen.findByRole("alert");
  expect(screen.queryByText(/secret other target/)).toBeNull();
  expect(screen.queryByText("本次较清楚")).toBeNull();
});
it("does not upload after cancellation, pagehide or a target change", async () => {
  const p = props(),
    api = apiMock();
  const view = render(<PronunciationPractice {...p} api={api} />);
  await consentAndStart();
  const old = capture.props.onCaptured;
  act(() => window.dispatchEvent(new Event("pagehide")));
  await act(() => old("late-audio"));
  expect(api).toHaveBeenCalledTimes(1);
  view.rerender(
    <PronunciationPractice
      {...p}
      api={api}
      referenceText="Morning"
      sessionKey="two"
    />,
  );
  await act(() => old("late-target-audio"));
  expect(
    api.mock.calls.filter(([path]) => path.endsWith("assess")),
  ).toHaveLength(0);
});
it("aborts requests and ignores delayed results after suspension", async () => {
  let resolve: (value: unknown) => void = () => {};
  const api = vi.fn((path: string) =>
    path.endsWith("capabilities")
      ? Promise.resolve(capabilities)
      : new Promise((done) => {
          resolve = done;
        }),
  );
  const p = props(),
    view = render(<PronunciationPractice {...p} api={api} />);
  await consentAndStart();
  let request!: Promise<void>;
  act(() => {
    request = capture.props.onCaptured("audio");
  });
  const options = (api.mock.calls[1] as any)[1];
  view.rerender(<PronunciationPractice {...p} api={api} suspended />);
  expect(options.signal.aborted).toBe(true);
  await act(async () => {
    resolve(result(options.body.requestId));
    await request;
  });
  expect(screen.queryByText("本次较清楚")).toBeNull();
});
it("keeps short-word retries tied to the chosen word and returns to the sentence", async () => {
  const api = vi.fn(async (path: string, options?: any) => {
    if (path.endsWith("capabilities")) return capabilities;
    const r = result(
      options.body.requestId,
      options.body.referenceText,
      options.body.kind,
    );
    return options.body.kind === "sentence"
      ? {
          ...r,
          words: [
            {
              word: "Hello",
              accuracy: 45,
              errorType: "Mispronunciation",
              phonemes: [{ phoneme: "h", accuracy: 40 }],
            },
            { word: "team", accuracy: 90, errorType: "None", phonemes: [] },
          ],
        }
      : r;
  });
  const p = {
    ...props(),
    referenceText: "Hello team.",
    kind: "sentence" as const,
  };
  render(<PronunciationPractice {...p} api={api} />);
  await consentAndStart();
  await act(() => capture.props.onCaptured("sentence"));
  await screen.findByText("建议重练");
  fireEvent.click(screen.getByRole("button", { name: "重练 Hello" }));
  expect(screen.getByText("当前跟读：Hello")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "开始跟读" }));
  await act(() => capture.props.onCaptured("word"));
  expect(api.mock.calls.at(-1)?.[1].body).toMatchObject({
    referenceText: "Hello",
    kind: "word",
  });
  fireEvent.click(screen.getByRole("button", { name: "返回原句" }));
  expect(screen.getByText("当前跟读：Hello team.")).toBeTruthy();
});

it.each([
  [409, "duplicate", "已提交过"],
  [429, "busy", "免费额度"],
  [401, "expired", "重新登录"],
  [403, "denied", "重新登录"],
  [503, "unavailable", "暂不可用"],
  [400, "bad", "重新录制"],
  [413, "large", "重新录制"],
  [504, "timeout", "不会自动重复提交"],
  [400, "PRONUNCIATION_SILENCE", "没有听到清晰"],
])(
  "reports safe service failures for %s/%s without retrying",
  async (status, code, message) => {
    const api = vi.fn(async (path: string) => {
      if (path.endsWith("capabilities")) return capabilities;
      throw new ApiError(code, "private upstream payload", status);
    });
    render(<PronunciationPractice {...props()} api={api} />);
    await consentAndStart();
    await act(() => capture.props.onCaptured("audio"));
    expect((await screen.findByRole("alert")).textContent).toContain(message);
    expect(screen.queryByText(/private upstream/)).toBeNull();
    expect(api).toHaveBeenCalledTimes(2);
  },
);
it("handles unavailable capabilities, quota, microphone support and long targets honestly", async () => {
  const p = props();
  let api: any = vi.fn(async () => {
    throw new Error("private error");
  });
  const view = render(<PronunciationPractice {...p} api={api} />);
  await screen.findByText(/暂时无法连接发音校验/);
  api = vi.fn(async () => ({
    ...capabilities,
    enabled: false,
    reason: "quota_reached",
  }));
  view.rerender(<PronunciationPractice {...p} api={api} />);
  await screen.findByText(/本期免费评测额度/);
  api = vi.fn(async () => ({ ...capabilities, provider: "unknown" }));
  view.rerender(<PronunciationPractice {...p} api={api} />);
  await screen.findByText(/暂时无法连接发音校验/);
  capture.supported = false;
  api = apiMock();
  view.rerender(<PronunciationPractice {...p} api={api} />);
  await screen.findByText(/此浏览器暂不支持跟读录音/);
  capture.supported = true;
  view.rerender(
    <PronunciationPractice {...p} api={api} referenceText={"x".repeat(501)} />,
  );
  await screen.findByText(/请先拆成短句/);
  expect(
    (screen.getByRole("button", { name: "开始跟读" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
});
it("offers slow listening, explicit finish/cancel, and clears busy on unmount", async () => {
  const p = props(),
    api = apiMock();
  const view = render(<PronunciationPractice {...p} api={api} />);
  await consentAndStart();
  capture.phase = "recording";
  view.rerender(<PronunciationPractice {...p} api={api} />);
  expect(screen.getByText(/正在听你读/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "结束并评测" }));
  expect(capture.finish).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "取消" }));
  expect(screen.getByText("已取消本次跟读。")).toBeTruthy();
  capture.phase = "idle";
  view.rerender(<PronunciationPractice {...p} api={api} />);
  fireEvent.click(screen.getByRole("button", { name: "慢速听" }));
  expect(p.onListen).toHaveBeenCalledWith("Hello", true);
  capture.error = "麦克风未允许";
  view.rerender(<PronunciationPractice {...p} api={api} />);
  expect(screen.getByRole("alert").textContent).toContain("麦克风未允许");
  view.unmount();
  expect(p.onBusyChange).toHaveBeenLastCalledWith(false);
});
it("stops and never uploads a stale captured recording on hidden page or update", async () => {
  const p = props(),
    api = apiMock();
  render(<PronunciationPractice {...p} api={api} />);
  await consentAndStart();
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  await act(() => capture.props.onCaptured("hidden"));
  hidden.mockRestore();
  fireEvent.click(screen.getByRole("button", { name: "开始跟读" }));
  act(() => window.dispatchEvent(new Event("lingoquest:prepare-update")));
  await act(() => capture.props.onCaptured("update"));
  expect(api).toHaveBeenCalledTimes(1);
});
it("does not claim an idle exercise was paused just because a listening example is playing", async () => {
  const p = props(),
    api = apiMock();
  const view = render(<PronunciationPractice {...p} api={api} />);
  await screen.findByRole("button", { name: "开始跟读" });
  view.rerender(<PronunciationPractice {...p} api={api} suspended />);
  expect(screen.queryByText(/跟读已暂停/)).toBeNull();
});
it("retries the same original word without creating a misleading return-to-sentence target", async () => {
  const p = props(),
    api = apiMock();
  render(<PronunciationPractice {...p} api={api} />);
  await consentAndStart();
  expect(capture.props.onBeforeStart).toBe(p.onBeforeRecord);
  await act(() => capture.props.onCaptured("audio"));
  fireEvent.click(screen.getByRole("button", { name: "重练 Hello" }));
  expect(screen.queryByRole("button", { name: "返回原句" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "开始跟读" }));
  act(() => capture.props.onActiveChange(false));
  expect(p.onBusyChange).toHaveBeenLastCalledWith(false);
});
it("uses the server-compatible sentence mode when retrying a hyphenated result token", async () => {
  const api = vi.fn(async (path: string, options?: any) => {
    if (path.endsWith("capabilities")) return capabilities;
    return {
      ...result(
        options.body.requestId,
        options.body.referenceText,
        options.body.kind,
      ),
      words: [
        {
          word: "co-worker",
          accuracy: 50,
          errorType: "Mispronunciation",
          phonemes: [],
        },
      ],
    };
  });
  render(
    <PronunciationPractice
      {...props()}
      api={api}
      kind="sentence"
      referenceText="Call the co-worker."
    />,
  );
  await consentAndStart();
  await act(() => capture.props.onCaptured("sentence"));
  fireEvent.click(screen.getByRole("button", { name: "重练 co-worker" }));
  fireEvent.click(screen.getByRole("button", { name: "开始跟读" }));
  await act(() => capture.props.onCaptured("hyphen"));
  expect(api.mock.calls.at(-1)?.[1].body).toMatchObject({
    referenceText: "co-worker",
    kind: "sentence",
  });
});
it("asks local-only consent and submits the frozen local contract without Azure wording or percentages", async () => {
  const api = vi.fn(async (path: string, options?: any) => {
    if (path.endsWith("capabilities"))
      return {
        ...capabilities,
        provider: "local",
        consentVersion: "local-pronunciation-v1",
      };
    return {
      ...result(options.body.requestId),
      provider: "local",
      scores: {
        accuracy: null,
        fluency: null,
        completeness: null,
        pronunciation: null,
      },
      comparison: { status: "matched", method: "phoneme-comparison-v1" },
      words: [
        {
          word: "Hello",
          accuracy: null,
          errorType: "None",
          phonemes: [],
          comparison: {
            status: "matched",
            expected: ["h", "ə", "l", "oʊ"],
            heard: ["h", "ə", "l", "oʊ"],
          },
        },
      ],
    };
  });
  render(<PronunciationPractice {...props()} api={api} />);
  await screen.findByLabelText(/同意将本次录音/);
  expect(screen.getByText(/不发送给第三方语音服务/)).toBeTruthy();
  expect(screen.queryByText(/Azure Speech/)).toBeNull();
  await consentAndStart();
  await act(() => capture.props.onCaptured("local-audio"));
  expect(api.mock.calls[1][1].body.consentVersion).toBe(
    "local-pronunciation-v1",
  );
  await screen.findByText("本次读音匹配");
  expect(screen.queryByText(/\/ 100/)).toBeNull();
  expect(screen.getByText("参考读音")).toBeTruthy();
  expect(screen.getByText("模型听到的声音")).toBeTruthy();
});
it("gives a local finish action and bounded-use notice without sending audio to an unconfigured service", async () => {
  const p = props(),
    api = vi.fn(async () => ({
      ...capabilities,
      provider: "local",
      consentVersion: "local-pronunciation-v1",
    }));
  const view = render(<PronunciationPractice {...p} api={api} />);
  await consentAndStart();
  capture.phase = "recording";
  view.rerender(<PronunciationPractice {...p} api={api} />);
  fireEvent.click(screen.getByRole("button", { name: "结束校验" }));
  expect(capture.finish).toHaveBeenCalledOnce();
  capture.phase = "idle";
  const unavailable = vi.fn(async () => ({
    ...capabilities,
    provider: "local",
    consentVersion: "local-pronunciation-v1",
    enabled: false,
    reason: "quota_reached",
  }));
  view.rerender(<PronunciationPractice {...p} api={unavailable} />);
  await screen.findByText(/本期跟读用量已达上限/);
  expect(screen.queryByText(/Azure Speech/)).toBeNull();
  expect(capture.start).toHaveBeenCalledTimes(1);
});
