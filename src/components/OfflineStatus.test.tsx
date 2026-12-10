import { afterEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import OfflineStatus, {
  probeOfflineStatus,
  repairOfflineCache,
} from "./OfflineStatus";

class FakeMessageChannel {
  static created: FakeMessageChannel[] = [];
  constructor() {
    FakeMessageChannel.created.push(this);
  }
  port1 = {
    onmessage: null as null | ((event: { data: unknown }) => void),
    close: vi.fn(),
  };
  port2 = {
    postMessage: (data: unknown) => this.port1.onmessage?.({ data }),
    close: vi.fn(),
  };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  FakeMessageChannel.created = [];
  document
    .querySelectorAll("[data-offline-test]")
    .forEach((node) => node.remove());
});

function setup({ ready = true, waiting = false, reply = true } = {}) {
  vi.stubGlobal("MessageChannel", FakeMessageChannel);
  const worker = {
    postMessage: vi.fn((_data, ports) => {
      if (reply)
        ports[0].postMessage({
          type: "OFFLINE_STATUS_RESULT",
          ready,
          version: "current",
        });
    }),
  };
  const registration = Object.assign(new EventTarget(), {
    waiting: waiting ? worker : null,
    installing: null,
    update: vi.fn().mockResolvedValue(undefined),
  });
  const serviceWorker = Object.assign(new EventTarget(), {
    controller: worker,
    getRegistration: vi.fn().mockResolvedValue(registration),
    ready: Promise.resolve(registration),
  });
  vi.stubGlobal("navigator", { serviceWorker, onLine: true });
  return { worker, registration, serviceWorker };
}

