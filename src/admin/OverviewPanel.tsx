import type { PublicUser } from "../account/types";
import type { AdminApi } from "./types";
import { agoText, dateText, money } from "./helpers";
import { LoadingError, useAdminData } from "./shared";

type Used = { used: number; limit: number | null };
type Overview = {
  users: Record<string, number>;
  orders: Record<string, number>;
  revenueCents: number;
  activeMemberships: number;
  feedbackWaiting?: number;
  activity?: {
    learners: number;
    today: number;
    week: number;
    month: number;
    joined: number;
    using: Record<"words" | "episodes" | "texts" | "questions", number>;
    days: { day: string; count: number; joined: number }[];
  };
  systemHealth?: { checkedAt: string; ok: boolean; problems: string } | null;
  backups?: { local: string | null; offsite: string | null };
  version?: string | null;
  proUntil?: string | null;
  ai?: Used;
  speech?: Used;
};
type Show = (tab: "users" | "feedback" | "money") => void;
type Todo = { text: string; button?: string; run?: () => void };

const DAY = 86_400_000;

/** Only what the owner has to act on; an empty list is the usual state. */
export function todosOf(
  data: Overview,
  user: Pick<PublicUser, "role" | "resetCodeSet">,
  show: Show,
  now = new Date(),
): Todo[] {
  const {
    systemHealth: health,
    backups,
    proUntil,
    feedbackWaiting = 0,
    orders,
  } = data;
  const older = (value: string | null | undefined, time: number) =>
    Boolean(value) && +now - Date.parse(value!) > time;
  const left = proUntil ? Math.ceil((Date.parse(proUntil) - +now) / DAY) : 99;
  return [
    ...(health && !health.ok
      ? [{ text: `系统自检发现：${health.problems}` }]
      : []),
    // It runs every five minutes, so an old result means that nothing is watching the site.
    ...(older(health?.checkedAt, 30 * 60_000)
      ? [{ text: `系统自检已停止，上次是 ${agoText(health?.checkedAt, now)}` }]
      : []),
    ...(older(backups?.local, 26 * 3_600_000)
      ? [{ text: `数据备份已停止，上次是 ${agoText(backups?.local, now)}` }]
      : []),
    ...(feedbackWaiting > 0
      ? [
          {
            text: `${feedbackWaiting} 条用户反馈待处理`,
            button: "去处理",
            run: () => show("feedback"),
          },
        ]
      : []),
    ...(orders.submitted > 0
      ? [
          {
            text: `${orders.submitted} 笔订单待核款`,
            button: "去核款",
            run: () => show("money"),
          },
        ]
      : []),
    ...(left <= 30
      ? [
          {
            text: `所有人的 Pro 还有 ${left} 天到期（${dateText(proUntil)}），需要决定是否延长`,
          },
        ]
      : []),
    ...(user.role === "superadmin" && !user.resetCodeSet
      ? [
          {
            text: "你的管理账号还没有找回码，忘记密码会进不了后台。返回学习后，在「账号与会员 → 账号与安全」里生成并保存。",
          },
        ]
      : []),
  ];
}
function Stats({ items }: { items: [string, string | number, string?][] }) {
  return (
    <div className="admin-stats">
      {items.map(([label, value, note]) => (
        <article className="admin-stat" key={label}>
          <p>{label}</p>
          <strong>{value}</strong>
          {note && <small>{note}</small>}
        </article>
      ))}
    </div>
  );
}
/** People, not visits: whoever only opened the app has practised nothing. */
function Activity({
  activity: { today, week, month, learners, joined, using, days },
}: {
  activity: NonNullable<Overview["activity"]>;
}) {
  const most = Math.max(1, ...days.map(({ count }) => count));
  return (
    <section className="admin-block" aria-label="使用情况">
      <h3>使用情况</h3>
      <Stats
        items={[
          ["今天练过", `${today} 人`],
          ["近 7 天练过", `${week} 人`],
          ["近 30 天练过", `${month} 人`],
          ["近 7 天新注册", `${joined} 人`],
        ]}
      />
      <ol className="admin-days" aria-label="近 14 天每天练习和注册的人数">
        {days.map(({ day, count, joined: fresh }) => (
          <li key={day}>
            <b>{count || ""}</b>
            <i
              style={{ height: `${count ? 4 + (56 * count) / most : 2}px` }}
              aria-hidden="true"
            />
            <small>{Number(day.slice(8))}</small>
            <small className="admin-joined">
              {fresh > 0 ? `新 ${fresh}` : ""}
            </small>
          </li>
        ))}
      </ol>
      <p>
        练过的 {learners} 人里：背单词 {using.words} 人，听力 {using.episodes}{" "}
        人，阅读 {using.texts} 人，情景和句型题 {using.questions} 人。
      </p>
      <p className="admin-fine">
        按登录用户已同步的练习统计，不含你的管理账号。只打开没有练习的不算；没登录的访客，记录只在各自手机里，这里看不到。
      </p>
    </section>
  );
}
const share = ({ used, limit }: Used) =>
  limit ? `上限的 ${((used / limit) * 100).toFixed(1)}%` : undefined;
export default function OverviewPanel({
  api,
  revision,
  user,
  onShow,
}: {
  api: AdminApi;
  revision: number;
  user: PublicUser;
  onShow: Show;
}) {
  const { data, error, reload } = useAdminData<Overview>(
    api,
    "/api/admin/overview",
    revision,
  );
  if (!data)
    return (
      <section>
        <h2>概览</h2>
        <LoadingError error={error} retry={reload} />
      </section>
    );
  const todos = todosOf(data, user, onShow);
  const { systemHealth: health, backups, ai, speech } = data;
  return (
    <section>
      <div className="admin-section-heading">
        <h2>概览</h2>
        <button onClick={reload}>刷新</button>
      </div>
      <section className="admin-block" aria-label="需要处理">
        <h3>需要处理</h3>
        {todos.length ? (
          <ul className="admin-todos">
            {todos.map(({ text, button, run }) => (
              <li key={text}>
                <span>{text}</span>
                {button && <button onClick={run}>{button}</button>}
              </li>
            ))}
          </ul>
        ) : (
          <p>现在没有要处理的事。</p>
        )}
      </section>
      {data.activity && <Activity activity={data.activity} />}
      <section className="admin-block" aria-label="账号与收款">
        <h3>账号与收款</h3>
        <Stats
          items={[
            [
              "账号",
              data.users.active ?? 0,
              data.users.pending ? `另有 ${data.users.pending} 个待激活` : "",
            ],
            [
              "有效会员",
              data.activeMemberships,
              data.proUntil
                ? `所有人 Pro 到 ${new Date(data.proUntil).toLocaleDateString("zh-CN")}`
                : "",
            ],
            ["已确认收款", money(data.revenueCents), "不含赠送的会员"],
          ]}
        />
      </section>
      <section className="admin-block" aria-label="系统">
        <h3>系统</h3>
        <Stats
          items={[
            [
              "自检",
              !health ? "未运行" : health.ok ? "正常" : "有问题",
              health ? agoText(health.checkedAt) : "",
            ],
            [
              "数据备份",
              agoText(backups?.local),
              `异地备份：${agoText(backups?.offsite)}`,
            ],
            [
              "本月 AI 用量",
              (ai?.used ?? 0).toLocaleString("zh-CN"),
              ai && share(ai),
            ],
            [
              "本月读音校验",
              `${speech?.used ?? 0} 秒`,
              speech && share(speech),
            ],
            ["服务版本", data.version ?? "—"],
          ]}
        />
      </section>
    </section>
  );
}
