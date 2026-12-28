import type { Learning } from "./types";

export function yuanToCents(input: string): number {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(input.trim());
  if (!match) throw new Error("金额请填写非负数字，最多两位小数。");
  const cents =
    Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) throw new Error("金额超出可支持范围。");
  return cents;
}
export const money = (cents: number) => `¥${(cents / 100).toFixed(2)}`;
export const dateText = (value?: string | null) =>
  value ? new Date(value).toLocaleString("zh-CN") : "—";
/** "3 天前" says more at a glance than a date. */
export function agoText(value: string | null | undefined, now = new Date()) {
  if (!value) return "还没有";
  const minutes = Math.floor((+now - Date.parse(value)) / 60_000);
  if (minutes < 1) return "刚刚";
  if (minutes < 60) return `${minutes} 分钟前`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} 小时前`;
  return `${Math.floor(minutes / 1440)} 天前`;
}
export const roleNames: Record<string, string> = {
  user: "学习者",
  support: "客服",
  admin: "运营管理员",
  superadmin: "所有者",
};
export const statusNames: Record<string, string> = {
  active: "正常",
  pending: "待处理",
  pending_activation: "待激活",
  invited: "待激活",
  disabled: "已禁用",
  deleted: "已删除",
  submitted: "待核款",
  paid: "已到账",
  rejected: "未通过",
  cancelled: "已取消",
  refunded: "已记录退款",
};
export function errorText(error: unknown) {
  return error instanceof Error
    ? error.message
    : "操作未完成，请检查网络后重试。";
}
export function safeDetails(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(safeDetails);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .filter(
          ([key]) =>
            !/password|token|secret|otp|recovery|csrf|cookie/i.test(key),
        )
        .map(([key, item]) => [key, safeDetails(item)]),
    );
  return value;
}
export const learningText = ({
  days,
  words,
  episodes,
  texts,
  questions,
}: Learning) =>
  `学习 ${days} 天，单词 ${words} 个，听过 ${episodes} 集，读过 ${texts} 篇，答过 ${questions} 题`;
export function summarizeProgress(data: {
  revision?: number;
  progress?: Record<string, unknown> | null;
}): string[] {
  if (!data.progress) return ["尚无上传的学习记录"];
  const progress = data.progress;
  return [
    `云端版本：${data.revision ?? 0}`,
    ...(typeof progress.xp === "number" && progress.xp > 0
      ? [`累计经验：${progress.xp}`]
      : []),
    // The next three belong to the early web lessons. Most accounts never used them.
    ...(Array.isArray(progress.completedLessons) &&
    progress.completedLessons.length
      ? [`已完成课程：${progress.completedLessons.length} 节`]
      : []),
    ...(progress.history &&
    typeof progress.history === "object" &&
    Object.keys(progress.history).length
      ? [`早期网页课程的学习日：${Object.keys(progress.history).length} 天`]
      : []),
    ...(progress.reviews &&
    typeof progress.reviews === "object" &&
    Object.keys(progress.reviews).length
      ? [`复习卡片：${Object.keys(progress.reviews).length} 张`]
      : []),
  ];
}
export function downloadJson(value: unknown, filename: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
