import { useEffect, useRef, useState, type ReactNode } from "react";
import AdminConsole from "../admin/AdminConsole";
import { AuthPanel } from "./AuthPanel";
import { FeedbackPanel, ReportDialog } from "./FeedbackPanel";
import { MembershipPanel } from "./MembershipPanel";
import { REPORT_EVENT } from "./report-problem";
import { ReauthPanel, SecurityPanel } from "./SecurityPanel";
import {
  CloudLearning,
  downloadAccountDraft,
  hasPendingAccountDraft,
} from "./cloud-learning";
import { useSession } from "./useSession";
import { Feedback, useAction } from "./ui";
import { accountLabel } from "./types";
import "./account.css";
import { AccountDialog } from "./AccountDialog";
import { canLeaveScripts } from "../learning/leave-scripts";
import { GuestSignInContext } from "./guest-entry";
type Page = "learning" | "account" | "admin";
function readRoute() {
  const hash = window.location.hash;
  return {
    page: hash.startsWith("#/admin")
      ? ("admin" as Page)
      : hash.startsWith("#/activate")
        ? ("account" as Page)
        : ("learning" as Page),
    token: hash.startsWith("#/activate")
      ? (new URLSearchParams(hash.split("?")[1] ?? "").get("token") ?? "")
      : undefined,
  };
}
export function AccountShell({ children }: { children: ReactNode }) {
  const [route] = useState(readRoute);
  const [page, setPage] = useState<Page>(route.page),
    [activationToken, setActivationToken] = useState(route.token),
    [tab, setTab] = useState<"security" | "membership" | "feedback">(
      "security",
    );
  const [report, setReport] = useState<string | null>(null),
    [replies, setReplies] = useState(0);
  const session = useSession();
  const [codePending, setCodePending] = useState(false),
    [codeReminder, setCodeReminder] = useState(false);
  const user = session.session.user;
  const action = useAction();
  const [logoutAll, setLogoutAll] = useState<boolean | null>(null),
    [acknowledged, setAcknowledged] = useState(false);
  const [reauth, setReauth] = useState(false);
  const resolveReauth = useRef<((value: boolean) => void) | null>(null);
  useEffect(() => {
    const routeChange = () => {
      if (!canLeaveScripts()) {
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}#/scripts`,
        );
        return;
      }
      const next = readRoute();
      setPage(next.page);
      setActivationToken(next.token);
      if (next.token !== undefined)
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search,
        );
    };
    if (route.token !== undefined)
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
    window.addEventListener("hashchange", routeChange);
    return () => window.removeEventListener("hashchange", routeChange);
  }, [route.token]);
  useEffect(() => {
    const show = (event: Event) =>
      setReport(String((event as CustomEvent).detail ?? ""));
    window.addEventListener(REPORT_EVENT, show);
    return () => window.removeEventListener(REPORT_EVENT, show);
  }, []);
  // Only a reminder: practice goes on when it cannot be read.
  const { api } = session;
  useEffect(() => {
    let current = true;
    setReplies(0);
    if (user)
      api("/api/me/feedback").then(
        (data) => {
          if (current) setReplies(Number(data?.unread) || 0);
        },
        () => {},
      );
    return () => {
      current = false;
    };
  }, [api, user?.id]);
  useEffect(() => {
    setLogoutAll(null);
    setAcknowledged(false);
    if (!user) {
      setReauth(false);
      resolveReauth.current?.(false);
      resolveReauth.current = null;
    }
  }, [user?.id]);
  const back = () => {
    // A new recovery code is shown only once: confirm it was saved before leaving.
    if (codePending) {
      setCodeReminder(true);
      return;
    }
    // Leaving the recovery-code screen early still leaves the person signed in: show that.
    if (!user) void session.authenticate();
    if (tab === "feedback") setTab("security");
    setPage("learning");
    setActivationToken(undefined);
    if (window.location.hash.startsWith("#/admin"))
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
  };
  const finishLogout = async (all: boolean) => {
    await session.logout(all);
    setLogoutAll(null);
    back();
  };
  const requestLogout = (all: boolean) => {
    if (!canLeaveScripts()) return;
    if (user && hasPendingAccountDraft(user.id)) {
      setLogoutAll(all);
      setAcknowledged(false);
    } else void action.run(() => finishLogout(all));
  };
  const authenticated = () => {
    void session.authenticate().then(() => {
      setActivationToken(undefined);
      // Someone who came to send feedback goes on to the form.
      if (route.page !== "admin" && tab !== "feedback") setPage("learning");
    });
  };
  const finishReauth = (success: boolean) => {
    setReauth(false);
    resolveReauth.current?.(success);
    resolveReauth.current = null;
  };
  const requestReauth = () =>
    new Promise<boolean>((resolve) => {
      resolveReauth.current = resolve;
      setReauth(true);
    });
  const openFeedback = () => {
    if (!canLeaveScripts()) return;
    setTab("feedback");
    setPage("account");
  };
  const overlay = (
    <>
      {report !== null && (
        <ReportDialog
          api={session.api}
          where={report}
          signedIn={Boolean(user)}
          onSignIn={() => {
            setReport(null);
            if (canLeaveScripts()) setPage("account");
          }}
          onClose={() => setReport(null)}
        />
      )}
      {reauth && user && (
        <AccountDialog
          label="管理员重新验证"
          onClose={() => finishReauth(false)}
        >
          <ReauthPanel
            api={session.api}
            mfaEnabled={user.mfaEnabled}
            onCancel={() => finishReauth(false)}
            onDone={() =>
              void session.revalidate().then(() => finishReauth(true))
            }
          />
        </AccountDialog>
      )}
      {logoutAll !== null && user && (
        <AccountDialog
          label="退出前保护学习记录"
          onClose={() => setLogoutAll(null)}
        >
          <div className="account-card">
            <h2>还有未同步的学习记录</h2>
            <p>
              退出后不再显示此账号的内容。请先导出，或确认保留本机草稿并在下次登录同一账号后同步。
            </p>
            <Feedback {...action} />
            <button
              onClick={() =>
                void action.run(async () => {
                  await downloadAccountDraft(user.id);
                })
              }
            >
              导出未同步记录
            </button>
            <label className="account-check">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(e) => setAcknowledged(e.target.checked)}
              />
              我已导出，或确认保留本机草稿并退出
            </label>
            <button
              disabled={!acknowledged || action.busy}
              onClick={() => void action.run(() => finishLogout(logoutAll))}
            >
              确认退出
            </button>
            <button
              className="account-secondary"
              onClick={() => setLogoutAll(null)}
            >
              继续同步
            </button>
          </div>
        </AccountDialog>
      )}
    </>
  );
  // An API from before 0.24 sends no list; fall back to the role it does send.
  const permissions =
    session.session.permissions ??
    (user && user.role !== "user" ? ["admin.access"] : []);
  const staff = permissions.includes("admin.access");
  if (user && page === "admin" && staff)
    return (
      <>
        <AdminConsole
          api={session.api}
          user={user}
          permissions={permissions}
          onBack={back}
          onReauthenticate={requestReauth}
        />
        {overlay}
      </>
    );
  if (page === "account" || (!user && page === "admin"))
    return (
      <main className="account-page">
        <header className="account-topbar">
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              back();
            }}
          >
            LingoQuest
          </a>
          <button
            className="account-secondary"
            onClick={back}
            disabled={codePending}
            title={
              codePending
                ? "先保存找回码，勾选“我已保存”后再进入学习"
                : undefined
            }
          >
            返回学习
          </button>
        </header>
        <Feedback error={session.error || action.error} />
        {codeReminder && (
          <p className="account-error" role="alert">
            找回码只显示这一次。请先复制或下载保存，勾选“我已保存”后再进入学习。
          </p>
        )}
        {session.loading ? (
          <p role="status">正在验证账号服务…</p>
        ) : !user ? (
          <AuthPanel
            api={session.api}
            config={session.config}
            activationToken={activationToken}
            onAuthenticated={authenticated}
            onCodePending={(pending) => {
              setCodePending(pending);
              if (!pending) setCodeReminder(false);
            }}
          />
        ) : (
          <>
            <div className="account-profile">
              <div className="account-avatar" aria-hidden="true">
                {user.name.slice(0, 1)}
              </div>
              <div>
                <h1>{user.name}</h1>
                <p>
                  账号：{accountLabel(user)}
                  {session.session.membership &&
                    ` · ${session.session.membership.planName}`}
                </p>
              </div>
            </div>
            <div className="account-tabs" role="tablist" aria-label="我的账号">
              <button
                role="tab"
                aria-selected={tab === "security"}
                onClick={() => setTab("security")}
              >
                账号与安全
              </button>
              <button
                role="tab"
                aria-selected={tab === "membership"}
                onClick={() => setTab("membership")}
              >
                会员与订单
              </button>
              <button
                role="tab"
                aria-selected={tab === "feedback"}
                onClick={() => setTab("feedback")}
              >
                问题和建议{replies > 0 && " · 有新回复"}
              </button>
              {staff && (
                <button
                  onClick={() => {
                    if (canLeaveScripts()) setPage("admin");
                  }}
                >
                  管理后台
                </button>
              )}
              <button
                disabled={action.busy}
                onClick={() => requestLogout(false)}
              >
                退出登录
              </button>
            </div>
            {tab === "security" ? (
              <SecurityPanel
                api={session.api}
                user={user}
                config={session.config}
                onRefresh={() => void session.revalidate()}
                onLogoutAll={() => requestLogout(true)}
              />
            ) : tab === "feedback" ? (
              <FeedbackPanel api={session.api} onSeen={() => setReplies(0)} />
            ) : (
              <MembershipPanel
                api={session.api}
                membership={session.session.membership}
                onRefresh={() => void session.revalidate()}
              />
            )}
          </>
        )}
        {overlay}
      </main>
    );
  // Sites in mainland China show their ICP filing number with a link to the registry.
  const icp = (
    <footer className="account-icp">
      <button type="button" onClick={openFeedback}>
        问题和建议{replies > 0 && "（有新回复）"}
      </button>
      {" · "}
      <a href="/legal/terms.html">用户协议</a>
      {" · "}
      <a href="/legal/privacy.html">隐私政策</a>
      {session.config.icp && (
        <>
          {" · "}
          <a href="https://beian.miit.gov.cn/" target="_blank" rel="noreferrer">
            {session.config.icp}
          </a>
        </>
      )}
    </footer>
  );
  if (user)
    return (
      <>
        <CloudLearning
          key={user.id}
          user={user}
          api={session.api}
          onOpenAccount={() => {
            if (canLeaveScripts()) setPage("account");
          }}
        />
        {overlay}
        {icp}
      </>
    );
  const openSignIn = () => {
    if (canLeaveScripts()) setPage("account");
  };
  return (
    <>
      <section className="account-guest-banner" aria-label="游客账号入口">
        <p>
          本机游客模式<span>登录后同步学习进度</span>
        </p>
        <button
          className="account-guest-entry"
          onClick={openSignIn}
          aria-label="登录 / 注册"
        >
          登录 / 注册
        </button>
      </section>
      <GuestSignInContext.Provider value={openSignIn}>
        {children}
      </GuestSignInContext.Provider>
      {overlay}
      {icp}
    </>
  );
}
