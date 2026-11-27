import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, createApiCall } from "./api";
const identity = { userId: "one", csrfToken: "csrf", generation: 1 };
afterEach(() => vi.unstubAllGlobals());
function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status });
}
describe("account transport", () => {
  it("sends same-origin cookies and binds writes to identity and CSRF", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(response({ success: true, data: { id: 1 } }));
    vi.stubGlobal("fetch", fetch);
    expect(
      await createApiCall(() => identity)("/api/orders", {
        method: "POST",
        body: { planId: "plus" },
      }),
    ).toEqual({ id: 1 });
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toBe("/api/orders");
    expect(opts.credentials).toBe("same-origin");
    expect(opts.headers).toMatchObject({
      "X-Account-Id": "one",
      "X-CSRF-Token": "csrf",
      "X-LingoQuest-Request": "1",
    });
  });
  it("session reads omit account binding and mutation headers", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(response({ success: true, data: { user: null } }));
    vi.stubGlobal("fetch", fetch);
    await createApiCall(() => identity)("/api/session");
    expect(fetch.mock.calls[0][1].headers["X-Account-Id"]).toBeUndefined();
  });
  it("locks mismatched sessions and refuses stale in-flight responses", async () => {
    const invalid = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        response(
          {
            success: false,
            error: { code: "ACCOUNT_MISMATCH", message: "changed" },
          },
          409,
        ),
      ),
    );
    await expect(
      createApiCall(() => identity, invalid)("/api/me/progress"),
    ).rejects.toMatchObject({ code: "ACCOUNT_MISMATCH", status: 409 });
    expect(invalid).toHaveBeenCalled();
    let current = identity;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        current = { ...identity, generation: 2 };
        return response({ success: true, data: "private" });
      }),
    );
    await expect(
      createApiCall(() => current)("/api/me/progress"),
    ).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  });
  it("rejects invalid envelopes, remote destinations and session expiration", async () => {
    const invalid = vi.fn();
    const api = createApiCall(() => identity, invalid);
    await expect(api("https://example.com")).rejects.toBeInstanceOf(ApiError);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ oops: true })));
    await expect(api("/api/plans")).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        response(
          {
            success: false,
            error: { code: "UNAUTHORIZED", message: "expired" },
          },
          401,
        ),
      ),
    );
    await expect(api("/api/orders")).rejects.toThrow("expired");
    expect(invalid).toHaveBeenCalled();
  });
});
it("reports malformed JSON, network failure and preserves abort signals", async () => {
  const api = createApiCall(() => identity);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("not json")));
  await expect(api("/api/orders")).rejects.toMatchObject({
    code: "INVALID_RESPONSE",
  });
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("network")));
  await expect(api("/api/orders")).rejects.toMatchObject({
    code: "NETWORK_ERROR",
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new DOMException("aborted", "AbortError")),
  );
  await expect(api("/api/orders")).rejects.toMatchObject({
    name: "AbortError",
  });
});
it("credential verification errors do not invalidate an otherwise valid session", async () => {
  const invalid = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        response(
          {
            success: false,
            error: { code: "INVALID_CREDENTIALS", message: "incorrect" },
          },
          401,
        ),
      ),
  );
  await expect(
    createApiCall(() => identity, invalid)("/api/auth/reauth", {
      method: "POST",
      body: { password: "wrong" },
    }),
  ).rejects.toThrow("incorrect");
  expect(invalid).not.toHaveBeenCalled();
});
