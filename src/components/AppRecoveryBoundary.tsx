import { Component, type ReactNode } from "react";
import { Download, RefreshCw, ShieldCheck } from "lucide-react";
import "../styles/app-reliability.css";

const PROFILE_KEY =
  /^lingoquest\.profile\.[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.progress\.v[1-9]\d*$/;
const recoverable = (key: string) =>
  /^lingoquest\.progress\.v[1-9]\d*$/.test(key) ||
  PROFILE_KEY.test(key) ||
  key === "lingoquest.profiles.v1" ||
  key === "lingoquest.profile.last-active";

/** Preserve raw bytes: recovery must also work when ordinary JSON validation fails. */
export function createRecoveryBackup(
  storage: Storage = localStorage,
  date = new Date(),
) {
  const entries: Record<string, string> = {};
  let size = 0;
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key || !recoverable(key)) continue;
    const value = storage.getItem(key);
    if (value === null) continue;
    size += key.length + value.length;
    if (size > 16_000_000 || Object.keys(entries).length >= 128)
      throw new Error("恢复记录过大，原记录仍保留着。");
    entries[key] = value;
  }
  return {
    format: "lingoquest-recovery" as const,
    version: 1,
    createdAt: date.toISOString(),
    entries,
  };
}

export function downloadRecoveryBackup() {
  const backup = createRecoveryBackup();
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const filename = `LingoQuest-recovery-${backup.createdAt.slice(0, 10)}.json`;
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    return filename;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

interface Props {
  children: ReactNode;
  reload?: () => void;
}
interface State {
  failed: boolean;
  feedback: string;
}

export default class AppRecoveryBoundary extends Component<Props, State> {
  state: State = { failed: false, feedback: "" };
  static getDerivedStateFromError(): State {
    return { failed: true, feedback: "" };
  }
  private download = () => {
    try {
      downloadRecoveryBackup();
      this.setState({
        feedback: "恢复备份已生成。请确认下载完成，并保留文件以便恢复原记录。",
      });
    } catch {
      this.setState({
        feedback:
          "暂时无法生成恢复备份，请检查浏览器的存储和下载权限后重试。原记录没有被删除。",
      });
    }
  };
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="app-recovery" role="alert">
        <div className="app-recovery-card">
          <span className="app-recovery-icon">
            <ShieldCheck size={30} />
          </span>
          <span className="app-recovery-eyebrow">YOUR PROGRESS MATTERS</span>
          <h1>先保留记录，再继续出发。</h1>
          <p>
            应用暂时没有正常打开。你的本机记录没有被清除，可以先下载恢复备份，再重试。
          </p>
          <div className="app-recovery-actions">
            <button
              onClick={() => this.setState({ failed: false, feedback: "" })}
            >
              <RefreshCw size={16} />
              重试打开应用
            </button>
            <button onClick={this.download}>
              <Download size={16} />
              下载恢复备份
            </button>
            <button
              onClick={() =>
                (this.props.reload ?? (() => window.location.reload()))()
              }
            >
              重新加载页面
            </button>
          </div>
          <p className="app-recovery-note">
            恢复备份包含本站的原始学习档案，不能直接当作普通学习备份导入。请妥善保管，不要清除站点数据或卸载后再处理。
          </p>
          {this.state.feedback && (
            <p role="status" className="app-recovery-feedback">
              {this.state.feedback}
            </p>
          )}
        </div>
      </main>
    );
  }
}
