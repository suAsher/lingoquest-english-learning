import { useState } from "react";
import type { AdminApi, OpenAction, Order, Page } from "./types";
import { dateText, money, statusNames, yuanToCents } from "./helpers";
import { LoadingError, Pagination, useAdminData } from "./shared";

export default function OrdersPanel({
  api,
  revision,
  open,
  canManage = true,
}: {
  api: AdminApi;
  revision: number;
  open: OpenAction;
  /** Support staff can read orders but not settle or refund them. */
  canManage?: boolean;
}) {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const result = useAdminData<Page<Order>>(
    api,
    `/api/admin/orders?status=${status}&page=${page}&limit=20`,
    revision,
  );
  function approve(order: Order) {
    open({
      title: "核对到账",
      description: `订单 ${order.id}。请先在外部收款账户确认实际到账，再填写唯一流水号。`,
      path: `/api/admin/orders/${order.id}/approve`,
      method: "POST",
      fields: [
        { key: "amountCents", label: "实际到账金额（元）", value: "" },
        { key: "receiptReference", label: "收款流水号" },
      ],
      transform: (values) => ({
        ...values,
        amountCents: yuanToCents(String(values.amountCents)),
      }),
    });
  }
  return (
    <section>
      <h2>订单与核款</h2>
      <p>只在核实外部到账后发放权益。退款操作记录已在线下完成的退款。</p>
      <label className="admin-filter">
        订单状态
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
        >
          <option value="">全部订单</option>
          {[
            "pending",
            "submitted",
            "paid",
            "rejected",
            "cancelled",
            "refunded",
          ].map((value) => (
            <option key={value} value={value}>
              {statusNames[value]}
            </option>
          ))}
        </select>
      </label>
      {!result.data ? (
        <LoadingError error={result.error} retry={result.reload} />
      ) : (
        <>
          <div className="admin-card-grid">
            {result.data.items.map((order) => (
              <article className="admin-card" key={order.id}>
                <div className="admin-card-heading">
                  <h3>{order.planName}</h3>
                  <span className="admin-badge">
                    {statusNames[order.status] ?? order.status}
                  </span>
                </div>
                <strong className="admin-price">
                  {money(order.amountCents)}
                </strong>
                <p>{order.userEmail}</p>
                <dl>
                  <div>
                    <dt>订单号</dt>
                    <dd>{order.id}</dd>
                  </div>
                  <div>
                    <dt>创建时间</dt>
                    <dd>{dateText(order.createdAt)}</dd>
                  </div>
                  {order.payerName && (
                    <div>
                      <dt>付款人</dt>
                      <dd>{order.payerName}</dd>
                    </div>
                  )}
                  {order.reference && (
                    <div>
                      <dt>用户说明</dt>
                      <dd>{order.reference}</dd>
                    </div>
                  )}
                  {order.reviewNote && (
                    <div>
                      <dt>处理说明</dt>
                      <dd>{order.reviewNote}</dd>
                    </div>
                  )}
                </dl>
                <div className="admin-actions" hidden={!canManage}>
                  {order.status === "submitted" && (
                    <>
                      <button onClick={() => approve(order)}>核对到账</button>
                      <button
                        onClick={() =>
                          open({
                            title: "拒绝核款",
                            description: `订单 ${order.id} 将标记未通过，请说明原因。`,
                            path: `/api/admin/orders/${order.id}/reject`,
                            method: "POST",
                            danger: true,
                          })
                        }
                      >
                        拒绝核款
                      </button>
                    </>
                  )}
                  {order.status === "paid" && (
                    <button
                      onClick={() =>
                        open({
                          title: "记录线下退款",
                          description: `请确认订单 ${order.id} 已完成线下退款。本操作仅记录退款并撤销对应权益，不会自动转账。`,
                          path: `/api/admin/orders/${order.id}/refund`,
                          method: "POST",
                          danger: true,
                          fields: [
                            { key: "refundReference", label: "退款流水号" },
                          ],
                        })
                      }
                    >
                      记录线下退款
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
          {!result.data.items.length && <p>当前没有符合条件的订单。</p>}
          <Pagination page={page} total={result.data.total} onPage={setPage} />
        </>
      )}
    </section>
  );
}
