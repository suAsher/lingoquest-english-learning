import { useState } from "react";
import type { PublicUser } from "../account/types";
import type { Action, AdminApi } from "./types";
import ActionDialog from "./ActionDialog";
import UsersPanel from "./UsersPanel";
import OrdersPanel from "./OrdersPanel";
import { PlansPanel, SettingsPanel } from "./ConfigurationPanels";
import { AuditPanel, OverviewPanel } from "./ReportingPanels";
import "./admin.css";

const tabs = [
  ["overview", "概览"],
  ["users", "用户"],
  ["orders", "订单"],
  ["plans", "套餐"],
  ["settings", "收款设置"],
  ["audit", "审计"],
] as const;
type Tab = (typeof tabs)[number][0];
export default function AdminConsole({
  api,
  user,
  onBack,
  onReauthenticate,
}: {
  api: AdminApi;
  user: PublicUser;
  onBack: () => void;
  onReauthenticate: () => Promise<boolean>;
}) {
  const [tab, setTab] = useState<Tab>("overview");
  const [revision, setRevision] = useState(0);
  const [action, setAction] = useState<Action | null>(null);
  const [notice, setNotice] = useState("");
  const panelProps = {
    api,
    revision,
    open: (next: Action) => {
      setNotice("");
      setAction(next);
    },
  };
  if (user.role !== "admin" && user.role !== "superadmin")
    return (
      <main className="admin-console">
        <p role="alert">当前账号没有管理权限。</p>
        <button onClick={onBack}>返回学习</button>
      </main>
    );
  return (
    <main className="admin-console">
      <header className="admin-header">
        <div>
          <p className="admin-eyebrow">English OS</p>
          <h1>全局管理</h1>
          <p>
            {user.name} · {user.role === "superadmin" ? "超级管理员" : "管理员"}
          </p>
        </div>
        <button onClick={onBack}>返回学习</button>
      </header>
      <nav className="admin-tabs" role="tablist" aria-label="管理功能">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            id={`admin-tab-${id}`}
            role="tab"
            aria-selected={tab === id}
            aria-controls="admin-panel"
            onClick={() => {
              setTab(id);
              setNotice("");
            }}
          >
            {label}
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
        {tab === "overview" && <OverviewPanel api={api} revision={revision} />}
        {tab === "users" && (
          <UsersPanel
            {...panelProps}
            superadmin={user.role === "superadmin"}
            currentUserId={user.id}
          />
        )}
        {tab === "orders" && <OrdersPanel {...panelProps} />}
        {tab === "plans" && <PlansPanel {...panelProps} />}
        {tab === "settings" && <SettingsPanel {...panelProps} />}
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
