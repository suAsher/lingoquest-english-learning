// 截图：node design-lab/shared/shoot.mjs a|b|c [宽x高,…] [路由,…] [输出目录]
// 默认 375x812，全部路由；存到 design-lab/screenshots/variant-x/。同时报告横向溢出、过小的点击区和脚本错误。
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const lab = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const [variant, sizes = "375x812", routes = "today-first,today,today-done,listen,listen-answered,listen-retry,word,word-answered,done,growth", dir] = process.argv.slice(2);
const out = dir ? resolve(dir) : resolve(lab, "screenshots", `variant-${variant}`);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
for (const size of sizes.split(",")) {
  const [width, height] = size.split("x").map(Number);
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  page.on("pageerror", (error) => console.log("脚本错误", error.message));
  page.on("requestfailed", (request) => /^file/.test(request.url()) && console.log("文件缺失", request.url().slice(-80)));
  for (const route of routes.split(",")) {
    await page.goto(pathToFileURL(resolve(lab, `variant-${variant}/index.html`)).href + `?still=1#${route}`);
    await page.reload();
    await page.waitForTimeout(350);
    const report = await page.evaluate(() => {
      const small = [...document.querySelectorAll("button,a,[role=button],[role=tab],[role=radio],input,summary")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 44 || r.width < 44); }).map((e) => `${(e.getAttribute("aria-label") || e.textContent).trim().slice(0, 14)}(${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)})`);
      return { over: document.documentElement.scrollWidth - innerWidth, height: document.documentElement.scrollHeight, small };
    });
    const name = `${route}-${width}x${height}`;
    await page.screenshot({ path: resolve(out, `${name}.png`) });
    if (report.height > height + 4) await page.screenshot({ path: resolve(out, `${name}-full.png`), fullPage: true });
    console.log(name, `页高 ${report.height}`, report.over > 0 ? `横向溢出 ${report.over}px` : "", report.small.length ? `点击区小于 44：${report.small.slice(0, 6).join(" ")}` : "");
  }
  await page.close();
}
await browser.close();
