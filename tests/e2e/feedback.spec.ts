import { test, expect } from "@playwright/test";
import { PUBLIC_FEEDBACK_URL } from "../../src/legal/content";

for (const doc of ["privacy", "terms"]) {
  test(`${doc} offers a safe public feedback link without a live API`, async ({
    page,
  }) => {
    await page.route("**/api/config", (route) => route.abort());
    await page.goto(`/legal/${doc}.html`);
    const contact = page.locator("[data-contact]");
    const link = contact.getByRole("link", { name: "项目公开反馈" });
    await expect(link).toHaveAttribute("href", PUBLIC_FEEDBACK_URL);
    await expect(link).toHaveAttribute("rel", "noreferrer");
    await expect(contact).toContainText("请勿提交个人信息、密码或找回码");
    expect(
      await page.evaluate(() => document.body.scrollWidth <= innerWidth),
    ).toBe(true);
  });
}

test("configured non-project contacts remain plain text", async ({ page }) => {
  const contact = page.locator("[data-contact]");
  for (const text of ["", PUBLIC_FEEDBACK_URL + "-other"]) {
    await page.route("**/api/config", (route) =>
      route.fulfill({ json: { data: { contact: text } } }),
    );
    await page.goto("/legal/privacy.html");
    await expect(contact).toHaveText(text || "暂未公开");
    await expect(contact.getByRole("link")).toHaveCount(0);
  }
});
