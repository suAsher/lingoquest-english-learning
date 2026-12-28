import { useEffect, useRef, useState, type KeyboardEvent } from "react";

export type TrendDay = { day: string; count: number; joined: number };
export const shortDay = (day: string) =>
  `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;

const HEIGHT = 230;
const PAD = { top: 14, right: 12, bottom: 26, left: 28 };

/** Whole people only, so the axis never shows half a person. */
export function ticksOf(most: number): number[] {
  const step = Math.max(1, Math.ceil(most / 4));
  const count = Math.max(2, Math.ceil(most / step));
  return Array.from({ length: count + 1 }, (_, index) => index * step);
}

/** People who practised as a line, new accounts as columns. Both count people, on one axis. */
export default function TrendChart({ days }: { days: TrendDay[] }) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const element = frame.current;
    if (!element || typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(260, entry.contentRect.width)),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const ticks = ticksOf(
    Math.max(0, ...days.flatMap(({ count, joined }) => [count, joined])),
  );
  const top = ticks[ticks.length - 1];
  const band = (width - PAD.left - PAD.right) / days.length;
  const x = (index: number) => PAD.left + band * (index + 0.5);
  const y = (value: number) =>
    HEIGHT - PAD.bottom - (value / top) * (HEIGHT - PAD.top - PAD.bottom);
  const bar = Math.min(16, Math.max(3, band * 0.55));
  const line = days.map(({ count }, index) => `${x(index)},${y(count)}`);
  const every = Math.ceil(days.length / (width < 480 ? 4 : 7));
  const last = days.length - 1;
  const chosen = at === null ? null : days[at];
  const move = (event: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!by) return;
    event.preventDefault();
    setAt((value) => Math.min(last, Math.max(0, (value ?? last) + by)));
  };
  return (
    <>
      <ul className="board-legend">
        <li>
          <i className="is-line" aria-hidden="true" />
          练过
        </li>
        <li>
          <i className="is-column" aria-hidden="true" />
          新注册
        </li>
      </ul>
      <div
        ref={frame}
        className="board-plot"
        role="group"
        tabIndex={0}
        aria-label="每天练过和新注册的人数，用左右方向键逐日查看"
        onKeyDown={move}
        onFocus={() => setAt((value) => value ?? last)}
        onBlur={() => setAt(null)}
        onPointerLeave={() => setAt(null)}
        onPointerMove={(event) => {
          const left = event.currentTarget.getBoundingClientRect().left;
          const index = Math.floor((event.clientX - left - PAD.left) / band);
          setAt(Math.min(last, Math.max(0, index)));
        }}
      >
        <svg width={width} height={HEIGHT} aria-hidden="true">
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                className="board-rule"
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y(tick)}
                y2={y(tick)}
              />
              <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end">
                {tick}
              </text>
            </g>
          ))}
          <polygon
            className="board-area"
            points={`${x(0)},${y(0)} ${line.join(" ")} ${x(last)},${y(0)}`}
          />
          {days.map(({ day, joined }, index) =>
            joined > 0 ? (
              <path
                key={day}
                className="board-column"
                d={column(x(index) - bar / 2, y(joined), bar, y(0))}
              />
            ) : null,
          )}
          <polyline className="board-casing" points={line.join(" ")} />
          <polyline
            className="board-line"
            pathLength={1}
            points={line.join(" ")}
          />
          {days.map(({ day }, index) =>
            (last - index) % every === 0 ? (
              <text
                key={day}
                x={x(index)}
                y={HEIGHT - 6}
                textAnchor={index === last ? "end" : "middle"}
                dx={index === last ? band / 2 : 0}
              >
                {Number(day.slice(5, 7))}/{Number(day.slice(8))}
              </text>
            ) : null,
          )}
          {at !== null && (
            <line
              className="board-cross"
              x1={x(at)}
              x2={x(at)}
              y1={PAD.top}
              y2={y(0)}
            />
          )}
          <circle
            className="board-dot"
            r={5}
            cx={x(at ?? last)}
            cy={y(days[at ?? last].count)}
          />
        </svg>
        {chosen && at !== null && (
          <div
            className="board-tip"
            role="status"
            style={
              at > last / 2
                ? { right: width - x(at) + 12 }
                : { left: x(at) + 12 }
            }
          >
            <p>{shortDay(chosen.day)}</p>
            <p>
              <i className="is-line" aria-hidden="true" />
              <strong>{chosen.count}</strong> 练过
            </p>
            <p>
              <i className="is-column" aria-hidden="true" />
              <strong>{chosen.joined}</strong> 新注册
            </p>
          </div>
        )}
      </div>
      <details className="board-table">
        <summary>看每天的数字</summary>
        <table>
          <thead>
            <tr>
              <th>日期</th>
              <th>练过</th>
              <th>新注册</th>
            </tr>
          </thead>
          <tbody>
            {[...days].reverse().map(({ day, count, joined }) => (
              <tr key={day}>
                <td>{shortDay(day)}</td>
                <td>{count}</td>
                <td>{joined}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
/** Rounded at the value, square where it stands on the axis. */
function column(left: number, top: number, width: number, base: number) {
  const r = Math.min(4, width / 2, base - top);
  return `M${left},${base}V${top + r}Q${left},${top} ${left + r},${top}H${left + width - r}Q${left + width},${top} ${left + width},${top + r}V${base}Z`;
}
