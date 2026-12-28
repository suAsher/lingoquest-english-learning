import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AdminApi } from "./types";
import { agoText, errorText } from "./helpers";
import TrendChart, { shortDay, type TrendDay } from "./TrendChart";
import "./dashboard.css";

type Used = { used: number; limit: number | null };
export type Dashboard = {
  today: string;
  users: number;
  practised: { today: number; week: number; before: number };
  joined: { week: number; before: number };
  totals: Record<"days" | "words" | "episodes" | "texts" | "questions", number>;
  funnel: Record<"joined" | "practised" | "returned" | "week", number>;
  using: Record<"words" | "episodes" | "texts" | "questions", number>;
  days: TrendDay[];
  people: { name: string; account: string; days: number; recent: string[] }[];
  feed: {
    at: string;
    kind: "login" | "join" | "sync" | "feedback";
    name: string;
    account: string;
  }[];
  systemHealth?: { checkedAt: string; ok: boolean; problems: string } | null;
  backups?: { local: string | null; offsite: string | null };
  version?: string | null;
  ai?: Used;
  speech?: Used;
};

const REFRESH = 60_000;
/**
 * Refreshing keeps the sign-in alive, and an unattended administrator should still be signed
 * out. So it stops when nobody has touched the page for a while.
 */
const UNATTENDED = 20 * 60_000;

/** Keeps showing the last good numbers while the next ones load, or when a request fails. */
function useLive(api: AdminApi, revision: number) {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  const [at, setAt] = useState<Date | null>(null);
  const [paused, setPaused] = useState(false);
  const [turn, setTurn] = useState(0);
  const touched = useRef(Date.now());
  useEffect(() => {
    let current = true;
    api("/api/admin/dashboard").then(
      (result: Dashboard) => {
        if (!current) return;
        setData(result);
        setError("");
        setAt(new Date());
      },
      (reason: unknown) => {
        if (current) setError(errorText(reason));
      },
    );
    return () => {
      current = false;
    };
  }, [api, revision, turn]);
  useEffect(() => {
    const touch = () => {
      touched.current = Date.now();
    };
    const names = ["pointermove", "pointerdown", "keydown"] as const;
    names.forEach((name) => window.addEventListener(name, touch));
    const timer = setInterval(() => {
      if (document.hidden) return;
      if (Date.now() - touched.current > UNATTENDED) setPaused(true);
      else setTurn((value) => value + 1);
    }, REFRESH);
    return () => {
      names.forEach((name) => window.removeEventListener(name, touch));
      clearInterval(timer);
    };
  }, []);
  return {
    data,
    error,
    at,
    paused,
    refresh: () => {
      touched.current = Date.now();
      setPaused(false);
      setTurn((value) => value + 1);
    },
  };
}
const calm = () =>
  typeof window.matchMedia !== "function" ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Counts up when the number appears or changes. */
