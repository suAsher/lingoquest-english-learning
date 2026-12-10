import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Download, RefreshCw, WifiOff } from "lucide-react";
import "../styles/offline-status.css";

type CacheStatus =
  | "checking"
  | "ready"
  | "incomplete"
  | "unknown"
  | "unsupported";

function requestCacheStatus(
  worker: ServiceWorker,
  clientAssets: string[],
  type: "OFFLINE_STATUS" | "REPAIR_OFFLINE_CACHE",
  timeoutMs: number,
): Promise<"ready" | "incomplete" | "unknown"> {
  if (typeof MessageChannel === "undefined") return Promise.resolve("unknown");
  return new Promise((resolve) => {
    let channel: MessageChannel;
    try {
      channel = new MessageChannel();
    } catch {
      resolve("unknown");
      return;
    }
    const finish = (status: "ready" | "incomplete" | "unknown") => {
      clearTimeout(timer);
      channel.port1.close();
      channel.port2.close();
      resolve(status);
    };
    const timer = setTimeout(() => finish("unknown"), timeoutMs);
    channel.port1.onmessage = ({ data }) => {
      if (
        data?.type !== type + "_RESULT" ||
        typeof data.ready !== "boolean" ||
        typeof data.version !== "string"
      )
        return;
      finish(data.error ? "unknown" : data.ready ? "ready" : "incomplete");
    };
    try {
      worker.postMessage({ type, clientAssets }, [channel.port2]);
    } catch {
      finish("unknown");
    }
  });
}

export function probeOfflineStatus(
  worker: ServiceWorker,
  clientAssets: string[],
  timeoutMs = 3500,
) {
  return requestCacheStatus(worker, clientAssets, "OFFLINE_STATUS", timeoutMs);
}

export function repairOfflineCache(
  worker: ServiceWorker,
  clientAssets: string[],
  timeoutMs = 120000,
) {
  return requestCacheStatus(
    worker,
    clientAssets,
    "REPAIR_OFFLINE_CACHE",
    timeoutMs,
  );
}

function currentAssets() {
  return Array.from(
    document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>(
      'script[type="module"][src], link[rel="stylesheet"][href]',
    ),
  )
    .map(
      (node) =>
        new URL(
          node instanceof HTMLScriptElement ? node.src : node.href,
          location.href,
        ),
    )
    .filter((url) => url.origin === location.origin)
    .map((url) => url.pathname);
}

const statusCopy: Record<CacheStatus, { title: string; description: string }> =
  {
    checking: {
      title: "正在检查离线内容",
      description: "确认这台设备已缓存应用、课程和短片。",
    },
    ready: {
      title: "应用和课程已可离线打开",
      description:
        "应用、课程和短片已缓存；词汇和听力剧集的配音需要联网播放（听过的会临时保存）。浏览器仍可能回收缓存，重要进度请另存备份。",
    },
    incomplete: {
      title: "离线内容尚未准备完整",
      description:
        "首次下载可能需要一两分钟，请保持联网。在线时可以继续学习，下载完成后再检查。",
    },
    unknown: {
      title: "暂时无法确认离线状态",
      description: "先联网打开一次；如刚更新，请关闭旧窗口后重开再检查。",
    },
    unsupported: {
      title: "此浏览器暂时无法确认离线缓存",
      description:
        "可以继续在线学习。建议用 Safari、Chrome 或 Edge 打开并安装。",
    },
  };

