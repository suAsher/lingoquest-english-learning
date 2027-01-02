/**
 * English the learner wrote in practice and chose to keep. It lives on this device only:
 * it is not part of Progress, so it never reaches sync, backups or statistics.
 */
export interface KeptEntry {
  /** Where it was written, such as a scene or a pattern. */
  title: string;
  prompt: string;
  answer: string;
  sample: string;
  /** Which attempt it was and how it went, where attempts are counted. */
  mark?: string;
}
export interface KeptAnswer extends KeptEntry {
  /** When it was kept. Also identifies it. */
  at: string;
}
export interface KeptAnswers {
  /** "ask" explains where the text goes before the first one is kept. */
  mode: "ask" | "on" | "off";
  items: KeptAnswer[];
}

export const MAX_KEPT = 100;
export const MAX_KEPT_TEXT = 1000;
export const KEEP_NOTICE =
  "只存在这台设备，不会上传。可以在「我的成长」里随时删除。请不要写真实的公司信息、电话或密码。";
export const KEPT_UNREADABLE = "保留的回答无法读取，原数据没有改动。";

const FIELDS = ["at", "title", "prompt", "answer", "sample"] as const;

/** Throws on damaged data, so that nothing overwrites what is stored. */
export function parseKept(raw: string | null | undefined): KeptAnswers {
  if (!raw) return { mode: "ask", items: [] };
  try {
    const value = JSON.parse(raw) as KeptAnswers;
    if (
      ["ask", "on", "off"].includes(value.mode) &&
      Array.isArray(value.items) &&
      value.items.every(
        (item) =>
          FIELDS.every((field) => typeof item[field] === "string") &&
          ["undefined", "string"].includes(typeof item.mark),
      )
    )
      return { mode: value.mode, items: value.items };
  } catch {
    // Reported below, like any other unreadable value.
  }
  throw new Error(KEPT_UNREADABLE);
}

const same = (a: KeptEntry, b: KeptEntry) =>
  a.title === b.title && a.prompt === b.prompt && a.answer === b.answer;

const clean = (entry: KeptEntry): KeptEntry => ({
  title: entry.title,
  prompt: entry.prompt,
  answer: entry.answer.trim(),
  sample: entry.sample,
  ...(entry.mark ? { mark: entry.mark } : {}),
});

/** What the learner reads. The name in the file stays, or an old answer would count as a new one. */
export const keptTitle = (title: string) => title.replace(/^新情境/, "新情景");

export const isKept = (state: KeptAnswers, entry: KeptEntry) =>
  state.items.some((item) => same(item, clean(entry)));

/** Newest first. Old ones are never dropped to make room. */
export function keepAnswer(
  state: KeptAnswers,
  entry: KeptEntry,
  now = new Date().toISOString(),
): KeptAnswers {
  const next = clean(entry);
  if (state.mode === "off" || !next.answer) return state;
  if (next.answer.length > MAX_KEPT_TEXT)
    throw new Error(`一条最多保留 ${MAX_KEPT_TEXT} 个字符。`);
  if (isKept(state, next)) return { ...state, mode: "on" };
  if (state.items.length >= MAX_KEPT)
    throw new Error(
      `已经保留了 ${MAX_KEPT} 条，请先到「我的成长」删掉不需要的。`,
    );
  let at = now;
  while (state.items.some((item) => item.at === at))
    at = new Date(Date.parse(at) + 1).toISOString();
  return { mode: "on", items: [{ at, ...next }, ...state.items] };
}

export const removeKept = (state: KeptAnswers, at: string): KeptAnswers => ({
  ...state,
  items: state.items.filter((item) => item.at !== at),
});

/** Turning it back on explains again. What was kept earlier stays until it is deleted. */
export const allowKeeping = (state: KeptAnswers, on: boolean): KeptAnswers => ({
  ...state,
  mode: on ? "ask" : "off",
});