function Count({ value }: { value: number }) {
  const [shown, setShown] = useState(calm() ? value : 0);
  const from = useRef(shown);
  useEffect(() => {
    if (calm()) {
      from.current = value;
      setShown(value);
      return;
    }
    const start = performance.now();
    const base = from.current;
    let frame = 0;
    const step = (now: number) => {
      const part = Math.min(1, (now - start) / 900);
      from.current = Math.round(base + (value - base) * (1 - (1 - part) ** 3));
      setShown(from.current);
      if (part < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{shown.toLocaleString("zh-CN")}</>;
}
function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <time className="board-clock">
      {now.toLocaleTimeString("zh-CN", { hour12: false })}
      <small>
        {now.toLocaleDateString("zh-CN", {
          month: "long",
          day: "numeric",
          weekday: "long",
        })}
      </small>
    </time>
  );
}
function Card({
  title,
  note,
  area,
  children,
}: {
  title: string;
  note?: string;
  area: string;
  children: ReactNode;
}) {
  return (
    <section className={`board-card board-at-${area}`} aria-label={title}>
      <header>
        <h3>{title}</h3>
        {note && <small>{note}</small>}
      </header>
      {children}
    </section>
  );
}
function Change({ now, before }: { now: number; before: number }) {
  const by = now - before;
  return (
    <small className={by > 0 ? "is-up" : ""}>
      {by === 0
        ? "和前 7 天一样"
        : `${by > 0 ? "▲" : "▼"} 比前 7 天${by > 0 ? "多" : "少"} ${Math.abs(by)} 人`}
    </small>
  );
}
/** One hue for every bar: the length is the number, the label says which. */
function Bars({
  rows,
  total,
  share,
}: {
  rows: [string, number][];
  total: number;
  share: string;
}) {
  return (
    <ul className="board-bars">
      {rows.map(([label, value]) => {
        const part = total ? Math.round((value / total) * 100) : 0;
        return (
          <li key={label} title={`${label}：${value} 人，占${share} ${part}%`}>
            <span>{label}</span>
            <i aria-hidden="true">
              <b style={{ width: `${part}%` }} />
            </i>
            <strong>{value}</strong>
            <small>{part}%</small>
          </li>
        );
      })}
    </ul>
  );
}
function Meter({
  label,
  used,
  limit,
  unit,
}: Used & { label: string; unit: string }) {
  const part = limit ? (used / limit) * 100 : 0;
  const state = part >= 100 ? "is-bad" : part >= 80 ? "is-warning" : "";
  return (
    <li className={state}>
      <span>{label}</span>
      <i aria-hidden="true">
        <b style={{ width: `${Math.min(100, part)}%` }} />
      </i>
      <small>
        {used.toLocaleString("zh-CN")} {unit}
        {limit
          ? `，上限的 ${part < 1 ? part.toFixed(1) : Math.round(part)}%`
          : ""}
        {state && (part >= 100 ? " · 已用完" : " · 快用完了")}
      </small>
    </li>
  );
}
const events = {
  join: "注册了账号",
  login: "登录了",
  sync: "同步了学习记录",
  feedback: "提交了反馈",
} as const;

export default function DashboardPanel({
  api,
  revision,
  onUser,
}: {
  api: AdminApi;
  revision: number;
  /** Shows one account in the user list. */
  onUser: (account: string) => void;
}) {
  const board = useRef<HTMLDivElement>(null);
  const { data, error, at, paused, refresh } = useLive(api, revision);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const change = () => setFull(document.fullscreenElement === board.current);
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);
  const health = data?.systemHealth;
  return (
    <div ref={board} className="board">
      <header className="board-top">
        <div>
          <h2>数据大盘</h2>
          <p role="status">
            <i
              className={`board-live${paused || error ? " is-off" : ""}`}
              aria-hidden="true"
            />
            {error
              ? `更新失败：${error}`
              : paused
                ? "很久没有操作，已暂停更新"
                : at
                  ? `每分钟更新，上次 ${at.toLocaleTimeString("zh-CN", { hour12: false })}`
                  : "正在读取服务器记录…"}
          </p>
        </div>
        <Clock />
        <div className="board-tools">
          <button onClick={refresh}>{paused ? "继续更新" : "刷新"}</button>
          {document.fullscreenEnabled && (
            <button
              onClick={() =>
                void (
                  full
                    ? document.exitFullscreen()
                    : board.current?.requestFullscreen()
                )?.catch(() => {})
              }
            >
              {full ? "退出全屏" : "全屏"}
            </button>
          )}
        </div>
      </header>
      {data && (
        <div className="board-grid">
          <section className="board-card board-hero" aria-label="近 7 天练过">
            <p>近 7 天练过</p>
            <strong>
              <Count value={data.practised.week} />
              <em>人</em>
            </strong>
            <Change now={data.practised.week} before={data.practised.before} />
          </section>
          <div className="board-tiles">
            {[
              {
                label: "今天练过",
                value: data.practised.today,
                note: <small>只打开没练的不算</small>,
              },
              {
                label: "注册用户",
                value: data.users,
                note: <small>近 7 天新增 {data.joined.week} 人</small>,
              },
              {
                label: "累计学习天数",
                value: data.totals.days,
                note: <small>每人每天算 1 天</small>,
              },
              {
                label: "学过的单词",
                value: data.totals.words,
                note: <small>所有人相加</small>,
              },
              {
                label: "答过的题",
                value: data.totals.questions,
                note: <small>情景和句型题</small>,
              },
              {
                label: "听过和读过",
                value: data.totals.episodes + data.totals.texts,
                note: (
                  <small>
                    听力 {data.totals.episodes} 集，阅读 {data.totals.texts} 篇
                  </small>
                ),
              },
            ].map(({ label, value, note }) => (
              <article className="board-card board-tile" key={label}>
                <p>{label}</p>
                <strong>
                  <Count value={value} />
                </strong>
                {note}
              </article>
            ))}
          </div>
          <Card title="近 30 天趋势" note="单位：人" area="trend">
            <TrendChart days={data.days} />
          </Card>
          <Card title="从注册到留下" note="百分比按注册人数算" area="funnel">
            <Bars
              total={data.funnel.joined}
              share="注册用户"
              rows={[
                ["注册", data.funnel.joined],
                ["练过", data.funnel.practised],
                ["练过 2 天以上", data.funnel.returned],
                ["近 7 天还在练", data.funnel.week],
              ]}
            />
          </Card>
          <Card
            title="大家在用什么"
            note={`练过的 ${data.funnel.practised} 人里`}
            area="using"
          >
            <Bars
              total={data.funnel.practised}
              share="练过的人"
              rows={[
                ["背单词", data.using.words],
                ["听力", data.using.episodes],
                ["阅读", data.using.texts],
                ["情景和句型题", data.using.questions],
              ]}
            />
          </Card>
          <Card
            title="练习轨迹"
            note="一格一天，亮的是练过的日子"
            area="people"
          >
            {data.people.length ? (
              <ul className="board-people">
                {data.people.map(({ name, account, days, recent }) => (
                  <li key={account}>
                    <button
                      onClick={() => onUser(account)}
                      aria-label={`${name}（${account}），近 30 天练了 ${recent.length} 天，查看用户`}
                    >
                      <span>
                        {name}
                        <small>{account}</small>
                      </span>
                      <span className="board-cells" aria-hidden="true">
                        {data.days.map(({ day }) => (
                          <i
                            key={day}
                            className={recent.includes(day) ? "is-on" : ""}
                            title={`${shortDay(day)} ${recent.includes(day) ? "练过" : "没练"}`}
                          />
                        ))}
                      </span>
                      <strong>{days} 天</strong>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p>还没有人练习。</p>
            )}
          </Card>
          <Card title="最新动态" area="feed">
            {data.feed.length ? (
              <ol className="board-feed">
                {data.feed.map(({ at: time, kind, name, account }) => (
                  <li key={`${time}-${kind}-${account}`}>
                    <span>
                      {name} <small>{account}</small>
                      <b>{events[kind]}</b>
                    </span>
                    <time>{agoText(time)}</time>
                  </li>
                ))}
              </ol>
            ) : (
              <p>还没有动态。</p>
            )}
          </Card>
          <Card
            title="系统状态"
            note={`版本 ${data.version ?? "—"}`}
            area="system"
          >
            <ul className="board-system">
              <li className={!health ? "" : health.ok ? "is-good" : "is-bad"}>
                <span>
                  {!health
                    ? "— 自检未运行"
                    : health.ok
                      ? "✓ 运行正常"
                      : `✕ ${health.problems}`}
                </span>
                <small>{health ? agoText(health.checkedAt) : ""}</small>
              </li>
              <li>
                <span>本地备份</span>
                <small>{agoText(data.backups?.local)}</small>
              </li>
              <li>
                <span>异地备份</span>
                <small>{agoText(data.backups?.offsite)}</small>
              </li>
            </ul>
            <ul className="board-meters">
              {data.ai && (
                <Meter label="本月 AI 用量" unit="tokens" {...data.ai} />
              )}
              {data.speech && (
                <Meter label="本月读音校验" unit="秒" {...data.speech} />
              )}
            </ul>
          </Card>
        </div>
      )}
      <p className="board-foot">
        只统计登录用户已同步的练习，不含管理账号；没登录的访客看不到。注册用户里可能有微信审核时自动注册的账号。
      </p>
    </div>
  );
}
