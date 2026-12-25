import { test, expect, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { installScriptSpeech, speechState } from "./helpers/script-media";

const AUDIT = "docs/design-audits/2026-11-11-personal-scripts";
const PASSWORD = "Local-only script practice river 2026!";
const TEXT =
  "I enjoy learning English. I work with our customers. Thank you for listening.";
const study = { sentenceChecks: [], focusSentences: [], attempts: [] };

async function openStudio(page: Page) {
  const heading = page.getByRole("heading", { name: "我的讲稿", exact: true });
  const entry = page
    .getByRole("button", { name: "我的讲稿", exact: true })
    .first();
  await expect(heading.or(entry).first()).toBeVisible();
  if (!(await heading.isVisible())) await entry.click();
  await expect(heading).toBeVisible();
}
async function createScript(page: Page, title: string, text = TEXT) {
  await page.getByRole("button", { name: "新建讲稿", exact: true }).click();
  await page.getByLabel("讲稿标题", { exact: true }).fill(title);
  await page.getByLabel("英文原稿", { exact: true }).fill(text);
  await page.getByRole("button", { name: "保存讲稿", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
}
async function screenshot(page: Page, name: string, mobile = false) {
  await page.setViewportSize(
    mobile ? { width: 390, height: 844 } : { width: 1440, height: 1080 },
  );
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    )
    .toBeLessThanOrEqual(0);
  mkdirSync(AUDIT, { recursive: true });
  if (mobile)
    await page.screenshot({
      path: `${AUDIT}/${name}-mobile-viewport.png`,
      fullPage: false,
      animations: "disabled",
    });
  await page.screenshot({
    path: `${AUDIT}/${name}-${mobile ? "mobile" : "desktop"}.png`,
    fullPage: true,
    animations: "disabled",
  });
}
/** The account name for an address made from a prefix and the current time. */
const handle = (email: string) => {
  const [prefix, stamp] = email.split("@")[0].split(/-(?=\d+$)/);
  return `${prefix.replace(/\W/g, "_").slice(0, 8)}_${stamp.slice(-8)}`;
};
async function register(page: Page, email: string, name: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "登录 / 注册", exact: true }).click();
  await page.getByRole("tab", { name: "注册", exact: true }).click();
  await page.getByLabel("账号名", { exact: true }).fill(handle(email));
  await page.getByLabel("昵称（可不填）", { exact: true }).fill(name);
  await page.getByLabel("设置密码", { exact: true }).fill(PASSWORD);
  await page.getByRole("checkbox", { name: /我已阅读并同意/ }).check();
  await page.getByRole("button", { name: "创建账号", exact: true }).click();
  await page.getByRole("checkbox", { name: /保存/ }).check();
  await page.getByRole("button", { name: /进入学习|继续|完成/ }).click();
  await expect(page.getByText("云端已同步", { exact: true })).toBeVisible();
}
async function login(page: Page, email: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "登录 / 注册", exact: true }).click();
  await page.getByLabel("账号", { exact: true }).fill(handle(email));
  await page.getByLabel("密码", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.getByText("云端已同步", { exact: true })).toBeVisible();
}
async function api(
  page: Page,
  path: string,
  method = "GET",
  body?: unknown,
  headers: Record<string, string> = {},
) {
  return page.evaluate(
    async ({ path, method, body, overrides }) => {
      const session = (await (await fetch("/api/session")).json()).data;
      const result = await fetch(path, {
        method,
        headers: {
          "X-LingoQuest-Request": "1",
          ...(session.user ? { "X-Account-Id": session.user.id } : {}),
          ...(session.csrfToken ? { "X-CSRF-Token": session.csrfToken } : {}),
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          ...overrides,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return {
        status: result.status,
        cache: result.headers.get("cache-control"),
        ...(await result.json()),
      };
    },
    { path, method, body, overrides: headers },
  );
}

test("guest script CRUD, export, recovery, plain text, and mobile layout", async ({
  page,
}) => {
  await page.goto("/");
  await openStudio(page);
  await createScript(page, "A short introduction");
  await screenshot(page, "sentence-practice");
  await screenshot(page, "sentence-practice", true);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出讲稿", exact: true }).click();
  const download = await downloadPromise;
  const file = await download.path();
  expect(file).toBeTruthy();
  expect(readFileSync(file!, "utf8")).toContain(TEXT);
  await page.reload();
  await openStudio(page);
  await page
    .getByRole("button", {
      name: "打开讲稿：A short introduction",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: "编辑原稿", exact: true }).click();
  await page
    .getByLabel("讲稿标题", { exact: true })
    .fill("A clearer introduction");
  await page.getByRole("button", { name: "保存讲稿", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "A clearer introduction", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "删除讲稿", exact: true }).click();
  await page.getByRole("button", { name: "确认删除讲稿", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "打开讲稿：A clearer introduction",
      exact: true,
    }),
  ).toHaveCount(0);
  await page.getByLabel("导入讲稿 JSON", { exact: true }).setInputFiles(file!);
  await expect(page.getByLabel("英文原稿", { exact: true })).toHaveValue(TEXT);
  await page.getByRole("button", { name: "保存讲稿", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "A short introduction", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "编辑原稿", exact: true }).click();
  await page
    .getByLabel("讲稿标题", { exact: true })
    .fill('<img src=x onerror="alert(1)">');
  await page.getByRole("button", { name: "保存讲稿", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: '<img src=x onerror="alert(1)">',
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator(".script-studio img")).toHaveCount(0);
});

test("oversized script remains an editable recovery draft instead of being silently truncated", async ({
  page,
}) => {
  await page.goto("/");
  await openStudio(page);
  await page.getByRole("button", { name: "新建讲稿", exact: true }).click();
  await page.getByLabel("讲稿标题", { exact: true }).fill("Recover my draft");
  const oversized = "word ".repeat(1501);
  await page.getByLabel("英文原稿", { exact: true }).fill(oversized);
  await page.getByRole("button", { name: "保存讲稿", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(/1500|1,500/);
  await expect(page.getByLabel("英文原稿", { exact: true })).toHaveValue(
    oversized,
  );
  await page.getByLabel("英文原稿", { exact: true }).fill(TEXT);
  await page.getByRole("button", { name: "返回讲稿列表", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "恢复草稿：Recover my draft",
      exact: true,
    }),
  ).toBeVisible();
  await page.reload();
  await openStudio(page);
  await page
    .getByRole("button", { name: "恢复草稿：Recover my draft", exact: true })
    .click();
  await expect(page.getByLabel("英文原稿", { exact: true })).toHaveValue(TEXT);
  await page.getByRole("button", { name: "保存讲稿", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Recover my draft", exact: true }),
  ).toBeVisible();
});

test("sentence audio controls stop correctly and never turn text recognition into a pronunciation score", async ({
  page,
}) => {
  await installScriptSpeech(page);
  await page.goto("/");
  await openStudio(page);
  await createScript(page, "Practice with clear feedback");
  await page.getByRole("button", { name: "听这一句", exact: true }).click();
  await expect
    .poll(async () => (await speechState(page)).spoken.at(-1)?.text)
    .toBe("I enjoy learning English.");
  await expect(
    page.getByText("正在播放第 1 句", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "停止示范", exact: true }).click();
  await page.getByLabel("慢速播放", { exact: true }).check();
  await page.getByRole("button", { name: "听这一句", exact: true }).click();
  const spoken = (await speechState(page)).spoken;
  expect(spoken.at(-1)!.rate).toBeLessThan(spoken[0].rate);
  await page.getByRole("button", { name: "下一句", exact: true }).click();
  await page.getByRole("button", { name: "听这一句", exact: true }).click();
  await expect
    .poll(async () => (await speechState(page)).spoken.at(-1)?.text)
    .toBe("I work with our customers.");
  await page.getByRole("button", { name: "停止示范", exact: true }).click();
  await page.getByRole("button", { name: "听全文示范", exact: true }).click();
  await expect
    .poll(async () => (await speechState(page)).spoken.at(-1)?.text)
    .toBe("I enjoy learning English.");
  await page.evaluate(() =>
    (
      window as unknown as { __scriptSpeech: { finishSpeech(): void } }
    ).__scriptSpeech.finishSpeech(),
  );
  await expect
    .poll(async () => (await speechState(page)).spoken.at(-1)?.text)
    .toBe("I work with our customers.");
  await page.evaluate(() =>
    (
      window as unknown as { __scriptSpeech: { finishSpeech(): void } }
    ).__scriptSpeech.finishSpeech(),
  );
  await expect
    .poll(async () => (await speechState(page)).spoken.at(-1)?.text)
    .toBe("Thank you for listening.");
  await page.getByRole("button", { name: "停止示范", exact: true }).click();
  await page.getByRole("button", { name: "循环这一句", exact: true }).click();
  const beforeLoop = (await speechState(page)).spoken.length;
  await page.evaluate(() =>
    (
      window as unknown as { __scriptSpeech: { finishSpeech(): void } }
    ).__scriptSpeech.finishSpeech(),
  );
  await expect
    .poll(async () => (await speechState(page)).spoken.length)
    .toBe(beforeLoop + 1);
  await expect
    .poll(async () => (await speechState(page)).spoken.at(-1)?.text)
    .toBe("I work with our customers.");
  await page.getByRole("button", { name: "停止示范", exact: true }).click();
  await page
    .getByRole("button", { name: "转写与文字核对", exact: true })
    .click();
  await page
    .getByLabel("核对文字", { exact: true })
    .fill("I work with customers.");
  await page.getByRole("button", { name: "核对这段文字", exact: true }).click();
  const result = page.getByRole("region", {
    name: "文字核对结果",
    exact: true,
  });
  await expect(result).toContainText("疑似漏词 1");
  await expect(result).toContainText("手动文字核对");
  await expect(result).toContainText("文字一致不等于发音正确");
  await page.getByRole("button", { name: "清空文字", exact: true }).click();
  await page
    .getByLabel("我同意使用浏览器语音识别服务", { exact: true })
    .check();
  await page.getByRole("button", { name: "开始语音转写", exact: true }).click();
  await page.evaluate(() =>
    (
      window as unknown as { __scriptSpeech: { recognize(text: string): void } }
    ).__scriptSpeech.recognize("I work with our customers."),
  );
  await expect(
    page.getByRole("button", { name: "核对这段文字", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "结束转写", exact: true }).click();
  await page.getByRole("button", { name: "核对这段文字", exact: true }).click();
  await expect(result).toContainText("语音转写核对");
  await expect(result).toContainText("匹配 5 / 5");
  await page
    .getByLabel("核对文字", { exact: true })
    .fill("I work with customers.");
  await page.getByRole("button", { name: "核对这段文字", exact: true }).click();
  await expect(result).toContainText("编辑后的文字核对");
  await screenshot(page, "audio-controls", true);
});

test("script narration avoids Mac novelty voices and remembers an explicit normal voice without stale speech", async ({
  page,
}) => {
  await installScriptSpeech(page);
  await page.goto("/");
  await openStudio(page);
  await createScript(page, "Choose a clear narration voice");
  await page.getByRole("button", { name: "听这一句", exact: true }).click();
  await expect
    .poll(async () => (await speechState(page)).spoken.length)
    .toBe(1);
  expect((await speechState(page)).spoken[0].voiceName).toBe("Samantha");

  const voices = page.getByRole("combobox", { name: "朗读声音", exact: true });
  await expect(voices).toBeVisible();
  await expect(
    voices.locator("option", { hasText: /Albert|Bahh/ }),
  ).toHaveCount(0);
  const before = await speechState(page);
  await page.evaluate(() =>
    (
      window as unknown as { __scriptSpeech: { captureSpeechEnd(): void } }
    ).__scriptSpeech.captureSpeechEnd(),
  );
  await voices.selectOption("test-daniel");
  await expect(page.getByText("正在播放第 1 句", { exact: true })).toHaveCount(
    0,
  );
  await page.evaluate(() =>
    (
      window as unknown as { __scriptSpeech: { finishCapturedSpeech(): void } }
    ).__scriptSpeech.finishCapturedSpeech(),
  );
  // Allow an old onend callback enough time to enqueue its next chunk if broken.
  await page.waitForTimeout(650);
  expect((await speechState(page)).spoken).toHaveLength(before.spoken.length);
  expect((await speechState(page)).cancellations).toBeGreaterThan(
    before.cancellations,
  );

  await page.getByRole("button", { name: "听全文示范", exact: true }).click();
  for (const sentence of [
    "I enjoy learning English.",
    "I work with our customers.",
    "Thank you for listening.",
  ]) {
    await expect
      .poll(async () => (await speechState(page)).spoken.at(-1)?.text)
      .toBe(sentence);
    expect((await speechState(page)).spoken.at(-1)?.voiceURI).toBe(
      "test-daniel",
    );
    await page.evaluate(() =>
      (
        window as unknown as { __scriptSpeech: { finishSpeech(): void } }
      ).__scriptSpeech.finishSpeech(),
    );
  }
  await expect(page.getByText(/正在播放第 \d+ 句/)).toHaveCount(0);
  expect(
    (await speechState(page)).spoken.slice(1).map((item) => item.voiceName),
  ).toEqual(["Daniel", "Daniel", "Daniel"]);

  await page.reload();
  await openStudio(page);
  await page
    .getByRole("button", {
      name: "打开讲稿：Choose a clear narration voice",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("combobox", { name: "朗读声音", exact: true }),
  ).toHaveValue("test-daniel");
  await page.getByRole("button", { name: "听这一句", exact: true }).click();
  await expect
    .poll(async () => (await speechState(page)).spoken.at(-1)?.voiceName)
    .toBe("Daniel");
});

test("full rehearsal uses real MediaRecorder with synthetic microphone and saves explicit self-check", async ({
  page,
}) => {
  await installScriptSpeech(page);
  await page.goto("/");
  await openStudio(page);
  await createScript(page, "My complete rehearsal");
  await page.getByRole("button", { name: "整篇演练", exact: true }).click();
  await expect(
    page.getByLabel("我已回听录音，确认全文读完", { exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByText("准备好后开始，单次最多 600 秒。", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "开始录音", exact: true }).click();
  await expect(
    page.getByText("正在录音，只采集麦克风声音", { exact: true }),
  ).toBeVisible();
  // Native MediaRecorder needs actual elapsed time to collect synthetic device samples.
  await expect(page.getByText(/已录 [1-9]\d* \/ 600 秒/)).toBeVisible();
  await page.getByRole("button", { name: "停止录音", exact: true }).click();
  const recording = page.getByLabel("回听这次录音", { exact: true });
  await expect(recording).toBeVisible();
  await recording.evaluate(async (element) => {
    await (element as HTMLAudioElement).play();
  });
  await expect
    .poll(() =>
      recording.evaluate(
        (element) => (element as HTMLAudioElement).currentTime,
      ),
    )
    .toBeGreaterThan(0);
  await page
    .getByRole("button", { name: "保存到本机录音库", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "已保存这次录音", exact: true }),
  ).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "下载这次录音", exact: true }).click();
  const audioFile = await (await downloadPromise).path();
  expect(audioFile).toBeTruthy();
  expect(readFileSync(audioFile!).byteLength).toBeGreaterThan(100);
  await page.getByLabel("我已回听录音，确认全文读完", { exact: true }).check();
  await page
    .getByRole("button", { name: "记录这次完整朗读", exact: true })
    .click();
  await expect(page.getByText("已自查完整读完", { exact: true })).toBeVisible();
  await screenshot(page, "full-rehearsal", true);
  await page.reload();
  await openStudio(page);
  await page
    .getByRole("button", {
      name: "打开讲稿：My complete rehearsal",
      exact: true,
    })
    .click();
  await expect(page.getByText("已自查完整读完", { exact: true })).toBeVisible();
});

test("real account API isolation, identity binding, stale revisions, and browser conflict preservation", async ({
  page,
  browser,
}) => {
  const email = `alice-${Date.now()}@scripts.example.test`;
  await register(page, email, "Alice practice");
  await openStudio(page);
  await createScript(page, "Private Alice introduction");
  const listed = await api(page, "/api/me/scripts");
  expect(listed.status).toBe(200);
  expect(listed.cache).toContain("no-store");
  expect(listed.data.items).toHaveLength(1);
  const saved = listed.data.items[0];
  const otherContext = await browser.newContext({
    baseURL: "http://localhost:4175",
    serviceWorkers: "block",
  });
  const other = await otherContext.newPage();
  try {
    await login(other, email);
    const updated = await api(other, `/api/me/scripts/${saved.id}`, "PUT", {
      title: "Newer cloud introduction",
      text: TEXT,
      study,
      expectedRevision: saved.revision,
    });
    expect(updated.status).toBe(200);
    await page.getByRole("button", { name: "编辑原稿", exact: true }).click();
    await page
      .getByLabel("英文原稿", { exact: true })
      .fill(`${TEXT} This local edit must survive.`);
    await page.getByRole("button", { name: "保存讲稿", exact: true }).click();
    await expect(page.getByLabel("英文原稿", { exact: true })).toHaveValue(
      `${TEXT} This local edit must survive.`,
    );
    expect((await api(other, "/api/me/scripts")).data.items[0].title).toBe(
      "Newer cloud introduction",
    );
    expect(
      (
        await api(page, `/api/me/scripts/${saved.id}`, "PUT", {
          title: "Stale overwrite",
          text: TEXT,
          study,
          expectedRevision: saved.revision,
        })
      ).status,
    ).toBe(409);
    await screenshot(page, "cloud-conflict", true);
    expect(
      (
        await api(
          other,
          "/api/me/scripts",
          "POST",
          { title: "Rejected CSRF", text: TEXT, study },
          { "X-CSRF-Token": "invalid" },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await api(other, "/api/me/scripts", "GET", undefined, {
          "X-Account-Id": "wrong-account",
        })
      ).status,
    ).toBe(409);
  } finally {
    await otherContext.close();
  }

  const bobContext = await browser.newContext({
    baseURL: "http://localhost:4175",
    serviceWorkers: "block",
  });
  const bob = await bobContext.newPage();
  try {
    await register(
      bob,
      `bob-${Date.now()}@scripts.example.test`,
      "Bob practice",
    );
    await openStudio(bob);
    expect((await api(bob, "/api/me/scripts")).data.items).toHaveLength(0);
    expect(
      (
        await api(bob, `/api/me/scripts/${saved.id}`, "PUT", {
          title: "Forbidden",
          text: TEXT,
          study,
          expectedRevision: 2,
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await api(bob, `/api/me/scripts/${saved.id}`, "DELETE", {
          expectedRevision: 2,
        })
      ).status,
    ).toBe(404);
    await expect(
      bob.getByText("Private Alice introduction", { exact: true }),
    ).toHaveCount(0);
    await screenshot(bob, "isolated-account", true);
  } finally {
    await bobContext.close();
  }
});

test("failed account transcript save keeps the draft protected until a successful retry", async ({
  page,
}) => {
  await installScriptSpeech(page);
  await register(
    page,
    `retry-${Date.now()}@scripts.example.test`,
    "Practice retry",
  );
  await openStudio(page);
  await createScript(page, "Keep my words when offline");
  await page
    .getByRole("button", { name: "转写与文字核对", exact: true })
    .click();
  await page
    .getByLabel("核对文字", { exact: true })
    .fill("I enjoy learning English.");
  await page.route("**/api/me/scripts/*", async (route) => {
    if (route.request().method() === "PUT") await route.abort("failed");
    else await route.continue();
  });
  await page.getByRole("button", { name: "核对这段文字", exact: true }).click();
  await expect(page.getByText("练习记录待保存", { exact: true })).toBeVisible();
  await expect(page.getByRole("alert")).toContainText(/无法连接|未能保存|网络/);
  await page.getByRole("button", { name: "下一句", exact: true }).click();
  await expect(page.getByLabel("选择练习句子", { exact: true })).toHaveValue(
    "0",
  );
  await expect(page.getByLabel("核对文字", { exact: true })).toHaveValue(
    "I enjoy learning English.",
  );
  await screenshot(page, "save-failure-protected-draft", true);
  await page.unroute("**/api/me/scripts/*");
  await page.getByRole("button", { name: "核对这段文字", exact: true }).click();
  await expect(page.getByText("讲稿已保存", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "下一句", exact: true }).click();
  await expect(page.getByLabel("选择练习句子", { exact: true })).toHaveValue(
    "1",
  );
  const items = (await api(page, "/api/me/scripts")).data.items;
  expect(items[0].study.attempts.length).toBeGreaterThan(0);
  expect(
    items[0].study.attempts.every(
      (attempt: { source: string; completed: boolean }) =>
        attempt.source === "typed" && !attempt.completed,
    ),
  ).toBe(true);
});

test("word drill listens in context and checks recognized words without inventing sentence history", async ({
  page,
}) => {
  const sentence = "Technical account managers help customers.";
  await installScriptSpeech(page);
  await register(
    page,
    `word-${Date.now()}@scripts.example.test`,
    "Word practice",
  );
  await openStudio(page);
  await createScript(
    page,
    "Word practice in context",
    `${sentence} I enjoy learning English.`,
  );
  await expect(page.getByLabel("当前练习句子", { exact: true })).toHaveText(
    sentence,
  );
  await page
    .getByRole("button", { name: "练习单词：Technical", exact: true })
    .click();
  const word = page.getByRole("region", { name: "单词跟读", exact: true });
  await expect(
    word.getByRole("heading", { name: "Technical", exact: true }),
  ).toBeVisible();
  await expect(word).toContainText("美式音标");
  await page.getByRole("button", { name: "听这个词", exact: true }).click();
  await expect
    .poll(async () => (await speechState(page)).spoken.at(-1)?.text)
    .toBe("Technical");
  const normal = (await speechState(page)).spoken.at(-1)!;
  expect(normal.voiceName).toBe("Samantha");
  await page.getByRole("button", { name: "慢速听词", exact: true }).click();
  await expect
    .poll(async () => (await speechState(page)).spoken.at(-1)?.rate)
    .toBeLessThan(normal.rate);
  expect((await speechState(page)).spoken.at(-1)?.text).toBe("Technical");
  await page.getByRole("button", { name: "放回原句听", exact: true }).click();
  await expect
    .poll(async () => (await speechState(page)).spoken.at(-1)?.text)
    .toBe(sentence);
  await page.getByRole("button", { name: "停止示范", exact: true }).click();
  await page
    .getByRole("button", { name: "转写与文字核对", exact: true })
    .click();
  await page
    .getByLabel("我同意使用浏览器语音识别服务", { exact: true })
    .check();
  await page.getByRole("button", { name: "开始语音转写", exact: true }).click();
  await page.evaluate(() =>
    (
      window as unknown as { __scriptSpeech: { recognize(text: string): void } }
    ).__scriptSpeech.recognize("technical"),
  );
  await page.getByRole("button", { name: "结束转写", exact: true }).click();
  await page.getByRole("button", { name: "核对这段文字", exact: true }).click();
  const result = page.getByRole("region", {
    name: "文字核对结果",
    exact: true,
  });
  await expect(result).toContainText("文字与所选词一致");
  await expect(result).toContainText("语音转写核对");
  await expect(result).toContainText("不等于发音正确");
  expect(
    (await api(page, "/api/me/scripts")).data.items[0].study.attempts,
  ).toEqual([]);
  await screenshot(page, "word-practice", true);
  await page.getByRole("button", { name: "返回整句练习", exact: true }).click();
  await expect(word).toHaveCount(0);
  await page.getByLabel("核对文字", { exact: true }).fill(sentence);
  await page.getByRole("button", { name: "核对这段文字", exact: true }).click();
  const attempts = (await api(page, "/api/me/scripts")).data.items[0].study
    .attempts;
  expect(attempts).toHaveLength(1);
  expect(attempts[0]).toMatchObject({
    scope: "sentence",
    index: 0,
    source: "typed",
    completed: false,
  });
});

test("word target changes preserve unsaved recordings and unconfirmed transcript drafts", async ({
  page,
}) => {
  await installScriptSpeech(page);
  await page.goto("/");
  await openStudio(page);
  await createScript(
    page,
    "Protect my word practice",
    "Technical account managers help customers. I enjoy learning English.",
  );
  await page
    .getByRole("button", { name: "练习单词：Technical", exact: true })
    .click();
  const word = page.getByRole("region", { name: "单词跟读", exact: true });
  await page.getByRole("button", { name: "循环这个词", exact: true }).click();
  await expect
    .poll(async () => (await speechState(page)).spoken.at(-1)?.text)
    .toBe("Technical");
  const loopCount = (await speechState(page)).spoken.length;
  await page.evaluate(() =>
    (
      window as unknown as { __scriptSpeech: { finishSpeech(): void } }
    ).__scriptSpeech.finishSpeech(),
  );
  await expect
    .poll(async () => (await speechState(page)).spoken.length)
    .toBe(loopCount + 1);
  await page.getByRole("button", { name: "停止示范", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "开始录音", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "开始录音", exact: true }).click();
  await expect(page.getByText(/已录 [1-9]\d* \/ \d+ 秒/)).toBeVisible();
  await page.getByRole("button", { name: "停止录音", exact: true }).click();
  const recording = page.getByLabel("回听这次录音", { exact: true });
  await expect(recording).toBeVisible();
  const savedSource = await recording.getAttribute("src");
  for (const action of [
    "练习单词：account",
    "返回整句练习",
    "下一句",
    "整篇演练",
  ]) {
    await page.getByRole("button", { name: action, exact: true }).click();
    await expect(
      word.getByRole("heading", { name: "Technical", exact: true }),
    ).toBeVisible();
    await expect(recording).toHaveAttribute("src", savedSource!);
    await expect(page.getByLabel("选择练习句子", { exact: true })).toHaveValue(
      "0",
    );
  }
  await page
    .getByRole("button", { name: "放弃本次临时录音或转写", exact: true })
    .click();
  await page
    .getByRole("button", { name: "练习单词：account", exact: true })
    .click();
  await expect(
    word.getByRole("heading", { name: "account", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "转写与文字核对", exact: true })
    .click();
  await page.getByLabel("核对文字", { exact: true }).fill("account");
  for (const action of ["练习单词：Technical", "返回整句练习", "下一句"]) {
    await page.getByRole("button", { name: action, exact: true }).click();
    await expect(
      word.getByRole("heading", { name: "account", exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel("核对文字", { exact: true })).toHaveValue(
      "account",
    );
  }
  await page.getByRole("button", { name: "核对这段文字", exact: true }).click();
  await page.getByRole("button", { name: "返回整句练习", exact: true }).click();
  await expect(word).toHaveCount(0);
  await page.getByRole("button", { name: "下一句", exact: true }).click();
  await expect(page.getByLabel("选择练习句子", { exact: true })).toHaveValue(
    "1",
  );
});
