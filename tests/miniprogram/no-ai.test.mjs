import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";

// WeChat rejected 0.28.9 because its reviewer opened the AI conversation page by path. The
// server switch only hid the entry. An individual owner may not publish generative AI, so
// nothing of it may ship in the package, linked or not.
const require = createRequire(import.meta.url);
const root = new URL("../../miniprogram/", import.meta.url);
const config = JSON.parse(readFileSync(new URL("app.json", root), "utf8"));
const pages = [
  ...config.pages,
  ...config.subPackages.flatMap((part) =>
    part.pages.map((page) => `${part.root}/${page}`),
  ),
];

test("every page folder is declared, and none is an AI page", () => {
  for (const page of pages)
    assert.ok(existsSync(new URL(`${page}.wxml`, root)), `${page} is missing`);
  const declared = new Set(pages.map((page) => page.split("/")[1]));
  for (const folder of readdirSync(new URL("pages/", root), {
    withFileTypes: true,
  }))
    if (folder.isDirectory())
      assert.ok(declared.has(folder.name), `pages/${folder.name} is unused`);
  assert.ok(!declared.has("ai") && !declared.has("chat"));
});

test("no page offers or calls AI conversation", () => {
  const files = readdirSync(root, { recursive: true }).filter(
    (name) => /\.(js|json|wxml)$/.test(name) && !name.includes("node_modules"),
  );
  assert.ok(files.length > pages.length);
  for (const name of files) {
    const text = readFileSync(new URL(name, root), "utf8");
    assert.doesNotMatch(text, /roleplay/i, name);
    // The legal page says that the feature is not offered here. The core holds that same text
    // and an episode whose subject is AI.
    if (/\.(wxml|json)$/.test(name) && !name.startsWith("pages/legal/"))
      assert.doesNotMatch(text, /\bAI\b|人工智能|大模型/, name);
  }
  assert.ok(!("roleplayScenarios" in require("../../miniprogram/lib/core.js")));
});
