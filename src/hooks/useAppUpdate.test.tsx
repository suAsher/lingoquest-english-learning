import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { requestUpdateWorker, useAppUpdate } from "./useAppUpdate";

class Channel {
  static all: Channel[] = [];
  constructor() {
    Channel.all.push(this);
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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Channel.all = [];
});
function setup({
  controlled = true,
  waiting = true,
  accepted = true,
  versionReply = true,
} = {}) {
  vi.stubGlobal("MessageChannel", Channel);
  const worker = Object.assign(new EventTarget(), {
    state: "installed",
    postMessage: vi.fn((data, ports) => {
      if (data.type === "GET_APP_VERSION" && !versionReply) return;
      ports[0].postMessage(
        data.type === "GET_APP_VERSION"
          ? { type: "GET_APP_VERSION_RESULT", version: "0123456789abcdef" }
          : { type: "ACTIVATE_UPDATE_RESULT", accepted, ready: accepted },
      );
    }),
  });
  const registration = Object.assign(new EventTarget(), {
    waiting: waiting ? worker : null,
    installing: null as typeof worker | null,
    update: vi.fn().mockResolvedValue(undefined),
  });
  const serviceWorker = Object.assign(new EventTarget(), {
    controller: controlled ? {} : null,
    getRegistration: vi.fn().mockResolvedValue(registration),
    ready: Promise.resolve(registration),
  });
  vi.stubGlobal("navigator", { serviceWorker, onLine: true });
  const beforeUpdate = vi.fn().mockResolvedValue(true),
    notify = vi.fn(),
    reload = vi.fn(),
    onPreparing = vi.fn();
  const hook = renderHook(() =>
    useAppUpdate({ beforeUpdate, notify, reload, onPreparing }),
  );
  return {
    ...hook,
    worker,
    registration,
    serviceWorker,
    beforeUpdate,
    notify,
    reload,
    onPreparing,
  };
}

