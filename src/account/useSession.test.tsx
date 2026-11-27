import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { useSession } from "./useSession";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const user = {
  id: "1",
  email: "a@example.com",
  name: "one",
  role: "user",
  status: "active",
  emailVerified: false,
  mfaEnabled: false,
  createdAt: "",
};
const session = {
  user,
  csrfToken: "secret",
  membership: null,
  reauthUntil: null,
};
function reply(data: unknown) {
  return Promise.resolve(new Response(JSON.stringify({ success: true, data })));
}
it("boots anonymously if API unavailable, never restores private state from disk", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  const { result } = renderHook(useSession);
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.session.user).toBeNull();
  expect(result.current.error).toMatch(/连接/);
});
it("validates identity on startup and locks old user on focus before remote response", async () => {
  let sessionData: unknown = session;
  vi.stubGlobal(
    "fetch",
    vi.fn((path) =>
      reply(
        path === "/api/config" ? { registrationEnabled: true } : sessionData,
      ),
    ),
  );
  const { result } = renderHook(useSession);
  await waitFor(() => expect(result.current.session.user?.id).toBe("1"));
  sessionData = { ...session, user: { ...user, id: "2" } };
  await act(async () => window.dispatchEvent(new Event("focus")));
  await waitFor(() => expect(result.current.session.user).toBeNull());
  expect(result.current.error).toMatch(/账号/);
});
it("refresh permits intentional login and logout broadcasts and clears session", async () => {
  const post = vi.fn();
  vi.stubGlobal(
    "BroadcastChannel",
    class {
      postMessage = post;
      close = vi.fn();
      onmessage = null;
    },
  );
  let logged = false;
  vi.stubGlobal(
    "fetch",
    vi.fn((path, opts) => {
      if (path === "/api/auth/logout") {
        logged = false;
        return reply({});
      }
      return reply(
        path === "/api/config"
          ? {}
          : logged
            ? session
            : { ...session, user: null },
      );
    }),
  );
  const { result } = renderHook(useSession);
  await waitFor(() => expect(result.current.loading).toBe(false));
  logged = true;
  await act(() => result.current.authenticate());
  expect(result.current.session.user?.id).toBe("1");
  expect(post).toHaveBeenCalledWith({ type: "session-changed" });
  await act(() => result.current.logout(false));
  expect(result.current.session.user).toBeNull();
});
it("immediately locks on cross-tab signals and rejects pending account responses", async () => {
  let listener: (event: unknown) => void = () => {};
  vi.stubGlobal(
    "BroadcastChannel",
    class {
      set onmessage(fn: (event: unknown) => void) {
        listener = fn;
      }
      postMessage = vi.fn();
      close = vi.fn();
    },
  );
  vi.stubGlobal(
    "fetch",
    vi.fn((path) => reply(path === "/api/config" ? {} : session)),
  );
  const { result } = renderHook(useSession);
  await waitFor(() => expect(result.current.session.user).toBeTruthy());
  act(() => listener({ data: { type: "session-changed" } }));
  expect(result.current.session.user).toBeNull();
  expect(result.current.error).toMatch(/标签页/);
  await act(() => result.current.authenticate());
  expect(result.current.session.user).toBeTruthy();
  act(() =>
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: "lingoquest-session-event",
        newValue: "1",
      }),
    ),
  );
  expect(result.current.session.user).toBeNull();
});
it("expired server requests clear identity without deleting local pending progress", async () => {
  localStorage.setItem("account-u1-draft", "pending");
  const fetch = vi.fn((path) => reply(path === "/api/config" ? {} : session));
  vi.stubGlobal("fetch", fetch);
  const { result } = renderHook(useSession);
  await waitFor(() => expect(result.current.session.user).toBeTruthy());
  fetch.mockImplementation(() =>
    Promise.resolve(
      new Response(
        JSON.stringify({
          success: false,
          error: { code: "SESSION_EXPIRED", message: "expired" },
        }),
        { status: 401 },
      ),
    ),
  );
  await act(async () => {
    await expect(result.current.api("/api/orders")).rejects.toThrow("expired");
  });
  expect(result.current.session.user).toBeNull();
  expect(localStorage.getItem("account-u1-draft")).toBe("pending");
  localStorage.removeItem("account-u1-draft");
});
it("does not auto-adopt a different cookie while activation recovery codes await acknowledgement", async () => {
  const fetch = vi.fn((path) =>
    reply(path === "/api/config" ? {} : { ...session, user: null }),
  );
  vi.stubGlobal("fetch", fetch);
  const { result } = renderHook(useSession);
  await waitFor(() => expect(result.current.loading).toBe(false));
  const calls = fetch.mock.calls.length;
  act(() => window.dispatchEvent(new Event("focus")));
  expect(fetch.mock.calls.length).toBe(calls);
});
it("keeps public config when session resolves before the config response", async () => {
  let resolveConfig: (value: Response) => void = () => {};
  vi.stubGlobal(
    "fetch",
    vi.fn((path) =>
      path === "/api/config"
        ? new Promise<Response>((resolve) => {
            resolveConfig = resolve;
          })
        : reply(session),
    ),
  );
  const { result } = renderHook(useSession);
  await waitFor(() => expect(result.current.session.user).toBeTruthy());
  await act(async () =>
    resolveConfig(
      new Response(
        JSON.stringify({
          success: true,
          data: { registrationEnabled: true, emailOtpEnabled: true },
        }),
      ),
    ),
  );
  expect(result.current.config.emailOtpEnabled).toBe(true);
});
it("retains verified identity and local draft access during offline focus checks", async () => {
  const fetch = vi.fn((path) => reply(path === "/api/config" ? {} : session));
  vi.stubGlobal("fetch", fetch);
  const { result } = renderHook(useSession);
  await waitFor(() => expect(result.current.session.user?.id).toBe("1"));
  const initialToken = result.current.session.csrfToken;
  fetch.mockRejectedValue(new TypeError("offline"));
  await act(async () => window.dispatchEvent(new Event("focus")));
  expect(result.current.session.user?.id).toBe("1");
  expect(result.current.session.csrfToken).toBe(initialToken);
  expect(result.current.error).toContain("离线");
  fetch.mockImplementation((path) =>
    reply(path === "/api/config" ? {} : session),
  );
  await act(async () => window.dispatchEvent(new Event("focus")));
  expect(result.current.error).toBe("");
});
it("does not restore an offline identity after a concurrent cross-tab lock", async () => {
  const fetch = vi.fn((path) => reply(path === "/api/config" ? {} : session));
  vi.stubGlobal("fetch", fetch);
  const { result } = renderHook(useSession);
  await waitFor(() => expect(result.current.session.user?.id).toBe("1"));
  let rejectRequest: (reason: unknown) => void = () => {};
  fetch.mockImplementation(
    () =>
      new Promise((_resolve, reject) => {
        rejectRequest = reject;
      }),
  );
  act(() => window.dispatchEvent(new Event("focus")));
  act(() =>
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: "lingoquest-session-event",
        newValue: "logout",
      }),
    ),
  );
  await act(async () => rejectRequest(new TypeError("offline")));
  expect(result.current.session.user).toBeNull();
  expect(result.current.error).toContain("其他标签页");
});
