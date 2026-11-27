import { useEffect, useState } from "react";
import { Download, RefreshCw, X } from "lucide-react";
import { useAppUpdate } from "../hooks/useAppUpdate";
import "../styles/app-reliability.css";

export interface AppUpdateNoticeProps {
  beforeUpdate: () => Promise<boolean>;
  notify: (message: string) => void;
  onPreparing?: (preparing: boolean) => void;
  showCheck?: boolean;
}

export default function AppUpdateNotice(props: AppUpdateNoticeProps) {
  const { showCheck = true, ...options } = props;
  const update = useAppUpdate(options);
  const [dismissed, setDismissed] = useState(false),
    [checked, setChecked] = useState(false);
  useEffect(() => {
    if (!update.available) setDismissed(false);
  }, [update.available]);
  if (!update.supported) return null;
  if ((!update.available || dismissed) && !showCheck) return null;
  if (!update.available || dismissed)
    return (
      <div className="app-update-check-shell">
        <button
          className="app-update-check"
          disabled={update.checking || update.applying}
          aria-label={
            update.available
              ? "查看已准备好的更新"
              : update.checking
                ? "正在检查更新…"
                : "检查应用更新"
          }
          onClick={() => {
            if (update.available) setDismissed(false);
            else {
              setChecked(true);
              void update.check();
            }
          }}
        >
          <RefreshCw size={13} />
          {update.available
            ? "查看应用更新"
            : update.checking
              ? "正在检查…"
              : "检查更新"}
        </button>
        {update.error ? (
          <p role="alert">{update.error}</p>
        ) : (
          checked && <p role="status">新版下载准备好后会在这里提醒。</p>
        )}
      </div>
    );
  return (
    <section
      className="app-update-notice"
      aria-label="应用更新"
      aria-live="polite"
    >
      <div className="app-update-copy">
        <strong>
          {update.needsPreparation ? "新版内容需要重新准备" : "新版已准备好"}
        </strong>
        <p>
          更新会重新打开此窗口，已提交的学习进度会保留。录音请先下载；未提交的输入不会作为完成记录保存。
        </p>
        {update.error && (
          <p className="app-update-issue" role="alert">
            {update.error}
          </p>
        )}
      </div>
      <button
        className="app-update-apply"
        disabled={
          update.applying ||
          update.preparingResources ||
          update.needsPreparation
        }
        onClick={() => void update.apply()}
      >
        <Download size={15} />
        {update.applying ? "正在保存并切换…" : "保存并更新此窗口"}
      </button>
      {update.needsPreparation && (
        <button
          className="app-update-secondary"
          disabled={update.preparingResources || update.applying}
          onClick={() => void update.prepare()}
        >
          {update.preparingResources ? "正在准备新版内容…" : "重新下载新版内容"}
        </button>
      )}
      <button
        className="app-update-dismiss"
        aria-label="稍后更新"
        disabled={update.applying}
        onClick={() => setDismissed(true)}
      >
        <X size={17} />
      </button>
    </section>
  );
}
