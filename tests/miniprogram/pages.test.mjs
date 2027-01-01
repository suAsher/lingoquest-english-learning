/**
 * Runs the mini program's page logic in Node against the real API, with a stand-in `wx`.
 * It checks behaviour and saved records; how the WXML looks still needs the WeChat developer tool.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readdirSync, readFileSync } from "node:fs";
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
    setStorageSync(key, value) {
      if (key.startsWith("lq.rejected.")) throw new Error("a page recorded something that cannot be saved");
      storage.set(key, structuredClone(value));
    },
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
      offEnded() { wx.endClip = null; },
      offError() {},
      onEnded(callback) { wx.endClip = callback; },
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
    // Like WeChat, refuse a dialog whose button text is over four characters.
    showModal: ({ confirmText = "确定", cancelText = "取消", success, fail }) =>
      confirmText.length > 4 || cancelText.length > 4
        ? fail?.({ errMsg: "showModal:fail confirmText length should not larger than 4 Chinese characters" })
        : success?.({ confirm: true }),
    compressImage: ({ fail }) => fail(),
    getFileSystemManager: () => ({
      readFileSync: () =>
        Buffer.concat([
          Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
          Buffer.alloc(300, 9),
        ]).toString("base64"),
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
  assert.equal(navigations.at(-1), "/pages/code/index");
  assert.ok(storage.get("lq.token"));
  const code = loadPage("code");
  code.onLoad({});
  assert.equal(code.data.code.length, 23);
  assert.ok(!JSON.stringify([...storage]).includes(code.data.code));
  code.toggle({ detail: { value: ["yes"] } });
  code.done();
  assert.equal(code.data.code, "");
  assert.equal(navigations.at(-1), "/pages/today/index");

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

test("recovery replaces the old code, with one display and only explicit copying", async (t) => {
  const { wx, storage, navigations } = await fixture(t);
  const clipboard = [];
  wx.setClipboardData = ({ data }) => clipboard.push(data);
  const api = require(resolve(root, "miniprogram/lib/api.js"));
  const username = "recover_mini";
  const registration = await api.request("/api/auth/register", {
    method: "POST",
    data: { username, password: "River2026!" },
  });
  const login = loadPage("login");
  login.setData({
    mode: "recover",
    account: username,
    password: "Forest2027!",
    resetCode: registration.resetCode,
  });
  await login.submit();
  assert.equal(login.data.error, "");
  assert.equal(login.data.resetCode, "");
  assert.equal(login.data.password, "");
  assert.deepEqual(navigations, ["/pages/code/index"]);
  const code = loadPage("code");
  code.onLoad({});
  const replacement = code.data.code;
  assert.equal(replacement.length, 23);
  assert.ok(replacement !== registration.resetCode);
  assert.ok(!JSON.stringify([...storage]).includes(replacement));
  assert.ok(!JSON.stringify(code.data).includes(storage.get("lq.token")));
  assert.equal(clipboard.length, 0);
  code.copy();
  assert.ok(clipboard.length === 1 && clipboard[0] === replacement);
  code.onUnload();
  assert.equal(code.data.code, "");
  const again = loadPage("code");
  again.onLoad({ code: "obsolete%invalid" });
  again.copy();
  assert.equal(again.data.code, "");
  assert.equal(clipboard.length, 1);
  const recovered = await api.request("/api/auth/recover", {
    method: "POST",
    data: { account: username, resetCode: replacement, password: "Maple2028!" },
  });
  assert.equal(recovered.user.id, registration.user.id);
});

test("a recovery code expires on failed navigation, session changes or a missing page", async (t) => {
  const { storage, wx } = await fixture(t);
  const login = loadPage("login");
  const start = () => login.signedIn({
    user: { id: "test-user" },
    sessionToken: "test-session",
    resetCode: "temporary-test-code",
  });
  const open = () => {
    const page = loadPage("code");
    page.onLoad({});
    return page;
  };
  let copied = false;
  wx.setClipboardData = () => { copied = true; };
  const messages = [];
  wx.showModal = ({ content }) => messages.push(content);
  const redirect = wx.redirectTo;
  wx.redirectTo = ({ fail }) => fail();
  await start();
  assert.equal(open().data.code, "");
  assert.equal(messages.length, 1);
  assert.ok(!messages[0].includes("temporary-test-code"));
  wx.redirectTo = redirect;
  await start();
  storage.set("lq.token", "another-session");
  assert.equal(open().data.code, "");
  storage.set("lq.token", "test-session");
  assert.equal(open().data.code, "");
  await start();
  storage.set("lq.user", { id: "different-user" });
  assert.equal(open().data.code, "");
  await start();
  const visible = open();
  assert.ok(visible.data.code);
  storage.delete("lq.token");
  visible.copy();
  assert.equal(visible.data.code, "");
  assert.equal(copied, false);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await start();
  t.mock.timers.tick(60_000);
  assert.equal(open().data.code, "");
});

test("listening: a blind listen, the transcript and a finished episode are saved like the web does", async (t) => {
  const { app, storage, wx } = await fixture(t);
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
  assert.equal(list.data.stories.length, 10);
  const id = list.data.next;
  assert.equal(id, "work-1");

  const episode = loadPage("episode");
  await episode.onLoad({ id });
  await settle();
  assert.equal(episode.data.step, "blind");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  episode.playAll();
  episode.data.questions.forEach((question, q) =>
    episode.pick({ currentTarget: { dataset: { q, o: question.answer } } }),
  );
  episode.submit();
  assert.equal(episode.data.submitted, false);
  for (let i = 0; i < episode.data.lines.length; i++) {
    assert.equal(episode.data.playing, i);
    assert.equal(episode.data.plays, 0);
    wx.endClip();
    if (i + 1 < episode.data.lines.length) t.mock.timers.tick(250);
  }
  assert.equal(episode.data.plays, 1);
  t.mock.timers.reset();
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
  const { app, storage, navigations } = await fixture(t, env);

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

  // One tap on Today: first visit creates the account straight away.
  await today.oneTap();
  await settle();
  assert.equal(today.data.error, "");
  const user = storage.get("lq.user");
  assert.match(user.username, /^wx_/);
  assert.equal(user.passwordSet, false);
  assert.equal(
    storage.has("lq.guest"),
    false,
    "guest record moved into the account",
  );
  const cloud = (
    await app.inject({
      url: "/api/me/progress",
      headers: {
        "x-lingoquest-client": "miniprogram",
        authorization: `Bearer ${storage.get("lq.token")}`,
        "x-account-id": user.id,
      },
    })
  ).json().data.progress;
  assert.equal(Object.keys(cloud.vocab.cards).length, 2);
  assert.equal(today.data.user.id, user.id);

  // Me: set a web password; the recovery code page follows.
  const me = loadPage("me");
  await me.onShow();
  await settle();
  assert.deepEqual(me.data.wechat, { available: true, bound: true });
  me.input({
    currentTarget: { dataset: { field: "username" } },
    detail: { value: "wx_friend" },
  });
  me.input({
    currentTarget: { dataset: { field: "password" } },
    detail: { value: "River2026!" },
  });
  me.setPassword();
  await settle();
  assert.equal(me.data.error, "");
  assert.equal(me.data.user.passwordSet, true);
  assert.equal(navigations.at(-1), "/pages/code/index");
  const code = loadPage("code");
  code.onLoad({});
  assert.equal(code.data.code.length, 23);
  assert.ok(!JSON.stringify([...storage]).includes(code.data.code));
  code.onUnload();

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
  login.input({
    currentTarget: { dataset: { field: "account" } },
    detail: { value: "webuser" },
  });
  login.input({
    currentTarget: { dataset: { field: "password" } },
    detail: { value: "River2026!" },
  });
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
  login.input({
    currentTarget: { dataset: { field: "account" } },
    detail: { value: "pictured" },
  });
  login.input({
    currentTarget: { dataset: { field: "password" } },
    detail: { value: "River2026!" },
  });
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
  const image = await app.inject({
    url: me.data.avatarSrc.replace(/^https?:\/\/[^/]+/, ""),
  });
  assert.equal(image.headers["content-type"], "image/png");
  me.saveName({ detail: { value: "  小苏  " } });
  await settle();
  assert.equal(me.data.user.name, "小苏");
});

test("airport directions are corrected and the learner's own sentence becomes the script", async (t) => {
  const { storage, navigations } = await fixture(t);
  const at = (dataset) => ({ currentTarget: { dataset } });
  const page = loadPage("starter");
  await page.onLoad({ id: "trip" });
  page.toggle();
  page.choose(at({ index: page.data.item.answer }));
  page.input({ detail: { value: "Turn left, then go straight." } });
  page.reveal();
  assert.match(page.data.check, /顺序反了/);
  page.retryAnswer();
  assert.equal(page.data.reveal, false);
  const own = "Go straight, then left. Is that 100% right?";
  page.input({ detail: { value: own } });
  page.reveal();
  assert.equal(page.data.check, "");
  page.finish();
  assert.equal(page.data.mine, own);
  page.scripts(at({ own: "1" }));
  const query = Object.fromEntries(
    navigations.at(-1).split("?")[1].split("&").map((pair) => pair.split("=")),
  );
  page.scripts(at({}));
  assert.equal(navigations.at(-1), "/pages/scripts/index?scene=trip");
  page.onUnload();
  const mine = loadPage("scripts");
  await mine.onLoad(query);
  assert.equal(mine.data.text, own);
  assert.equal(mine.data.sample, false);
  const sample = loadPage("scripts");
  await sample.onLoad({ scene: "trip" });
  assert.equal(sample.data.sample, true);
  assert.notEqual(sample.data.text, own);
  assert.equal(storage.has("lq.scriptDraft.guest"), false, "opening must not save a draft");
});

test("a scene resumes, schedules its original line and carries quiet reading into the account, separately from scripts", async (t) => {
  const { storage, app, navigations } = await fixture(t, {
    LINGOQUEST_WECHAT_APPID: "wx0123456789abcdef",
    LINGOQUEST_WECHAT_SECRET: "0123456789abcdef0123456789abcdef",
  });
  const at = (dataset) => ({ currentTarget: { dataset } });
  const p = loadPage("starter");
  await p.onLoad();
  assert.equal(p.data.item.id, "work");
  p.toggle();
  p.choose(at({ index: 0 }));
  p.onUnload();
  const resume = loadPage("starter");
  await resume.onLoad();
  assert.equal(resume.data.item.phase, "answer");
  resume.bookmark();
  resume.input({ detail: { value: "This text is private." } });
  resume.reveal();
  resume.change(at({ id: "work" }));
  assert.equal(resume.data.answer, "This text is private.");
  resume.change(at({ id: resume.data.scenes[1].id }));
  assert.equal(resume.data.answer, "");
  assert.equal(resume.data.reveal, false);
  resume.change(at({ id: "work" }));
  assert.equal(resume.data.answer, "This text is private.");
  assert.equal(resume.data.reveal, true);
  resume.finish();
  assert.equal(resume.data.answer, "");
  assert.equal(resume.drafts.has("work"), false);
  assert.equal(resume.data.item.phase, "summary");
  assert.ok(!storage.get("lq.guest").includes("This text is private"));
  // Once more with nothing shown: both answers side by side, and the record as it was.
  const before = storage.get("lq.guest");
  resume.again();
  assert.deepEqual([resume.data.item.phase, resume.data.visible, resume.data.answer], ["listen", false, ""]);
  resume.toggle();
  resume.choose(at({ index: 1 }));
  resume.input({ detail: { value: "Another private text." } });
  resume.reveal();
  resume.finish();
  assert.equal(resume.data.item.phase, "summary");
  assert.deepEqual(resume.data.compare, { before: "This text is private.", now: "Another private text." });
  assert.equal(storage.get("lq.guest"), before);
  resume.reader();
  assert.equal(navigations.at(-1), "/pages/reader/index?id=new-coworker");
  resume.onUnload();

  const reader = loadPage("reader");
  await reader.onLoad({ id: "new-coworker" });
  reader.go(at({ step: "read" }));
  reader.translate(at({ index: 1 }));
  reader.go(at({ step: "questions" }));
  reader.data.passage.questions.forEach((item, q) =>
    reader.choose(at({ q, o: item.answer })),
  );
  reader.check();
  reader.quiet();
  assert.equal(reader.data.pendingAloud, true);
  assert.equal(reader.data.checks, 0);
  reader.onUnload();
  const today = loadPage("today");
  await today.refresh();
  assert.equal(today.data.finished, 1);
  assert.equal(today.data.reviews[0].label, "nervous");
  today.onUnload();

  const draft = loadPage("scripts");
  await draft.onLoad({ scene: "work" });
  assert.equal(draft.data.view, "edit");
  await draft.save();
  assert.equal(draft.data.view, "practice", draft.data.error);
  draft.answer({ detail: { value: "Hi, Lin." } });
  draft.check();
  assert.match(draft.data.feedback, /漏了 am/);
  await draft.mark(at({ field: "focusSentences" }));
  assert.equal(draft.data.marks[0], "重点");

  const auth = require(resolve(root, "miniprogram/lib/auth.js"));
  await auth.wechatOneTap();
  const headers = {
    "x-lingoquest-client": "miniprogram",
    authorization: "Bearer " + storage.get("lq.token"),
    "x-account-id": storage.get("lq.user").id,
  };
  const cloud = async (path) =>
    (await app.inject({ url: "/api/me/" + path, headers })).json().data;
  const record = (await cloud("progress")).progress;
  assert.ok(record.starter.entries.work.finished);
  assert.deepEqual(record.vocab.book, [2078]);
  assert.equal(record.reader.passages["new-coworker"].pendingAloud, true);
  const scripts = loadPage("scripts");
  await scripts.onLoad();
  scripts.guests();
  scripts.copy(at({ index: 0 }));
  assert.equal((await cloud("scripts")).items.length, 0);
  await scripts.save();
  assert.equal(scripts.data.error, "");
  assert.equal((await cloud("scripts")).items[0].text, draft.data.text);
  assert.equal(storage.get("lq.guestScripts.v1").length, 1);
  // A time inside a sentence no longer cuts it, and one mark covers the whole sentence.
  scripts.back();
  scripts.create();
  scripts.input({ ...at({ field: "title" }), detail: { value: "First Day at Work" } });
  scripts.input({
    ...at({ field: "text" }),
    detail: { value: "Hi, I'm Alex. Our first meeting starts at 9:30 a.m. in Room 3. Bye." },
  });
  await scripts.save();
  assert.equal(scripts.data.error, "");
  assert.equal(scripts.data.lines.length, 3);
  scripts.change(at({ index: 1 }));
  scripts.answer({ detail: { value: "Our first meeting starts at 9:30 a.m. in Room 3" } });
  scripts.check();
  assert.doesNotMatch(scripts.data.feedback, /多了|少了/);
  await scripts.mark(at({ field: "focusSentences" }));
  const own = (await cloud("scripts")).items.find((row) => row.title === "First Day at Work");
  assert.deepEqual(own.study.focusSentences, [1, 2]);
  assert.deepEqual(scripts.data.marks, ["", "重点", ""]);
  await scripts.mark(at({ field: "focusSentences" }));
  assert.deepEqual(scripts.data.marks, ["", "", ""]);
  scripts.pick(at({ index: scripts.items.findIndex((row) => row.title !== "First Day at Work") }));
  await scripts.mark(at({ field: "sentenceChecks" }));
  const shared = (await cloud("scripts")).items.find((row) => row.title !== "First Day at Work").study;
  assert.deepEqual(shared.focusSentences, [0]);
  assert.deepEqual(shared.sentenceChecks, [0]);
  assert.deepEqual(
    storage.get("lq.guestScripts.v1")[0].study.sentenceChecks,
    [],
  );
  const readAgain = loadPage("reader");
  await readAgain.onLoad({ id: "new-coworker" });
  await readAgain.retry();
  readAgain.go(at({ step: "check" }));
  readAgain.aloud();
  await readAgain.retry();
  const completed = (await cloud("progress")).progress.reader.passages[
    "new-coworker"
  ];
  assert.equal(completed.checks[0].source, "self");
  assert.equal(completed.pendingAloud, undefined);
  readAgain.onUnload();
});

test("every dialog button is short enough for WeChat to open the dialog", () => {
  const files = readdirSync(resolve(root, "miniprogram"), { recursive: true })
    .filter((name) => name.endsWith(".js") && !name.endsWith("core.js"));
  let found = 0;
  for (const name of files)
    for (const [, text] of readFileSync(resolve(root, "miniprogram", name), "utf8")
      .matchAll(/\b(?:confirm|cancel)Text:\s*["'`]([^"'`]*)["'`]/g)) {
      found += 1;
      assert.ok(text.length <= 4, `${name}: “${text}” is over four characters`);
    }
  assert.ok(found >= 8, "the scan should find the dialogs");
});

test("one-tap sign-in asks for consent once and then reaches the server", async (t) => {
  const { storage, wx } = await fixture(t, {
    LINGOQUEST_WECHAT_APPID: "wx0123456789abcdef",
    LINGOQUEST_WECHAT_SECRET: "0123456789abcdef0123456789abcdef",
  });
  const open = wx.showModal;
  let asked = 0;
  wx.showModal = (options) => { asked += 1; open(options); };
  storage.delete("lq.consent");
  const login = loadPage("login");
  login.oneTap();
  await settle();
  assert.equal(login.data.error, "");
  // Once for the terms, once because this WeChat has no account yet.
  assert.equal(asked, 2);
  assert.ok(storage.get("lq.token"));
});

test("the same WeChat always comes back to the same account, and a new one is never made unasked", async (t) => {
  const { app, storage, wx } = await fixture(t, {
    LINGOQUEST_WECHAT_APPID: "wx0123456789abcdef",
    LINGOQUEST_WECHAT_SECRET: "0123456789abcdef0123456789abcdef",
  });
  const { db } = app.context;
  const count = () => db.prepare("SELECT count(*) n FROM users").get().n;
  const open = wx.showModal;
  const dialogs = [];
  const toasts = [];
  wx.showToast = ({ title }) => toasts.push(title);
  wx.showModal = (options) => { dialogs.push(options.title); options.success({ confirm: !options.title.includes("第一次") }); };
  const login = loadPage("login");
  login.oneTap();
  await settle();
  assert.match(login.data.error, /没有新建账号/);
  assert.equal(count(), 0);
  assert.equal(storage.get("lq.token"), undefined);

  wx.showModal = (options) => { dialogs.push(options.title); open(options); };
  login.oneTap();
  await settle();
  assert.equal(toasts.at(-1), "已新建账号");
  const first = storage.get("lq.user");
  const me = loadPage("me");
  await me.onShow();
  assert.match(me.data.since, /^\d{4} 年 \d+ 月 \d+ 日$/);

  // A new version, another phone or signing out: whatever was on the device is gone.
  for (let round = 0; round < 3; round += 1) {
    await me.logout();
    assert.equal(me.data.since, "");
    storage.clear();
    storage.set("lq.consent", require(resolve(root, "miniprogram/lib/core.js")).LEGAL_VERSION);
    dialogs.length = 0;
    await me.oneTap();
    await settle();
    assert.equal(storage.get("lq.user").id, first.id);
    assert.equal(storage.get("lq.user").createdAt, first.createdAt);
    assert.deepEqual(dialogs, [], "a returning learner is not asked anything");
    assert.equal(toasts.at(-1), "欢迎回来，还是原来的账号");
  }
  assert.equal(count(), 1);
});

test("feedback: guests are asked to sign in, learners send it once, see the answer and can delete it", async (t) => {
  const { app, wx, storage, navigations } = await fixture(t, {
    LINGOQUEST_WECHAT_APPID: "wx0123456789abcdef",
    LINGOQUEST_WECHAT_SECRET: "0123456789abcdef0123456789abcdef",
  });
  const { db } = app.context;
  const dialogs = [];
  const toasts = [];
  const modal = wx.showModal;
  wx.showModal = (options) => {
    dialogs.push(options);
    modal(options);
  };
  wx.showToast = ({ title }) => toasts.push(title);
  const guest = loadPage("feedback");
  guest.onShow();
  assert.equal(guest.data.signedIn, false);
  const { report } = require(resolve(root, "miniprogram/lib/report.js"));
  report("词汇 · deadline");
  await settle();
  assert.equal(dialogs.at(-1).title, "登录后才能提交");
  assert.equal(db.prepare("SELECT count(*) n FROM feedback").get().n, 0);

  const login = loadPage("login");
  login.oneTap();
  await settle();
  assert.ok(storage.get("lq.token"));

  // From a question: words are optional, and the dialog names the question for the owner.
  report("词汇 · deadline · 看词选义");
  await settle();
  assert.equal(dialogs.at(-1).editable, true);
  assert.equal(toasts.at(-1), "已提交，谢谢");
  const [row] = db.prepare("SELECT * FROM feedback").all();
  assert.equal(row.place, "词汇 · deadline · 看词选义");
  assert.equal(row.kind, "content");
  assert.match(row.body, /没有补充说明/);
  assert.equal(row.version, config.version);

  const page = loadPage("feedback");
  await page.onShow();
  page.pick({ currentTarget: { dataset: { id: "idea" } } });
  page.input({ detail: { value: "   " } });
  assert.equal(page.data.ready, false, "spaces are not a message");
  page.input({ detail: { value: "  想要夜间模式 " } });
  assert.equal(page.data.ready, true);
  // The answer to the first attempt gets lost. Trying again must not file it twice.
  const { request } = wx;
  wx.request = (options) =>
    options.method === "POST"
      ? request({ ...options, success: () => options.fail({ errMsg: "request:fail timeout" }) })
      : request(options);
  await page.submit();
  assert.ok(page.data.error);
  assert.equal(page.data.text, "  想要夜间模式 ");
  wx.request = request;
  await page.submit();
  assert.equal(page.data.error, "");
  assert.equal(page.data.text, "");
  assert.equal(page.data.sent, true);
  assert.deepEqual(page.data.items.map((item) => item.title), ["想要新功能", "内容有误 · 词汇 · deadline · 看词选义"]);

  db.prepare("UPDATE feedback SET status='done',reply='已修复',unread=1 WHERE id=?").run(row.id);
  const me = loadPage("me");
  await me.onShow();
  await settle();
  assert.equal(me.data.replies, 1);
  me.feedback();
  assert.equal(navigations.at(-1), "/pages/feedback/index");
  await page.onShow();
  const answered = page.data.items.find((item) => item.id === row.id);
  assert.deepEqual([answered.state, answered.reply, answered.unread], ["已解决", "已修复", true]);
  await settle();
  await me.onShow();
  await settle();
  assert.equal(me.data.replies, 0);

  page.remove({ currentTarget: { dataset: { id: row.id } } });
  await settle();
  assert.equal(page.data.items.length, 1);
  for (const { title, content = "", confirmText = "" } of dialogs)
    assert.ok(confirmText.length <= 4, title + content);
});

test("every practice page that judges an answer lets the learner report it", () => {
  for (const name of ["vocab", "reader", "episode", "drills", "challenge", "route"]) {
    const read = (kind) => readFileSync(resolve(root, `miniprogram/pages/${name}/index.${kind}`), "utf8");
    assert.match(read("wxml"), /bindtap="report"[^>]*>这题有问题</, name);
    assert.match(read("js"), /\n {2}report\(/, name);
  }
});
