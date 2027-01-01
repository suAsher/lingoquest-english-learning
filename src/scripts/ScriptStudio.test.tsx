import {
  fireEvent,
  render,
  screen,
  waitFor,
  cleanup,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ScriptStudio from "./ScriptStudio";
const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  local: vi.fn(),
  cloud: vi.fn(),
}));
vi.mock("./repository", () => ({
  createLocalScriptRepository: mocks.local,
  createCloudScriptRepository: mocks.cloud,
}));
vi.mock("./useScriptPlayback", () => ({
  default: () => ({
    play: vi.fn(),
    stop: vi.fn(),
    currentIndex: null,
    playing: false,
    error: "",
  }),
}));
vi.mock("./ScriptRecognition", () => ({
  default: ({ onConfirm }: any) => (
    <button onClick={() => onConfirm("Hello team.", "typed")}>测试核对</button>
  ),
}));
vi.mock("../components/SpeakingRecorder", () => ({
  default: ({ onReadyChange }: any) => (
    <button onClick={() => onReadyChange(true)}>测试录音就绪</button>
  ),
}));
const doc = {
  id: "7eae632a-3b62-4e16-955a-038941e1bccb",
  revision: 1,
  title: "My introduction",
  text: "Hello team. Nice to meet you.",
  study: { sentenceChecks: [0], focusSentences: [1], attempts: [] },
  createdAt: "2026-11-11T00:00:00.000Z",
  updatedAt: "2026-11-11T00:00:00.000Z",
};
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  const repo = {
    list: mocks.list,
    create: mocks.create,
    update: mocks.update,
    remove: mocks.remove,
  };
  mocks.local.mockReturnValue(repo);
  mocks.cloud.mockReturnValue(repo);
  mocks.list.mockResolvedValue([doc]);
  mocks.create.mockImplementation(async (input) => ({ ...doc, ...input }));
  mocks.update.mockImplementation(async (id, rev, input) => ({
    ...doc,
    ...input,
    revision: rev + 1,
  }));
  mocks.remove.mockResolvedValue(undefined);
});
afterEach(cleanup);
const mount = () =>
  render(<ScriptStudio profileId="default" notify={vi.fn()} />);
