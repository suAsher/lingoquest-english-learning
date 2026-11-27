import { useEffect, useRef, useState } from "react";
import type { ApiCall } from "./api";
import type { Membership, Order, Plan } from "./types";
import { date, Feedback, Field, Form, money, useAction } from "./ui";
interface Props {
  api: ApiCall;
  membership: Membership | null;
  onRefresh: () => void;
}
const statuses: Record<Order["status"], string> = {
  pending: "等待转账",
  submitted: "等待人工核款",
  paid: "已核款开通",
  rejected: "核款未通过",
  cancelled: "已取消",
  refunded: "已记录线下退款",
};
export function MembershipPanel({ api, membership, onRefresh }: Props) {
  const [plans, setPlans] = useState<Plan[]>([]),
    [orders, setOrders] = useState<Order[]>([]);
  const [payment, setPayment] = useState({
    enabled: false,
    instructions: "",
    supportText: "",
  });
  const [term, setTerm] = useState<"month" | "year">("month");
  const [loaded, setLoaded] = useState(false);
  const action = useAction();
  const orderKey = useRef<{ key: string; planId: string; term: string } | null>(
    null,
  );
  const reload = async () => {
    const [p, o, i] = await Promise.all([
      api("/api/plans"),
      api("/api/orders"),
      api("/api/payment-instructions"),
    ]);
    setPlans(p.items);
    setOrders(o.items);
    setPayment(i);
    setLoaded(true);
  };
  useEffect(() => {
    void action.run(reload);
  }, [api]);
  const create = (planId: string) =>
    action.run(async () => {
      if (
        !orderKey.current ||
        orderKey.current.planId !== planId ||
        orderKey.current.term !== term
      )
        orderKey.current = { key: crypto.randomUUID(), planId, term };
      await api("/api/orders", {
        method: "POST",
        body: { planId, term, idempotencyKey: orderKey.current.key },
      });
      await reload();
      orderKey.current = null;
      action.setNotice("订单已创建，请按实际收款说明转账，再提交核款申请。");
    });
  return (
    <section className="account-membership">
      <div className="account-section-title">
        <div>
          <h2>会员与订单</h2>
          <p className="account-muted">全部现有课程与离线媒体持续开放</p>
        </div>
        <button
          className="account-secondary"
          disabled={action.busy}
          onClick={() =>
            void action.run(async () => {
              await reload();
              onRefresh();
            })
          }
        >
          刷新状态
        </button>
      </div>
      <Feedback {...action} />
      <div className="account-card">
        <h3>当前权益 · {membership?.planName ?? "免费"}</h3>
        <p>
          历史备份 {membership?.snapshotLimit ?? 1} 份 ·{" "}
          {membership?.reportExport ? "支持学习报告导出" : "最新进度云同步"}
        </p>
        {membership?.expiresAt && <p>到期时间：{date(membership.expiresAt)}</p>}
        <p className="account-hint">
          每个账号历史备份总容量最多 20 MiB，数量与空间先到者为准。
        </p>
      </div>
      <div className="account-term" role="group" aria-label="会员周期">
        <button
          aria-pressed={term === "month"}
          onClick={() => setTerm("month")}
        >
          30 天
        </button>
        <button aria-pressed={term === "year"} onClick={() => setTerm("year")}>
          365 天
        </button>
      </div>
      {!loaded && <p role="status">正在获取套餐…</p>}
      <div className="account-plan-grid">
        {plans
          .filter((p) => p.active)
          .map((plan) => (
            <article className="account-card" key={plan.id}>
              <h3>{plan.name}</h3>
              <p className="account-price">
                {money(
                  term === "month"
                    ? plan.monthlyPriceCents
                    : plan.yearlyPriceCents,
                )}
                <small> / {term === "month" ? "30" : "365"} 天</small>
              </p>
              <p>最多 {plan.snapshotLimit} 份历史备份</p>
              <p>{plan.reportExport ? "学习报告导出" : "最新进度云同步"}</p>
              {plan.id !== "free" && (
                <button
                  disabled={!payment.enabled || action.busy}
                  onClick={() => void create(plan.id)}
                >
                  创建订单
                </button>
              )}
            </article>
          ))}
      </div>
      <div className="account-card">
        <h3>{payment.enabled ? "人工收款说明" : "人工收款尚未开放"}</h3>
        <p className="account-pre">
          {payment.instructions ||
            "管理员尚未配置收款信息，暂时不能创建付费订单。"}
        </p>
        {payment.supportText && (
          <p className="account-pre">{payment.supportText}</p>
        )}
        <p className="account-hint">
          提交申请后，由管理员核对实际到账再开通会员。同档续期可叠加，跨档升级请先联系管理员。
        </p>
      </div>
      <h3>我的订单</h3>
      {loaded && !orders.length && <p className="account-empty">还没有订单</p>}
      {orders.map((order) => (
        <OrderCard key={order.id} order={order} api={api} onChanged={reload} />
      ))}
    </section>
  );
}
function OrderCard({
  order,
  api,
  onChanged,
}: {
  order: Order;
  api: ApiCall;
  onChanged: () => Promise<void>;
}) {
  const [payerName, setName] = useState(order.payerName ?? ""),
    [reference, setReference] = useState(order.reference ?? "");
  const action = useAction();
  return (
    <article className="account-card account-order">
      <div className="account-section-title">
        <h4>
          {order.planName} · {order.term === "month" ? "30 天" : "365 天"}
        </h4>
        <strong>{money(order.amountCents)}</strong>
      </div>
      <p className="account-tag">{statuses[order.status]}</p>
      <p className="account-hint">
        订单 {order.id}
        <br />
        创建于 {date(order.createdAt)}
        <br />
        支付有效期至 {date(order.expiresAt)}
      </p>
      {order.reviewNote && <p>审核备注：{order.reviewNote}</p>}
      <Feedback {...action} />
      {order.status === "pending" && (
        <Form
          busy={action.busy}
          onSubmit={() =>
            void action.run(async () => {
              await api(`/api/orders/${encodeURIComponent(order.id)}/submit`, {
                method: "POST",
                body: { payerName, reference },
              });
              await onChanged();
            })
          }
        >
          <Field
            label="付款人姓名"
            required
            maxLength={80}
            value={payerName}
            onChange={(e) => setName(e.target.value)}
          />
          <Field
            label="转账备注 / 凭证编号"
            required
            maxLength={200}
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
          <button type="submit">提交核款申请</button>
        </Form>
      )}
      {order.status === "pending" && (
        <button
          className="account-secondary"
          disabled={action.busy}
          onClick={() =>
            void action.run(async () => {
              await api(`/api/orders/${encodeURIComponent(order.id)}/cancel`, {
                method: "POST",
              });
              await onChanged();
            })
          }
        >
          取消订单
        </button>
      )}
    </article>
  );
}
