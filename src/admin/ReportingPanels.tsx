import { useState } from "react";
import type { AdminApi, Page } from "./types";
import { dateText, money, safeDetails } from "./helpers";
import { LoadingError, Pagination, useAdminData } from "./shared";

type Overview = {
  users: Record<string, number>;
  orders: Record<string, number>;
  revenueCents: number;
  activeMemberships: number;
  activity?: {
    learners: number;
    today: number;
    week: number;
    month: number;
    days: { day: string; count: number }[];
  };
  aiTokensThisMonth?: number;
  systemHealth?: { checkedAt: string; ok: boolean; problems: string } | null;
};
/** People, not visits: whoever only opened the app has practised nothing. */
function Activity({
  activity: { today, week, month, learners, days },
}: {
  activity: NonNullable<Overview["activity"]>;
}) {
  const most = Math.max(1, ...days.map(({ count }) => count));
  return (
    <section aria-label="使用情况">
      <h3>使用情况</h3>
      <div className="admin-stats">
        {[
          ["今天练过", today],
          ["近 7 天练过", week],
          ["近 30 天练过", month],
          ["有过学习记录", learners],
        ].map(([label, value]) => (
          <article className="admin-stat" key={label}>
            <p>{label}</p>
            <strong>{value} 人</strong>
          </article>
        ))}
      </div>
      <ol className="admin-days" aria-label="近 14 天每天练习的人数">
        {days.map(({ day, count }) => (
          <li key={day}>
            <b>{count}</b>
            <i
              style={{ height: `${4 + (56 * count) / most}px` }}
              aria-hidden="true"
            />
            <small>{Number(day.slice(8))} 日</small>
          </li>
        ))}
      </ol>
      <p>
        按登录用户已同步的练习统计，只打开没有练习的不算。没登录的访客记录只在各自手机里，这里看不到。
      </p>
    </section>
  );
}
export function OverviewPanel({
  api,
  revision,
}: {
  api: AdminApi;
  revision: number;
}) {
  const result = useAdminData<Overview>(api, "/api/admin/overview", revision);
  return (
    <section>
      <h2>运营概览</h2>
      <p>以下统计来自服务器记录，赠送会员不计入收款收入。</p>
      {!result.data ? (
        <LoadingError error={result.error} retry={result.reload} />
      ) : (
        <>
          {result.data.systemHealth && !result.data.systemHealth.ok && (
            <p className="admin-message" role="alert">
              系统自检发现：{result.data.systemHealth.problems}
            </p>
          )}
          {result.data.activity && <Activity activity={result.data.activity} />}
          <div className="admin-stats">
            {[
              ["用户总数", result.data.users.total],
              ["正常账号", result.data.users.active],
              ["有效会员", result.data.activeMemberships],
              ["待核款订单", result.data.orders.submitted],
              ["已确认收款", money(result.data.revenueCents)],
              [
                "系统自检",
                !result.data.systemHealth
                  ? "未运行"
                  : result.data.systemHealth.ok
                    ? "正常"
                    : "有问题",
              ],
              [
                "本月 AI 用量（tokens）",
                (result.data.aiTokensThisMonth ?? 0).toLocaleString("zh-CN"),
              ],
            ].map(([label, value]) => (
              <article className="admin-stat" key={label}>
                <p>{label}</p>
                <strong>{value ?? 0}</strong>
              </article>
            ))}
          </div>
          <div className="admin-note">
            <h3>管理范围</h3>
            <p>
              你可以管理账号、会员、人工核款和已上传的学习记录。密码、验证码及未上传的本机录音不会显示在后台。
            </p>
          </div>
        </>
      )}
    </section>
  );
}
type Audit = {
  id: string;
  actorId: string | null;
  action: string;
  targetId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
};
const actionNames: Record<string, string> = {
  "progress.read": "查看已上传学习记录",
  "progress.restore": "恢复历史学习备份",
  "feedback.update": "处理用户反馈",
  "auth.register": "注册账号",
  "auth.logout_all": "退出所有设备",
  "auth.password_changed": "修改密码",
  "auth.activated": "激活账号",
  "auth.mfa_enabled": "启用双重验证",
  "auth.password_reset": "重置密码",
  "auth.owner_reserved": "预留站点所有者",
  "auth.mail_delivery_failed": "验证码邮件投递失败",
  "auth.mail_worker_failed": "邮件投递任务异常",
  "user.invite": "创建用户邀请",
  "user.sessions_revoke": "撤销登录会话",
  "user.activation_reset": "重置登录邀请",
  "membership.gift": "赠送会员",
  "order.refund_recorded": "记录线下退款",
  "payment.settings": "修改收款设置",
  "user.create": "创建用户邀请",
  "user.update": "修改用户",
  "user.delete": "删除用户",
  "user.revoke_sessions": "撤销登录会话",
  "user.activation": "重新生成邀请",
  "membership.grant": "赠送会员",
  "membership.revoke": "撤销会员",
  "order.approve": "确认到账",
  "order.reject": "拒绝核款",
  "order.refund": "记录线下退款",
  "plan.update": "修改套餐",
  "payments.update": "修改收款设置",
};
const detailNames: Record<string, string> = {
  reason: "操作原因",
  name: "姓名",
  status: "状态",
  role: "角色",
  amountCents: "金额（分）",
  receiptReference: "收款流水号",
  refundReference: "退款流水号",
  planId: "会员方案",
  days: "天数",
  enabled: "启用状态",
  active: "上架状态",
  monthlyPriceCents: "月费（分）",
  yearlyPriceCents: "年费（分）",
  email: "邮箱",
  purpose: "用途",
  attempt: "尝试次数",
  willRetry: "是否重试",
};
export function AuditPanel({
  api,
  revision,
}: {
  api: AdminApi;
  revision: number;
}) {
  const [page, setPage] = useState(1);
  const result = useAdminData<Page<Audit>>(
    api,
    `/api/admin/audit?page=${page}&limit=20`,
    revision,
  );
  return (
    <section>
      <h2>操作审计</h2>
      <p>记录管理员操作及其原因，便于核对和追踪。</p>
      {!result.data ? (
        <LoadingError error={result.error} retry={result.reload} />
      ) : (
        <>
          <div className="admin-card-grid">
            {result.data.items.map((item) => (
              <article className="admin-card" key={item.id}>
                <div className="admin-card-heading">
                  <h3>{actionNames[item.action] ?? item.action}</h3>
                  <time>{dateText(item.createdAt)}</time>
                </div>
                <dl>
                  <div>
                    <dt>操作人</dt>
                    <dd>{item.actorId ?? "系统"}</dd>
                  </div>
                  <div>
                    <dt>操作对象</dt>
                    <dd>{item.targetId ?? "全局设置"}</dd>
                  </div>
                  {Object.entries(
                    safeDetails(item.details) as Record<string, unknown>,
                  ).map(([key, value]) => (
                    <div key={key}>
                      <dt>{detailNames[key] ?? key}</dt>
                      <dd>
                        {typeof value === "object"
                          ? JSON.stringify(value)
                          : typeof value === "boolean"
                            ? value
                              ? "是"
                              : "否"
                            : String(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </div>
          {!result.data.items.length && <p>暂无操作记录。</p>}
          <Pagination page={page} total={result.data.total} onPage={setPage} />
        </>
      )}
    </section>
  );
}
