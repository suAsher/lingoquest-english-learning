import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ScriptTraining from "./ScriptTraining";
import type { ScriptInput } from "./types";
const mocks = vi.hoisted(() => ({
  play: vi.fn(),
  stop: vi.fn(),
  save: vi.fn(),
  captured: vi.fn(),
  mounted: vi.fn(),
  unmounted: vi.fn(),
  chooseVoice: vi.fn(),
  voiceSettings: vi.fn(),
  playing: false,
  voiceName: "",
  playbackNotice: "",
  playbackProps: vi.fn(),
  recognitionProps: vi.fn(),
}));
vi.mock("./useScriptVoices", () => ({
  useScriptVoices: mocks.voiceSettings,
}));
vi.mock("./useScriptPlayback", () => ({
  default: (props: unknown) => {
    mocks.playbackProps(props);
    return {
      play: mocks.play,
      stop: mocks.stop,
      currentIndex: 0,
      playing: mocks.playing,
      voiceName: mocks.voiceName,
      notice: mocks.playbackNotice,
      error: "",
    };
  },
}));
vi.mock("../recordings/storage", () => ({ saveRecording: mocks.save }));
vi.mock("../components/SpeakingRecorder", async () => {
  const { useEffect } = await import("react");
  return {
    default: (props: any) => {
      mocks.captured(props);
      useEffect(() => {
        mocks.mounted();
        return () => mocks.unmounted();
      }, []);
      return (
        <>
          <button onClick={() => props.onReadyChange(true)}>ready</button>
          <button onClick={() => props.onCaptureChange(true)}>capturing</button>
          <button onClick={() => props.onBeforeRecord()}>before record</button>
          <button onClick={() => props.onPreserved("download-requested")}>
            download
          </button>
          <button onClick={() => props.onPreserved("saved")}>saved</button>
          <button
            onClick={() => props.onSave(new Blob(["audio"]), "audio/webm")}
          >
            store audio
          </button>
        </>
      );
    },
  };
});
vi.mock("./ScriptRecognition", () => ({
  default: (props: any) => {
    mocks.recognitionProps(props);
    return (
      <>
        <button onClick={() => props.onConfirm("Hello friend.", "recognition")}>
          compare
        </button>
        <button onClick={() => props.onListeningChange(true)}>listening</button>
        <button onClick={() => props.onDraftDirtyChange(true)}>
          dirty text
        </button>
        <button onClick={() => props.onBeforeStart()}>
          before recognition
        </button>
      </>
    );
  },
}));
const input: ScriptInput = {
  title: "Hello",
  text: "Hello team. Nice to meet you.",
  study: { sentenceChecks: [], focusSentences: [], attempts: [] },
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.save.mockResolvedValue({});
  mocks.playing = false;
  mocks.voiceName = "";
  mocks.playbackNotice = "";
  mocks.voiceSettings.mockReturnValue({
    voices: [
      { name: "Samantha", voiceURI: "Samantha", lang: "en-US" },
      { name: "Daniel", voiceURI: "Daniel", lang: "en-GB" },
    ],
    preferredVoiceURI: "",
    selectedVoice: { name: "Samantha", voiceURI: "Samantha", lang: "en-US" },
    unavailablePreference: false,
    notice: "",
    chooseVoice: mocks.chooseVoice,
  });
});
afterEach(cleanup);
function mount(data: ScriptInput = input) {
  const save = vi.fn(async (_input: ScriptInput) => true),
    notify = vi.fn();
  render(
    <ScriptTraining
      input={data}
      id="7eae632a-3b62-4e16-955a-038941e1bccb"
      profileId="default"
      busy={false}
      suspended={false}
      onSave={save}
      notify={notify}
    />,
  );
  return { save, notify };
}
it("supports sentence navigation, slow loops, full exemplar and focus marking", async () => {
  const { save } = mount();
  fireEvent.click(screen.getByRole("button", { name: "听这一句" }));
  expect(mocks.play).toHaveBeenLastCalledWith(0, "sentence", false);
  fireEvent.click(screen.getByLabelText("慢速播放"));
  fireEvent.click(screen.getByRole("button", { name: "循环这一句" }));
  expect(mocks.play).toHaveBeenLastCalledWith(0, "loop", true);
  fireEvent.click(screen.getByRole("button", { name: "听全文示范" }));
  expect(mocks.play).toHaveBeenLastCalledWith(0, "all", true);
  fireEvent.click(screen.getByRole("button", { name: "停止示范" }));
  fireEvent.click(screen.getByRole("button", { name: "下一句" }));
  expect(screen.getByLabelText("当前练习句子").textContent).toBe(
    "Nice to meet you.",
  );
  fireEvent.click(screen.getByRole("button", { name: "自查：这一句读完了" }));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        study: expect.objectContaining({ sentenceChecks: [1] }),
      }),
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "加入重点练习" }));
  await waitFor(() =>
    expect(save.mock.calls.at(-1)?.[0].study.focusSentences).toEqual([1]),
  );
  fireEvent.click(screen.getByRole("button", { name: "上一句" }));
  fireEvent.change(screen.getByLabelText("选择练习句子"), {
    target: { value: "1" },
  });
  expect(screen.getByLabelText("当前练习句子").textContent).toBe(
    "Nice to meet you.",
  );
});
it("targets the chosen word for normal, slow and contextual listening without saving sentence progress", async () => {
  const { save } = mount({
    ...input,
    text: "Technical customers learn English.",
  });
  fireEvent.click(screen.getByRole("button", { name: "练习单词：Technical" }));
  expect(mocks.playbackProps).toHaveBeenLastCalledWith(
    expect.objectContaining({
      sentences: ["Technical", "Technical customers learn English."],
    }),
  );
  expect(mocks.captured.mock.calls.at(-1)?.[0].prompt).toBe("Technical");
  fireEvent.click(screen.getByRole("button", { name: "听这个词" }));
  expect(mocks.play).toHaveBeenLastCalledWith(0, "sentence", false);
  fireEvent.click(screen.getByRole("button", { name: "慢速听词" }));
  expect(mocks.play).toHaveBeenLastCalledWith(0, "sentence", true);
  fireEvent.click(screen.getByRole("button", { name: "放回原句听" }));
  expect(mocks.play).toHaveBeenLastCalledWith(1, "sentence", false);
  fireEvent.click(screen.getByRole("button", { name: "循环这个词" }));
  expect(mocks.play).toHaveBeenLastCalledWith(0, "loop", false);
  const recorderUnmounts = mocks.unmounted.mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "停止示范" }));
  expect(mocks.stop).toHaveBeenCalled();
  expect(mocks.unmounted).toHaveBeenCalledTimes(recorderUnmounts);
  expect(screen.getByRole("heading", { name: "Technical" })).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "自查：这一句读完了" }),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "转写与文字核对" }));
  await act(async () => {
    await mocks.recognitionProps.mock.calls
      .at(-1)?.[0]
      .onConfirm("technical", "typed");
  });
  expect(screen.getByText(/文字与所选词一致/)).toBeTruthy();
  expect(screen.getByText(/文字与所选词一致/).textContent).toContain(
    "不等于发音正确",
  );
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "返回整句练习" }));
  expect(screen.getByRole("button", { name: "听这一句" })).toBeTruthy();
});
it("protects unfinished recordings and transcription when entering, switching and closing word practice", () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: "ready" }));
  fireEvent.click(screen.getByRole("button", { name: "练习单词：Hello" }));
  expect(screen.queryByRole("region", { name: "单词跟读" })).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "放弃本次临时录音或转写" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "练习单词：Hello" }));
  fireEvent.click(screen.getByRole("button", { name: "capturing" }));
  fireEvent.click(screen.getByRole("button", { name: "听这个词" }));
  expect(mocks.play).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "返回整句练习" }));
  expect(screen.getByRole("region", { name: "单词跟读" })).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", { name: "放弃本次临时录音或转写" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "转写与文字核对" }));
  fireEvent.click(screen.getByRole("button", { name: "dirty text" }));
  fireEvent.click(screen.getByRole("button", { name: "练习单词：team" }));
  expect(screen.getByRole("heading", { name: "Hello" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "整篇演练" }));
  expect(screen.getByRole("region", { name: "单词跟读" })).toBeTruthy();
});
it("saves explicit word recordings with word metadata and keeps unknown words usable", async () => {
  mount({ ...input, text: "Xylophonic learner." });
  fireEvent.click(screen.getByRole("button", { name: "练习单词：Xylophonic" }));
  expect(screen.getByText(/暂无人工校对的发音提示/)).toBeTruthy();
  const dictionary = screen.getByRole("link", { name: "查词典读音" });
  expect(dictionary.getAttribute("rel")).toContain("noopener");
  fireEvent.click(screen.getByRole("button", { name: "store audio" }));
  await waitFor(() =>
    expect(mocks.save).toHaveBeenCalledWith(
      "default",
      expect.objectContaining({
        taskId: "script:7eae632a-3b62-4e16-955a-038941e1bccb:word:0:0",
        prompt: "Xylophonic",
        title: "Hello · 单词 Xylophonic",
      }),
    ),
  );
});
it("shows the chosen narration voice and switches without playing or discarding a recording", () => {
  mount();
  expect(screen.getByText(/当前声音：Samantha/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "ready" }));
  const unmounted = mocks.unmounted.mock.calls.length;
  fireEvent.change(screen.getByLabelText("朗读声音"), {
    target: { value: "Daniel" },
  });
  expect(mocks.chooseVoice).toHaveBeenCalledWith("Daniel");
  expect(mocks.stop).toHaveBeenCalled();
  expect(mocks.play).not.toHaveBeenCalled();
  expect(mocks.unmounted).toHaveBeenCalledTimes(unmounted);
  fireEvent.click(screen.getByRole("button", { name: "下一句" }));
  expect(screen.getByRole("alert")).toBeTruthy();
});
it("explains unavailable voices and storage notices without presenting an invalid selected option", () => {
  mocks.voiceSettings.mockReturnValue({
    voices: [],
    preferredVoiceURI: "Missing",
    selectedVoice: null,
    unavailablePreference: false,
    notice: "音色已用于本次练习",
    chooseVoice: mocks.chooseVoice,
  });
  mount();
  const selector = screen.getByLabelText("朗读声音") as HTMLSelectElement;
  expect(selector.value).toBe("");
  expect(selector.disabled).toBe(true);
  expect(screen.getByText(/尚未检测到可用英语音色/)).toBeTruthy();
  expect(screen.getByRole("status").textContent).toContain("本次");
  cleanup();
  mocks.voiceSettings.mockReturnValue({
    voices: [{ name: "Samantha", voiceURI: "Samantha", lang: "en-US" }],
    preferredVoiceURI: "Missing",
    selectedVoice: { name: "Samantha", voiceURI: "Samantha", lang: "en-US" },
    unavailablePreference: true,
    notice: "",
    chooseVoice: mocks.chooseVoice,
  });
  mount();
  expect((screen.getByLabelText("朗读声音") as HTMLSelectElement).value).toBe(
    "",
  );
  expect(screen.getByText(/之前选择的声音当前不可用/)).toBeTruthy();
});
it("shows the playing voice snapshot and disables voice changes while suspended", () => {
  mocks.playing = true;
  mocks.voiceName = "Daniel";
  render(
    <ScriptTraining
      input={input}
      id="script"
      profileId="default"
      busy={false}
      suspended={true}
      onSave={vi.fn()}
      notify={vi.fn()}
    />,
  );
  expect(screen.getByText("当前声音：Daniel")).toBeTruthy();
  expect(
    (screen.getByLabelText("朗读声音") as HTMLSelectElement).disabled,
  ).toBe(true);
});
it("announces a recovered voice without reporting failure or changing the saved preference", () => {
  mocks.playing = true;
  mocks.voiceName = "Daniel";
  mocks.playbackNotice = "原声音暂不可用，本次改用 Daniel。";
  mount();
  expect(screen.getByText(mocks.playbackNotice).getAttribute("role")).toBe(
    "status",
  );
  expect(screen.getByText("当前声音：Daniel")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(mocks.chooseVoice).not.toHaveBeenCalled();
});
it("unmarks completed and focus entries and lets focus links select sentences", async () => {
  const { save } = mount({
    ...input,
    study: { ...input.study, sentenceChecks: [0], focusSentences: [0, 1] },
  });
  fireEvent.click(screen.getByRole("button", { name: "已自查读完这一句" }));
  await waitFor(() =>
    expect(save.mock.calls[0][0].study.sentenceChecks).toEqual([]),
  );
  fireEvent.click(screen.getByRole("button", { name: "取消重点练习" }));
  await waitFor(() =>
    expect(save.mock.calls[1][0].study.focusSentences).toEqual([1]),
  );
  fireEvent.click(screen.getByRole("button", { name: "第 2 句" }));
  expect(screen.getByLabelText("当前练习句子").textContent).toBe(
    "Nice to meet you.",
  );
});
it("keeps a ready recording mounted during exemplar playback and guards navigation", () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: "ready" }));
  const before = mocks.unmounted.mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "听这一句" }));
  expect(mocks.unmounted).toHaveBeenCalledTimes(before);
  let allowed = true;
  actEvent(() => {
    allowed = window.dispatchEvent(
      new Event("lingoquest:before-leave-scripts", { cancelable: true }),
    );
  });
  expect(allowed).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "继续当前练习" }));
  fireEvent.click(screen.getByRole("button", { name: "下一句" }));
  expect(screen.getByRole("alert")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "我已确认录音下载成功" }));
  fireEvent.click(screen.getByRole("button", { name: "下一句" }));
  expect(screen.getByLabelText("当前练习句子").textContent).toBe(
    "Nice to meet you.",
  );
});
it("treats download as pending confirmation, save as preserved, and can abandon explicitly", () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: "ready" }));
  fireEvent.click(screen.getByRole("button", { name: "download" }));
  expect(screen.getByRole("alert")).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", { name: "放弃本次临时录音或转写" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "ready" }));
  fireEvent.click(screen.getByRole("button", { name: "saved" }));
  expect(
    window.dispatchEvent(
      new Event("lingoquest:before-leave-scripts", { cancelable: true }),
    ),
  ).toBe(true);
});
it("blocks switching tools and playing during capture, and persists only through explicit save", async () => {
  const { notify } = mount();
  fireEvent.click(screen.getByRole("button", { name: "before record" }));
  fireEvent.click(screen.getByRole("button", { name: "capturing" }));
  fireEvent.click(screen.getByRole("button", { name: "转写与文字核对" }));
  expect(screen.getByRole("alert")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "听这一句" }));
  expect(mocks.play).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "放弃本次临时录音或转写" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "store audio" }));
  await waitFor(() =>
    expect(mocks.save).toHaveBeenCalledWith(
      "default",
      expect.objectContaining({ taskId: expect.stringContaining("script:") }),
    ),
  );
  mocks.save.mockRejectedValueOnce(new Error("storage full"));
  fireEvent.click(screen.getByRole("button", { name: "store audio" }));
  await waitFor(() => expect(notify).toHaveBeenCalledWith("storage full"));
});
it("records recognition differences honestly and supports full transcript practice", async () => {
  const { save } = mount();
  fireEvent.click(screen.getByRole("button", { name: "转写与文字核对" }));
  fireEvent.click(screen.getByRole("button", { name: "before recognition" }));
  fireEvent.click(screen.getByRole("button", { name: "compare" }));
  await waitFor(() =>
    expect(save.mock.calls[0][0].study.attempts[0]).toMatchObject({
      source: "recognition",
      completed: false,
      changedWords: 1,
    }),
  );
  expect(screen.getByRole("region", { name: "文字核对结果" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "整篇演练" }));
  fireEvent.click(screen.getByRole("button", { name: "compare" }));
  await waitFor(() =>
    expect(save.mock.calls.at(-1)?.[0].study.attempts[0].scope).toBe("full"),
  );
  fireEvent.click(screen.getByRole("button", { name: "listening" }));
  fireEvent.click(screen.getByRole("button", { name: "逐句练习" }));
  expect(screen.getByRole("alert")).toBeTruthy();
});
it("shows stored provenance without presenting text or recordings as pronunciation grades", () => {
  mount({
    ...input,
    study: {
      ...input.study,
      attempts: [
        {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scope: "full",
          index: null,
          source: "self",
          expectedWords: 7,
          matchedWords: 0,
          missingWords: 0,
          extraWords: 0,
          changedWords: 0,
          completed: true,
        },
      ],
    },
  });
  expect(screen.getByText("整篇 · 录音后自查")).toBeTruthy();
  expect(screen.getByText("已自查完整读完")).toBeTruthy();
});
import { act } from "@testing-library/react";
function actEvent(callback: () => void) {
  act(callback);
}

it("protects unconfirmed transcript after recognition has stopped", () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: "转写与文字核对" }));
  fireEvent.click(screen.getByRole("button", { name: "dirty text" }));
  let allowed = true;
  actEvent(() => {
    allowed = window.dispatchEvent(
      new Event("lingoquest:before-leave-scripts", { cancelable: true }),
    );
  });
  expect(allowed).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "整篇演练" }));
  expect(screen.getByRole("alert")).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", { name: "放弃本次临时录音或转写" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "整篇演练" }));
  expect(screen.getByText("把整篇连起来")).toBeTruthy();
});
