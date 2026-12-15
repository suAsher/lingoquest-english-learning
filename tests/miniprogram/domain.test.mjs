import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const root = "../../miniprogram/";
const origin = "https://ashersucloud.xyz";

for (const channel of ["develop", "trial", "release"]) {
  test(`${channel} uses the filed origin without disabling domain checks`, async () => {
    const requests = [];
    const original = globalThis.wx;
    let debugRequests = 0;
    globalThis.wx = {
      getAccountInfoSync: () => ({ miniProgram: { envVersion: channel } }),
      getStorageSync: () => "",
      setEnableDebug: () => {
        debugRequests++;
      },
      request: ({ url, header, fail }) => {
        requests.push({ url, header });
        fail({ errMsg: "request:fail url not in domain list" });
      },
    };
    try {
      for (const path of [
        "config",
        "lib/api",
        "lib/content",
        "lib/network-error",
      ]) {
        delete require.cache[require.resolve(root + path)];
      }
      const config = require(root + "config");
      const api = require(root + "lib/api");
      const content = require(root + "lib/content");
      assert.equal(
        require(root + "project.config.json").setting.urlCheck,
        true,
      );
      assert.equal(config.webUrl, origin + "/");
      const message = channel === "release" ? /网页版/ : /服务器域名/;
      await assert.rejects(api.request("/api/config"), message);
      assert.equal(
        (await content.loadStory("work")).episodes[0].lines.length,
        12,
      );
      assert.equal((await content.loadWords()).length, 3766);
      assert.equal(requests[0].header["X-LingoQuest-Mp-Env"], channel);
      assert.deepEqual(
        requests.map((r) => r.url),
        [origin + "/api/config"],
      );
      assert.equal(
        content.mediaUrl("/media/test.m4a"),
        origin + "/media/test.m4a",
      );
      assert.equal(debugRequests, 0);
    } finally {
      if (original === undefined) delete globalThis.wx;
      else globalThis.wx = original;
    }
  });
}
