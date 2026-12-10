import { Download, Monitor, Smartphone, WifiOff, Check } from "lucide-react";
import { Dialog } from "./ui";
import OfflineStatus from "./OfflineStatus";

export interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
export default function Install({
  onClose,
  prompt,
  onInstalled,
  notify,
}: {
  onClose: () => void;
  prompt: InstallPrompt | null;
  onInstalled: () => void;
  notify: (message: string) => void;
}) {
  const installed =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone;
  return (
    <Dialog title="把 LingoQuest 装进口袋" onClose={onClose} closeLabel="关闭">
      <div className="install-content">
        <span className="install-brand">
          <img src="/icon.svg" width="64" height="64" alt="" />
        </span>
        <span className="eyebrow">TAKE YOUR ADVENTURE WITH YOU</span>
        <h2>把英语漫游，装进日常。</h2>
        <p>安装后从桌面一键打开，像 App 一样开始学习。</p>
        {installed ? (
          <div className="install-installed">
            <Check size={19} />
            已经在独立应用中打开
          </div>
        ) : prompt ? (
          <button
            className="primary-button"
            onClick={async () => {
              try {
                await prompt.prompt();
                const choice = await prompt.userChoice;
                onInstalled();
                notify(
                  choice.outcome === "accepted"
                    ? "已提交安装请求，请在设备中查看。"
                    : "随时可以通过浏览器菜单再次安装。",
                );
              } catch {
                notify("暂时无法唤起安装，请按照下方浏览器步骤操作。");
              }
            }}
          >
            <Download size={17} />
            安装 LingoQuest
          </button>
        ) : (
          <p className="install-note">请按照你的设备选择下面的安装方式。</p>
        )}
        <div className="install-steps">
          <div>
            <Smartphone size={23} />
            <span>
              <strong>iPhone / iPad</strong>
              <p>在 Safari 打开网址 → 分享按钮 →「添加到主屏幕」。</p>
            </span>
          </div>
          <div>
            <Smartphone size={23} />
            <span>
              <strong>安卓手机 / 平板</strong>
              <p>
                在 Chrome 打开网址 → 右上角菜单
                →「安装应用」或「添加到主屏幕」。
              </p>
            </span>
          </div>
          <div>
            <Monitor size={23} />
            <span>
              <strong>Windows / Mac</strong>
              <p>
                使用 Chrome 或 Edge，点击地址栏安装图标。Mac Safari 可选择「文件
                → 添加到程序坞」。
              </p>
            </span>
          </div>
        </div>
        <OfflineStatus />
        <div className="offline-note">
          <WifiOff size={20} />
          <p>
            这是可安装的 Web 应用（PWA），当前不提供 App Store / APK / EXE / DMG
            原生包，也无需商店订阅。首次缓存完整后，课程、短片和配音可离线使用；口语转写可能需要联网，设备朗读依赖系统语音资源。不同设备的学习进度不会自动同步，换设备前请导出备份。
          </p>
        </div>
      </div>
    </Dialog>
  );
}
