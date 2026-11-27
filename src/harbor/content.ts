import type { HarborEquipment, HarborRun } from "./types";
export const harborEquipment: {
  id: HarborEquipment;
  name: string;
  description: string;
  tradeoff: string;
}[] = [
  {
    id: "multishot",
    name: "分裂箭",
    description: "游侠每次射出三支箭，覆盖三路。",
    tradeoff: "每支箭伤害降低，擅长分散敌群。",
  },
  {
    id: "burn",
    name: "灼烧火种",
    description: "法师引燃目标附近敌人，持续造成伤害。",
    tradeoff: "没有额外减速，适合密集敌群。",
  },
  {
    id: "chain",
    name: "连锁寒冰",
    description: "寒冰在三路之间跳跃，减速所有在场敌人。",
    tradeoff: "冰系直接伤害较低，用时间换输出。",
  },
];
export const requestLine = (run: Pick<HarborRun, "quantity" | "gate">) =>
  `We need ${run.quantity === 2 ? "two" : "three"} repair kits for the ${run.gate} gate.`;
export const orderExample = (run: Pick<HarborRun, "quantity">) =>
  `I'd like ${run.quantity === 2 ? "two" : "three"} repair kits, please.`;
export const answerExample = (run: Pick<HarborRun, "quantity" | "gate">) =>
  `${run.quantity === 2 ? "Two" : "Three"} repair kits for the ${run.gate} gate.`;
export const normalizeHarborEnglish = (value: string) =>
  value
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[^a-z0-9' ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
export function matchesOrder(value: string, quantity: 2 | 3) {
  const n = normalizeHarborEnglish(value);
  const q = quantity === 2 ? "two" : "three";
  return [
    `i'd like ${q} repair kits please`,
    `i would like ${q} repair kits please`,
    `can i have ${q} repair kits please`,
    `${q} repair kits please`,
    `i need ${q} repair kits please`,
  ].includes(n);
}
export function matchesAnswer(value: string, run: HarborRun) {
  const q = run.quantity === 2 ? "two" : "three";
  const n = normalizeHarborEnglish(value);
  return [
    `${q} repair kits for the ${run.gate} gate`,
    `i delivered ${q} repair kits to the ${run.gate} gate`,
  ].includes(n);
}
