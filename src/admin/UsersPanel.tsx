import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AdminApi, AdminUser, Can, OpenAction, Page, Plan } from "./types";
import { accountLabel } from "../account/types";
import {
  agoText,
  dateText,
  downloadJson,
  learningText,
  roleNames,
  statusNames,
  summarizeProgress,
} from "./helpers";
import { LoadingError, Pagination, useAdminData } from "./shared";

const shown = [
  ["all", "全部用户"],
  ["people", "不含微信审核账号"],
  ["week", "近 7 天练过"],
  ["away", "练过，近 7 天没来"],
  ["never", "还没练过"],
  ["pending", "待激活"],
  ["disabled", "已禁用"],
  ["deleted", "已删除"],
] as const;
const PENDING = ["pending", "pending_activation", "invited"];
const USERNAME = /^[A-Za-z][A-Za-z0-9_]{2,19}$/;
const nameOf = (person: AdminUser) =>
  `${person.name || "未填写昵称"}（${accountLabel(person)}）`;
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
  find = "",
}: {
  api: AdminApi;
  revision: number;
  /** Asks the role table; the server enforces the same answers. */
  can: Can;
  currentUserId: string;
  open: OpenAction;
  /** An account name to start from. */
  find?: string;
}) {
  const manage = can("users.manage");
  const [search, setSearch] = useState(find);
  const [query, setQuery] = useState(find);
  const [show, setShow] = useState("all");
  const [sort, setSort] = useState("practised");
  const [selected, setSelected] = useState<AdminUser | null>(null);
  const [page, setPage] = useState(1);
  const [progressUser, setProgressUser] = useState<AdminUser | null>(null);
  const result = useAdminData<Page<AdminUser>>(
    api,
    `/api/admin/users?q=${encodeURIComponent(query)}&show=${show}&sort=${sort}&page=${page}&limit=20`,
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
      ],
      transform: (values) => {
        const username = String(values.username ?? "").trim();
        if (!USERNAME.test(username))
          throw new Error(
            "账号名需为 3–20 位字母、数字或下划线，并以字母开头。",
          );
        return { ...values, username, role: "user" };
      },
    });
  }
  function membership(person: AdminUser) {
    open({
      title: "管理会员",
      description: `为 ${nameOf(person)} 赠送或撤销会员。同档赠送会续期；跨档调整请先撤销现有会员。选择免费将移除剩余权益。赠送不会计入收款收入。`,
      reasonValue: "调整会员",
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
      description: `${nameOf(person)}：${description}`,
      reasonValue: danger ? undefined : title,
      path: `/api/admin/users/${person.id}${suffix}`,
      method,
      body,
      danger,
      activation,
    });
  }
  // One dialog at a time: the details make room for the action that was chosen in them.
  const choose = (run: () => void) => () => {
    setSelected(null);
    run();
  };
  return (
    <section>
      <div className="admin-section-heading">
        <div>
          <h2>用户</h2>
          <p>
            同一个微信每次登录都是同一个账号，请按账号名区分。标着「微信审核」的，是提审后微信自动登录检查的账号。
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
      <div className="admin-filters">
        <label>
          显示
          <select
            value={show}
            onChange={(event) => {
              setShow(event.target.value);
              setPage(1);
            }}
          >
            {shown.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          排序
          <select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value);
              setPage(1);
            }}
          >
            <option value="practised">最近练习的在前</option>
            <option value="joined">最近注册的在前</option>
          </select>
        </label>
      </div>
      {!result.data ? (
        <LoadingError error={result.error} retry={result.reload} />
      ) : (
        <>
          <ul className="admin-users">
            {result.data.items.map((person) => (
              <li key={person.id}>
                <button
                  className="admin-user"
                  aria-label={`查看 ${nameOf(person)}`}
                  onClick={() => setSelected(person)}
                >
                  <span className="admin-user-name">
                    <strong>{person.name || "未填写昵称"}</strong>
                    <small>{accountLabel(person)}</small>
                  </span>
                  <span>
                    {person.learning?.last
                      ? `${person.learning.last} 练过，共 ${person.learning.days} 天`
                      : "还没练过"}
                    <small>
                      {new Date(person.createdAt).toLocaleDateString("zh-CN")}{" "}
                      注册
                      {person.device && `，${agoText(person.device.at)}用过`}
                    </small>
                  </span>
                  <span className="admin-user-badges">
                    {person.id === currentUserId ? (
                      <b className="admin-badge">你自己</b>
                    ) : (
                      person.role !== "user" && (
                        <b className="admin-badge">{roleNames[person.role]}</b>
                      )
                    )}
                    {person.reviewer && <b className="admin-badge">微信审核</b>}
                    {person.status !== "active" && (
                      <b className="admin-badge">{statusText(person)}</b>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {!result.data.items.length && <p>没有找到匹配的用户。</p>}
          <Pagination page={page} total={result.data.total} onPage={setPage} />
        </>
      )}
      {plans.error && (
        <p role="alert">
          会员方案读取失败。<button onClick={plans.reload}>重试方案</button>
        </p>
      )}
      {selected && (
        <Dialog label="用户详情" onClose={() => setSelected(null)}>
          <Details person={selected} />
          {selected.status !== "deleted" && (
            <>
              <div className="admin-actions">
                <button onClick={choose(() => setProgressUser(selected))}>
                  学习记录
                </button>
                {manage && (
                  <>
                    <button
                      disabled={!plans.data}
                      onClick={choose(() => membership(selected))}
                    >
                      管理会员
                    </button>
                    <button
                      onClick={choose(() =>
                        open({
                          title: "修改昵称",
                          description: `修改 ${nameOf(selected)} 的昵称，本人也会看到新的昵称。`,
                          reasonValue: "修改昵称",
                          path: `/api/admin/users/${selected.id}`,
                          method: "PATCH",
                          fields: [
                            {
                              key: "name",
                              label: "昵称",
                              value: selected.name,
                            },
                          ],
                        }),
                      )}
                    >
                      修改昵称
                    </button>
                  </>
                )}
              </div>
              {selected.id === currentUserId ? (
                <p className="admin-fine">
                  这是你自己的管理账号。密码、找回码和登录设备请在「账号与安全」里管理。
                </p>
              ) : (
                <>
                  <h3>登录帮助</h3>
                  <div className="admin-actions">
                    <button
                      onClick={choose(() =>
                        simple(
                          selected,
                          "退出所有设备",
                          "会退出所有设备，本人需要重新登录。学习记录不受影响。",
                          "POST",
                          "/revoke-sessions",
                        ),
                      )}
                    >
                      退出所有设备
                    </button>
                    {PENDING.includes(selected.status) ? (
                      <button
                        onClick={choose(() =>
                          simple(
                            selected,
                            "重新生成邀请",
                            "原激活令牌将失效，请交付新的令牌。",
                            "POST",
                            "/activation",
                            undefined,
                            false,
                            true,
                          ),
                        )}
                      >
                        重新生成邀请
                      </button>
                    ) : (
                      selected.status !== "disabled" &&
                      // Someone who only uses WeChat has nothing to reset and would be locked out.
                      !(
                        selected.wechatBound && selected.passwordSet === false
                      ) && (
                        <button
                          onClick={choose(() =>
                            simple(
                              selected,
                              "重置登录",
                              "仅在确认本人身份后协助找回账号。原密码、双重验证和登录会话将失效；本人需通过新的激活令牌重新设置。",
                              "POST",
                              "/activation",
                              undefined,
                              true,
                              true,
                            ),
                          )}
                        >
                          重置登录
                        </button>
                      )
                    )}
                  </div>
                  {manage && (
                    <>
                      <h3>停用和删除</h3>
                      <div className="admin-actions">
                        {selected.status === "disabled" ? (
                          <button
                            onClick={choose(() =>
                              simple(
                                selected,
                                "恢复账号",
                                "恢复后可重新登录。",
                                "PATCH",
                                "",
                                { status: "active" },
                              ),
                            )}
                          >
                            恢复账号
                          </button>
                        ) : (
                          <button
                            onClick={choose(() =>
                              simple(
                                selected,
                                "禁用账号",
                                "将立即终止所有登录会话，用户暂时无法登录。学习记录会保留。",
                                "PATCH",
                                "",
                                { status: "disabled" },
                                true,
                              ),
                            )}
                          >
                            禁用账号
                          </button>
                        )}
                        {can("users.delete") && (
                          <button
                            className="admin-danger"
                            onClick={choose(() =>
                              simple(
                                selected,
                                "删除账号",
                                "账号身份将被删除，服务器学习记录将清除，此操作无法撤销。请确认目标账号。",
                                "DELETE",
                                "",
                                undefined,
                                true,
                              ),
                            )}
                          >
                            删除账号
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </>
              )}
            </>
          )}
          <button onClick={() => setSelected(null)}>关闭</button>
        </Dialog>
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
const statusText = ({ status }: AdminUser) =>
  status === "pending" ? "待激活" : (statusNames[status] ?? status);

function Details({ person }: { person: AdminUser }) {
  const { learning } = person;
  const rows: [string, string | null | undefined | false][] = [
    ["账号名", person.username],
    ["邮箱", person.email],
    ["状态", statusText(person)],
    ["角色", person.role !== "user" && roleNames[person.role]],
    [
      "会员",
      `${person.membership?.planName ?? "免费"}${
        person.membership?.expiresAt
          ? `，到 ${new Date(person.membership.expiresAt).toLocaleDateString("zh-CN")}`
          : ""
      }`,
    ],
    ["注册时间", dateText(person.createdAt)],
    ["登录方式", loginMethods(person)],
    ["来源", person.reviewer && "微信提审后自动登录检查的账号，不是真实用户"],
    [
      "登录设备",
      person.device
        ? `${person.device.device ?? "未知设备"}，${agoText(person.device.at)}用过`
        : "现在没有登录的设备",
    ],
    [
      "找回登录",
      person.resetCodeSet
        ? "已设置找回码，可以自己重设密码"
        : person.wechatBound
          ? "用微信登录，不需要密码"
          : "没有找回码，忘记密码时需要你帮忙",
    ],
    ["双重验证", person.mfaEnabled && "已启用"],
    [
      "最近练习",
      learning?.last
        ? `${learning.last}（近 7 天练了 ${learning.week} 天）`
        : "还没有",
    ],
    ["累计", learning?.last && learningText(learning)],
    ["近 14 天", learning?.recent?.map((day) => day.slice(5)).join("、")],
    ["最近同步", learning && dateText(learning.syncedAt)],
  ];
  return (
    <>
      <h2>{person.name || "未填写昵称"}</h2>
      <dl>
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
    </>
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
  const result = useAdminData<{
    revision: number;
    progress: Record<string, unknown> | null;
    updatedAt?: string;
  }>(api, `/api/admin/users/${person.id}/progress`);
  return (
    <Dialog label="用户学习记录" onClose={onClose}>
      <h2>{nameOf(person)} 的学习记录</h2>
      <p>仅显示已上传服务器的记录，不包含未上传的本机录音。</p>
      {!result.data ? (
        <LoadingError error={result.error} retry={result.reload} />
      ) : (
        <>
          <ul>
            {[
              ...(person.learning?.last ? [learningText(person.learning)] : []),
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
    </Dialog>
  );
}
/** Keeps the keyboard inside while open, and gives the focus back afterwards. */
function Dialog({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    return () => previous?.focus();
  }, []);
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
        aria-label={label}
      >
        {children}
      </div>
    </div>
  );
}
