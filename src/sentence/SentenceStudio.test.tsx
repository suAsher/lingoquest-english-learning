import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../account/api";
import { openLesson } from "./library";
import SentenceStudio from "./SentenceStudio";

vi.mock("../practice/audio", () => ({
  playPracticeSequence: vi.fn(),
  registerNarration: vi.fn(),
  stopPracticeAudio: vi.fn(),
}));
const caps = {
  enabled: true,
  reason: null,
  remaining: 20,
  daily: 20,
  consentVersion: "sentence-v1",
};
const mine = "他们今天晚上不加班。";
/** An answer for a sentence of the learner's own, built on a prepared one. */
const answer = (zh = mine) => ({ ...openLesson("busy")!, originalText: zh });
type Call = (
  path: string,
  options?: { body?: Record<string, unknown>; signal?: AbortSignal },
) => Promise<unknown>;
const open = (reply: Call, props = {}) => {
  const api = vi.fn<Call>((path, options) =>
    path.endsWith("capabilities")
      ? Promise.resolve(caps)
      : reply(path, options),
  );
  render(<SentenceStudio api={api as never} notify={vi.fn()} {...props} />);
  return {
    api,
    asked: () => api.mock.calls.filter(([path]) => path === "/api/me/sentence"),
  };
};
const write = (text: string) =>
  fireEvent.change(screen.getByLabelText(/你想说的中文/), {
    target: { value: text },
  });
const go = () =>
  fireEvent.click(screen.getByRole("button", { name: /翻译并拆解|再试一次/ }));
const agree = async () =>
  fireEvent.click(
    await screen.findByRole("checkbox", { name: /同意把这句话发给/ }),
  );

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("中英拆句 on the website", () => {
  it("opens a prepared sentence without asking anybody", async () => {
    const { asked } = open(() => Promise.reject(new Error("never")));
    write("我爱你");
    go();
    expect(
      await screen.findByText("I love you.", { selector: ".sentence-en" }),
    ).toBeTruthy();
    expect(asked()).toHaveLength(0);
    expect(screen.queryByText(/AI 生成/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^爱 ?做什么$/ }));
    expect(
      screen.getByRole("button", { name: /^love ?做什么$/ }).className,
    ).toContain("is-pair");
    fireEvent.click(screen.getByRole("button", { name: "深入学" }));
    expect(
      screen.getByRole("button", { name: /^love ?谓语动词$/ }),
    ).toBeTruthy();
  });
  it("sends a sentence only after the learner agreed, and once", async () => {
    let finish!: (value: unknown) => void;
    const { asked } = open(() => new Promise((done) => (finish = done)));
    write(mine);
    go();
    expect(screen.getByRole("alert").textContent).toMatch(/请先勾选/);
    expect(asked()).toHaveLength(0);
    await agree();
    go();
    const busy = await screen.findByRole("button", { name: /正在分析/ });
    fireEvent.click(busy);
    fireEvent.click(busy);
    expect(asked()).toHaveLength(1);
    expect(asked()[0][1]!.body).toMatchObject({
      zh: mine,
      consentVersion: "sentence-v1",
    });
    await act(async () => finish(answer()));
    expect(await screen.findByText(/AI 生成/)).toBeTruthy();
    // Another view of the same answer asks nobody again.
    fireEvent.click(screen.getByRole("button", { name: "深入学" }));
    fireEvent.click(screen.getByRole("button", { name: "简单看" }));
    expect(asked()).toHaveLength(1);
  });
  it("an answer for the old words never fills the page after they were changed", async () => {
    const waiting: ((value: unknown) => void)[] = [];
    open(() => new Promise((done) => waiting.push(done)));
    await agree();
    write(mine);
    go();
    await screen.findByRole("button", { name: /正在分析/ });
    write("我们明天见。");
    await act(async () => waiting[0](answer()));
    expect(screen.queryByText("对着看")).toBeNull();
    expect(
      (screen.getByLabelText(/你想说的中文/) as HTMLTextAreaElement).value,
    ).toBe("我们明天见。");
    go();
    await waitFor(() => expect(waiting).toHaveLength(2));
    await act(async () => waiting[1](answer("我们明天见。")));
    expect(await screen.findByText("我们明天见。")).toBeTruthy();
  });
  it("keeps the sentence and says what went wrong", async () => {
    const replies = [
      new ApiError("SENTENCE_TIMEOUT", "分析超时了，句子还在，请重试。", 504),
      new ApiError(
        "SENTENCE_INVALID_RESULT",
        "分析服务没有返回可用的结果，请重试。",
        502,
      ),
    ];
    open(() =>
      replies.length
        ? Promise.reject(replies.shift())
        : Promise.resolve(answer()),
    );
    await agree();
    write(mine);
    go();
    expect((await screen.findByRole("alert")).textContent).toMatch(/超时/);
    expect(screen.queryByText("对着看")).toBeNull();
    go();
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toMatch(/没有返回可用/),
    );
    expect(
      (screen.getByLabelText(/你想说的中文/) as HTMLTextAreaElement).value,
    ).toBe(mine);
    go();
    expect(await screen.findByText("对着看")).toBeTruthy();
  });
  it("tells what is no sentence yet, before anything is sent", async () => {
    const { asked } = open(() => Promise.reject(new Error("never")));
    await agree();
    for (const [text, says] of [
      ["？！。", /只有标点/],
      ["hello", /请用中文写/],
      ["长".repeat(151), /最多 150 个字/],
    ] as const) {
      write(text);
      go();
      expect(screen.getByRole("alert").textContent).toMatch(says);
    }
    write("  ");
    expect(
      (screen.getByRole("button", { name: /翻译并拆解/ }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(asked()).toHaveLength(0);
  });
  it("explains English that another page hands over as it is", async () => {
    const { asked } = open(() => Promise.resolve(answer("你忙吗")), {
      source: { zh: "你忙吗", en: "Are you busy today?" },
    });
    await agree();
    expect(screen.getByText(/不重新翻译/)).toBeTruthy();
    go();
    await screen.findByText("对着看");
    expect(asked()[0][1]!.body).toMatchObject({ en: "Are you busy today?" });
  });
  it("a guest has the prepared sentences and is told about the rest", () => {
    render(<SentenceStudio notify={vi.fn()} />);
    write(mine);
    go();
    expect(screen.getByRole("alert").textContent).toMatch(/要先登录/);
    fireEvent.click(screen.getByRole("button", { name: "我昨天买了一本书。" }));
    expect(
      screen.getByText("I bought a book yesterday.", {
        selector: ".sentence-en",
      }),
    ).toBeTruthy();
  });
});