describe("explicitly saved app updates", () => {
  it("recognises a ready waiting version without activating or reloading it", async () => {
    const s = setup();
    await waitFor(() => expect(s.result.current.available).toBe(true));
    await waitFor(() =>
      expect(s.result.current.version).toBe("0123456789abcdef"),
    );
    expect(s.worker.postMessage.mock.calls.map((call) => call[0].type)).toEqual(
      ["GET_APP_VERSION"],
    );
    expect(s.reload).not.toHaveBeenCalled();
    expect(s.beforeUpdate).not.toHaveBeenCalled();
  });
  it("does not present a first installation as an update", async () => {
    const s = setup({ controlled: false });
    await act(async () => {});
    expect(s.result.current.available).toBe(false);
    expect(s.worker.postMessage).not.toHaveBeenCalled();
  });
  it("saves before explicit activation, and reloads only this requesting window once", async () => {
    const s = setup();
    await waitFor(() => expect(s.result.current.available).toBe(true));
    act(() => s.serviceWorker.dispatchEvent(new Event("controllerchange")));
    expect(s.reload).not.toHaveBeenCalled();
    await act(async () => {
      expect(await s.result.current.apply()).toBe(true);
    });
    expect(s.beforeUpdate).toHaveBeenCalledOnce();
    expect(s.worker.postMessage).toHaveBeenLastCalledWith(
      { type: "ACTIVATE_UPDATE", confirmed: true },
      expect.any(Array),
    );
    expect(s.onPreparing).toHaveBeenCalledWith(true);
    act(() => {
      s.serviceWorker.dispatchEvent(new Event("controllerchange"));
      s.serviceWorker.dispatchEvent(new Event("controllerchange"));
    });
    expect(s.reload).toHaveBeenCalledOnce();
  });
  it("keeps the update waiting if the learner's progress could not be saved", async () => {
    const s = setup();
    await waitFor(() => expect(s.result.current.available).toBe(true));
    s.beforeUpdate.mockResolvedValue(false);
    await act(async () => {
      expect(await s.result.current.apply()).toBe(false);
    });
    expect(
      s.worker.postMessage.mock.calls.every(
        (call) => call[0].type !== "ACTIVATE_UPDATE",
      ),
    ).toBe(true);
    expect(s.result.current.applying).toBe(false);
    expect(s.result.current.error).toContain("保存");
    expect(s.onPreparing).toHaveBeenLastCalledWith(false);
    act(() => s.serviceWorker.dispatchEvent(new Event("controllerchange")));
    expect(s.reload).not.toHaveBeenCalled();
  });
  it("reports an incomplete worker cache instead of switching", async () => {
    const s = setup({ accepted: false });
    await waitFor(() => expect(s.result.current.available).toBe(true));
    await act(async () => {
      expect(await s.result.current.apply()).toBe(false);
    });
    expect(s.result.current.error).toContain("离线内容");
    act(() => s.serviceWorker.dispatchEvent(new Event("controllerchange")));
    expect(s.reload).not.toHaveBeenCalled();
  });
  it("finds updates after the new installing worker reaches installed", async () => {
    const s = setup({ waiting: false });
    await act(async () => {});
    const installing = Object.assign(new EventTarget(), {
      ...s.worker,
      state: "installing",
    });
    s.registration.installing = installing;
    act(() => s.registration.dispatchEvent(new Event("updatefound")));
    s.registration.waiting = s.worker;
    installing.state = "installed";
    act(() => installing.dispatchEvent(new Event("statechange")));
    await waitFor(() => expect(s.result.current.available).toBe(true));
  });
  it("checks manually and makes network/check failures visible", async () => {
    const s = setup({ waiting: false });
    await act(async () => {});
    await act(async () => {
      expect(await s.result.current.check()).toBe(false);
    });
    expect(s.registration.update).toHaveBeenCalledOnce();
    s.registration.update.mockRejectedValue(new Error("offline"));
    await act(async () => {
      expect(await s.result.current.check()).toBe(false);
    });
    expect(s.result.current.error).toContain("检查");
    expect(s.notify).toHaveBeenCalled();
  });
  it("handles unsupported environments and refused preparation without erasing anything", async () => {
    vi.stubGlobal("navigator", {});
    const unsupported = renderHook(() =>
      useAppUpdate({ beforeUpdate: vi.fn(), notify: vi.fn(), reload: vi.fn() }),
    );
    expect(unsupported.result.current.supported).toBe(false);
    await act(async () => {
      expect(await unsupported.result.current.check()).toBe(false);
      expect(await unsupported.result.current.apply()).toBe(false);
    });
    unsupported.unmount();
    const s = setup();
    await waitFor(() => expect(s.result.current.available).toBe(true));
    s.beforeUpdate.mockRejectedValue(new Error("blocked"));
    await act(async () => {
      expect(await s.result.current.apply()).toBe(false);
    });
    expect(s.notify).toHaveBeenCalled();
    expect(s.result.current.applying).toBe(false);
  });
  it("does not activate twice while saving is still in progress", async () => {
    const s = setup();
    await waitFor(() => expect(s.result.current.available).toBe(true));
    let resolve: ((value: boolean) => void) | undefined;
    s.beforeUpdate.mockImplementation(
      () =>
        new Promise<boolean>((done) => {
          resolve = done;
        }),
    );
    let applying: Promise<boolean>;
    act(() => {
      applying = s.result.current.apply();
    });
    await act(async () => {
      expect(await s.result.current.apply()).toBe(false);
      resolve?.(true);
      await applying;
    });
    expect(s.beforeUpdate).toHaveBeenCalledOnce();
  });
  it("bounds worker replies, closes channels, and times out instead of hanging", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("MessageChannel", Channel);
    const worker = { postMessage: vi.fn() } as unknown as ServiceWorker;
    const pending = requestUpdateWorker(
      worker,
      { type: "GET_APP_VERSION" },
      100,
    );
    Channel.all[0].port2.postMessage({ type: "wrong", version: "bad" });
    const rejected = expect(pending).rejects.toThrow("响应");
    await vi.advanceTimersByTimeAsync(100);
    await rejected;
    expect(Channel.all[0].port1.close).toHaveBeenCalled();
    expect(Channel.all[0].port2.close).toHaveBeenCalled();
  });
  it("does not reload until a requested controller change has a verified ready acknowledgement", async () => {
    const s = setup();
    await waitFor(() => expect(s.result.current.available).toBe(true));
    let reply: ((data: unknown) => void) | undefined;
    s.worker.postMessage.mockImplementation((data, ports) => {
      reply = ports[0].postMessage;
    });
    let applying: Promise<boolean>;
    act(() => {
      applying = s.result.current.apply();
    });
    await waitFor(() => expect(reply).toBeDefined());
    act(() => s.serviceWorker.dispatchEvent(new Event("controllerchange")));
    expect(s.reload).not.toHaveBeenCalled();
    await act(async () => {
      reply?.({ type: "ACTIVATE_UPDATE_RESULT", accepted: true, ready: true });
      await applying;
    });
    expect(s.reload).toHaveBeenCalledOnce();
  });
  it("does not activate or notify an unmounted learner after delayed preparation", async () => {
    const s = setup();
    await waitFor(() => expect(s.result.current.available).toBe(true));
    let resolve: ((value: boolean) => void) | undefined;
    s.beforeUpdate.mockImplementation(
      () =>
        new Promise<boolean>((done) => {
          resolve = done;
        }),
    );
    let applying: Promise<boolean>;
    act(() => {
      applying = s.result.current.apply();
    });
    s.unmount();
    await act(async () => {
      resolve?.(true);
      await applying;
    });
    expect(
      s.worker.postMessage.mock.calls.every(
        (call) => call[0].type !== "ACTIVATE_UPDATE",
      ),
    ).toBe(true);
    expect(s.notify).not.toHaveBeenCalled();
  });
  it("keeps an older waiting worker available when metadata is unsupported", async () => {
    vi.useFakeTimers();
    const s = setup({ versionReply: false });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5001);
    });
    expect(s.result.current.available).toBe(true);
    expect(s.result.current.version).toBeNull();
    expect(s.reload).not.toHaveBeenCalled();
    expect(
      s.worker.postMessage.mock.calls.every(
        (call) => call[0].type === "GET_APP_VERSION",
      ),
    ).toBe(true);
  });
  it("clears preparation and allows retry when activation never changes this window's controller", async () => {
    vi.useFakeTimers();
    const s = setup();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    await act(async () => {
      expect(await s.result.current.apply()).toBe(true);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(12000);
    });
    expect(s.result.current.applying).toBe(false);
    expect(s.result.current.error).toContain("尚未切换完成");
    expect(s.onPreparing).toHaveBeenLastCalledWith(false);
    act(() => s.serviceWorker.dispatchEvent(new Event("controllerchange")));
    expect(s.reload).not.toHaveBeenCalled();
  });
  it("repairs the waiting worker's cache explicitly without activating it or saving unrelated progress", async () => {
    const s = setup({ accepted: false });
    await waitFor(() => expect(s.result.current.available).toBe(true));
    await act(async () => {
      await s.result.current.apply();
    });
    expect(s.result.current.needsPreparation).toBe(true);
    s.worker.postMessage.mockImplementation((data, ports) =>
      ports[0].postMessage({ type: data.type + "_RESULT", ready: true }),
    );
    await act(async () => {
      expect(await s.result.current.prepare()).toBe(true);
    });
    expect(s.worker.postMessage).toHaveBeenLastCalledWith(
      { type: "REPAIR_OFFLINE_CACHE", clientAssets: [] },
      expect.any(Array),
    );
    expect(s.result.current.needsPreparation).toBe(false);
    expect(s.result.current.preparingResources).toBe(false);
    expect(s.beforeUpdate).toHaveBeenCalledOnce();
    expect(s.reload).not.toHaveBeenCalled();
  });
  it("does not call an unsuccessful waiting-cache repair ready", async () => {
    const s = setup();
    await waitFor(() => expect(s.result.current.available).toBe(true));
    s.worker.postMessage.mockImplementation((data, ports) =>
      ports[0].postMessage({
        type: data.type + "_RESULT",
        ready: false,
        error: true,
      }),
    );
    await act(async () => {
      expect(await s.result.current.prepare()).toBe(false);
    });
    expect(s.result.current.needsPreparation).toBe(true);
    expect(s.result.current.error).toContain("下载完整");
    expect(s.beforeUpdate).not.toHaveBeenCalled();
    expect(s.reload).not.toHaveBeenCalled();
  });
});
