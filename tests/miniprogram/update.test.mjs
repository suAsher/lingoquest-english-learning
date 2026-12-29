import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const file = require.resolve("../../miniprogram/lib/update.js");

// A fresh copy of the module stands for one launch.
function launch(t, { supported = true } = {}) {
  const state = { route: "pages/today/index", modals: [], restarts: 0 };
  globalThis.getCurrentPages = () =>
    state.route ? [{ route: "pages/today/index" }, { route: state.route }] : [];
  globalThis.wx = { showModal: (options) => state.modals.push(options) };
  if (supported)
    globalThis.wx.getUpdateManager = () => ({
      onUpdateReady: (callback) => (state.downloaded = callback),
      applyUpdate: () => state.restarts++,
    });
  t.after(() => {
    delete globalThis.getCurrentPages;
    delete globalThis.wx;
  });
  delete require.cache[file];
  state.update = require(file);
  state.update.watch();
  return state;
}

test("nothing is asked until a new release has been downloaded", (t) => {
  const state = launch(t);
  state.update.offer();
  assert.equal(state.modals.length, 0);
  state.downloaded();
  assert.equal(state.modals.length, 1);
  assert.equal(state.restarts, 0, "never restarts without a yes");
  state.modals[0].success({ confirm: true });
  assert.equal(state.restarts, 1);
});

test("an exercise is not interrupted; the question waits for Today or Me", (t) => {
  const state = launch(t);
  state.route = "pages/episode/index";
  state.downloaded();
  state.route = "pages/vocab/index";
  state.update.offer();
  assert.equal(state.modals.length, 0);
  state.route = "pages/me/index";
  state.update.offer();
  assert.equal(state.modals.length, 1);
});

test("answering later is respected for the rest of this launch", (t) => {
  const state = launch(t);
  state.downloaded();
  state.modals[0].success({ confirm: false });
  state.update.offer();
  assert.equal(state.modals.length, 1);
  assert.equal(state.restarts, 0);
});

test("old WeChat versions and an empty page stack are harmless", (t) => {
  launch(t, { supported: false }).update.offer();
  const state = launch(t);
  state.route = "";
  state.downloaded();
  assert.equal(state.modals.length, 0);
});

test("the app starts the check, and both calm pages offer the restart", (t) => {
  const state = launch(t);
  state.downloaded = null;
  let app;
  globalThis.App = (definition) => (app = definition);
  t.after(() => delete globalThis.App);
  Object.assign(globalThis.wx, {
    getStorageSync: () => "",
    request: ({ fail }) => fail({ errMsg: "offline" }),
  });
  const appFile = require.resolve("../../miniprogram/app.js");
  delete require.cache[appFile];
  require(appFile);
  app.onLaunch();
  assert.equal(typeof state.downloaded, "function");
  for (const name of ["today", "me"]) {
    let page;
    globalThis.Page = (definition) => (page = definition);
    const pageFile = require.resolve(
      `../../miniprogram/pages/${name}/index.js`,
    );
    delete require.cache[pageFile];
    require(pageFile);
    delete globalThis.Page;
    state.route = "pages/listen/index";
    state.downloaded();
    const before = state.modals.length;
    state.route = `pages/${name}/index`;
    page.onShow.call({ refresh() {}, setData() {}, data: {} });
    assert.equal(state.modals.length, before + 1, name);
  }
});

test("no page names a method `route`, which would hide WeChat's own page.route", () => {
  // The update question and the tab bar both read page.route.
  const root = new URL("../../miniprogram/pages/", import.meta.url);
  const bad = readdirSync(root, { recursive: true })
    .filter((name) => name.endsWith(".js"))
    .filter((name) =>
      /^ {2}(async )?route\s*[(:]/m.test(readFileSync(new URL(name, root), "utf8")),
    );
  assert.deepEqual(bad, []);
});
