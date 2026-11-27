export interface ApiOptions {
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
}
// The server owns the endpoint-specific response shapes.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ApiCall = (path: string, options?: ApiOptions) => Promise<any>;
export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 0,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
export interface Identity {
  userId: string | null;
  csrfToken: string | null;
  generation: number;
}
export function createApiCall(
  getIdentity: () => Identity,
  onIdentityInvalid: () => void = () => {},
): ApiCall {
  return async (path, options = {}) => {
    if (!path.startsWith("/api/") || path.includes("..") || path.includes("\\"))
      throw new ApiError("INVALID_PATH", "请求地址无效");
    const identity = getIdentity();
    const identityBound = path !== "/api/config";
    const method = options.method ?? "GET";
    const headers: Record<string, string> = { "X-LingoQuest-Request": "1" };
    if (identity.userId && path !== "/api/session")
      headers["X-Account-Id"] = identity.userId;
    if (method !== "GET" && method !== "HEAD" && identity.csrfToken)
      headers["X-CSRF-Token"] = identity.csrfToken;
    if (options.body !== undefined)
      headers["Content-Type"] = "application/json";
    let response: Response;
    try {
      response = await fetch(path, {
        method,
        headers,
        credentials: "same-origin",
        cache: "no-store",
        body:
          options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: options.signal,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError")
        throw error;
      throw new ApiError("NETWORK_ERROR", "无法连接账号服务，请检查网络后重试");
    }
    if (identityBound && getIdentity().generation !== identity.generation)
      throw new ApiError("SESSION_CHANGED", "账号身份已变化，请重新验证");
    let envelope;
    try {
      envelope = await response.json();
    } catch {
      throw new ApiError("INVALID_RESPONSE", "账号服务暂时不可用");
    }
    if (!response.ok || !envelope || envelope.success !== true) {
      const code = envelope?.error?.code ?? "INVALID_RESPONSE";
      if (
        identity.userId &&
        ((response.status === 401 && code !== "INVALID_CREDENTIALS") ||
          [
            "ACCOUNT_MISMATCH",
            "ACCOUNT_CHANGED",
            "SESSION_INVALID",
            "SESSION_EXPIRED",
          ].includes(code))
      )
        onIdentityInvalid();
      throw new ApiError(
        code,
        envelope?.error?.message ?? "账号服务暂时不可用",
        response.status,
      );
    }
    if (identityBound && getIdentity().generation !== identity.generation)
      throw new ApiError("SESSION_CHANGED", "账号身份已变化，请重新验证");
    return envelope.data;
  };
}
