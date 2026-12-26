/**
 * Why an answer was wrong, where the app can tell for sure. Only the kind of mistake and the
 * question are kept, for two weeks of use, so that a similar question can be suggested.
 */
import { validTime } from "./attempts";

export const CAUSES = [
  { id: "time", label: "时间", hint: "换一个日期或时间试试" },
  { id: "number", label: "数量", hint: "换一个数量试试" },
  { id: "who", label: "对象", hint: "换一个人试试" },
  { id: "negation", label: "肯定和否定", hint: "再分清一次做和不做" },
  { id: "order", label: "语序", hint: "换一句再排一次" },
  { id: "spelling", label: "拼写", hint: "换一句再写一次" },
] as const;
export type Cause = (typeof CAUSES)[number]["id"];

export interface Mistake {
  at: string;
  /** Question, as in the growth list: "career-1:p4". */
  key: string;
  cause: Cause;
}
export interface FocusState {
  mistakes: Mistake[];
  /** Day on which the learner put a kind off. */
  later?: Partial<Record<Cause, string>>;
  /** The learner does not want suggestions. */
  off?: true;
}
export type FocusEvent =
  | { type: "mistake"; key: string; cause: Cause }
  | { type: "later"; cause: Cause; day: string }
  | { type: "off"; value: boolean };

export const FOCUS_DAYS = 14;
const MAX = 120;
const KEY = /^[a-z0-9-]{1,60}:[a-z0-9.]{1,12}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const isCause = (value: unknown): value is Cause =>
  CAUSES.some((item) => item.id === value);

function fail(): never {
  throw new Error("练习推荐记录格式无效，请保留备份后重试。");
}
export function parseFocusState(value: unknown): FocusState {
  const raw = value as FocusState | null;
  if (
    !raw ||
    typeof raw !== "object" ||
    !Array.isArray(raw.mistakes) ||
    raw.mistakes.length > MAX * 2 ||
    (raw.later !== undefined &&
      (typeof raw.later !== "object" || raw.later === null))
  )
    fail();
  const mistakes = raw.mistakes.flatMap((item) => {
    if (
      !item ||
      !validTime(item.at) ||
      typeof item.key !== "string" ||
      !KEY.test(item.key) ||
      typeof item.cause !== "string"
    )
      fail();
    // Kinds added by a later version are left out rather than losing the record.
    return isCause(item.cause)
      ? [{ at: item.at, key: item.key, cause: item.cause }]
      : [];
  });
  const later = Object.entries(raw.later ?? {}).filter(([cause, day]) => {
    if (typeof day !== "string" || !DAY.test(day)) fail();
    return isCause(cause);
  });
  return {
    mistakes,
    ...(later.length ? { later: Object.fromEntries(later) } : {}),
    ...(raw.off === true ? { off: true as const } : {}),
  };
}

export function applyFocus(
  state: FocusState | undefined,
  event: FocusEvent,
  now = new Date().toISOString(),
): FocusState {
  const base = state ?? { mistakes: [] };
  if (event.type === "off") {
    const { off: _off, ...rest } = base;
    return event.value ? { ...rest, off: true } : rest;
  }
  if (event.type === "later")
    return DAY.test(event.day)
      ? { ...base, later: { ...base.later, [event.cause]: event.day } }
      : base;
  if (
    !KEY.test(event.key) ||
    base.mistakes.some((item) => item.at === now && item.key === event.key)
  )
    return base;
  const oldest = new Date(
    Date.parse(now) - (FOCUS_DAYS + 1) * 86_400_000,
  ).toISOString();
  return {
    ...base,
    mistakes: [
      ...base.mistakes.filter(
        (item) =>
          item.at >= oldest &&
          // The same question counts once, at its latest time.
          !(item.key === event.key && item.cause === event.cause),
      ),
      { at: now, key: event.key, cause: event.cause },
    ].slice(-MAX),
  };
}
