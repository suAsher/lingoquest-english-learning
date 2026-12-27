import { test, expect } from "@playwright/test";

test("a first visit, a reload, a script and tomorrow's role reversal", async ({
  page,
}, info) => {
  await page.clock.setFixedTime(new Date(2026, 11, 12, 12));
  await page.goto("/");
  const first = page.getByRole("button", { name: /先试一句/ });
  await expect(first).toBeVisible();
  await page.screenshot({
    path: info.outputPath("today.png"),
    animations: "disabled",
  });
  await first.click();
  await page.getByRole("button", { name: "不方便听？看原句" }).click();
  await expect(page.getByText("Yes. I'm a little nervous.")).toBeVisible();
  await page.getByRole("button", { name: "非常兴奋" }).click();
  await expect(page.getByText("轮到你了")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /继续练这一句/ }).click();
  await page.getByRole("button", { name: "收藏，明天练" }).click();
  await expect(page.getByRole("button", { name: "已收藏" })).toBeDisabled();
  await page.getByLabel("我的回答").fill("I'm excited.");
  await page.getByRole("button", { name: "看看一种说法" }).click();
  await page.screenshot({ path: info.outputPath("starter.png") });
  await page.getByRole("button", { name: "我已练过，查看小结" }).click();
  // With an answer of one's own, the summary offers it beside the sample.
  await expect(
    page.getByRole("button", { name: "用我的回答写讲稿" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "看范文，写讲稿" }).click();
  await expect(page.getByLabel("英文原稿")).toHaveValue(
    /Thanks for showing me around/,
  );
  await page.getByRole("button", { name: "保存讲稿", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "第一天见同事" }),
  ).toBeVisible();
  await page.clock.setFixedTime(new Date(2026, 11, 13, 12));
  await page.goto("/");
  await page.reload();
  await expect(
    page.getByRole("button", { name: /nervous.*现在练/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /换个角色再说一次/ }).click();
  await expect(page.getByText(/今天你是老同事/)).toBeVisible();
  await expect(page.getByText(/Let me show you/)).toHaveCount(0);
  await page.getByRole("button", { name: "看看一种说法" }).click();
  await page.getByRole("button", { name: "我已练过，查看小结" }).click();
  await page.getByRole("button", { name: "读《新同事》" }).click();
  await expect(page.getByRole("heading", { name: "新同事" })).toBeVisible();
});

test("quiet reading completes comprehension without a microphone", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.getByRole("button", { name: /分级朗读：读/ }).click();
  await page.getByRole("button", { name: "开始精读" }).click();
  await page.getByRole("button", { name: "读懂了，做 2 道题" }).click();
  await page.getByLabel("七点四十五分").check();
  await page.getByLabel("带一把伞").check();
  await page.getByRole("button", { name: "核对答案" }).click();
  await page.getByRole("button", { name: "安静精读，稍后补朗读" }).click();
  await expect(page.getByLabel("精读小结")).toContainText("答对 2/2");
  await page.screenshot({
    path: info.outputPath("quiet.png"),
    animations: "disabled",
  });
  await page
    .getByRole("navigation", { name: "主导航" })
    .getByRole("button", { name: /^今天/ })
    .click();
  await expect(page.getByText("精读已完成 · 待补朗读")).toBeVisible();
  await expect(page.getByText(/今天 1\/3/)).toBeVisible();
});

test("a newcomer answers one question and is practising with the next tap", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("asked")) {
      localStorage.removeItem("lingoquest.start");
      sessionStorage.setItem("asked", "1");
    }
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "能看懂到哪一句？" }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("welcome.png"),
    animations: "disabled",
  });
  await page.getByRole("button", { name: /put off the match/ }).click();
  await expect(page.getByRole("button", { name: /看原句/ })).toBeVisible();
  await page.reload();
  // The words begin where the answer said, and nothing is hidden.
  await expect(page.getByText("职场路线")).toBeVisible();
  await expect(page.getByText(/每周学 4 天就好|这周学了/)).toBeVisible();
});
