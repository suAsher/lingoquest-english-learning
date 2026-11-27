import { useEffect, useState } from "react";
import type { AdminApi } from "./types";
import { errorText } from "./helpers";

export function useAdminData<T>(api: AdminApi, path: string, revision = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError("");
    api(path, { signal: controller.signal })
      .then((result: T) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(errorText(err));
      });
    return () => controller.abort();
  }, [api, path, revision, retry]);
  return { data, error, reload: () => setRetry((current) => current + 1) };
}
export function LoadingError({
  error,
  retry,
}: {
  error: string;
  retry: () => void;
}) {
  return error ? (
    <div role="alert" className="admin-message">
      <p>{error}</p>
      <button onClick={retry}>重试加载</button>
    </div>
  ) : (
    <p role="status">正在读取服务器记录…</p>
  );
}
export function Pagination({
  page,
  total,
  onPage,
}: {
  page: number;
  total: number;
  onPage: (page: number) => void;
}) {
  return (
    <nav className="admin-pagination" aria-label="分页">
      <button disabled={page <= 1} onClick={() => onPage(page - 1)}>
        上一页
      </button>
      <span>
        第 {page} 页 · 共 {total} 条
      </span>
      <button disabled={page * 20 >= total} onClick={() => onPage(page + 1)}>
        下一页
      </button>
    </nav>
  );
}
