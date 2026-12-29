import { chromium } from "@playwright/test"; import { pathToFileURL } from "node:url"; import { rmSync, writeFileSync } from "node:fs"; import { resolve } from "node:path";
const [out, height, cols, ...files] = process.argv.slice(2);
const html = `<body style="margin:0;padding:10px;background:#777;font:15px sans-serif;color:#fff;display:grid;gap:12px;grid-template-columns:repeat(${cols},max-content)">` + files.map((f) => `<figure style="margin:0"><figcaption>${f.split("/").pop()}</figcaption><img height="${height}" src="${pathToFileURL(resolve(f))}"></figure>`).join("") + "</body>";
const page0 = resolve(out) + ".html"; writeFileSync(page0, html);
const b = await chromium.launch({ channel: "chrome" }); const p = await b.newPage({ viewport: { width: 1800, height: 900 } }); await p.goto(pathToFileURL(page0).href); await p.waitForTimeout(400);
const box = await p.evaluate(() => [Math.max(...[...document.querySelectorAll("figure")].map((e) => e.getBoundingClientRect().right)) + 10, document.body.scrollHeight]); await p.setViewportSize({ width: Math.ceil(box[0]), height: 900 }); await p.screenshot({ path: out, fullPage: true }); await b.close(); rmSync(page0);
