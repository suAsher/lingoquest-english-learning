import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ScriptTraining from "../scripts/ScriptTraining";
import VocabularyCollection from "./VocabularyCollection";
import Review from "./Review";
import { completeLesson, createInitialProgress } from "../learning/engine";

vi.mock("../learning/catalog", async (original) => {
  const actual = await original<typeof import("../learning/catalog")>();
  return {
    ...actual,
    allWords: [
      ...actual.allWords,
      {
        ...actual.allWords[0],
        id: "compound-test",
        english: "co-worker",
      },
    ],
  };
});

const mocks = vi.hoisted(() => ({
  props: vi.fn(),
  playText: vi.fn(),
  stop: vi.fn(),
}));
vi.mock("../pronunciation/PronunciationPractice", () => ({
  default: (props: any) => {
    mocks.props(props);
    return (
      <section aria-label="模拟声学评测入口">
        <span>{props.referenceText}</span>
        <button onClick={() => props.onBusyChange?.(true)}>
          assessment busy
        </button>
        <button onClick={() => props.onBusyChange?.(false)}>
          assessment idle
        </button>
        <button onClick={() => props.onListen("customers", true)}>
          assessment listen
        </button>
        <button onClick={() => props.onBeforeRecord?.()}>
          assessment record
        </button>
      </section>
    );
  },
}));
vi.mock("../scripts/useScriptPlayback", () => ({
  default: () => ({
    play: vi.fn(),
    playText: mocks.playText,
    stop: mocks.stop,
    playing: false,
    currentIndex: null,
    error: "",
    voiceName: "",
    notice: "",
  }),
}));
const script = {
  title: "Example",
  text: "Hello team. Thank you.",
  study: { sentenceChecks: [], focusSentences: [], attempts: [] },
};
const api = vi.fn();
const learned = () => {
  const progress = completeLesson(createInitialProgress(), "hello", 4, 4);
  return {
    ...progress,
    reviews: Object.fromEntries(
      Object.entries(progress.reviews).map(([id, value]) => [
        id,
        { ...value, due: "2020-01-01" },
      ]),
    ),
  };
};
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

it("binds script word and sentence assessment to the account without saving self-check grades", () => {
  const onSave = vi.fn();
  render(
    <ScriptTraining
      input={script}
      id="script"
      profileId="account-example"
      api={api}
      busy={false}
      suspended={false}
      onSave={onSave}
      notify={vi.fn()}
    />,
  );
  expect(
    screen
      .getByRole("button", { name: "跟读校验" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  expect(mocks.props).toHaveBeenLastCalledWith(
    expect.objectContaining({
      api,
      referenceText: "Hello team.",
      kind: "sentence",
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "assessment listen" }));
  expect(mocks.playText).toHaveBeenLastCalledWith("customers", true);
  fireEvent.click(screen.getByRole("button", { name: "assessment record" }));
  expect(mocks.stop).toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "assessment busy" }));
  fireEvent.click(screen.getByRole("button", { name: "下一句" }));
  fireEvent.click(screen.getByRole("button", { name: "录音回听" }));
  fireEvent.click(screen.getByRole("button", { name: "练习单词：Hello" }));
  expect(mocks.props).toHaveBeenLastCalledWith(
    expect.objectContaining({ referenceText: "Hello team." }),
  );
  expect(screen.getByRole("alert")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "继续当前练习" }));
  fireEvent.click(screen.getByRole("button", { name: "assessment idle" }));
  fireEvent.click(screen.getByRole("button", { name: "练习单词：Hello" }));
  expect(mocks.props).toHaveBeenLastCalledWith(
    expect.objectContaining({ referenceText: "Hello", kind: "word" }),
  );
  expect(onSave).not.toHaveBeenCalled();
});

it("routes full rehearsal to short sentence assessment without submitting the whole manuscript", () => {
  render(
    <ScriptTraining
      input={script}
      id="script"
      profileId="account-example"
      api={api}
      busy={false}
      suspended={false}
      onSave={vi.fn()}
      notify={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "整篇演练" }));
  expect(screen.queryByRole("region", { name: "模拟声学评测入口" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "切换到逐句校验" }));
  expect(mocks.props).toHaveBeenLastCalledWith(
    expect.objectContaining({ referenceText: "Hello team.", kind: "sentence" }),
  );
});

