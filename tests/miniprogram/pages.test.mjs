/**
 * Runs the mini program's page logic in Node against the real API, with a stand-in `wx`.
 * It checks behaviour and saved records; how the WXML looks still needs the WeChat developer tool.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const { createApp } = await import(resolve(root, "server/app.mjs"));
const { readConfig } = await import(resolve(root, "server/config.mjs"));
const config = require(resolve(root, "miniprogram/config.js"));

function fakeWx(app) {
  const storage = new Map();
  const navigations = [];
  const wx = {
    getStorageSync: (key) =>
      storage.has(key) ? structuredClone(storage.get(key)) : "",
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    removeStorageSync: (key) => storage.delete(key),
    request({ url, method = "GET", data, header, success, fail }) {
      const path = url.slice(config.apiBase.length);
      if (path.startsWith("/content/")) {
        const file = path.startsWith("/content/vocab/")
          ? "src/vocab/data/words.json"
          : `src/listen/data/${path.split("/").pop()}`;
        return success({
          statusCode: 200,
          data: JSON.parse(readFileSync(resolve(root, file), "utf8")),
        });
      }
      app
        .inject({
          method,
          url: path,
          headers: header,
          payload: method === "GET" ? undefined : data,
        })
        .then((res) =>
          success({ statusCode: res.statusCode, data: res.json() }),
        )
        .catch(() => fail());
    },
    login: ({ success }) => success({ code: "wechat-code-1" }),
    createInnerAudioContext: () => ({
      stop() {},
      play() {},
      offEnded() {},
      offError() {},
      onEnded() {},
      onError() {},
    }),
    setNavigationBarTitle() {},
    showToast() {},
    navigateBack() {},
    stopPullDownRefresh() {},
    switchTab: ({ url }) => navigations.push(url),
    navigateTo: ({ url }) => navigations.push(url),
    redirectTo: ({ url }) => navigations.push(url),
    setClipboardData() {},
    showModal: ({ success }) => success({ confirm: true }),
    compressImage: ({ fail }) => fail(),
    getFileSystemManager: () => ({
      readFileSync: () =>
        Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(300, 9)]).toString("base64"),
    }),
  };
  return { wx, storage, navigations };
}

/** Loads a page module and returns its instance with a working setData. */
function loadPage(name) {
  let definition;
  globalThis.Page = (value) => {
    definition = value;
  };
  const file = resolve(root, `miniprogram/pages/${name}/index.js`);
  delete require.cache[file];
  require(file);
  const page = { ...definition, data: structuredClone(definition.data) };
  page.setData = (patch) => {
    for (const [key, value] of Object.entries(patch)) page.data[key] = value;
  };
  return page;
}
const settle = () => new Promise((done) => setTimeout(done, 30));

async function fixture(t, env = {}) {
  const app = await createApp({
    config: {
      ...readConfig({ LINGOQUEST_DATABASE: ":memory:", ...env }),
      testPasswordHasher: {
        hash: async (value) => `test:${value}`,
        verify: async (value, hash) => hash === `test:${value}`,
      },
    },
    wechatFetch: async () =>
      new Response(JSON.stringify({ openid: "openid-123456" })),
  });
  t.after(() => app.close());
  const harness = fakeWx(app);
  globalThis.wx = harness.wx;
  globalThis.getApp = () => ({ globalData: { config: null } });
  // Fresh module state (session cache) for every test.
  for (const key of Object.keys(require.cache))
    if (key.includes("/miniprogram/")) delete require.cache[key];
  return { app, ...harness };
}