async function open() {
  fireEvent.click(
    await screen.findByRole("button", { name: "打开讲稿：My introduction" }),
  );
}
describe("private script studio", () => {
  it("creates an actual saved script and opens practice", async () => {
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "新建讲稿" }));
    fireEvent.change(screen.getByLabelText("讲稿标题"), {
      target: { value: "My work" },
    });
    fireEvent.change(screen.getByLabelText("英文原稿"), {
      target: { value: "I help customers." },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存讲稿" }));
    await waitFor(() => expect(mocks.create).toHaveBeenCalled());
    expect(
      await screen.findByRole("heading", { name: "My work" }),
    ).toBeTruthy();
    expect(screen.getByLabelText("当前练习句子").textContent).toBe(
      "I help customers.",
    );
  });
  it("never falls back to guest storage for an account without a verified API", () => {
    render(
      <ScriptStudio
        profileId="account-7eae632a-3b62-4e16-955a-038941e1bccb"
        notify={vi.fn()}
      />,
    );
    expect(mocks.local).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("账号");
  });
  it("resets previous training evidence when the manuscript changes", async () => {
    mount();
    await open();
    fireEvent.click(screen.getByRole("button", { name: "编辑原稿" }));
    fireEvent.change(screen.getByLabelText("英文原稿"), {
      target: { value: "Good morning everyone." },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存讲稿" }));
    await waitFor(() =>
      expect(mocks.update).toHaveBeenCalledWith(
        doc.id,
        1,
        expect.objectContaining({
          study: { sentenceChecks: [], focusSentences: [], attempts: [] },
        }),
      ),
    );
  });
  it("keeps a conflict draft across a remount without replacing the saved original", async () => {
    mocks.update.mockRejectedValue(new Error("云端已有新版本"));
    const view = mount();
    await open();
    fireEvent.click(screen.getByRole("button", { name: "编辑原稿" }));
    fireEvent.change(screen.getByLabelText("英文原稿"), {
      target: { value: "My unsaved version." },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存讲稿" }));
    await screen.findByText("云端已有新版本");
    view.unmount();
    mount();
    fireEvent.click(
      await screen.findByRole("button", { name: /恢复草稿：My introduction/ }),
    );
    expect(
      (screen.getByLabelText("英文原稿") as HTMLTextAreaElement).value,
    ).toBe("My unsaved version.");
  });
  it("records typed checks honestly and requires explicit full-reading self-check", async () => {
    mount();
    await open();
    fireEvent.click(screen.getByRole("button", { name: "转写与文字核对" }));
    fireEvent.click(screen.getByRole("button", { name: "测试核对" }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalled());
    expect(mocks.update.mock.calls[0][2].study.attempts[0]).toMatchObject({
      source: "typed",
      completed: false,
    });
    fireEvent.click(screen.getByRole("button", { name: "整篇演练" }));
    fireEvent.click(screen.getByRole("button", { name: "录音回听" }));
    expect(
      (
        screen.getByRole("button", {
          name: "记录这次完整朗读",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "测试录音就绪" }));
    fireEvent.click(screen.getByLabelText("我已回听录音，确认全文读完"));
    fireEvent.click(screen.getByRole("button", { name: "记录这次完整朗读" }));
    await waitFor(() =>
      expect(
        mocks.update.mock.calls.at(-1)?.[2].study.attempts.at(-1),
      ).toMatchObject({ source: "self", scope: "full", completed: true }),
    );
  });
});

it("lists an empty library and reports a failed initial read", async () => {
  mocks.list.mockResolvedValue([]);
  const view = mount();
  await screen.findByText("从你真正需要说的第一段开始");
  fireEvent.click(screen.getByRole("button", { name: "刷新讲稿" }));
  await waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(2));
  view.unmount();
  mocks.list.mockRejectedValue(new Error("读取失败"));
  mount();
  expect(await screen.findByText("读取失败")).toBeTruthy();
});
it("deletes only after explicit confirmation and retains a failed deletion", async () => {
  mount();
  await open();
  fireEvent.click(screen.getByRole("button", { name: "删除讲稿" }));
  fireEvent.click(screen.getByRole("button", { name: "取消删除" }));
  expect(mocks.remove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "删除讲稿" }));
  mocks.remove.mockRejectedValueOnce(new Error("删除冲突"));
  fireEvent.click(screen.getByRole("button", { name: "确认删除讲稿" }));
  await screen.findByText("删除冲突");
  fireEvent.click(screen.getByRole("button", { name: "删除讲稿" }));
  fireEvent.click(screen.getByRole("button", { name: "确认删除讲稿" }));
  await waitFor(() => expect(mocks.remove).toHaveBeenCalledTimes(2));
  await screen.findByText("从你真正需要说的第一段开始");
});
it("exports a manuscript and imports a checked single-script backup", async () => {
  const create = vi.fn(() => "blob:test"),
    revoke = vi.fn();
  vi.stubGlobal(
    "URL",
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }),
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  mount();
  await open();
  fireEvent.click(screen.getByRole("button", { name: "导出讲稿" }));
  expect(create).toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "返回讲稿列表" }));
  await screen.findByRole("button", { name: "导入讲稿文件" });
  fireEvent.click(screen.getByRole("button", { name: "导入讲稿文件" }));
  const file = new File(["x"], "manuscript.json", { type: "application/json" });
  Object.defineProperty(file, "text", {
    value: async () =>
      JSON.stringify({
        format: "lingoquest-personal-script",
        version: 1,
        script: {
          title: "Imported",
          text: "Hello world.",
          study: { sentenceChecks: [], focusSentences: [], attempts: [] },
        },
      }),
  });
  fireEvent.change(screen.getByLabelText("导入讲稿 JSON"), {
    target: { files: [file] },
  });
  expect(await screen.findByDisplayValue("Imported")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "保存讲稿" }));
  await screen.findByRole("heading", { name: "Imported" });
  vi.restoreAllMocks();
});
it("rejects wrong and oversized imports without replacing saved documents", async () => {
  mount();
  await screen.findByRole("button", { name: "新建讲稿" });
  const wrong = new File(["x"], "wrong.json");
  Object.defineProperty(wrong, "text", { value: async () => '{"version":12}' });
  fireEvent.change(screen.getByLabelText("导入讲稿 JSON"), {
    target: { files: [wrong] },
  });
  await screen.findByText(
    "这不是有效的单篇讲稿文件。普通学习备份请到“我的”导入。",
  );
  const huge = new File(["x".repeat(150001)], "huge.json");
  fireEvent.change(screen.getByLabelText("导入讲稿 JSON"), {
    target: { files: [huge] },
  });
  await screen.findByText("讲稿文件过大，请导入本应用导出的单篇 JSON。");
  expect(mocks.create).not.toHaveBeenCalled();
});
it("retains partial input when returning and requires confirmation to discard recovery", async () => {
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "新建讲稿" }));
  fireEvent.change(screen.getByLabelText("讲稿标题"), {
    target: { value: "Partial" },
  });
  fireEvent.click(screen.getByRole("button", { name: "返回讲稿列表" }));
  await screen.findByRole("button", { name: "恢复草稿：Partial" });
  fireEvent.click(screen.getByRole("button", { name: "丢弃草稿" }));
  fireEvent.click(screen.getByRole("button", { name: "保留" }));
  expect(
    screen.getByRole("button", { name: "恢复草稿：Partial" }),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "丢弃草稿" }));
  fireEvent.click(screen.getByRole("button", { name: "确认丢弃草稿" }));
  expect(
    screen.queryByRole("button", { name: "恢复草稿：Partial" }),
  ).toBeNull();
});

it("opens the scene as a local draft without automatically uploading it", async () => {
  render(
    <ScriptStudio
      profileId={`account-${doc.id}`}
      api={vi.fn().mockResolvedValue({ enabled: false })}
      initialScene="work"
      notify={vi.fn()}
    />,
  );
  expect(
    ((await screen.findByLabelText("英文原稿")) as HTMLTextAreaElement).value,
  ).toContain("showing me around");
  expect(mocks.create).not.toHaveBeenCalled();
});
it("previews a guest copy before any cloud writes", async () => {
  render(
    <ScriptStudio
      profileId={`account-${doc.id}`}
      api={vi.fn().mockResolvedValue({ enabled: false })}
      notify={vi.fn()}
    />,
  );
  await screen.findByRole("button", { name: "打开讲稿：My introduction" });
  expect(mocks.local).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("从本机游客档案复制讲稿"));
  fireEvent.click(screen.getByRole("button", { name: "查看本机游客讲稿" }));
  fireEvent.click(await screen.findByRole("button", { name: /预览副本/ }));
  expect(mocks.create).not.toHaveBeenCalled();
  // The account holds the very same one already, so a second copy is asked for.
  expect(screen.getByText("这篇已经在账号里了。")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "另存为一份副本" }));
  expect((screen.getByLabelText("英文原稿") as HTMLTextAreaElement).value).toBe(
    doc.text,
  );
  fireEvent.click(screen.getByRole("button", { name: "保存讲稿" }));
  await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
  expect(mocks.update).not.toHaveBeenCalled();
});
