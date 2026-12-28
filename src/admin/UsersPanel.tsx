import { useEffect, useRef, useState } from "react";
import type { AdminApi, AdminUser, Can, OpenAction, Page, Plan } from "./types";
import { accountLabel } from "../account/types";
import {
  dateText,
  downloadJson,
  roleNames,
  roleNotes,
  statusNames,
  learningText,
  summarizeProgress,
} from "./helpers";
import { LoadingError, Pagination, useAdminData } from "./shared";

const roleOptions = Object.entries(roleNames).map(([value, label]) => ({
  value,
  label: `${label} · ${roleNotes[value]}`,
}));
const USERNAME = /^[A-Za-z][A-Za-z0-9_]{2,19}$/;
/** How this person can sign in: password, WeChat, or (for an unclaimed invitation) neither yet. */
export function loginMethods(person: AdminUser): string {
  const methods = [
    ...(person.passwordSet !== false && person.status !== "pending"
      ? ["账号密码"]
      : []),
    ...(person.wechatBound ? ["微信"] : []),
  ];
  return methods.length ? methods.join(" + ") : "待激活";
}
export default function UsersPanel({
  api,
  revision,
  can,
  currentUserId,
  open,
}: {
  api: AdminApi;
  revision: number;
  /** Asks the role table; the server enforces the same answers. */
  can: Can;
  currentUserId: string;
  open: OpenAction;
}) {
  const manage = can("users.manage");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [progressUser, setProgressUser] = useState<AdminUser | null>(null);
  const result = useAdminData<Page<AdminUser>>(
    api,
    `/api/admin/users?q=${encodeURIComponent(query)}&page=${page}&limit=20`,
    revision,
  );
  const plans = useAdminData<{ items: Plan[] }>(
    api,
    "/api/plans?includeInactive=true",
    revision,
  );
  function invite() {
    open({
      title: "创建邀请",
      description:
        "创建待激活账号，由本人使用一次性令牌设置密码。管理员不会获得用户密码。账号名为 3–20 位字母、数字或下划线，以字母开头。",
      path: "/api/admin/users",
      method: "POST",
      reason: false,
      activation: true,
      fields: [
        { key: "username", label: "账号名" },
        { key: "name", label: "昵称" },
        ...(can("roles.assign")
          ? [
              {
                key: "role",
                label: "角色",
                type: "select" as const,
                value: "user",
                options: roleOptions,
              },
            ]
          : []),
      ],
      transform: (values) => {
        const username = String(values.username ?? "").trim();
        if (!USERNAME.test(username))
          throw new Error(
            "账号名需为 3–20 位字母、数字或下划线，并以字母开头。",
          );
        return { ...values, username, role: values.role ?? "user" };
      },
    });
  }
  function membership(person: AdminUser) {
    open({
      title: "管理会员",
      description: `为 ${accountLabel(person)} 赠送或撤销会员。同档赠送会续期；跨档调整请先撤销现有会员。选择免费将移除剩余权益。赠送不会计入收款收入。`,
      path: `/api/admin/users/${person.id}/membership`,
      method: "POST",
      fields: [
        {
          key: "planId",
          label: "会员方案",
          type: "select",
          value: "free",
          options: [
            { value: "free", label: "免费 · 撤销会员" },
            ...(plans.data?.items
              .filter((plan) => plan.id !== "free")
              .map((plan) => ({ value: plan.id, label: plan.name })) ?? []),
          ],
        },
        {
          key: "days",
          label: "赠送天数",
          type: "number",
          value: "30",
          min: 1,
          max: 3650,
        },
      ],
      transform: (values) => {
        const days = Number(values.days);
        if (!Number.isInteger(days) || days < 1 || days > 3650)
          throw new Error("赠送天数须为 1 至 3650 的整数。");
        return { ...values, days };
      },
    });
  }
  function simple(
    person: AdminUser,
    title: string,
    description: string,
    method: string,
    suffix = "",
    body?: Record<string, unknown>,
    danger = false,
    activation = false,
  ) {
    open({
      title,
      description: `${accountLabel(person)}：${description}`,
      path: `/api/admin/users/${person.id}${suffix}`,
      method,
      body,
      danger,
      activation,
    });
  }
  return (
    <section>
      <div className="admin-section-heading">
        <div>
          <h2>用户管理</h2>
          <p>
            {manage
              ? "管理账号、会员以及用户已经上传的学习记录。"
              : "你可以查看用户资料和学习记录，并在确认本人身份后协助重置登录。"}
          </p>
        </div>
        {manage && (
          <button className="admin-primary" onClick={invite}>
            创建邀请
          </button>
        )}
      </div>
      <form
        className="admin-search"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setQuery(search.trim());
        }}
      >
        <label>
          搜索账号名、昵称或邮箱
          <input
            value={search}
            maxLength={200}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <button type="submit">搜索</button>
      </form>
      {!result.data ? (
        <LoadingError error={result.error} retry={result.reload} />
      ) : (
        <>
          <div className="admin-card-grid">
            {result.data.items.map((person) => (
              <article className="admin-card" key={person.id}>
                <div className="admin-card-heading">
                  <h3>{person.name || "未填写姓名"}</h3>
                  <span className="admin-badge">
                    {person.status === "pending"
                      ? "待激活"
                      : (statusNames[person.status] ?? person.status)}
                  </span>
                </div>
                <p className="admin-email">{accountLabel(person)}</p>
                <dl>
                  <div>
                    <dt>角色</dt>
                    <dd>{roleNames[person.role]}</dd>
                  </div>
                  <div>
                    <dt>会员</dt>
                    <dd>{person.membership?.planName ?? "免费"}</dd>
                  </div>
                  {person.username && person.email && (
                    <div>
                      <dt>邮箱</dt>
                      <dd>{person.email}</dd>
                    </div>
                  )}
                  <div>
                    <dt>登录方式</dt>
                    <dd>{loginMethods(person)}</dd>
                  </div>
                  <div>
                    <dt>找回码</dt>
                    <dd>{person.resetCodeSet ? "已设置" : "未设置"}</dd>
                  </div>
                  <div>
                    <dt>双重验证</dt>
                    <dd>{person.mfaEnabled ? "已启用" : "未启用"}</dd>
                  </div>
                  <div>
                    <dt>最近练习</dt>
                    <dd>
                      {person.learning?.last
                        ? `${person.learning.last}（近 7 天练了 ${person.learning.week} 天）`
                        : "还没有"}
                    </dd>
                  </div>
                  {person.learning?.last && (
                    <div>
                      <dt>累计</dt>
                      <dd>{learningText(person.learning)}</dd>
                    </div>
                  )}
                  <div>
                    <dt>注册时间</dt>
                    <dd>{dateText(person.createdAt)}</dd>
                  </div>
                </dl>
                {person.status !== "deleted" && (
                  <div className="admin-actions">
                    <button onClick={() => setProgressUser(person)}>
                      学习记录
                    </button>
                    <button
                      hidden={!manage}
                      disabled={!plans.data}
                      onClick={() => membership(person)}
                    >
                      管理会员
                    </button>
                    <button
                      hidden={!manage}
                      onClick={() =>
                        open({
                          title: "修改姓名",
                          description: `修改 ${accountLabel(person)} 的显示姓名。`,
                          path: `/api/admin/users/${person.id}`,
                          method: "PATCH",
                          fields: [
                            { key: "name", label: "姓名", value: person.name },
                          ],
                        })
                      }
                    >
                      修改姓名
                    </button>
                    {!manage ? null : person.status === "disabled" ? (
                      <button
                        onClick={() =>
                          simple(
                            person,
                            "恢复账号",
                            "恢复后可重新登录。",
                            "PATCH",
                            "",
                            { status: "active" },
                          )
                        }
                      >
                        恢复账号
                      </button>
                    ) : (
                      <button
                        onClick={() =>
                          simple(
                            person,
                            "禁用账号",
                            "将立即终止所有登录会话，用户暂时无法登录。",
                            "PATCH",
                            "",
                            { status: "disabled" },
                            true,
                          )
                        }
                      >
                        禁用账号
                      </button>
                    )}
                    <button
                      onClick={() =>
                        simple(
                          person,
                          "撤销登录会话",
                          "会退出所有设备，用户需重新登录。",
                          "POST",
                          "/revoke-sessions",
                        )
                      }
                    >
                      撤销登录会话
                    </button>
                    {(person.status === "pending" ||
                      person.status === "pending_activation" ||
                      person.status === "invited") && (
                      <button
                        onClick={() =>
                          simple(
                            person,
                            "重新生成邀请",
                            "原激活令牌将失效，请交付新的令牌。",
                            "POST",
                            "/activation",
                            undefined,
                            false,
                            true,
                          )
                        }
                      >
                        重新生成邀请
                      </button>
                    )}
                    {person.id !== currentUserId &&
                      person.status !== "pending" &&
                      person.status !== "pending_activation" &&
                      person.status !== "invited" && (
                        <button
                          onClick={() =>
                            simple(
                              person,
                              "重置登录邀请",
                              "仅在确认本人身份后协助找回账号。原密码、双重验证和登录会话将失效；本人需通过新的激活令牌重新设置。",
                              "POST",
                              "/activation",
                              undefined,
                              true,
                              true,
                            )
                          }
                        >
                          重置登录邀请
                        </button>
                      )}
                    {can("roles.assign") && (
                      <button
                        onClick={() =>
                          open({
                            title: "更改角色",
                            description: `${accountLabel(person)}：角色变更会终止已有登录会话，敏感管理操作需要重新验证账号密码。`,
                            path: `/api/admin/users/${person.id}`,
                            method: "PATCH",
                            fields: [
                              {
                                key: "role",
                                label: "角色",
                                type: "select",
                                value: person.role,
                                options: roleOptions,
                              },
                            ],
                          })
                        }
                      >
                        更改角色
                      </button>
                    )}
                    <button
                      className="admin-danger"
                      hidden={!can("users.delete")}
                      onClick={() =>
                        simple(
                          person,
                          "删除账号",
                          "账号身份将被删除，服务器学习记录将清除，此操作无法撤销。请确认目标账号。",
                          "DELETE",
                          "",
                          undefined,
                          true,
                        )
                      }
                    >
                      删除账号
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
          {!result.data.items.length && <p>没有找到匹配的用户。</p>}
          <Pagination page={page} total={result.data.total} onPage={setPage} />
        </>
      )}
      {plans.error && (
        <p role="alert">
          会员方案读取失败。<button onClick={plans.reload}>重试方案</button>
        </p>
      )}
      {progressUser && (
        <ProgressDialog
          api={api}
          person={progressUser}
          onClose={() => setProgressUser(null)}
        />
      )}
    </section>
  );
}
function ProgressDialog({
  api,
  person,
  onClose,
}: {
  api: AdminApi;
  person: AdminUser;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    return () => previous?.focus();
  }, []);
  const result = useAdminData<{
    revision: number;
    progress: Record<string, unknown> | null;
    updatedAt?: string;
  }>(api, `/api/admin/users/${person.id}/progress`);
  return (
    <div
      className="admin-overlay"
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
        if (event.key !== "Tab") return;
        const controls = Array.from(
          dialogRef.current?.querySelectorAll<HTMLButtonElement>(
            "button:not(:disabled)",
          ) ?? [],
        );
        const first = controls[0],
          last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        }
        if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="admin-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="用户学习记录"
      >
        <h2>{person.name}的学习记录</h2>
        <p>仅显示已上传服务器的记录，不包含未上传的本机录音。</p>
        {!result.data ? (
          <LoadingError error={result.error} retry={result.reload} />
        ) : (
          <>
            <ul>
              {[
                ...(person.learning?.last
                  ? [learningText(person.learning)]
                  : []),
                ...summarizeProgress(result.data),
              ].map((line, index) => (
                <li key={`${line}-${index}`}>{line}</li>
              ))}
            </ul>
            <p>最近同步：{dateText(result.data.updatedAt)}</p>
            {result.data.progress && (
              <button
                onClick={() =>
                  downloadJson(result.data, `learning-${person.id}.json`)
                }
              >
                下载学习记录 JSON
              </button>
            )}
          </>
        )}
        <button onClick={onClose}>关闭</button>
      </div>
    </div>
  );
}
