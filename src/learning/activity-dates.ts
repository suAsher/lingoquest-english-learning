/** Store the local day on completion, independent of later visits and timezone changes. */
export function localDate(date = new Date()): string {
  if (!Number.isFinite(date.getTime())) throw new Error("日期无效。");
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function parseDay(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  )
    throw new Error("学习日期无效，请保留备份后重试。");
  return value;
}
export const addActivityDay = (days: string[] = [], day: string) =>
  [...new Set([...days, day])].sort().slice(-3650);

export function parseActivityDays(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 3650)
    throw new Error("学习日期记录无效。");
  return [...new Set(value.map(parseDay))].sort();
}