test("register in the mini program, keep the recovery code, then study words into the shared record", async (t) => {
  const { app, storage, navigations } = await fixture(t);
  const login = loadPage("login");
  login.go({ currentTarget: { dataset: { mode: "register" } } });
  login.input({
    currentTarget: { dataset: { field: "account" } },
    detail: { value: "mini_user" },
  });
  login.input({
    currentTarget: { dataset: { field: "password" } },
    detail: { value: "River2026!" },
  });
  // The sign-up form needs the agreement ticked.
  login.submit();
  await settle();
  assert.match(login.data.error, /用户协议/);
  login.toggleAgree({ detail: { value: ["yes"] } });
  login.submit();
  await settle();
  assert.equal(login.data.error, "");
  assert.match(navigations.at(-1), /^\/pages\/code\/index\?code=/);
  assert.ok(storage.get("lq.token"));

  const vocab = loadPage("vocab");
  await vocab.start();
  assert.equal(vocab.data.error, "");
  assert.ok(vocab.data.queue.length > 0, "a first session has new words");
  // Introduce every new word, answer every question correctly.
  for (let step = 0; step < 60 && vocab.data.current; step += 1) {
    const current = vocab.data.current;
    if (current.type === "intro")
      vocab.learn({ currentTarget: { dataset: { known: "0" } } });
    else {
      vocab.pick({ currentTarget: { dataset: { rank: current.rank } } });
      assert.equal(
        current.options.find((o) => o.rank === current.rank).state,
        "right",
      );
      vocab.next();
    }
    await settle();
  }
  await vocab.flush();
  await settle();
  assert.equal(vocab.data.done, true);
  assert.ok(vocab.data.summary.correct > 0);

  const user = storage.get("lq.user");
  const saved = await app.inject({
    url: "/api/me/progress",
    headers: {
      "x-lingoquest-client": "miniprogram",
      authorization: `Bearer ${storage.get("lq.token")}`,
      "x-account-id": user.id,
    },
  });
  const record = saved.json().data;
  const cards = Object.values(record.progress.vocab.cards);
  assert.ok(cards.length >= 5);
  assert.ok(
    cards.every((card) => card.s === 1),
    "each new word was introduced and checked once",
  );
});

test("listening: a blind listen, the transcript and a finished episode are saved like the web does", async (t) => {
  const { app, storage } = await fixture(t);
  const login = loadPage("login");
  login.go({ currentTarget: { dataset: { mode: "register" } } });
  login.input({
    currentTarget: { dataset: { field: "account" } },
    detail: { value: "listener" },
  });
  login.input({
    currentTarget: { dataset: { field: "password" } },
    detail: { value: "River2026!" },
  });
  // The sign-up form needs the agreement ticked.
  login.submit();
  await settle();
  assert.match(login.data.error, /用户协议/);
  login.toggleAgree({ detail: { value: ["yes"] } });
  login.submit();
  await settle();

  const list = loadPage("listen");
  await list.onShow();
  assert.equal(list.data.stories.length, 5);
  const id = list.data.next;
  assert.equal(id, "work-1");

  const episode = loadPage("episode");
  await episode.onLoad({ id });
  await settle();
  assert.equal(episode.data.step, "blind");
  episode.playAll();
  episode.data.questions.forEach((question, q) =>
    episode.pick({ currentTarget: { dataset: { q, o: question.answer } } }),
  );
  episode.submit();
  await settle();
  assert.equal(episode.data.correct, episode.data.questions.length);
  episode.toStudy();
  episode.toggleZh();
  await settle();
  episode.finish();
  await settle();

  const user = storage.get("lq.user");
  const record = (
    await app.inject({
      url: "/api/me/progress",
      headers: {
        "x-lingoquest-client": "miniprogram",
        authorization: `Bearer ${storage.get("lq.token")}`,
        "x-account-id": user.id,
      },
    })
  ).json().data.progress;
  const entry = record.listen.episodes[id];
  assert.equal(entry.blind.correct, 2);
  assert.ok(entry.done);
  assert.equal(entry.reveals, 1);
  await list.onShow();
  assert.equal(list.data.next, "work-2");
});

