import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useScriptStudio } from "./useScriptStudio";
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
const study = { sentenceChecks: [], focusSentences: [], attempts: [] };
const doc = {
  id: "7eae632a-3b62-4e16-955a-038941e1bccb",
  revision: 1,
  title: "Hello",
  text: "Hello team.",
  study,
  createdAt: "2026-11-11T00:00:00.000Z",
  updatedAt: "2026-11-11T00:00:00.000Z",
};
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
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
  mocks.update.mockImplementation(async (id, revision, input) => ({
    ...doc,
    ...input,
    revision: revision + 1,
  }));
  mocks.remove.mockResolvedValue(undefined);
});
afterEach(() => vi.restoreAllMocks());
const mount = () => renderHook(() => useScriptStudio("default"));
it("uses a verified API for accounts and reports repository construction failure", async () => {
  const api = vi.fn();
  const account = renderHook(() =>
    useScriptStudio("account-7eae632a-3b62-4e16-955a-038941e1bccb", api),
  );
  await waitFor(() => expect(account.result.current.loading).toBe(false));
  expect(mocks.cloud).toHaveBeenCalledWith(api);
  account.unmount();
  mocks.local.mockImplementation(() => {
    throw new Error("invalid profile");
  });
  const view = mount();
  expect(view.result.current.error).toBe("invalid profile");
  expect(view.result.current.available).toBe(false);
});
it("blocks leaving a sole in-memory draft until explicit backup acknowledgement", async () => {
  const { result } = mount();
  await waitFor(() => expect(result.current.loading).toBe(false));
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("quota");
  });
  act(() => result.current.newScript());
  act(() => result.current.change("title", "Unstored"));
  let allowed = true;
  act(() => {
    allowed = window.dispatchEvent(
      new Event("lingoquest:before-leave-scripts", { cancelable: true }),
    );
  });
  expect(allowed).toBe(false);
  act(() => result.current.back());
  expect(result.current.editing).toBe(true);
  act(() => result.current.newScript());
  expect(result.current.input?.title).toBe("Unstored");
  act(() => result.current.acknowledgeCopy());
  act(() => result.current.back());
  expect(result.current.editing).toBe(false);
});
it("registers update blockers and preserves create request identity after restoring", async () => {
  mocks.create.mockRejectedValue(new Error("response lost"));
  const first = mount();
  await waitFor(() => expect(first.result.current.loading).toBe(false));
  act(() => first.result.current.newScript());
  act(() => first.result.current.change("title", "New"));
  act(() => first.result.current.change("text", "Good morning."));
  let pending: Promise<boolean> | undefined;
  act(() =>
    window.dispatchEvent(
      new CustomEvent("lingoquest:prepare-update", {
        detail: {
          waitUntil: (promise: Promise<boolean>) => (pending = promise),
        },
      }),
    ),
  );
  expect(await pending).toBe(false);
  await act(() => first.result.current.save());
  const id = mocks.create.mock.calls[0][1];
  first.unmount();
  const next = mount();
  await waitFor(() => expect(next.result.current.loading).toBe(false));
  act(() => next.result.current.recover(next.result.current.drafts[0]));
  await act(() => next.result.current.save());
  expect(mocks.create.mock.calls[1][1]).toBe(id);
  await act(() => next.result.current.save(undefined, true));
  expect(mocks.create.mock.calls[2][1]).not.toBe(id);
});
it("keeps dirty edits when save validation fails and resets evidence only on changed text", async () => {
  const { result } = mount();
  await waitFor(() => expect(result.current.loading).toBe(false));
  act(() => result.current.open(doc));
  act(() => result.current.edit());
  act(() => result.current.change("title", ""));
  await act(() => result.current.save());
  expect(mocks.update).not.toHaveBeenCalled();
  expect(result.current.error).toBeTruthy();
  act(() => result.current.change("title", "New title"));
  act(() => result.current.change("text", "Hello team."));
  await act(() => result.current.save());
  expect(result.current.selected?.title).toBe("New title");
});
it("does not allow in-flight duplicate writes or destructive transitions", async () => {
  let resolve!: (value: typeof doc) => void;
  mocks.create.mockReturnValue(
    new Promise((r) => {
      resolve = r;
    }),
  );
  const { result } = mount();
  await waitFor(() => expect(result.current.loading).toBe(false));
  act(() =>
    result.current.importInput({
      title: "Pending",
      text: "Good morning.",
      study,
    }),
  );
  let saving!: Promise<boolean>;
  act(() => {
    saving = result.current.save();
  });
  expect(result.current.busy).toBe(true);
  await act(() => result.current.save());
  act(() => result.current.back());
  act(() => result.current.open(doc));
  expect(result.current.editing).toBe(true);
  await act(async () => {
    resolve({ ...doc, title: "Pending" });
    await saving;
  });
  expect(mocks.create).toHaveBeenCalledTimes(1);
  expect(result.current.selected?.title).toBe("Pending");
});
it("retains corrupt recovery storage and rejects malformed imported content", async () => {
  localStorage.setItem("lingoquest.script-draft.v1:default:broken", "broken");
  const { result } = mount();
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.draftError).toBeTruthy();
  expect(
    localStorage.getItem("lingoquest.script-draft.v1:default:broken"),
  ).toBe("broken");
  act(() => result.current.importInput({ text: "hello" }));
  expect(result.current.error).toBeTruthy();
  expect(result.current.editing).toBe(false);
});
it("does not turn a successful save into a retryable create when recovery cleanup fails", async () => {
  const { result } = mount();
  await waitFor(() => expect(result.current.loading).toBe(false));
  act(() =>
    result.current.importInput({ title: "Saved", text: "Hello.", study }),
  );
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  await act(() => result.current.save());
  expect(result.current.work).toBeNull();
  expect(result.current.selected?.title).toBe("Saved");
});
