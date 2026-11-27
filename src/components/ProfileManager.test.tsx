import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import ProfileManager from "./ProfileManager";

const profiles = [
  { id: "default", name: "小树", xp: 30, readError: null },
  { id: "other", name: "小海", xp: 0, readError: null },
];

function setup(overrides: Partial<Parameters<typeof ProfileManager>[0]> = {}) {
  const props = {
    currentId: "default",
    profiles,
    error: null,
    onSelect: vi.fn().mockResolvedValue(true),
    onCreate: vi.fn().mockResolvedValue(true),
    onClose: vi.fn(),
    ...overrides,
  };
  render(<ProfileManager {...props} />);
  return props;
}

afterEach(cleanup);

describe("本机档案管理", () => {
  it("explains local profiles and identifies the original/current progress", () => {
    setup();
    expect(screen.getByRole("dialog", { name: "本机学习档案" })).toBeTruthy();
    expect(screen.getByText(/原来的学习记录/)).toBeTruthy();
    expect(screen.getByText("正在使用")).toBeTruthy();
    expect(screen.getByText(/不是带密码的账户/)).toBeTruthy();
    expect(screen.getByText(/不会自动同步到其他设备/)).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "切换到小树" })
        .hasAttribute("disabled"),
    ).toBe(true);
  });

  it("switches by identifier without making a second close callback", async () => {
    const props = setup();
    fireEvent.click(screen.getByRole("button", { name: "切换到小海" }));
    await waitFor(() => expect(props.onSelect).toHaveBeenCalledWith("other"));
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it("creates a trimmed named profile", async () => {
    const props = setup();
    fireEvent.change(screen.getByLabelText("新档案的称呼"), {
      target: { value: "  小月  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "创建并开始" }));
    await waitFor(() => expect(props.onCreate).toHaveBeenCalledWith("小月"));
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it.each(["   ", "月".repeat(25)])(
    "rejects invalid names before calling storage",
    async (name) => {
      const props = setup();
      fireEvent.change(screen.getByLabelText("新档案的称呼"), {
        target: { value: name },
      });
      fireEvent.submit(
        screen.getByRole("button", { name: "创建并开始" }).closest("form")!,
      );
      await waitFor(() =>
        expect(screen.getByRole("alert").textContent).toContain("1–24"),
      );
      expect(props.onCreate).not.toHaveBeenCalled();
    },
  );

  it("retains the input and allows retry after failed creation", async () => {
    const props = setup({
      onCreate: vi
        .fn()
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(true),
    });
    fireEvent.change(screen.getByLabelText("新档案的称呼"), {
      target: { value: "小月" },
    });
    fireEvent.click(screen.getByRole("button", { name: "创建并开始" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("未能创建"),
    );
    expect(
      (screen.getByLabelText("新档案的称呼") as HTMLInputElement).value,
    ).toBe("小月");
    expect(props.onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "创建并开始" }));
    await waitFor(() => expect(props.onCreate).toHaveBeenCalledTimes(2));
  });

  it("keeps the dialog open when a parent rejects a dirty-profile switch", async () => {
    const props = setup({ onSelect: vi.fn().mockResolvedValue(false) });
    fireEvent.click(screen.getByRole("button", { name: "切换到小海" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("确认备份已下载后重新打开"),
    );
    expect(props.onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("handles thrown errors and blocks duplicate actions while pending", async () => {
    let reject: (reason: Error) => void = () => {};
    const pending = new Promise<boolean>((_, rejectPromise) => {
      reject = rejectPromise;
    });
    const props = setup({ onSelect: vi.fn().mockReturnValue(pending) });
    const button = screen.getByRole("button", { name: "切换到小海" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(props.onSelect).toHaveBeenCalledTimes(1);
    expect(
      screen
        .getByRole("button", { name: "创建并开始" })
        .hasAttribute("disabled"),
    ).toBe(true);
    reject(new Error("disk denied"));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("未能切换"),
    );
    expect(button.hasAttribute("disabled")).toBe(false);
  });

  it("prevents creation at eight profiles but still permits switching", () => {
    const full = Array.from({ length: 8 }, (_, index) => ({
      id: index ? `profile-${index}` : "default",
      name: `旅行者${index}`,
      xp: 0,
      readError: null,
    }));
    setup({ profiles: full });
    expect(
      screen
        .getByRole("button", { name: "创建并开始" })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(screen.getByText(/最多保留 8 个/)).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "切换到旅行者1" })
        .hasAttribute("disabled"),
    ).toBe(false);
  });

  it("closes from the return action when no work is pending", () => {
    const props = setup();
    fireEvent.click(screen.getByRole("button", { name: "返回学习" }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it("blocks escape, backdrop and close while a profile is being prepared", async () => {
    let resolve: (value: boolean) => void = () => {};
    const pending = new Promise<boolean>((resolvePromise) => {
      resolve = resolvePromise;
    });
    const props = setup({ onCreate: vi.fn().mockReturnValue(pending) });
    fireEvent.change(screen.getByLabelText("新档案的称呼"), {
      target: { value: "小月" },
    });
    fireEvent.click(screen.getByRole("button", { name: "创建并开始" }));
    expect(
      screen
        .getByRole("button", { name: "关闭档案管理" })
        .hasAttribute("disabled"),
    ).toBe(true);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    fireEvent.mouseDown(screen.getByRole("dialog").parentElement!);
    expect(props.onClose).not.toHaveBeenCalled();
    resolve(false);
    await waitFor(() =>
      expect(
        screen
          .getByRole("button", { name: "关闭档案管理" })
          .hasAttribute("disabled"),
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole("button", { name: "关闭档案管理" }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it("shows damaged records and disables creation for a damaged directory", () => {
    setup({
      profiles: [
        ...profiles,
        {
          id: "bad",
          name: "无法读取的档案",
          xp: 0,
          readError: "档案无法读取，原数据已保留。",
        },
      ],
      error: "目录无法读取，请先导出备份。",
    });
    expect(
      screen
        .getByRole("button", { name: "切换到无法读取的档案" })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(screen.getByText("档案无法读取，原数据已保留。")).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "创建并开始" })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(screen.getByText("目录无法读取，请先导出备份。")).toBeTruthy();
  });
});
