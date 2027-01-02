import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const load = (name) => readFileSync(new URL("../../miniprogram/" + name, import.meta.url), "utf8");
const origin = "https://ashersucloud.xyz";

function fixture() {
  let page;
  const requests = [], timers = new Set(), aborted = [];
  const config = { apiBase: origin, webUrl: origin + "/", env: "trial", version: "0.28.3" };
  const issue = (options) => {
    requests.push(options);
    return { abort: () => aborted.push(options.url) };
  };
  const wx = {
    request: issue,
    downloadFile: issue,
    getFileSystemManager: () => ({
      readFileSync(file) {
        if (file === "sample") return Buffer.from("0000ftypM4A ");
        if (file === "html") return Buffer.from("<!doctype html>");
        throw new Error("private file name");
      },
    }),
  };
  const checker = { exports: {} };
  runInNewContext(load("lib/connection-check.js"), {
    module: checker, wx, require: () => config,
    setTimeout: (fn) => { timers.add(fn); return fn; },
    clearTimeout: (fn) => timers.delete(fn),
  });
  runInNewContext(load("pages/me/index.js"), {
    Page(options) {
      page = { ...options, setData(patch) { Object.assign(this.data, patch); } };
    },
    require(name) {
      if (name === "../../config") return config;
      if (name === "../../lib/connection-check") return checker.exports;
      return {};
    },
  });
  return { page, wx, requests, timers, aborted };
}

test("only a tap starts both public probes, without session data or duplicate requests", async () => {
  const { page, requests, timers } = fixture();
  assert.equal(requests.length, 0);
  assert.equal(page.data.channel, "体验版");
  const done = page.checkConnection();
  await page.checkConnection();
  assert.equal(requests.length, 2);
  assert.equal(requests[0].method, "GET");
  assert.equal(requests[0].url, origin + "/api/health");
  assert.equal(requests[1].url, origin + "/media/listen/work/1-3.m4a");
  for (const options of requests) {
    assert.equal(options.header, undefined);
    assert.equal(options.data, undefined);
    assert.ok(options.timeout > 0 && options.timeout <= 10000);
  }
  requests[1].success({ statusCode: 200, tempFilePath: "sample" });
  requests[0].success({ statusCode: 200, data: { success: true, data: { status: "ok", version: "0.28.3" } } });
  await done;
  assert.equal(timers.size, 0);
  assert.equal(page.data.checking, false);
  assert.equal(page.data.connection.health.text, "正常 · 0.28.3");
  assert.equal(page.data.connection.audio.text, "下载成功");
});

test("separates domain, timeout and HTTP failures and never exposes raw messages", async () => {
  const { page, requests } = fixture();
  let done = page.checkConnection();
  requests[0].fail({ errMsg: "request:fail url not in domain list ?user=private" });
  requests[1].fail({ errMsg: "downloadFile:fail timeout ?code=private" });
  await done;
  assert.equal(page.data.connection.health.text, "微信拦截了域名");
  assert.equal(page.data.connection.audio.text, "连接超时");
  done = page.checkConnection();
  requests[2].success({ statusCode: 503, data: "private" });
  requests[3].success({ statusCode: 200, tempFilePath: "sample" });
  await done;
  assert.equal(page.data.connection.health.text, "返回错误 503");
  assert.equal(page.data.connection.audio.ok, true);
  assert.equal(page.data.error, "");
});

test("an HTML fallback, a missing file or an invalid API shape cannot be reported as success", async () => {
  for (const file of [undefined, "html", "private"]) {
    const { page, requests } = fixture();
    const done = page.checkConnection();
    requests[0].success({ statusCode: 200, data: { success: true, data: { status: "ok", version: "private" } } });
    requests[1].success({ statusCode: 200, tempFilePath: file });
    await done;
    assert.equal(page.data.connection.health.ok, false);
    assert.equal(page.data.connection.audio.ok, false);
    assert.doesNotMatch(JSON.stringify(page.data.connection), /private/);
  }
});

test("a stalled task times out independently and late callbacks cannot update an unloaded page", async () => {
  const { page, wx, requests, timers, aborted } = fixture();
  wx.request = () => { throw Error("private"); };
  const done = page.checkConnection();
  for (const expire of [...timers]) expire();
  await done;
  assert.equal(aborted.length, 1);
  assert.equal(page.data.connection.health.text, "网络连接失败");
  assert.equal(page.data.connection.audio.text, "连接超时");
  const retry = page.checkConnection();
  page.onUnload();
  requests[1].success({ statusCode: 200, tempFilePath: "sample" });
  await retry;
  assert.equal(page.data.connection, null);
});
