import { useState } from "react";
import { PlansPanel, SettingsPanel } from "./ConfigurationPanels";
import OrdersPanel from "./OrdersPanel";
import type { AdminApi, Can, OpenAction } from "./types";

export const moneySections = [
  { id: "orders", label: "订单", permission: "orders.read" },
  { id: "plans", label: "套餐", permission: "plans.manage" },
  { id: "settings", label: "收款设置", permission: "settings.read" },
] as const;

/** Orders, plans and payment settings are rarely opened, so they share one tab. */
export default function MoneyPanel({
  can,
  ...props
}: {
  api: AdminApi;
  revision: number;
  open: OpenAction;
  can: Can;
}) {
  const visible = moneySections.filter(({ permission }) => can(permission));
  const [section, setSection] = useState<string>(visible[0]?.id ?? "orders");
  return (
    <>
      {visible.length > 1 && (
        <div className="admin-segments" role="group" aria-label="会员与收款">
          {visible.map(({ id, label }) => (
            <button
              key={id}
              aria-pressed={section === id}
              onClick={() => setSection(id)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {section === "orders" && (
        <OrdersPanel {...props} canManage={can("orders.manage")} />
      )}
      {section === "plans" && <PlansPanel {...props} />}
      {section === "settings" && (
        <SettingsPanel {...props} canManage={can("settings.manage")} />
      )}
    </>
  );
}
