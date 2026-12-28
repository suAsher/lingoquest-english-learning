import { useState } from "react";
import {
  FEEDBACK_STATUSES,
  feedbackKind,
  feedbackStatus,
  type FeedbackItem,
} from "../study/feedback";
import { dateText } from "./helpers";
import { LoadingError, Pagination, useAdminData } from "./shared";
import type { AdminApi, OpenAction, Page } from "./types";

type Item = FeedbackItem & {
  version: string;
  client: string;
  user: { id: string; name: string; account: string | null };
};

export default function FeedbackPanel({
  api,
  revision,
  open,
  onUser,
}: {
  api: AdminApi;
  revision: number;
  open: OpenAction;
  /** Shows one account in the user list. */
  onUser: (account: string) => void;
}) {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const result = useAdminData<Page<Item>>(
    api,
    `/api/admin/feedback?status=${status}&page=${page}&limit=20`,
    revision,
  );
  const handle = (item: Item) =>
    open({
      title: "处理反馈",
      description: `${item.user.name}：${item.text}`,
      path: `/api/admin/feedback/${item.id}`,
      method: "PATCH",
      reason: false,
      fields: [
        {
          key: "status",
          label: "状态",
          type: "select",
          value: item.status === "new" ? "doing" : item.status,
          options: FEEDBACK_STATUSES.map(({ id, label }) => ({
            value: id,
            label,
          })),
        },
        {
          key: "reply",
          label: "回复（用户能看到，可不填）",
          type: "textarea",
          value: item.reply,
          required: false,
        },
      ],
    });
  return (
    <section>
      <h2>用户反馈</h2>
      <p>
        内容只有提交的人和管理人员能看到。保存后，用户会看到新的状态和回复。
      </p>
      <label className="admin-filter">
        筛选状态
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
        >
          <option value="">全部反馈</option>
          {FEEDBACK_STATUSES.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {!result.data ? (
        <LoadingError error={result.error} retry={result.reload} />
      ) : (
        <>
          {!result.data.items.length && <p>没有这类反馈。</p>}
          <div className="admin-card-grid">
            {result.data.items.map((item) => (
              <article className="admin-card" key={item.id}>
                <div className="admin-card-heading">
                  <h3>{feedbackKind(item.kind)}</h3>
                  <span className="admin-badge">
                    {feedbackStatus(item.status)}
                  </span>
                </div>
                <p className="admin-feedback-text">{item.text}</p>
                <dl>
                  {[
                    ["位置", item.where],
                    [
                      "用户",
                      `${item.user.name}（${item.user.account ?? "微信登录"}）`,
                    ],
                    ["设备", item.client],
                    ["版本", item.version],
                    ["提交时间", dateText(item.createdAt)],
                    ["回复", item.reply],
                  ]
                    .filter(([, value]) => value)
                    .map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                </dl>
                <div className="admin-actions">
                  <button onClick={() => handle(item)}>处理和回复</button>
                  {item.user.account && (
                    <button onClick={() => onUser(item.user.account!)}>
                      查看这位用户
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
          <Pagination page={page} total={result.data.total} onPage={setPage} />
        </>
      )}
    </section>
  );
}
