import { useEffect, useState } from "react";
import type { PublicUser } from "../account/types";
import type { Action, AdminApi } from "./types";
import ActionDialog from "./ActionDialog";
import UsersPanel from "./UsersPanel";
import FeedbackPanel from "./FeedbackPanel";
import DashboardPanel from "./DashboardPanel";
import MoneyPanel, { moneySections } from "./MoneyPanel";
import AuditPanel from "./AuditPanel";
import OverviewPanel from "./OverviewPanel";
import { roleNames } from "./helpers";
import "./admin.css";

// Each tab names the permission that lets a role open it; the server enforces the same table.
const tabs = [
  ["overview", "概览", ["overview.read"]],
  ["board", "数据大盘", ["overview.read"]],
  ["users", "用户", ["users.read"]],
  ["feedback", "反馈", ["feedback.manage"]],
  ["money", "会员与收款", moneySections.map(({ permission }) => permission)],
  ["audit", "操作记录", ["audit.read"]],
] as const;
type Tab = (typeof tabs)[number][0];
export default function AdminConsole({
  api,
  user,
  permissions,
  onBack,
  onReauthenticate,
}: {
  api: AdminApi;
  user: PublicUser;
  permissions: string[];
  onBack: () => void;
  onReauthenticate: () => Promise<boolean>;
}) {
  const can = (permission: string) => permissions.includes(permission);
  const visible = tabs.filter(([, , permissions]) => permissions.some(can));
  const [tab, setTab] = useState<Tab>(visible[0]?.[0] ?? "users");
  const [find, setFind] = useState("");
  const [revision, setRevision] = useState(0);
  const [action, setAction] = useState<Action | null>(null);
  const [notice, setNotice] = useState("");
  const [waiting, setWaiting] = useState(0);
  const readsFeedback = can("feedback.manage");
  useEffect(() => {
    if (!readsFeedback) return;
    let current = true;
    api("/api/admin/feedback?limit=1").then(
      (data) => {
        if (current) setWaiting(Number(data?.waiting) || 0);
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [api, readsFeedback, revision]);
  const panelProps = {
    api,
    revision,
    open: (next: Action) => {
      setNotice("");
      setAction(next);
    },
  };
  function show(next: Tab, search = "") {
    setFind(search);
    setTab(next);
    setNotice("");
  }
  if (!can("admin.access") || !visible.length)
    return (
      <main className="admin-console">
        <p role="alert">当前账号没有管理权限。</p>
        <button onClick={onBack}>返回学习</button>
      </main>
    );
  return (
    <main className={`admin-console${tab === "board" ? " is-dark" : ""}`}>
      <header className="admin-header">
        <div>
          <p className="admin-eyebrow">English OS</p>
          <h1>全局管理</h1>
          <p>
            {user.name} · {roleNames[user.role]}
          </p>
        </div>
        <button onClick={onBack}>返回学习</button>
      </header>
      <nav className="admin-tabs" role="tablist" aria-label="管理功能">
        {visible.map(([id, label]) => (
          <button
            key={id}
            id={`admin-tab-${id}`}
            role="tab"
            aria-selected={tab === id}
            aria-controls="admin-panel"
            onClick={() => show(id)}
          >
            {label}
            {id === "feedback" && waiting > 0 && `（${waiting}）`}
          </button>
        ))}
      </nav>
      {notice && (
        <p className="admin-message" role="status">
          {notice}
        </p>
      )}
      <div
        id="admin-panel"
        role="tabpanel"
        aria-labelledby={`admin-tab-${tab}`}
      >
        {tab === "overview" && (
          <OverviewPanel
            api={api}
            revision={revision}
            user={user}
            onShow={show}
          />
        )}
        {tab === "board" && (
          <DashboardPanel
            api={api}
            revision={revision}
            onUser={(account) => show("users", account)}
          />
        )}
        {tab === "users" && (
          <UsersPanel
            key={find}
            {...panelProps}
            can={can}
            currentUserId={user.id}
            find={find}
          />
        )}
        {tab === "feedback" && (
          <FeedbackPanel
            {...panelProps}
            onUser={(account) => show("users", account)}
          />
        )}
        {tab === "money" && <MoneyPanel {...panelProps} can={can} />}
        {tab === "audit" && <AuditPanel api={api} revision={revision} />}
      </div>
      {action && (
        <ActionDialog
          action={action}
          api={api}
          onClose={() => setAction(null)}
          onDone={() => {
            setRevision((value) => value + 1);
            setNotice("操作已完成");
          }}
          onReauthenticate={onReauthenticate}
        />
      )}
    </main>
  );
}
