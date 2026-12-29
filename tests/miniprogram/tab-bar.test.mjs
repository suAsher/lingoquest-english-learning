import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const file = require.resolve("../../miniprogram/custom-tab-bar/index.js");
const { stand } = require("../../miniprogram/lib/bar.js");
const ROUTES = ["today", "vocab", "listen", "me"].map((name) => `pages/${name}/index`);

/** The app as WeChat runs it: one bar for every tab page, created with the page. */
function app(t) {
  let definition;
  const state = { stack: ROUTES[0], switched: [], fail: false };
  globalThis.Component = (value) => (definition = value);
  globalThis.wx = {
    pageScrollTo() { state.scrolled = true; },
    switchTab({ url, fail }) { state.fail ? fail() : state.switched.push(url); },
  };
  // On a phone the stack names the previous page until the change is over.
  globalThis.getCurrentPages = () => [{ route: state.stack }];
  delete require.cache[file];
  require(file);
  t.after(() => ["Component", "wx", "getCurrentPages"].forEach((key) => delete globalThis[key]));
  state.bar = () => {
    const bar = { data: { ...definition.data }, setData(patch) { Object.assign(this.data, patch); }, ...definition.methods };
    definition.lifetimes.attached.call(bar);
    return { getTabBar: () => bar, bar };
  };
  state.tap = (page, index) => page.bar.open({ currentTarget: { dataset: { index } } });
  return state;
}

test("a tab lights up at once, before its page is there", (t) => {
  const state = app(t);
  const today = state.bar();
  stand(today, 0);
  state.tap(today, 2);
  assert.equal(today.bar.data.selected, 2);
  assert.deepEqual(state.switched, ["/pages/listen/index"]);
});

test("the bar of a new page names that page while the stack still names the last one", (t) => {
  const state = app(t);
  const vocab = state.bar();
  stand(vocab, 1);
  state.stack = ROUTES[1];
  state.tap(vocab, 2);
  const listen = state.bar();
  assert.equal(listen.bar.data.selected, 2, "right from the first frame");
  stand(listen, 2);
  assert.equal(listen.bar.data.selected, 2);
  stand(vocab, 1); // 词汇 hides and waits as itself
  assert.equal(vocab.bar.data.selected, 1);
});

test("quick taps and a page opened from elsewhere still end on the right tab", (t) => {
  const state = app(t);
  const today = state.bar();
  stand(today, 0);
  state.tap(today, 1);
  state.tap(today, 3);
  const vocab = state.bar(); // created late, for the first tap
  stand(vocab, 1);
  assert.equal(vocab.bar.data.selected, 1);
  const listen = state.bar(); // opened by a button of a page, not by the bar
  stand(listen, 2);
  assert.equal(listen.bar.data.selected, 2);
});

test("a failed change goes back, and the current tab scrolls to the top", (t) => {
  const state = app(t);
  const today = state.bar();
  stand(today, 0);
  state.fail = true;
  state.tap(today, 1);
  assert.equal(today.bar.data.selected, 0);
  state.tap(today, 0);
  assert.equal(state.scrolled, true);
});

test("every tab page tells its bar who it is, and touch feedback is never left at the slow default", () => {
  const root = new URL("../../miniprogram/", import.meta.url);
  const { tabBar } = JSON.parse(readFileSync(new URL("app.json", root), "utf8"));
  assert.deepEqual(tabBar.list.map(({ pagePath }) => pagePath), ROUTES);
  ROUTES.forEach((route, index) => {
    const source = readFileSync(new URL(`${route}.js`, root), "utf8");
    assert.equal(source.split(`stand(this, ${index});`).length - 1, 2, `${route}: onShow and onHide`);
  });
  for (const name of readdirSync(root, { recursive: true }).filter((item) => item.endsWith(".wxml"))) {
    const source = readFileSync(new URL(name, root), "utf8");
    for (const [tag] of source.matchAll(/<(?:view|text)(?:"[^"]*"|[^">])*hover-class=(?:"[^"]*"|[^">])*>/g))
      assert.match(tag, /hover-stay-time/, `${name}: ${tag.slice(0, 80)}`);
  }
});