describe("real offline readiness", () => {
  it("reports ready only after the controlling worker confirms its cache", async () => {
    const { worker } = setup();
    render(<OfflineStatus />);
    await screen.findByText("应用和课程已可离线打开");
    expect(worker.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "OFFLINE_STATUS",
        clientAssets: expect.any(Array),
      }),
      expect.any(Array),
    );
    expect(screen.getByText(/浏览器仍可能回收缓存/)).toBeTruthy();
  });

  it("does not call an incomplete cache ready even while online", async () => {
    setup({ ready: false });
    render(<OfflineStatus />);
    await screen.findByText("离线内容尚未准备完整");
    expect(screen.queryByText("应用和课程已可离线打开")).toBeNull();
  });

  it("explicitly downloads missing offline content and checks readiness again", async () => {
    const { worker } = setup({ ready: false });
    let downloaded = false;
    worker.postMessage.mockImplementation((data, ports) => {
      if (data.type === "REPAIR_OFFLINE_CACHE") downloaded = true;
      ports[0].postMessage({
        type: data.type + "_RESULT",
        ready: downloaded,
        version: "current",
      });
    });
    render(<OfflineStatus />);
    await screen.findByText("离线内容尚未准备完整");
    fireEvent.click(screen.getByRole("button", { name: "重新下载离线内容" }));
    await screen.findByText("应用和课程已可离线打开");
    expect(
      worker.postMessage.mock.calls.some(
        ([data]) => data.type === "REPAIR_OFFLINE_CACHE",
      ),
    ).toBe(true);
    expect(worker.postMessage.mock.calls.at(-1)?.[0].type).toBe(
      "OFFLINE_STATUS",
    );
  });

  it("does not claim readiness after a failed offline download", async () => {
    const { worker } = setup({ ready: false });
    worker.postMessage.mockImplementation((data, ports) => {
      ports[0].postMessage({
        type: data.type + "_RESULT",
        ready: false,
        error: data.type === "REPAIR_OFFLINE_CACHE",
        version: "current",
      });
    });
    render(<OfflineStatus />);
    await screen.findByText("离线内容尚未准备完整");
    fireEvent.click(screen.getByRole("button", { name: "重新下载离线内容" }));
    await screen.findByText(
      "未能确认离线内容下载完成。请检查网络后重试；若刚更新，请关闭旧窗口后重新打开。",
    );
    expect(screen.queryByText("应用和课程已可离线打开")).toBeNull();
  });

  it("explains a different page version after downloading its worker cache", async () => {
    const { worker } = setup({ ready: false });
    worker.postMessage.mockImplementation((data, ports) => {
      ports[0].postMessage({
        type: data.type + "_RESULT",
        ready: false,
        version: "other",
      });
    });
    render(<OfflineStatus />);
    await screen.findByText("离线内容尚未准备完整");
    fireEvent.click(screen.getByRole("button", { name: "重新下载离线内容" }));
    await screen.findByText(
      "离线包已重新下载，但当前窗口还未匹配。请关闭本站全部窗口后重新打开，再检查离线状态。",
    );
    expect(screen.queryByText("应用和课程已可离线打开")).toBeNull();
  });

  it("times out older workers and closes the message channel", async () => {
    vi.useFakeTimers();
    const { worker } = setup({ reply: false });
    const result = probeOfflineStatus(
      worker as unknown as ServiceWorker,
      [],
      25,
    );
    await vi.advanceTimersByTimeAsync(25);
    expect(await result).toBe("unknown");
    expect(FakeMessageChannel.created[0].port1.close).toHaveBeenCalledOnce();
    expect(FakeMessageChannel.created[0].port2.close).toHaveBeenCalledOnce();
  });

  it("times out a download without reporting completion", async () => {
    vi.useFakeTimers();
    const { worker } = setup({ reply: false });
    const result = repairOfflineCache(
      worker as unknown as ServiceWorker,
      [],
      25,
    );
    await vi.advanceTimersByTimeAsync(25);
    expect(await result).toBe("unknown");
    expect(worker.postMessage.mock.calls[0][0].type).toBe(
      "REPAIR_OFFLINE_CACHE",
    );
    expect(FakeMessageChannel.created[0].port1.close).toHaveBeenCalledOnce();
  });

  it("allows a slow full media download to finish after thirty seconds", async () => {
    vi.useFakeTimers();
    const { worker } = setup({ reply: false });
    const completed = vi.fn();
    const result = repairOfflineCache(worker as unknown as ServiceWorker, []);
    void result.then(completed);
    await vi.advanceTimersByTimeAsync(45000);
    expect(completed).not.toHaveBeenCalled();
    FakeMessageChannel.created[0].port2.postMessage({
      type: "REPAIR_OFFLINE_CACHE_RESULT",
      ready: true,
      version: "current",
    });
    expect(await result).toBe("ready");
  });

  it("does not offer repair when an older worker cannot confirm status", async () => {
    setup();
    vi.stubGlobal("MessageChannel", undefined);
    render(<OfflineStatus />);
    await screen.findByText("暂时无法确认离线状态");
    expect(
      screen.queryByRole("button", { name: "重新下载离线内容" }),
    ).toBeNull();
  });

  it("shows the browser fallback instead of a false readiness claim", async () => {
    vi.stubGlobal("navigator", { onLine: true });
    render(<OfflineStatus />);
    await screen.findByText("此浏览器暂时无法确认离线缓存");
    expect(screen.queryByText("应用和课程已可离线打开")).toBeNull();
  });

  it("shows waiting updates and checks them without forcing activation", async () => {
    const { worker, registration } = setup({ waiting: true });
    render(<OfflineStatus />);
    await screen.findByText("新版已下载，等待启用");
    fireEvent.click(screen.getByRole("button", { name: "检查更新与离线状态" }));
    await waitFor(() => expect(registration.update).toHaveBeenCalledTimes(1));
    expect(screen.getByText(/关闭本站的全部标签页和应用窗口/)).toBeTruthy();
    expect(
      worker.postMessage.mock.calls.every(
        ([data]) => data.type === "OFFLINE_STATUS",
      ),
    ).toBe(true);
  });

  it("shows update failure without clearing learning records", async () => {
    const { registration } = setup();
    registration.update.mockRejectedValue(new Error("offline"));
    render(<OfflineStatus />);
    await screen.findByText("应用和课程已可离线打开");
    fireEvent.click(screen.getByRole("button", { name: "检查更新与离线状态" }));
    await screen.findByText("暂时无法检查更新。可以继续学习，联网后再试。");
  });

  it("replaces a completed check message when a new worker starts waiting", async () => {
    const { worker, registration } = setup();
    render(<OfflineStatus />);
    await screen.findByText("应用和课程已可离线打开");
    fireEvent.click(screen.getByRole("button", { name: "检查更新与离线状态" }));
    await screen.findByText("检查已完成，暂无等待启用的更新。");
    registration.waiting = worker;
    act(() => {
      registration.dispatchEvent(new Event("updatefound"));
    });
    await screen.findByText("新版已下载，等待启用");
    expect(screen.queryByText("检查已完成，暂无等待启用的更新。")).toBeNull();
  });

  it("asks about the current page assets and rechecks a changed controller", async () => {
    const { worker, serviceWorker } = setup();
    const script = document.createElement("script");
    script.type = "module";
    script.src = "/assets/current.js";
    script.dataset.offlineTest = "true";
    document.head.append(script);
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = "/assets/current.css";
    stylesheet.dataset.offlineTest = "true";
    document.head.append(stylesheet);
    render(<OfflineStatus />);
    await screen.findByText("应用和课程已可离线打开");
    expect(worker.postMessage.mock.calls[0][0].clientAssets).toEqual([
      "/assets/current.js",
      "/assets/current.css",
    ]);
    worker.postMessage.mockImplementation((_data, ports) => {
      ports[0].postMessage({
        type: "OFFLINE_STATUS_RESULT",
        ready: false,
        version: "other",
      });
    });
    act(() => {
      serviceWorker.dispatchEvent(new Event("controllerchange"));
    });
    await screen.findByText("离线内容尚未准备完整");
  });

  it("treats worker failures and unavailable messaging as unknown", async () => {
    const { worker } = setup();
    worker.postMessage.mockImplementation((_data, ports) => {
      ports[0].postMessage({
        type: "OFFLINE_STATUS_RESULT",
        ready: false,
        error: true,
        version: "current",
      });
    });
    expect(
      await probeOfflineStatus(worker as unknown as ServiceWorker, []),
    ).toBe("unknown");
    worker.postMessage.mockImplementation(() => {
      throw new Error("detached");
    });
    expect(
      await probeOfflineStatus(worker as unknown as ServiceWorker, []),
    ).toBe("unknown");
    vi.stubGlobal(
      "MessageChannel",
      class {
        constructor() {
          throw new Error("messaging denied");
        }
      },
    );
    expect(
      await probeOfflineStatus(worker as unknown as ServiceWorker, []),
    ).toBe("unknown");
    vi.stubGlobal("MessageChannel", undefined);
    expect(
      await probeOfflineStatus(worker as unknown as ServiceWorker, []),
    ).toBe("unknown");
  });
});
