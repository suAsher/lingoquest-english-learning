import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, createApiCall, type Identity } from "./api";
import type { AccountConfig, SessionData } from "./types";
const empty: SessionData = {
  user: null,
  csrfToken: null,
  membership: null,
  reauthUntil: null,
  permissions: [],
};
const unavailable: AccountConfig = {
  registrationEnabled: false,
  emailOtpEnabled: false,
  smsEnabled: false,
  manualPaymentsEnabled: false,
  supportText: "账号服务暂时不可用，请稍后重试。",
};
export function useSession() {
  const [session, setSession] = useState<SessionData>(empty),
    [config, setConfig] = useState(unavailable),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const identity = useRef<Identity>({
    userId: null,
    csrfToken: null,
    generation: 0,
  });
  const channel = useRef<BroadcastChannel | null>(null);
  const attempt = useRef(0);
  const lock = useCallback((message = "账号会话已变化，请重新登录") => {
    attempt.current += 1;
    identity.current = {
      userId: null,
      csrfToken: null,
      generation: identity.current.generation + 1,
    };
    setSession(empty);
    setError(message);
  }, []);
  const api = useMemo(
    () =>
      createApiCall(
        () => identity.current,
        () => lock(),
      ),
    [lock],
  );
  const refresh = useCallback(
    async (allowChange = false) => {
      const request = ++attempt.current;
      const before = identity.current.userId;
      try {
        const next: SessionData = await api("/api/session");
        if (request !== attempt.current) return;
        if (!allowChange && before && before !== next.user?.id) {
          lock();
          return;
        }
        const changed = identity.current.userId !== next.user?.id;
        identity.current = {
          userId: next.user?.id ?? null,
          csrfToken: next.csrfToken,
          generation: identity.current.generation + (changed ? 1 : 0),
        };
        setSession(next);
        setError("");
      } catch (e) {
        if (request !== attempt.current) return;
        if (
          e instanceof ApiError &&
          e.code === "NETWORK_ERROR" &&
          before &&
          identity.current.userId === before
        ) {
          setError("暂时离线：当前账号仍可保存本机学习草稿，联网后继续同步。");
          return;
        }
        lock(e instanceof Error ? e.message : "无法验证账号身份");
      } finally {
        if (request === attempt.current || !identity.current.userId)
          setLoading(false);
      }
    },
    [api, lock],
  );
  const broadcast = useCallback(() => {
    channel.current?.postMessage({ type: "session-changed" });
    try {
      localStorage.setItem("lingoquest-session-event", String(Date.now()));
    } catch {
      /* BroadcastChannel still handles available tabs. */
    }
  }, []);
  const authenticate = useCallback(async () => {
    await refresh(true);
    broadcast();
  }, [refresh, broadcast]);
  const logout = useCallback(
    async (all = false) => {
      await api(all ? "/api/auth/logout-all" : "/api/auth/logout", {
        method: "POST",
      });
      lock("");
      broadcast();
    },
    [api, lock, broadcast],
  );
  useEffect(() => {
    let active = true;
    void api("/api/config")
      .then((value) => {
        if (active) setConfig(value);
      })
      .catch(() => {
        if (active) setConfig(unavailable);
      });
    void refresh();
    const external = () => {
      lock("账号在其他标签页发生变化，请重新登录");
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === "lingoquest-session-event") external();
    };
    const onFocus = () => {
      if (identity.current.userId) void refresh();
    };
    if (typeof BroadcastChannel !== "undefined") {
      channel.current = new BroadcastChannel("lingoquest-session");
      channel.current.onmessage = external;
    }
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      attempt.current += 1;
      channel.current?.close();
      channel.current = null;
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
    };
  }, [api, lock, refresh]);
  const revalidate = useCallback(async () => {
    await refresh();
  }, [refresh]);
  return {
    session,
    config,
    loading,
    error,
    api,
    authenticate,
    logout,
    revalidate,
    lock,
  };
}