test("a guest learns without an account; WeChat one-tap then creates one and keeps that learning", async (t) => {
  const env = {
    LINGOQUEST_WECHAT_APPID: "wx0123456789abcdef",
    LINGOQUEST_WECHAT_SECRET: "0123456789abcdef0123456789abcdef",
    LINGOQUEST_LLM_ENABLED: "true",
    LINGOQUEST_LLM_BASE_URL: "http://llm.test/v1",
    LINGOQUEST_LLM_API_KEY: "secret-key-123",
    LINGOQUEST_LLM_MODEL: "deepseek-chat",
  };
  const { app, storage } = await fixture(t, env);

  // No account: words work and are kept on the phone.
  const vocab = loadPage("vocab");
  await vocab.start();
  assert.equal(vocab.data.error, "");
  assert.ok(vocab.data.queue.length > 0);
  vocab.learn({ currentTarget: { dataset: { known: "0" } } });
  vocab.learn({ currentTarget: { dataset: { known: "0" } } });
  await vocab.flush();
  assert.ok(storage.get("lq.guest"), "guest record saved locally");

  const today = loadPage("today");
  await today.refresh();
  assert.equal(today.data.user, null);
  assert.equal(today.data.vocab.known, 2);
  assert.equal(today.data.ai, false);

  // One tap on Today: first visit creates the account straight away.
  await today.oneTap();
  await settle();
  assert.equal(today.data.error, "");
  const user = storage.get("lq.user");
  assert.match(user.username, /^wx_/);
  assert.equal(user.passwordSet, false);
  assert.equal(storage.has("lq.guest"), false, "guest record moved into the account");
  const cloud = (
    await app.inject({
      url: "/api/me/progress",
      headers: { "x-lingoquest-client": "miniprogram", authorization: `Bearer ${storage.get("lq.token")}`, "x-account-id": user.id },
    })
  ).json().data.progress;
  assert.equal(Object.keys(cloud.vocab.cards).length, 2);
  assert.equal(today.data.user.id, user.id);
  assert.equal(today.data.ai, false, "AI stays off in the mini program by default");

  // Me: set a web password; the recovery code page follows.
  const me = loadPage("me");
  await me.onShow();
  await settle();
  assert.deepEqual(me.data.wechat, { available: true, bound: true });
  me.input({ currentTarget: { dataset: { field: "username" } }, detail: { value: "wx_friend" } });
  me.input({ currentTarget: { dataset: { field: "password" } }, detail: { value: "River2026!" } });
  me.setPassword();
  await settle();
  assert.equal(me.data.error, "");
  assert.equal(me.data.user.passwordSet, true);

  // Signing out and tapping again returns to the same account.
  me.logout();
  await settle();
  await today.oneTap();
  await settle();
  assert.equal(storage.get("lq.user").id, user.id);
});

test("signed in with a password, the learner binds the WeChat in use from Me", async (t) => {
  const { storage } = await fixture(t, {
    LINGOQUEST_WECHAT_APPID: "wx0123456789abcdef",
    LINGOQUEST_WECHAT_SECRET: "0123456789abcdef0123456789abcdef",
  });
  const login = loadPage("login");
  login.go({ currentTarget: { dataset: { mode: "register" } } });
  login.input({ currentTarget: { dataset: { field: "account" } }, detail: { value: "webuser" } });
  login.input({ currentTarget: { dataset: { field: "password" } }, detail: { value: "River2026!" } });
  login.toggleAgree({ detail: { value: ["yes"] } });
  login.submit();
  await settle();
  const me = loadPage("me");
  await me.onShow();
  await settle();
  assert.equal(me.data.wechat.bound, false);
  me.bind();
  await settle();
  assert.equal(me.data.error, "");
  assert.equal(me.data.wechat.bound, true);
  me.logout();
  await settle();
  const today = loadPage("today");
  await today.oneTap();
  await settle();
  assert.equal(storage.get("lq.user").username, "webuser");
});

test("Me: the learner's chosen avatar and nickname are saved to the account", async (t) => {
  const { app } = await fixture(t);
  const login = loadPage("login");
  login.go({ currentTarget: { dataset: { mode: "register" } } });
  login.input({ currentTarget: { dataset: { field: "account" } }, detail: { value: "pictured" } });
  login.input({ currentTarget: { dataset: { field: "password" } }, detail: { value: "River2026!" } });
  login.toggleAgree({ detail: { value: ["yes"] } });
  login.submit();
  await settle();
  const me = loadPage("me");
  await me.onShow();
  await settle();
  assert.equal(me.data.avatarSrc, "");
  me.chooseAvatar({ detail: { avatarUrl: "wxfile://tmp/avatar.png" } });
  await settle();
  assert.equal(me.data.error, "");
  assert.match(me.data.avatarSrc, /\/api\/avatars\/.+\?v=/);
  const image = await app.inject({ url: me.data.avatarSrc.replace(/^https?:\/\/[^/]+/, "") });
  assert.equal(image.headers["content-type"], "image/png");
  me.saveName({ detail: { value: "  小苏  " } });
  await settle();
  assert.equal(me.data.user.name, "小苏");
});
