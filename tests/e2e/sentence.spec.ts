import { expect, test } from "@playwright/test";

test("every prepared sentence opens, lights up both ways and fits the screen", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() =>
    localStorage.setItem("lingoquest.start", "skip"),
  );
  await page.goto("/#/sentence");
  await expect(page.getByRole("heading", { name: "中英拆句" })).toBeVisible();
  const sentences = await page
    .locator(".sentence-lessons strong")
    .allTextContents();
  expect(sentences).toHaveLength(60);
  for (const sentence of sentences) {
    await page.getByLabel(/你想说的中文/).fill(sentence);
    await page.getByRole("button", { name: "翻译并拆解" }).click();
    await expect(page.locator(".sentence-zh")).toHaveText(sentence);
    await page.getByRole("button", { name: "深入学", exact: true }).click();
    const seen = await page.evaluate(async () => {
      const all = () => [
        ...document.querySelectorAll<HTMLButtonElement>(".sentence-block"),
      ];
      const silent: string[] = [];
      for (let i = 0; i < all().length; i += 1) {
        const block = all()[i];
        const own = block.closest(".sentence-row")!.getAttribute("lang");
        block.click();
        await new Promise((done) => requestAnimationFrame(done));
        const pairs = all().filter((item) =>
          /is-pair|is-kin/.test(item.className),
        );
        const text = document.querySelector(".sentence-detail")!.textContent!;
        const wrongSide = pairs.some(
          (item) => item.closest(".sentence-row")!.getAttribute("lang") === own,
        );
        // Either something lights up, or it says that there is no counterpart.
        if (wrongSide || (!pairs.length && !/没有对应的词/.test(text)))
          silent.push(block.textContent!);
        all()[i].click();
        await new Promise((done) => requestAnimationFrame(done));
      }
      return {
        silent,
        wide: document.documentElement.scrollWidth - innerWidth,
      };
    });
    expect(seen, sentence).toEqual({ silent: [], wide: 0 });
    await page.getByRole("button", { name: "换一句" }).click();
  }
  expect(errors).toEqual([]);
});