it("opens ordinary vocabulary assessment and retains the original memory evidence", () => {
  const progress = learned();
  const original = JSON.stringify(progress);
  render(
    <VocabularyCollection progress={progress} notify={vi.fn()} api={api} />,
  );
  fireEvent.click(screen.getAllByRole("button", { name: /^跟读校验 / })[0]);
  expect(screen.getByRole("dialog", { name: "词句跟读校验" })).toBeTruthy();
  expect(mocks.props).toHaveBeenLastCalledWith(
    expect.objectContaining({ api, kind: "word" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "assessment listen" }));
  expect(mocks.playText).toHaveBeenLastCalledWith("customers", true);
  fireEvent.click(screen.getByRole("button", { name: "退出练习" }));
  expect(screen.queryByRole("region", { name: "模拟声学评测入口" })).toBeNull();
  expect(JSON.stringify(progress)).toBe(original);
});

it("keeps flashcard memory grading separate and blocks advancing during assessment", async () => {
  const onReview = vi.fn(async () => true);
  render(
    <Review
      progress={learned()}
      navigate={vi.fn()}
      notify={vi.fn()}
      startLesson={vi.fn()}
      onReview={onReview}
      api={api}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /开始今日复习/ }));
  fireEvent.click(screen.getByRole("button", { name: "跟读校验当前词卡" }));
  expect(mocks.props).toHaveBeenLastCalledWith(
    expect.objectContaining({ api, kind: "word" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "assessment busy" }));
  fireEvent.click(screen.getByRole("button", { name: /揭晓意思/ }));
  fireEvent.click(screen.getByRole("button", { name: /我记得/ }));
  expect(onReview).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "assessment idle" }));
  fireEvent.click(screen.getByRole("button", { name: /我记得/ }));
  await waitFor(() => expect(onReview).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole("region", { name: "模拟声学评测入口" })).toBeNull();
});

it("treats hyphenated vocabulary as a short phrase and suspends capture under overlays", () => {
  const base = learned();
  const progress = {
    ...base,
    reviews: {
      ...base.reviews,
      "compound-test": Object.values(base.reviews)[0],
    },
  };
  const view = render(
    <VocabularyCollection progress={progress} notify={vi.fn()} api={api} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "跟读校验 co-worker" }));
  expect(mocks.props).toHaveBeenLastCalledWith(
    expect.objectContaining({ referenceText: "co-worker", kind: "sentence" }),
  );
  view.rerender(
    <VocabularyCollection
      progress={progress}
      notify={vi.fn()}
      api={api}
      suspended
    />,
  );
  expect(mocks.props).toHaveBeenLastCalledWith(
    expect.objectContaining({ suspended: true }),
  );
  fireEvent.click(screen.getByRole("button", { name: "退出练习" }));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("cancels an assessment panel on closing review and keeps explicit forgotten ratings", async () => {
  const base = learned();
  const progress = {
    ...base,
    reviews: Object.fromEntries(Object.entries(base.reviews).slice(0, 1)),
  };
  const onReview = vi.fn(async () => true);
  const view = render(
    <Review
      progress={progress}
      navigate={vi.fn()}
      notify={vi.fn()}
      startLesson={vi.fn()}
      onReview={onReview}
      api={api}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /开始今日复习/ }));
  fireEvent.click(screen.getByRole("button", { name: "跟读校验当前词卡" }));
  fireEvent.click(screen.getByRole("button", { name: "assessment busy" }));
  fireEvent.click(screen.getByRole("button", { name: "退出练习" }));
  expect(screen.queryByRole("region", { name: "模拟声学评测入口" })).toBeNull();
  expect(onReview).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /开始今日复习/ }));
  fireEvent.click(screen.getByRole("button", { name: /揭晓意思/ }));
  fireEvent.click(screen.getByRole("button", { name: /还不熟，再见一次/ }));
  await waitFor(() =>
    expect(onReview).toHaveBeenCalledWith(
      Object.keys(progress.reviews)[0],
      false,
    ),
  );
  expect(await screen.findByText("又一次相遇，记得更牢了。")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /收好背包/ }));
  view.unmount();
});
