import { useEffect, useRef, useState } from "react";

type WorkerRequest =
  | { type: "GET_APP_VERSION" }
  | { type: "REPAIR_OFFLINE_CACHE"; clientAssets: [] }
  | { type: "ACTIVATE_UPDATE"; confirmed: true };
interface WorkerReply {
  type: string;
  version?: string;
  accepted?: boolean;
  ready?: boolean;
  error?: boolean;
}
interface Options {
  beforeUpdate: () => Promise<boolean>;
  notify: (message: string) => void;
  onPreparing?: (preparing: boolean) => void;
  reload?: () => void;
}

export function requestUpdateWorker(
  worker: ServiceWorker,
  data: WorkerRequest,
  timeout = 5000,
): Promise<WorkerReply> {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const finish = (value?: WorkerReply, error?: Error) => {
      clearTimeout(timer);
      channel.port1.onmessage = null;
      channel.port1.close();
      channel.port2.close();
      if (error) reject(error);
      else resolve(value!);
    };
    const timer = setTimeout(
      () => finish(undefined, new Error("更新服务没有及时响应，请稍后重试。")),
      timeout,
    );
    channel.port1.onmessage = (event: MessageEvent<unknown>) => {
      const value = event.data;
      if (
        !value ||
        typeof value !== "object" ||
        !("type" in value) ||
        value.type !== `${data.type}_RESULT`
      )
        return;
      finish(value as WorkerReply);
    };
    try {
      worker.postMessage(data, [channel.port2]);
    } catch {
      finish(undefined, new Error("更新服务暂时不可用，请稍后重试。"));
    }
  });
}

