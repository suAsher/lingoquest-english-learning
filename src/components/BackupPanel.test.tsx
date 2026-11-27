import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import BackupPanel from "./BackupPanel";
import { completeLesson, createInitialProgress } from "../learning/engine";
import { adventureEncounters } from "../adventure/content";
import {
  MAX_PROGRESS_BYTES,
  loadProgress,
  parseProgress,
  saveProgress,
} from "../learning/storage";
import type { Progress } from "../learning/types";

const original = { ...createInitialProgress(), name: "小树" };
const incoming = {
  ...completeLesson(createInitialProgress(), "hello", 4, 4),
  name: "小河",
};
function choose(text: () => Promise<string>, size = 100) {
  fireEvent.change(screen.getByLabelText("选择学习备份文件"), {
    target: { files: [{ size, text }] },
  });
}
function setup(
  update = vi.fn().mockResolvedValue(true),
  progress: Progress = original,
) {
  const notify = vi.fn();
  const onImported = vi.fn();
  return {
    ...render(
      <BackupPanel
        progress={progress}
        update={update}
        notify={notify}
        onImported={onImported}
      />,
    ),
    update,
    notify,
    onImported,
  };
}

function longLivedProgress(): Progress {
  const progress = createInitialProgress();
  const encounter = adventureEncounters[0],
    intent = encounter.intents[0];
  const response = "I would like some café, please. "
    .repeat(20)
    .slice(0, 500)
    .trim();
  const attempts = Object.fromEntries(
    Array.from({ length: 1350 }, (_, index) => {
      const id = `enc-${index + 1}`;
      return [
        id,
        {
          id,
          encounterId: encounter.id,
          intentId: intent.id,
          runId: null,
          campWave: null,
          step: 2,
          responses: [response, response],
          hintedSteps: [0, 1],
          mistakes: 0,
          startedOn: "2026-10-28",
          completedOn: "2026-10-28",
          rewardClaimed: false,
          selfChecked: true,
          spokenOn: null,
        },
      ];
    }),
  );
  return {
    ...progress,
    adventure: {
      ...progress.adventure,
      sequence: 1350,
      activeAttemptId: "enc-1350",
      attempts,
      daily: { "2026-10-28": { waves: [], missions: Object.keys(attempts) } },
    },
  };
}

