import { useState } from "react";
import type { AdminApi, Field, OpenAction, Payments, Plan } from "./types";
import { money, yuanToCents } from "./helpers";
import { LoadingError, useAdminData } from "./shared";

export function PlansPanel({
  api,
  revision,
  open,
}: {
  api: AdminApi;
  revision: number;
  open: OpenAction;
}) {
  const result = useAdminData<{ items: Plan[] }>(
    api,
    "/api/plans?includeInactive=true",
    revision,
  );
  return (
    <section>
      <h2>会员套餐</h2>
      <p>价格变更只影响新订单。已经创建的订单保留原有价格与权益。</p>
      {!result.data ? (
        <LoadingError error={result.error} retry={result.reload} />
      ) : (
        <div className="admin-card-grid">
          {result.data.items.map((plan) => (
            <article className="admin-card" key={plan.id}>
              <div className="admin-card-heading">
                <h3>{plan.name}</h3>
                <span className="admin-badge">
                  {plan.active ? "已上架" : "已下架"}
                </span>
              </div>
              <p>{money(plan.monthlyPriceCents)} / 30 天</p>
              <p>{money(plan.yearlyPriceCents)} / 365 天</p>
              <p>
                历史备份最多 {plan.snapshotLimit} 份
                {plan.reportExport ? " · 支持报告导出" : ""}
              </p>
              <button
                onClick={() =>
                  open({
                    title: "编辑套餐",
                    reasonValue: "调整套餐",
                    description:
                      plan.id === "free"
                        ? "免费套餐始终保持免费和可用，可调整显示名称。"
                        : `编辑 ${plan.name} 的名称、价格和上架状态。`,
                    path: `/api/admin/plans/${plan.id}`,
                    method: "PATCH",
                    fields: [
                      { key: "name", label: "套餐名称", value: plan.name },
                      ...(plan.id === "free"
                        ? []
                        : ([
                            {
                              key: "monthlyPriceCents",
                              label: "月费（元）",
                              value: (plan.monthlyPriceCents / 100).toFixed(2),
                            },
                            {
                              key: "yearlyPriceCents",
                              label: "年费（元）",
                              value: (plan.yearlyPriceCents / 100).toFixed(2),
                            },
                            {
                              key: "active",
                              label: "上架套餐",
                              type: "checkbox",
                              value: plan.active,
                            },
                          ] as Field[])),
                    ],
                    transform: (values) =>
                      plan.id === "free"
                        ? values
                        : {
                            ...values,
                            monthlyPriceCents: yuanToCents(
                              String(values.monthlyPriceCents),
                            ),
                            yearlyPriceCents: yuanToCents(
                              String(values.yearlyPriceCents),
                            ),
                          },
                  })
                }
              >
                编辑套餐
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
export function SettingsPanel({
  api,
  revision,
  open,
  canManage = true,
}: {
  api: AdminApi;
  revision: number;
  open: OpenAction;
  /** Admins can read the payment settings; only the owner changes them. */
  canManage?: boolean;
}) {
  const result = useAdminData<Payments>(
    api,
    "/api/admin/settings/payments",
    revision,
  );
  return (
    <section>
      <h2>人工收款设置</h2>
      <p>默认关闭。启用前请填写实际可用的收款说明和联系渠道。</p>
      {!result.data ? (
        <LoadingError error={result.error} retry={result.reload} />
      ) : (
        <PaymentForm
          key={revision}
          initial={result.data}
          open={open}
          canManage={canManage}
        />
      )}
    </section>
  );
}
function PaymentForm({
  initial,
  open,
  canManage,
}: {
  initial: Payments;
  open: OpenAction;
  canManage: boolean;
}) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState("");
  return (
    <form
      className="admin-settings-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (
          value.enabled &&
          (!value.instructions.trim() || !value.supportText.trim())
        ) {
          setError("启用前请填写实际收款说明和联系渠道。");
          return;
        }
        setError("");
        open({
          title: "保存收款设置",
          reasonValue: "更新收款设置",
          description: value.enabled
            ? "保存后用户可以按这些说明创建人工收款订单。请确保渠道真实可用。"
            : "保存后停止创建新的人工收款订单，已有订单仍可处理。",
          path: "/api/admin/settings/payments",
          method: "PUT",
          body: {
            enabled: value.enabled,
            instructions: value.instructions.trim(),
            supportText: value.supportText.trim(),
          },
        });
      }}
    >
      <label className="admin-checkbox">
        <input
          type="checkbox"
          checked={value.enabled}
          disabled={!canManage}
          onChange={(event) =>
            setValue((current) => ({
              ...current,
              enabled: event.target.checked,
            }))
          }
        />
        启用人工收款
      </label>
      <label>
        实际收款说明
        <textarea
          maxLength={4000}
          readOnly={!canManage}
          value={value.instructions}
          onChange={(event) =>
            setValue((current) => ({
              ...current,
              instructions: event.target.value,
            }))
          }
        />
      </label>
      <label>
        联系渠道
        <textarea
          maxLength={1000}
          readOnly={!canManage}
          value={value.supportText}
          onChange={(event) =>
            setValue((current) => ({
              ...current,
              supportText: event.target.value,
            }))
          }
        />
      </label>
      <p>用户提交转账说明后，仍需管理员核对到账。系统不会自动扣款或退款。</p>
      {error && (
        <p role="alert" className="admin-error">
          {error}
        </p>
      )}
      {canManage ? (
        <button type="submit" className="admin-primary">
          保存收款设置
        </button>
      ) : (
        <p className="admin-message">只有所有者可以修改收款设置。</p>
      )}
    </form>
  );
}
