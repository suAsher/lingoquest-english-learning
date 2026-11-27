import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Download, Upload, ShieldCheck } from "lucide-react";
import { localDate } from "../learning/engine";
import {
  MAX_PROGRESS_BYTES,
  parseProgress,
  serializeProgress,
} from "../learning/storage";
import type { Progress } from "../learning/types";

export function backupFilename(name: string, date = localDate()): string {
  const safe =
    name
      .normalize("NFKC")
      .replace(/[^\p{L}\p{N}_-]+/gu, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "学习档案";
  return `LingoQuest-${safe}-${date}.json`;
}

export default function BackupPanel({
  progress,
  update,
  notify,
  onImported,
}: {
  progress: Progress;
  update: (next: Progress) => Promise<boolean>;
  notify: (message: string) => void;
  onImported?: (next: Progress) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const active = useRef(true);
  const readId = useRef(0);
  const saving = useRef(false);
  const [preview, setPreview] = useState<Progress | null>(null);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      readId.current += 1;
    };
  }, []);
  const exportBackup = () => {
    try {
      const blob = new Blob([serializeProgress(progress)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = backupFilename(progress.name);
        anchor.click();
        notify("备份文件已生成，请确认下载完成并妥善保管；它只包含当前档案。");
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      setError("备份文件暂时无法生成，请检查浏览器下载权限后重试。");
    }
  };
  const selectFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || saving.current) return;
    const request = ++readId.current;
    setPreview(null);
    setError(null);
    if (file.size > MAX_PROGRESS_BYTES) {
      setReading(false);
      setError(
        `文件过大，请选择本应用导出的有效备份（不超过 ${MAX_PROGRESS_BYTES / 1_000_000} MB）。`,
      );
      return;
    }
    setReading(true);
    try {
      const imported = parseProgress(await file.text());
      if (active.current && request === readId.current) setPreview(imported);
    } catch (failure) {
      if (active.current && request === readId.current)
        setError(
          failure instanceof Error
            ? failure.message
            : "无法读取这份文件，请选择有效的学习备份。",
        );
    } finally {
      if (active.current && request === readId.current) setReading(false);
    }
  };
  const confirmImport = async () => {
    if (!preview || saving.current || !active.current) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    try {
      const saved = await update(preview);
      if (!active.current) return;
      if (!saved) {
        setError(
          "当前档案暂时未能替换。请检查保存提示，确认后重试或取消导入。",
        );
        return;
      }
      onImported?.(preview);
      setPreview(null);
      notify("学习备份已导入当前档案，其他档案没有改变。");
    } catch (failure) {
      if (active.current)
        setError(
          failure instanceof Error
            ? failure.message
            : "导入未完成，请稍后重试。",
        );
    } finally {
      saving.current = false;
      if (active.current) setBusy(false);
    }
  };
  const cancel = () => {
    readId.current += 1;
    setReading(false);
    setPreview(null);
    setError(null);
  };
  return (
    <div className="learning-backup">
      <div className="backup-actions">
        <button className="secondary-button" onClick={exportBackup}>
          <Download size={16} />
          导出学习备份
        </button>
        <button
          className="secondary-button"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <Upload size={16} />
          导入备份
        </button>
        <span>先预览，再确认；导入只替换当前档案。</span>
        <input
          ref={input}
          aria-label="选择学习备份文件"
          type="file"
          accept=".json,application/json"
          hidden
          onChange={selectFile}
        />
      </div>
      <p className="quiet-note">
        学习备份包含当前档案的课程与练习记录；录音请在本机录音库中单独下载。导入学习备份不会删除本机录音。
      </p>
      {reading && (
        <div className="backup-reading">
          <span role="status">正在读取备份，当前记录尚未改变。</span>
          <button className="text-button" onClick={cancel}>
            取消读取
          </button>
        </div>
      )}
      {preview && (
        <section
          className="backup-preview"
          aria-labelledby="backup-preview-title"
        >
          <span className="small-label">CHECK BEFORE YOU RESTORE</span>
          <h3 id="backup-preview-title">确认这份学习备份</h3>
          <div className="backup-comparison">
            <div>
              <span>当前档案</span>
              <strong>{progress.name}</strong>
              <p>{progress.xp} XP</p>
            </div>
            <div>
              <span>将要导入</span>
              <strong>{preview.name}</strong>
              <p>{preview.xp} XP</p>
              <small>
                {preview.completedLessons.length} 个基础课程 ·{" "}
                {preview.experience.completedActivities.length} 个活动
              </small>
            </div>
          </div>
          <p className="backup-warning">
            <ShieldCheck size={16} />
            这会替换当前档案的课程、收藏和复习记录，不会合并。请先导出当前档案；其他档案不受影响。
          </p>
          <div className="backup-confirm-actions">
            <button
              className="secondary-button"
              onClick={cancel}
              disabled={busy}
            >
              取消导入
            </button>
            <button
              className="primary-button"
              onClick={confirmImport}
              disabled={busy}
            >
              {busy ? "正在替换…" : "替换当前档案"}
            </button>
          </div>
        </section>
      )}
      {error && (
        <p className="backup-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
