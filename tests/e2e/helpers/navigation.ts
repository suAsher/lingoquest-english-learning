import { type Page } from "@playwright/test";

/** Navigate through the main tabs, the home page's extra practice tiles, and retained learning tools. */
export async function historicalSettings(page: Page) {
  const details = page
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: "历史学习与设置" }) });
  if ((await details.count()) && (await details.getAttribute("open")) === null)
    await details.locator("summary").click();
}
export async function currentXP(page: Page): Promise<string> {
  return page.evaluate(() => {
    const id =
      sessionStorage.getItem("lingoquest.profile.current") ?? "default";
    const stem =
      id === "default"
        ? "lingoquest.progress.v"
        : `lingoquest.profile.${id}.progress.v`;
    for (let version = 12; version >= 1; version--) {
      const raw = localStorage.getItem(stem + version);
      if (raw !== null) return String(JSON.parse(raw).xp);
    }
    return "0";
  });
}
/** Device-only learners. Since 0.27.1 a visitor's avatar leads to sign-in instead. */
export async function openLearners(page: Page) {
  await navigate(page, "我的");
  await historicalSettings(page);
  await page
    .getByRole("button", { name: "切换学习档案", exact: true })
    .first()
    .click();
}
export async function learnerName(page: Page): Promise<string> {
  return page.evaluate(() => {
    const id =
      sessionStorage.getItem("lingoquest.profile.current") ?? "default";
    const key =
      id === "default"
        ? "lingoquest.progress.v12"
        : `lingoquest.profile.${id}.progress.v12`;
    return JSON.parse(localStorage.getItem(key) ?? "{}").name ?? "旅行者";
  });
}
export async function navigate(page: Page, name: string) {
  const direct: Record<string, string> = {
    今日探索: "发现",
    随心刷: "发现",
    冒险: "今天",
    我的成长: "我的",
  };
  const tools: Record<string, string> = {
    开口计划: "分级课程",
    练习: "分级课程",
  };
  if (
    [
      "记忆背包",
      "口语角",
      "冒险地图",
      "开口计划",
      "练习",
      "分级课程",
      "今日路线",
    ].includes(name)
  ) {
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: /^我的/ })
      .click();
    await page
      .getByRole("button", {
        name: new RegExp(`^${tools[name] ?? name}(?:$| ·)`),
        exact: false,
      })
      .click();
    return;
  }
  const target = direct[name] ?? name;
  // Since 0.20 the short-video feed and expression review open from "今天 → 更多练习".
  const tiles: Record<string, RegExp> = {
    发现: /^短视频/,
    复习: /^表达复习/,
  };
  if (tiles[target]) {
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: /^今天/ })
      .click();
    await page.getByRole("button", { name: tiles[target] }).click();
    return;
  }
  await page
    .getByRole("navigation", { name: "主导航" })
    .getByRole("button", { name: new RegExp(`^${target}`) })
    .click();
  if (name === "我的成长") await historicalSettings(page);
}
export async function legacyHome(page: Page) {
  if (await page.locator(".harbor-home").count()) return;
  await navigate(page, "我的");
  await page.getByRole("button", { name: "课程与游戏", exact: true }).click();
}
export async function morePractice(page: Page) {
  await legacyHome(page);
  const details = page.locator(".harbor-home-more");
  if ((await details.getAttribute("open")) === null)
    await details.locator("summary").click();
}
export async function legacyMode(page: Page, name: string) {
  const tab = page.getByRole("tab", { name: new RegExp(name) });
  if (!(await tab.isVisible().catch(() => false))) await morePractice(page);
  await page.getByRole("tab", { name: new RegExp(name) }).click();
}

export async function discoveryControls(page: Page) {
  const details = page
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: "主题与学习阶段" }) });
  if ((await details.count()) && (await details.getAttribute("open")) === null)
    await details.locator("summary").click();
}

/** The single-turn catalog remains available beneath the continuous-conversation entry. */
export async function basicPractice(page: Page) {
  // The catalog now sits inside the home page's collapsible legacy section: match the
  // details element whose own summary carries the label, not its ancestor.
  const details = page.locator("details").filter({
    has: page.locator(":scope > summary", {
      hasText: "单句练习与12个基础单元",
    }),
  });
  if ((await details.count()) && (await details.getAttribute("open")) === null)
    await details.locator(":scope > summary").click();
}

export async function conversationCatalog(page: Page) {
  const details = page.locator(".conversation-catalog");
  if ((await details.count()) && (await details.getAttribute("open")) === null)
    await details.locator(":scope > summary").click();
}
export async function basicReview(page: Page) {
  const details = page.locator("details").filter({
    has: page.locator("summary", { hasText: "基础单元的到期复习" }),
  });
  if ((await details.count()) && (await details.getAttribute("open")) === null)
    await details.locator(":scope > summary").click();
}
