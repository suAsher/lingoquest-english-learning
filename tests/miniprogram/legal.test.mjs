import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

const require = createRequire(import.meta.url);
const core = require("../../miniprogram/lib/core.js");
const url = "https://github.com/suAsher/lingoquest-english-learning/issues";
const label = "项目公开反馈（请勿提交个人信息、密码或找回码）";
const source = readFileSync(
  new URL("../../miniprogram/pages/legal/index.js", import.meta.url),
  "utf8",
);

// Each page gets its own wx and API fixture, with no network or global storage.
async function open(doc, contact) {
  const writes = [];
  let page;
  const api = {
    request(path) {
      assert.equal(path, "/api/config");
      return contact instanceof Error
        ? Promise.reject(contact)
        : Promise.resolve({ contact });
    },
  };
  runInNewContext(source, {
    require(path) {
      if (path === "../../lib/api") return api;
      if (path === "../../lib/copy") return (text) => writes.push(text);
      assert.equal(path, "../../lib/core");
      return core;
    },
    Page(options) {
      page = {
        ...options,
        setData(patch) {
          Object.assign(this.data, patch);
        },
      };
    },
    wx: {
      setNavigationBarTitle() {},
    },
  });
  await page.onLoad({ doc });
  assert.equal(page.data.doc.title, core.legalDocuments[doc].title);
  assert.equal(page.data.privacy, doc === "privacy");
  const text = page.data.doc.sections.flatMap((s) => s.paragraphs).join("\n");
  assert.deepEqual(writes, []);
  return { page, text, writes };
}

for (const doc of ["privacy", "terms"]) {
  test(`${doc} shows public feedback on configured and unavailable origins and copies only on tap`, async () => {
    for (const contact of [url, url + " （公开问题区）", new Error("domain list")]) {
      const { page, text, writes } = await open(doc, contact);
      assert.ok(text.includes(label));
      assert.ok(!text.includes(url));
      assert.equal(page.data.publicFeedback, true);
      page.copyFeedback();
      assert.deepEqual(writes, [url]);
    }
  });

  test(`${doc} preserves empty and alternative plain-text contacts`, async () => {
    for (const contact of ["", "用户支持 $&", "https://example.test/support", url + "-other"]) {
      const { page, text, writes } = await open(doc, contact);
      assert.ok(text.includes(contact || "暂未公开"));
      assert.ok(!text.includes(label));
      assert.equal(page.data.publicFeedback, false);
      page.copyFeedback();
      assert.deepEqual(writes, []);
    }
  });
}

test("terms and privacy say where AI conversation is offered", async () => {
  const { text: terms } = await open("terms", "");
  assert.ok(terms.includes("只在网页版提供。微信小程序不提供人工智能功能，小程序里的拆句讲解都是事先写好的"));
  assert.ok(terms.includes("AI 生成"));
  const { text: privacy } = await open("privacy", "");
  assert.ok(privacy.includes("仅在你使用 AI 口语对话时收集"));
  assert.ok(privacy.includes("DeepSeek"));
  assert.ok(privacy.includes("本站不保存句子和分析结果"));
});