async function blobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("backup safety", () => {
  it("exports a long-lived allowed save compactly and imports that exact UTF-8 file again", async () => {
    const progress = longLivedProgress();
    saveProgress(progress);
    expect(parseProgress(JSON.stringify(progress))).toEqual(progress);
    expect(
      new TextEncoder().encode(JSON.stringify(progress, null, 2)).byteLength,
    ).toBeGreaterThan(2_000_000);
    let exported!: Blob;
    const create = vi.fn((blob: Blob) => {
      exported = blob;
      return "blob:long-backup";
    });
    vi.stubGlobal("URL", { createObjectURL: create, revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const update = vi.fn(async (next: Progress) => {
      saveProgress(next);
      return true;
    });
    setup(update, progress);
    fireEvent.click(screen.getByRole("button", { name: "导出学习备份" }));
    expect(create).toHaveBeenCalledOnce();
    const json = await blobText(exported);
    expect(json === JSON.stringify(progress)).toBe(true);
    expect(exported.size).toBe(new TextEncoder().encode(json).byteLength);
    choose(async () => json, exported.size);
    fireEvent.click(
      await screen.findByRole("button", { name: "替换当前档案" }),
    );
    await waitFor(() =>
      expect(update).toHaveBeenCalledExactlyOnceWith(progress),
    );
    expect(loadProgress()).toEqual(progress);
  });
  it("previews an import without changing progress, and cancellation discards it", async () => {
    const { update } = setup();
    choose(async () => JSON.stringify(incoming));
    await screen.findByRole("heading", { name: "确认这份学习备份" });
    expect(screen.getByText("小河")).toBeTruthy();
    expect(screen.getByText("30 XP")).toBeTruthy();
    expect(screen.getByText("1 个基础课程 · 0 个活动")).toBeTruthy();
    expect(update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "取消导入" }));
    expect(screen.queryByRole("button", { name: "替换当前档案" })).toBeNull();
    expect(update).not.toHaveBeenCalled();
  });

  it("only replaces the current profile after explicit confirmation", async () => {
    const { update, onImported, notify } = setup();
    choose(async () => JSON.stringify(incoming));
    fireEvent.click(
      await screen.findByRole("button", { name: "替换当前档案" }),
    );
    await waitFor(() =>
      expect(update).toHaveBeenCalledExactlyOnceWith(incoming),
    );
    await waitFor(() =>
      expect(onImported).toHaveBeenCalledExactlyOnceWith(incoming),
    );
    expect(notify).toHaveBeenCalledWith(
      "学习备份已导入当前档案，其他档案没有改变。",
    );
    expect(screen.queryByRole("button", { name: "替换当前档案" })).toBeNull();
  });

  it("keeps the preview for retry when saving fails and blocks double confirmation", async () => {
    let finish!: (saved: boolean) => void;
    const update = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<boolean>((resolve) => {
            finish = resolve;
          }),
      )
      .mockResolvedValue(true);
    setup(update);
    choose(async () => JSON.stringify(incoming));
    const button = await screen.findByRole("button", { name: "替换当前档案" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(update).toHaveBeenCalledTimes(1);
    finish(false);
    await screen.findByRole("alert");
    expect(screen.getByRole("button", { name: "替换当前档案" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "替换当前档案" }));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(2));
  });

  it("rejects oversized or malformed files without changing the current profile", async () => {
    const { update } = setup();
    const text = vi.fn();
    choose(text, MAX_PROGRESS_BYTES + 1);
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      expect.stringContaining("文件过大"),
    );
    expect(text).not.toHaveBeenCalled();
    choose(async () => "{broken");
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("存档格式无效"),
    );
    expect(update).not.toHaveBeenCalled();
  });

  it("does not apply or announce a file that finishes reading after unmount", async () => {
    let finish!: (json: string) => void;
    const { unmount, update, notify, onImported } = setup();
    choose(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    );
    unmount();
    finish(JSON.stringify(incoming));
    await Promise.resolve();
    expect(update).not.toHaveBeenCalled();
    expect(onImported).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it("ignores an older read when a newer file has been chosen", async () => {
    let finish!: (json: string) => void;
    setup();
    choose(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    );
    choose(async () => JSON.stringify(incoming));
    await screen.findByText("小河");
    finish(JSON.stringify({ ...original, name: "旧文件" }));
    await Promise.resolve();
    expect(screen.queryByText("旧文件")).toBeNull();
  });

  it("allows retry after a save exception without discarding the preview", async () => {
    const update = vi
      .fn()
      .mockRejectedValueOnce(new Error("存储暂不可用"))
      .mockResolvedValue(true);
    const { onImported } = setup(update);
    choose(async () => JSON.stringify(incoming));
    fireEvent.click(
      await screen.findByRole("button", { name: "替换当前档案" }),
    );
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("存储暂不可用"),
    );
    expect(onImported).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "替换当前档案" }));
    await waitFor(() =>
      expect(onImported).toHaveBeenCalledExactlyOnceWith(incoming),
    );
  });

  it("can cancel a pending read and does not reveal its late result", async () => {
    let finish!: (json: string) => void;
    const { update } = setup();
    choose(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    );
    fireEvent.click(screen.getByRole("button", { name: "取消读取" }));
    finish(JSON.stringify(incoming));
    await Promise.resolve();
    expect(screen.queryByText("小河")).toBeNull();
    expect(update).not.toHaveBeenCalled();
  });

  it("does not notify another profile after a confirmation resolves during unmount", async () => {
    let finish!: (saved: boolean) => void;
    const update = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          finish = resolve;
        }),
    );
    const { unmount, onImported, notify } = setup(update);
    choose(async () => JSON.stringify(incoming));
    fireEvent.click(
      await screen.findByRole("button", { name: "替换当前档案" }),
    );
    unmount();
    finish(true);
    await Promise.resolve();
    expect(onImported).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it("exports this profile with a safe descriptive filename and releases the object URL", async () => {
    vi.useFakeTimers();
    const create = vi.fn().mockReturnValue("blob:backup");
    const revoke = vi.fn();
    vi.stubGlobal("URL", { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    render(
      <BackupPanel
        progress={{ ...original, name: "../小树:/\\?*" }}
        update={vi.fn()}
        notify={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "导出学习备份" }));
    const anchor = click.mock.instances[0] as HTMLAnchorElement;
    expect(anchor.download).toMatch(
      /^LingoQuest-小树-\d{4}-\d{2}-\d{2}\.json$/,
    );
    expect(create).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(revoke).toHaveBeenCalledWith("blob:backup");
    vi.unstubAllGlobals();
  });
});