/** A controller change is not permission to reload another learner's window. */
export function useAppUpdate(options: Options) {
  const supported =
    "serviceWorker" in navigator &&
    typeof navigator.serviceWorker.getRegistration === "function";
  const [available, setAvailable] = useState(false),
    [version, setVersion] = useState<string | null>(null);
  const [checking, setChecking] = useState(false),
    [applying, setApplying] = useState(false),
    [error, setError] = useState<string | null>(null);
  const [needsPreparation, setNeedsPreparation] = useState(false),
    [preparingResources, setPreparingResources] = useState(false);
  const resourceBusy = useRef(false);
  const latest = useRef(options);
  latest.current = options;
  const mounted = useRef(true),
    acting = useRef(false),
    requested = useRef(false),
    reloaded = useRef(false);
  const approved = useRef(false),
    controllerChanged = useRef(false),
    finishReload = useRef<(() => void) | null>(null);
  const registration = useRef<ServiceWorkerRegistration | null>(null),
    waiting = useRef<ServiceWorker | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const inspect = useRef<
    ((registration: ServiceWorkerRegistration) => void) | null
  >(null);
  const attach = useRef<
    ((registration: ServiceWorkerRegistration) => void) | null
  >(null);

  const failure = (message: string) => {
    requested.current = false;
    acting.current = false;
    approved.current = false;
    controllerChanged.current = false;
    clearTimeout(timer.current);
    if (!mounted.current) return;
    setApplying(false);
    setError(message);
    latest.current.onPreparing?.(false);
    latest.current.notify(message);
  };
  useEffect(() => {
    mounted.current = true;
    if (!supported)
      return () => {
        mounted.current = false;
      };
    const service = navigator.serviceWorker;
    const cleanups: (() => void)[] = [];
    const registrations = new Set<ServiceWorkerRegistration>(),
      workers = new Set<ServiceWorker>();
    inspect.current = (reg) => {
      if (!mounted.current) return;
      const next = service.controller ? reg.waiting : null;
      if (waiting.current === next) return;
      waiting.current = next;
      setAvailable(Boolean(next));
      setVersion(null);
      setNeedsPreparation(false);
      if (!next) return;
      void requestUpdateWorker(next, { type: "GET_APP_VERSION" })
        .then((reply) => {
          if (
            mounted.current &&
            waiting.current === next &&
            typeof reply.version === "string" &&
            /^[a-f0-9]{16}$/.test(reply.version)
          )
            setVersion(reply.version);
        })
        .catch(() => {
          /* An older waiting worker may lack metadata; never auto-activate it. */
        });
    };
    attach.current = (reg) => {
      if (!mounted.current) return;
      registration.current = reg;
      inspect.current?.(reg);
      if (registrations.has(reg)) return;
      registrations.add(reg);
      const watch = () => {
        inspect.current?.(reg);
        const worker = reg.installing;
        if (!worker || workers.has(worker)) return;
        workers.add(worker);
        const changed = () => {
          if (worker.state === "installed") inspect.current?.(reg);
        };
        worker.addEventListener("statechange", changed);
        cleanups.push(() => worker.removeEventListener("statechange", changed));
      };
      reg.addEventListener("updatefound", watch);
      watch();
      cleanups.push(() => reg.removeEventListener("updatefound", watch));
    };
    finishReload.current = () => {
      if (
        !mounted.current ||
        !requested.current ||
        !approved.current ||
        reloaded.current
      )
        return;
      reloaded.current = true;
      requested.current = false;
      acting.current = false;
      clearTimeout(timer.current);
      latest.current.onPreparing?.(false);
      if (mounted.current) setApplying(false);
      (latest.current.reload ?? (() => window.location.reload()))();
    };
    const changed = () => {
      if (!requested.current || reloaded.current) {
        if (registration.current) inspect.current?.(registration.current);
        return;
      }
      controllerChanged.current = true;
      finishReload.current?.();
    };
    service.addEventListener("controllerchange", changed);
    void service
      .getRegistration()
      .then((reg) => {
        if (reg) attach.current?.(reg);
      })
      .catch(() => {});
    void service.ready?.then((reg) => attach.current?.(reg)).catch(() => {});
    return () => {
      mounted.current = false;
      requested.current = false;
      approved.current = false;
      controllerChanged.current = false;
      clearTimeout(timer.current);
      service.removeEventListener("controllerchange", changed);
      cleanups.forEach((cleanup) => cleanup());
    };
  }, [supported]);

  const check = async () => {
    if (!supported || checking || acting.current || resourceBusy.current)
      return false;
    setChecking(true);
    setError(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!mounted.current) return false;
      if (!reg) {
        setError("离线服务尚未准备好，请联网打开应用后再检查。");
        return false;
      }
      attach.current?.(reg);
      await reg.update();
      inspect.current?.(reg);
      return Boolean(reg.waiting && navigator.serviceWorker.controller);
    } catch {
      const message = "暂时无法检查应用更新，请确认网络连接后重试。";
      if (mounted.current) setError(message);
      latest.current.notify(message);
      return false;
    } finally {
      if (mounted.current) setChecking(false);
    }
  };
  const apply = async () => {
    const worker = waiting.current;
    if (!supported || !worker || acting.current || resourceBusy.current)
      return false;
    acting.current = true;
    setApplying(true);
    setError(null);
    latest.current.onPreparing?.(true);
    try {
      if (!(await latest.current.beforeUpdate())) {
        failure("学习记录还没有保存成功，更新已暂缓。请先重试保存。");
        return false;
      }
      if (!mounted.current) {
        acting.current = false;
        return false;
      }
      if (waiting.current !== worker) {
        failure("可用版本已变化，请重新检查更新。");
        return false;
      }
      requested.current = true;
      approved.current = false;
      controllerChanged.current = false;
      const reply = await requestUpdateWorker(worker, {
        type: "ACTIVATE_UPDATE",
        confirmed: true,
      });
      if (reply.accepted !== true || reply.ready !== true) {
        setNeedsPreparation(true);
        failure("新版离线内容还没有准备完整，请联网后重新检查。");
        return false;
      }
      approved.current = true;
      if (controllerChanged.current) finishReload.current?.();
      if (!reloaded.current)
        timer.current = setTimeout(
          () => failure("新版尚未切换完成，原记录已保存。请稍后重试更新。"),
          12000,
        );
      return true;
    } catch {
      failure("暂时无法完成保存和更新，请稍后重试。原记录仍保留着。");
      return false;
    }
  };
  const prepare = async () => {
    const worker = waiting.current;
    if (!supported || !worker || acting.current || resourceBusy.current)
      return false;
    resourceBusy.current = true;
    setPreparingResources(true);
    setError(null);
    try {
      // The new worker fetches its own fixed-integrity resources; fetching from
      // this old controlled page could otherwise return the old cached bundle.
      const reply = await requestUpdateWorker(
        worker,
        { type: "REPAIR_OFFLINE_CACHE", clientAssets: [] },
        120000,
      );
      if (!mounted.current) return false;
      if (waiting.current !== worker || reply.ready !== true)
        throw new Error("not-ready");
      setNeedsPreparation(false);
      return true;
    } catch {
      if (mounted.current) {
        const message =
          "新版内容未能下载完整，请确认网络和浏览器存储权限后重试。";
        setNeedsPreparation(true);
        setError(message);
        latest.current.notify(message);
      }
      return false;
    } finally {
      resourceBusy.current = false;
      if (mounted.current) setPreparingResources(false);
    }
  };
  return {
    supported,
    available,
    version,
    checking,
    applying,
    error,
    needsPreparation,
    preparingResources,
    prepare,
    check,
    apply,
  };
}