export default function OfflineStatus() {
  const [status, setStatus] = useState<CacheStatus>("checking");
  const [registration, setRegistration] = useState<
    ServiceWorkerRegistration | undefined
  >();
  const [waiting, setWaiting] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [repairing, setRepairing] = useState(false);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);
  const mounted = useRef(true);
  const request = useRef(0);
  const checkCache = useCallback(async () => {
    const attempt = ++request.current;
    const worker = navigator.serviceWorker?.controller;
    if (!worker) {
      if (mounted.current) setStatus("incomplete");
      return "incomplete" as const;
    }
    if (mounted.current) setStatus("checking");
    const result = await probeOfflineStatus(worker, currentAssets());
    if (mounted.current && attempt === request.current) setStatus(result);
    return result;
  }, []);

  useEffect(() => {
    mounted.current = true;
    if (!("serviceWorker" in navigator)) {
      setStatus("unsupported");
      return () => {
        mounted.current = false;
      };
    }
    const container = navigator.serviceWorker;
    const receive = (next: ServiceWorkerRegistration | undefined) => {
      if (!mounted.current) return;
      setRegistration(next);
      void checkCache();
    };
    void container
      .getRegistration()
      .then(receive)
      .catch(() => {
        if (mounted.current) setStatus("unknown");
      });
    void container.ready.then(receive).catch(() => {
      if (mounted.current) setStatus("unknown");
    });
    container.addEventListener("controllerchange", checkCache);
    return () => {
      mounted.current = false;
      request.current += 1;
      container.removeEventListener("controllerchange", checkCache);
    };
  }, [checkCache]);

  useEffect(() => {
    if (!registration) return;
    let installing: ServiceWorker | null = null;
    const refresh = () => {
      setWaiting(Boolean(registration.waiting));
      if (registration.waiting) setUpdateMessage(null);
      void checkCache();
    };
    const observe = () => {
      installing?.removeEventListener("statechange", refresh);
      installing = registration.installing;
      installing?.addEventListener("statechange", refresh);
      refresh();
    };
    registration.addEventListener("updatefound", observe);
    observe();
    return () => {
      registration.removeEventListener("updatefound", observe);
      installing?.removeEventListener("statechange", refresh);
    };
  }, [registration, checkCache]);

  const checkUpdate = async () => {
    setUpdating(true);
    setUpdateMessage(null);
    try {
      const current =
        registration ?? (await navigator.serviceWorker.getRegistration());
      if (!current) {
        setUpdateMessage("离线服务尚未启动，请联网重新打开应用后再试。");
        return;
      }
      await current.update();
      if (!mounted.current) return;
      setRegistration(current);
      setWaiting(Boolean(current.waiting));
      setUpdateMessage(
        current.waiting
          ? null
          : current.installing
            ? "正在下载更新，完成后会在这里提示。"
            : "检查已完成，暂无等待启用的更新。",
      );
    } catch {
      if (mounted.current)
        setUpdateMessage("暂时无法检查更新。可以继续学习，联网后再试。");
    } finally {
      if (mounted.current) {
        await checkCache();
        if (mounted.current) setUpdating(false);
      }
    }
  };
  const repairCache = async () => {
    const worker = navigator.serviceWorker?.controller;
    if (!worker) {
      setUpdateMessage("离线服务尚未启动，请联网重新打开应用后再试。");
      return;
    }
    setRepairing(true);
    setUpdateMessage(null);
    request.current += 1;
    try {
      const result = await repairOfflineCache(worker, currentAssets());
      if (!mounted.current) return;
      const confirmed = await checkCache();
      if (!mounted.current) return;
      setUpdateMessage(
        confirmed === "ready"
          ? "离线内容已准备好，可以断网继续学习。"
          : result === "incomplete"
            ? "离线包已重新下载，但当前窗口还未匹配。请关闭本站全部窗口后重新打开，再检查离线状态。"
            : "未能确认离线内容下载完成。请检查网络后重试；若刚更新，请关闭旧窗口后重新打开。",
      );
    } finally {
      if (mounted.current) setRepairing(false);
    }
  };
  return (
    <section
      className={`offline-readiness ${status === "ready" ? "is-ready" : ""}`}
      aria-label="离线与更新"
    >
      <div className="offline-readiness-title">
        {status === "ready" ? <Check size={18} /> : <WifiOff size={18} />}
        <strong>{statusCopy[status].title}</strong>
      </div>
      <p>{statusCopy[status].description}</p>
      {waiting && (
        <div className="offline-update-hint">
          <strong>新版已下载，等待启用</strong>
          <p>
            先结束练习，关闭本站的全部标签页和应用窗口，再重新打开。学习记录会保留，请勿清除站点数据。
          </p>
        </div>
      )}
      {updateMessage && (
        <p className="offline-update-message" role="status">
          {updateMessage}
        </p>
      )}
      <button
        className="offline-check-button"
        disabled={updating || repairing || status === "unsupported"}
        onClick={() => void checkUpdate()}
      >
        <RefreshCw size={14} className={updating ? "is-checking" : undefined} />
        {updating ? "正在检查…" : "检查更新与离线状态"}
      </button>
      {(status === "incomplete" || repairing) && (
        <button
          className="offline-check-button offline-repair-button"
          disabled={updating || repairing}
          onClick={() => void repairCache()}
        >
          <Download size={14} />
          {repairing ? "正在下载离线内容…" : "重新下载离线内容"}
        </button>
      )}
    </section>
  );
}
