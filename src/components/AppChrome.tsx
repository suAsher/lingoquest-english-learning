import { ChevronRight, Compass, Download, Flame, Leaf } from "lucide-react";
import type { Page } from "./Dashboard";
import type { Progress } from "../learning/types";
import { getStreak } from "../learning/engine";
import { navigation } from "./app-navigation";
import { version } from "../../package.json";

export function AppSidebar({
  page,
  navigate,
  onInstall,
  due,
}: {
  page: Page;
  navigate: (page: Page) => void;
  onInstall: () => void;
  due: number;
}) {
  return (
    <aside className="sidebar">
      <button
        className="brand"
        onClick={() => navigate("today")}
        aria-label="LingoQuest 首页"
      >
        <span className="brand-mark">
          <Compass size={26} strokeWidth={1.8} />
        </span>
        <span>
          <strong>LingoQuest</strong>
          <small>英语漫游 · 每天说清一件事</small>
        </span>
      </button>
      <div className="sidebar-divider" />
      <div className="nav-caption">A LITTLE ENGLISH, EVERY DAY</div>
      <nav aria-label="主导航">
        {navigation.map((item) => (
          <button
            key={item.page}
            className={`nav-item ${page === item.page ? "active" : ""}`}
            onClick={() => navigate(item.page)}
            aria-current={page === item.page ? "page" : undefined}
          >
            <item.icon size={21} strokeWidth={1.8} />
            <span>
              <strong>{item.label}</strong>
              <small>{item.en}</small>
            </span>
            {page === item.page && <span className="nav-active-dot" />}
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="mini-quote">
          <Leaf size={21} />
          <p>
            Make it
            <br />
            <em>your own.</em>
          </p>
          <span>把今天的一句，变成自己的话。</span>
        </div>
        <button className="install-button" onClick={onInstall}>
          <Download size={18} />
          <span>
            安装到我的设备<small>随时继续今天的练习</small>
          </span>
          <ChevronRight size={15} />
        </button>
        <div className="sidebar-version">
          <span className="status-dot" />
          LingoQuest v{version}
        </div>
      </div>
    </aside>
  );
}

export function AppTopbar({
  page,
  progress,
  offline,
  onInstall,
  onProfiles,
  avatar = "profiles",
}: {
  page: Page;
  progress: Progress;
  offline: boolean;
  onInstall: () => void;
  onProfiles: () => void;
  /** What the avatar opens: local profiles, sign-in (guests) or the account page. */
  avatar?: "profiles" | "signin" | "account";
}) {
  const label =
    navigation.find((item) => item.page === page)?.label ??
    {
      daily: "今日路线",
      path: "分级课程",
      map: "冒险地图",
      review: "记忆背包",
      speak: "口语角",
      legacy: "课程与游戏",
      scripts: "我的讲稿",
      roleplay: "AI 口语对话",
      reader: "分级朗读",
      vocab: "核心词汇",
      listen: "听力剧集",
      feed: "短视频",
      practice: "表达复习",
      progress: "我的成长",
    }[
      page as
        | "daily"
        | "path"
        | "map"
        | "review"
        | "speak"
        | "legacy"
        | "scripts"
        | "roleplay"
        | "reader"
        | "vocab"
        | "listen"
        | "feed"
        | "practice"
        | "progress"
    ];
  return (
    <header className="topbar">
      <div className="breadcrumb">
        <Compass size={17} />
        <span>英语漫游</span>
        <ChevronRight size={13} />
        <strong>{label}</strong>
      </div>
      <div className="topbar-right">
        {offline && <span className="offline-indicator">离线模式</span>}
        <span className="top-stat streak">
          <Flame size={17} />
          <strong>{getStreak(progress)}</strong>
          <span>天</span>
        </span>
        <button
          className="topbar-install"
          aria-label="安装应用"
          onClick={onInstall}
        >
          <Download size={15} />
        </button>
        <button
          className="avatar"
          onClick={onProfiles}
          title={
            avatar === "signin"
              ? "登录 / 注册，同步学习进度"
              : `当前档案：${progress.name}`
          }
          aria-label={
            {
              profiles: "切换学习档案",
              signin: "登录或注册",
              account: "账号与安全",
            }[avatar]
          }
        >
          {progress.name.charAt(0)}
        </button>
      </div>
    </header>
  );
}
