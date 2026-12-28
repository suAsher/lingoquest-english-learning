import { useState } from "react";
import { accountLabel } from "../account/types";
import type { AdminApi, Page } from "./types";
import { dateText, roleNames, safeDetails, statusNames } from "./helpers";
import { LoadingError, Pagination, useAdminData } from "./shared";

type Person = {
  id: string;
  name: string;
  username: string | null;
  email: string | null;
};
type Audit = {
  id: string;
  actorId: string | null;
  action: string;
  targetId: string | null;
  actor?: Person | null;
  target?: Person | null;
  details: Record<string, unknown>;
  createdAt: string;
};
const groups = [
  ["manage", "管理操作"],
  ["account", "登录和账号"],
  ["", "全部"],
] as const;
const actionNames: Record<string, string> = {
  "auth.wechat_login": "微信登录",
  "auth.register_wechat": "用微信注册",
  "auth.wechat_bound": "绑定微信",
  "auth.wechat_unbound": "解绑微信",
  "auth.password_set": "设置密码",
  "auth.recovered": "用找回码重设密码",
  "auth.reset_code_rotated": "更换找回码",
  "auth.username_changed": "修改账号名",
  "auth.session_revoked": "退出一台设备",
  "script.create": "新建个人讲稿",
  "script.update": "修改个人讲稿",
  "script.delete": "删除个人讲稿",
  "roleplay.create": "开始 AI 对话",
  "roleplay.turn": "AI 对话回复",
  "roleplay.finish": "结束 AI 对话",
  "roleplay.delete": "删除 AI 对话",
  "roleplay.unreadable": "AI 对话无法读取",
  "progress.read": "查看用户的学习记录",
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
  name: "昵称",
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
/** Who it was. A deleted account has no name left. */
const personText = (person: Person | null | undefined) =>
  !person
    ? "已不存在的账号"
    : person.username || person.email
      ? `${person.name}（${accountLabel(person)}）`
      : person.name;
function valueText(key: string, value: unknown) {
  if (typeof value === "boolean") return value ? "是" : "否";
  if (value && typeof value === "object") return JSON.stringify(value);
  if (key === "role") return roleNames[String(value)] ?? String(value);
  if (key === "status") return statusNames[String(value)] ?? String(value);
  return String(value);
}
export default function AuditPanel({
  api,
  revision,
}: {
  api: AdminApi;
  revision: number;
}) {
  const [group, setGroup] = useState<string>("manage");
  const [page, setPage] = useState(1);
  const result = useAdminData<Page<Audit>>(
    api,
    `/api/admin/audit?group=${group}&page=${page}&limit=20`,
    revision,
  );
  return (
    <section>
      <h2>操作记录</h2>
      <p>你在后台做过的事和用户的登录情况，都会自动记在这里，不能修改。</p>
      <div className="admin-segments" role="group" aria-label="记录类型">
        {groups.map(([id, label]) => (
          <button
            key={label}
            aria-pressed={group === id}
            onClick={() => {
              setGroup(id);
              setPage(1);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {!result.data ? (
        <LoadingError error={result.error} retry={result.reload} />
      ) : (
        <>
          <ol className="admin-log">
            {result.data.items.map((item) => {
              const details = Object.entries(
                safeDetails(item.details) as Record<string, unknown>,
              );
              return (
                <li key={item.id}>
                  <time>{dateText(item.createdAt)}</time>
                  <div>
                    <strong>{actionNames[item.action] ?? item.action}</strong>
                    <p>
                      {item.actorId ? personText(item.actor) : "系统"}
                      {item.targetId &&
                      item.targetId !== item.actorId &&
                      item.target
                        ? ` → ${personText(item.target)}`
                        : ""}
                    </p>
                    {details.length > 0 && (
                      <dl>
                        {details.map(([key, value]) => (
                          <div key={key}>
                            <dt>{detailNames[key] ?? key}</dt>
                            <dd>{valueText(key, value)}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          {!result.data.items.length && <p>还没有这类记录。</p>}
          <Pagination page={page} total={result.data.total} onPage={setPage} />
        </>
      )}
    </section>
  );
}
