import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AppRecoveryBoundary, {
  createRecoveryBackup,
  downloadRecoveryBackup,
} from "./AppRecoveryBoundary";

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("recovering without erasing learner evidence", () => {
  it("leaves healthy content alone", () => {
    render(
      <AppRecoveryBoundary>
        <p>今天继续学习</p>
      </AppRecoveryBoundary>,
    );
    expect(screen.getByText("今天继续学习")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("shows recovery actions after a render failure and retries only when requested", () => {
    let broken = true;
    const Child = () => {
      if (broken) throw new Error("private learner answer");
      return <p>恢复了</p>;
    };
    localStorage.setItem("lingoquest.progress.v8", "{original}");
    render(
      <AppRecoveryBoundary>
        <Child />
      </AppRecoveryBoundary>,
    );
    expect(screen.getByRole("alert").textContent).not.toContain(
      "private learner answer",
    );
    expect(localStorage.getItem("lingoquest.progress.v8")).toBe("{original}");
    broken = false;
    fireEvent.click(screen.getByRole("button", { name: "重试打开应用" }));
    expect(screen.getByText("恢复了")).toBeTruthy();
  });
  it("reloads only after the user's explicit request", () => {
    const reload = vi.fn();
    const Child = () => {
      throw new Error("render failed");
    };
    render(
      <AppRecoveryBoundary reload={reload}>
        <Child />
      </AppRecoveryBoundary>,
    );
    expect(reload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "重新加载页面" }));
    expect(reload).toHaveBeenCalledOnce();
  });
  it("exports only app progress and profile data, preserving corrupt originals exactly", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const entries = {
      "lingoquest.progress.v8": "{broken",
      "lingoquest.progress.v1": "{old}",
      [`lingoquest.profile.${id}.progress.v7`]: "{named}",
      "lingoquest.profiles.v1": "{directory}",
      "lingoquest.profile.last-active": id,
    };
    for (const [key, value] of Object.entries(entries))
      localStorage.setItem(key, value);
    localStorage.setItem("auth.token", "secret");
    localStorage.setItem("lingoquest.api-key", "private");
    localStorage.setItem("lingoquest.profile.invalid.progress.v8", "unknown");
    const backup = createRecoveryBackup(
      localStorage,
      new Date("2026-10-28T10:00:00Z"),
    );
    expect(backup.format).toBe("lingoquest-recovery");
    expect(backup.entries).toEqual(entries);
    expect(backup.createdAt).toBe("2026-10-28T10:00:00.000Z");
    expect(localStorage.getItem("auth.token")).toBe("secret");
  });
  it("generates a download and explains that raw recovery files are not ordinary import files", () => {
    vi.useFakeTimers();
    const create = vi.fn(() => "blob:recovery"),
      revoke = vi.fn();
    vi.stubGlobal(
      "URL",
      Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }),
    );
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const result = downloadRecoveryBackup();
    expect(result).toMatch(/^LingoQuest-recovery-.*\.json$/);
    expect(create).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
    const Child = () => {
      throw new Error("render");
    };
    render(
      <AppRecoveryBoundary>
        <Child />
      </AppRecoveryBoundary>,
    );
    expect(screen.getByText(/不能直接当作普通学习备份导入/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "下载恢复备份" }));
    expect(screen.getByRole("status").textContent).toContain("请确认下载完成");
    vi.advanceTimersByTime(1000);
    expect(revoke).toHaveBeenCalledTimes(2);
  });
  it("shows read/download errors without clearing records or pretending success", () => {
    localStorage.setItem("lingoquest.progress.v8", "keep");
    const Child = () => {
      throw new Error("render");
    };
    render(
      <AppRecoveryBoundary>
        <Child />
      </AppRecoveryBoundary>,
    );
    vi.spyOn(Storage.prototype, "key").mockImplementation(() => {
      throw new Error("blocked");
    });
    fireEvent.click(screen.getByRole("button", { name: "下载恢复备份" }));
    expect(screen.getByRole("status").textContent).toContain("暂时无法生成");
    expect(localStorage.getItem("lingoquest.progress.v8")).toBe("keep");
  });
});
