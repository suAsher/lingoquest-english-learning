/**
 * Times of day as people write them: "6:30 p.m.", "six thirty", "half past six", "18:30". Hour,
 * minutes and the half of the day are read together, so that none of them can be wrong unnoticed.
 */
const HOURS =
  "one two three four five six seven eight nine ten eleven twelve".split(" ");
const MINUTES: Record<string, number> = {
  "o clock": 0,
  five: 5,
  "oh five": 5,
  ten: 10,
  fifteen: 15,
  twenty: 20,
  "twenty five": 25,
  thirty: 30,
  "thirty five": 35,
  forty: 40,
  "forty five": 45,
  fifty: 50,
  "fifty five": 55,
};
const HOUR = `(?:\\d{1,2}|${HOURS.join("|")})`;
const MINUTE = `(?:${Object.keys(MINUTES)
  .sort((a, b) => b.length - a.length)
  .join("|")})`;
const HALF =
  "(?: ?(am|pm)\\b| (in the morning|in the afternoon|in the evening|at night|tonight)\\b)?";
/** Words that make a bare number after them a time. */
const AT =
  "(?:at|from|before|by|until|till|after|around|about|starts?|begins?|is)";
const TIME = new RegExp(
  [
    `\\b(half|quarter|ten|twenty|five) (past|to) (${HOUR})${HALF}`,
    `\\b(\\d{1,2})h(\\d{2})${HALF}`,
    `\\b(${HOUR})(?: (${MINUTE}))?${HALF}(?![a-z0-9])`,
    "\\b(noon|midday|midnight)\\b",
  ].join("|"),
  "g",
);

export interface Clock {
  /** Minutes on a twelve-hour face. */
  face: number;
  half: "am" | "pm" | null;
  /** Where it stands in `plainTimes`. */
  from: number;
  to: number;
}
/** Lower case, "6:30" as "6h30", "p.m." as "pm", nothing but words between spaces. */
export const plainTimes = (text: string) =>
  text
    .toLowerCase()
    .replace(/\b([ap])\.\s?m\b\.?/g, "$1m")
    .replace(/\b(\d{1,2})\s?[:.]\s?(\d{2})(?!\d)/g, "$1h$2")
    .replace(/\bo['’]clock\b/g, "o clock")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const partOf = (short?: string, long?: string): Clock["half"] =>
  short
    ? (short as "am" | "pm")
    : long
      ? long === "in the morning"
        ? "am"
        : "pm"
      : null;

/** Every time in a text already run through `plainTimes`. A bare number needs a word before it. */
export function clocksIn(text: string): Clock[] {
  return [...text.matchAll(TIME)].flatMap((found): Clock[] => {
    const at = { from: found.index, to: found.index + found[0].length };
    const [, part, way, past, h1, l1, digits, minutes, h2, l2] = found;
    const [, , , , , , , , , , word, more, h3, l3, name] = found;
    if (name)
      return [{ face: 0, half: name === "midnight" ? "am" : "pm", ...at }];
    const hourOf = (value: string) =>
      /^\d/.test(value) ? Number(value) : HOURS.indexOf(value) + 1;
    const make = (hour: number, minute: number, half: Clock["half"]) =>
      hour > 24 || minute > 59
        ? []
        : [
            {
              face: ((((hour % 12) * 60 + minute) % 720) + 720) % 720,
              half: half ?? (hour > 12 ? "pm" : null),
              ...at,
            },
          ];
    if (way) {
      const step =
        part === "half" ? 30 : part === "quarter" ? 15 : MINUTES[part];
      const hour = hourOf(past);
      return way === "past"
        ? make(hour, step, partOf(h1, l1))
        : make((hour + 11) % 12, 60 - step, partOf(h1, l1));
    }
    if (digits) return make(Number(digits), Number(minutes), partOf(h2, l2));
    const half = partOf(h3, l3);
    const led = new RegExp(`\\b${AT} $`).test(text.slice(0, found.index));
    return half || more === "o clock" || led
      ? make(hourOf(word), more ? MINUTES[more] : 0, half)
      : [];
  });
}
/**
 * "上午 6:30", "下午 1:00", "中午 12:00", as people say it. "12 p.m." is noon and "12 a.m." is
 * midnight. Without a half the time alone.
 */
export function clockZh(
  time: Pick<Clock, "face" | "half">,
  half: Clock["half"] = time.half,
): string {
  const { face } = time;
  if (!half) return ` ${faceText(time)}`;
  const part =
    half === "am"
      ? face < 60
        ? face
          ? "凌晨"
          : "午夜"
        : face < 300
          ? "凌晨"
          : "上午"
      : face < 60
        ? "中午"
        : face < 360
          ? "下午"
          : "晚上";
  return `${part} ${half === "am" && face < 60 ? faceText(time).replace("12", "0") : faceText(time)}`;
}
/** "6:30" */
export const faceText = ({ face }: Pick<Clock, "face">) =>
  `${Math.floor(face / 60) || 12}:${String(face % 60).padStart(2, "0")}`;
