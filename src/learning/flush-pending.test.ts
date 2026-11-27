import { afterEach, expect, it, vi } from "vitest";
import { flushPendingLearning } from "./flush-pending";

afterEach(() => vi.useRealTimers());
it("waits for every registered save before permitting an update", async () => {
  let release!: (saved: boolean) => void;
  const listener = (event: Event) =>
    (event as CustomEvent).detail.waitUntil(
      new Promise<boolean>((resolve) => {
        release = resolve;
      }),
    );
  window.addEventListener("lingoquest:prepare-update", listener, {
    once: true,
  });
  const done = vi.fn();
  const saving = flushPendingLearning().then(done);
  await Promise.resolve();
  expect(done).not.toHaveBeenCalled();
  release(true);
  await saving;
  expect(done).toHaveBeenCalledWith(true);
});
it("refuses to update after rejected, unsuccessful or stuck writes", async () => {
  for (const outcome of [
    Promise.resolve(false),
    () => Promise.reject(new Error("quota")),
  ]) {
    window.addEventListener(
      "lingoquest:prepare-update",
      (event) =>
        (event as CustomEvent).detail.waitUntil(
          typeof outcome === "function" ? outcome() : outcome,
        ),
      { once: true },
    );
    await expect(flushPendingLearning()).resolves.toBe(false);
  }
  vi.useFakeTimers();
  window.addEventListener(
    "lingoquest:prepare-update",
    (event) => (event as CustomEvent).detail.waitUntil(new Promise(() => {})),
    { once: true },
  );
  const pending = flushPendingLearning();
  await vi.advanceTimersByTimeAsync(15000);
  await expect(pending).resolves.toBe(false);
});
it("allows an update when no view has a pending write", async () => {
  await expect(flushPendingLearning()).resolves.toBe(true);
});
