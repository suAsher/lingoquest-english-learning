/** Writes dist/legal/terms.html and dist/legal/privacy.html from src/legal/content.ts. */
import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const bundled = await build({
  entryPoints: [resolve(root, "src/legal/content.ts")],
  bundle: true,
  format: "esm",
  platform: "neutral",
  write: false,
});
const { legalDocuments, PUBLIC_FEEDBACK_URL } = await import(
  `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString("base64")}`
);
const escape = (text) =>
  text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// The contact line is filled in by the page from /api/config, so the owner edits it in one place.
const contact = `<span data-contact><a href="${escape(PUBLIC_FEEDBACK_URL)}" rel="noreferrer">项目公开反馈</a>（请勿提交个人信息、密码或找回码）</span>`;

mkdirSync(resolve(root, "dist/legal"), { recursive: true });
for (const [name, doc] of Object.entries(legalDocuments)) {
  const body = doc.sections
    .map(
      (section) =>
        `<h2>${escape(section.heading)}</h2>\n${section.paragraphs
          .map((p) => `<p>${escape(p).replace("{contact}", contact)}</p>`)
          .join("\n")}`,
    )
    .join("\n");
  writeFileSync(
    resolve(root, `dist/legal/${name}.html`),
    `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(doc.title)}</title>
<style>
  body { margin: 0; background: #f5f7fb; color: #1c2440; font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; line-height: 1.8; }
  main { max-width: 760px; margin: 0 auto; padding: 24px 16px 64px; }
  article { background: #fff; border-radius: 18px; padding: 24px 20px; }
  h1 { font-size: 24px; margin: 0 0 4px; } h2 { font-size: 17px; margin: 24px 0 6px; }
  p { overflow-wrap: anywhere; margin: 6px 0; color: #34405e; } small, a { color: #3f5efb; }
</style>
</head>
<body>
<main>
<p><a href="/">← 返回 LingoQuest</a></p>
<article>
<h1>${escape(doc.title)}</h1>
<small>更新日期：${escape(doc.updated)}</small>
${body}
</article>
</main>
<script src="/legal/contact.js"></script>
</body>
</html>
`,
  );
}
writeFileSync(
  resolve(root, "dist/legal/contact.js"),
  `fetch("/api/config").then(function (r) { return r.json(); }).then(function (j) {
  if (!j || !j.data || typeof j.data.contact !== "string") return;
  var text = j.data.contact.trim() || "暂未公开";
  var project = ${JSON.stringify(PUBLIC_FEEDBACK_URL)};
  if (text === project || text.startsWith(project + " ")) return;
  document.querySelectorAll("[data-contact]").forEach(function (el) { el.textContent = text; });
}).catch(function () {});
`,
);
process.stdout.write("Built legal pages: terms, privacy.\n");
