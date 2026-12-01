import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { setImmediate as nextTurn } from "node:timers/promises";
import vm from "node:vm";
import { buildServiceWorker } from "./build-sw.mjs";

const folders = [];
afterEach(async () => {
  await Promise.all(
    folders.splice(0).map((p) => rm(p, { recursive: true, force: true })),
  );
});

async function fixture() {
  const folder = await mkdtemp(join(tmpdir(), "lingoquest-sw-"));
  folders.push(folder);
  await mkdir(join(folder, "assets"));
  await writeFile(join(folder, "index.html"), "<main>English</main>");
  await writeFile(join(folder, "assets/app-abc.js"), "app();");
  return folder;
}

function environment(
  source,
  fetchImpl = async () => ({
    ok: true,
    clone() {
      return this;
    },
  }),
  { cacheError = false, addAllError = false, addAllImpl } = {},
) {
  const handlers = {};
  const values = new Map();
  const removed = [];
  const downloads = [];
  let activations = 0;
  const cache = {
    addAll: async (paths) => {
      downloads.push(paths);
      if (addAllError) throw new Error("network failed");
      await addAllImpl?.(paths);
      paths.forEach((request) => {
        const url = new URL(
          typeof request === "string" ? request : request.url,
          "https://app.test/",
        );
        values.set(url.href, { ok: true, path: url.pathname });
      });
    },
    match: async (key) =>
      values.get(
        typeof key === "string"
          ? new URL(key, "https://app.test/").href
          : key.url,
      ),
  };
  vm.runInNewContext(source, {
    URL,
    Response,
    Headers,
    Request: class extends Request {
      constructor(input, init) {
        super(input, init);
        this.priority = init?.priority;
      }
    },
    self: {
      location: { origin: "https://app.test" },
      clients: { claim: async () => {} },
      skipWaiting: async () => {
        activations += 1;
      },
      addEventListener: (name, handler) => {
        handlers[name] = handler;
      },
    },
    caches: {
      open: async () => {
        if (cacheError) throw new Error("cache denied");
        return cache;
      },
      keys: async () => ["unrelated", "lingoquest-static-v1-old"],
      delete: async (name) => {
        removed.push(name);
      },
    },
    fetch: fetchImpl,
  });
  return {
    handlers,
    values,
    removed,
    downloads,
    get activations() {
      return activations;
    },
  };
}

async function messageRequest(env, type, clientAssets = []) {
  let task;
  let result;
  env.handlers.message({
    data: { type, clientAssets },
    ports: [
      {
        postMessage: (value) => {
          result = value;
        },
      },
    ],
    waitUntil: (value) => {
      task = value;
    },
  });
  await task;
  return result;
}

test("build precaches shell and content assets, excludes sourcemaps and its own worker", async () => {
  const folder = await fixture();
  await writeFile(join(folder, "assets/app.js.map"), "{}");
  await writeFile(join(folder, "sw.js"), "old");
  await buildServiceWorker(folder);
  const source = await readFile(join(folder, "sw.js"), "utf8");
  assert.match(source, /\/index\.html/);
  assert.match(source, /\/assets\/app-abc\.js/);
  assert.doesNotMatch(source, /app\.js\.map/);
  assert.doesNotMatch(source, /"\/sw\.js"/);
});

test("API navigation and fetch always bypass the offline application cache", async () => {
  const folder = await fixture();
  await buildServiceWorker(folder);
  const env = environment(await readFile(join(folder, "sw.js"), "utf8"));
  for (const path of ["/api", "/api/session", "/api/admin/users"]) {
    for (const mode of ["navigate", "cors"]) {
      let intercepted = false;
      env.handlers.fetch({
        request: { method: "GET", url: `https://app.test${path}`, mode },
        respondWith: () => {
          intercepted = true;
        },
      });
      assert.equal(intercepted, false, `${path} ${mode}`);
    }
  }
});

for (const [range, status, text, contentRange] of [
  ["bytes=2-5", 206, "2345", "bytes 2-5/10"],
  ["bytes=7-", 206, "789", "bytes 7-9/10"],
  ["bytes=-3", 206, "789", "bytes 7-9/10"],
  ["bytes=12-20", 416, "", "bytes */10"],
  ["bytes=6-2", 416, "", "bytes */10"],
]) {
  test(`cached video serves offline range ${range}`, async () => {
    const folder = await fixture();
    await mkdir(join(folder, "media"));
    await writeFile(join(folder, "media/clip.mp4"), "0123456789");
    await buildServiceWorker(folder);
    const env = environment(
      await readFile(join(folder, "sw.js"), "utf8"),
      async () => {
        throw new Error("offline");
      },
    );
    env.values.set(
      "https://app.test/media/clip.mp4",
      new Response("0123456789", { headers: { "Content-Type": "video/mp4" } }),
    );
    let response;
    env.handlers.fetch({
      request: new Request("https://app.test/media/clip.mp4", {
        headers: { Range: range },
      }),
      respondWith(value) {
        response = value;
      },
    });
    const result = await response;
    assert.equal(result.status, status);
    assert.equal(result.headers.get("Content-Range"), contentRange);
    assert.equal(await result.text(), text);
  });
}

test("worker version changes when file content changes even if path is stable", async () => {
  const folder = await fixture();
  const first = await buildServiceWorker(folder);
  await writeFile(join(folder, "index.html"), "<main>New version</main>");
  const second = await buildServiceWorker(folder);
  assert.notEqual(first.version, second.version);
});

test("worker cache version includes generator behavior even with identical build assets", async () => {
  const folder = await fixture();
  const first = await buildServiceWorker(folder);
  const generatorFolder = await mkdtemp(
    join(tmpdir(), "lingoquest-generator-"),
  );
  folders.push(generatorFolder);
  const path = join(generatorFolder, "build-sw.mjs");
  const source = await readFile(
    new URL("./build-sw.mjs", import.meta.url),
    "utf8",
  );
  await writeFile(
    path,
    source + "\n// Different worker generation behavior.\n",
  );
  const generator = await import(pathToFileURL(path).href);
  const second = await generator.buildServiceWorker(folder);
  assert.notEqual(first.version, second.version);
});

for (const mode of ["install", "repair"]) {
  test(`${mode} downloads shell before media in low priority batches of at most four`, async () => {
    const folder = await fixture();
    await mkdir(join(folder, "media"));
    await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        writeFile(join(folder, `media/clip-${i}.mp4`), "video"),
      ),
    );
    const { assets } = await buildServiceWorker(folder);
    let inFlight = 0;
    let maxInFlight = 0;
    const env = environment(
      await readFile(join(folder, "sw.js"), "utf8"),
      undefined,
      {
        addAllImpl: async (paths) => {
          inFlight += paths.length;
          maxInFlight = Math.max(maxInFlight, inFlight);
          await nextTurn();
          inFlight -= paths.length;
        },
      },
    );
    if (mode === "install") {
      let installation;
      env.handlers.install({
        waitUntil: (task) => {
          installation = task;
        },
      });
      await installation;
    } else {
      assert.equal(
        (await messageRequest(env, "REPAIR_OFFLINE_CACHE")).ready,
        true,
      );
    }
    assert.ok(maxInFlight <= 4, `observed ${maxInFlight} concurrent downloads`);
    assert.ok(env.downloads.every((batch) => batch.length <= 4));
    const requests = env.downloads.flat();
    assert.deepEqual(
      Array.from(
        requests.slice(0, 2),
        (request) => new URL(request.url).pathname,
      ),
      ["/index.html", "/assets/app-abc.js"],
    );
    assert.deepEqual(
      Array.from(requests, (request) => new URL(request.url).pathname).sort(),
      assets,
    );
    assert.ok(requests.every((request) => request.priority === "low"));
    assert.ok(requests.every((request) => /^sha256-/.test(request.integrity)));
    assert.ok(
      requests.every(
        (request) =>
          request.cache === (mode === "repair" ? "reload" : "default"),
      ),
    );
  });
}

test("installation waits for the complete media pack and rejects a failed later batch", async () => {
  const folder = await fixture();
  await mkdir(join(folder, "media"));
  await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      writeFile(join(folder, `media/clip-${i}.mp4`), "video"),
    ),
  );
  await buildServiceWorker(folder);
  let rejectMedia;
  const blocked = new Promise((_, reject) => {
    rejectMedia = reject;
  });
  const env = environment(
    await readFile(join(folder, "sw.js"), "utf8"),
    undefined,
    {
      addAllImpl: async (paths) => {
        if (
          paths.some((request) =>
            new URL(
              request.url ?? request,
              "https://app.test",
            ).pathname.startsWith("/media/"),
          )
        )
          await blocked;
      },
    },
  );
  let installation;
  env.handlers.install({
    waitUntil: (task) => {
      installation = task;
    },
  });
  const rejected = assert.rejects(installation, /media failed/);
  await nextTurn();
  const status = await messageRequest(env, "OFFLINE_STATUS");
  assert.equal(status.ready, false);
  assert.equal(status.cached, 2, "shell is stored before media downloads");
  rejectMedia(new Error("media failed"));
  await rejected;
  assert.deepEqual(env.removed, []);
  assert.equal((await messageRequest(env, "OFFLINE_STATUS")).ready, false);
});

test("generation rejects an incomplete build without the app shell", async () => {
  const folder = await fixture();
  await rm(join(folder, "index.html"));
  await assert.rejects(buildServiceWorker(folder), /Build index.html/);
});

test("offline navigation falls back to cached shell, while external and POST requests are untouched", async () => {
  const folder = await fixture();
  await buildServiceWorker(folder);
  const source = await readFile(join(folder, "sw.js"), "utf8");
  const env = environment(source, async () => {
    throw new Error("offline");
  });
  let installation;
  env.handlers.install({
    waitUntil: (value) => {
      installation = value;
    },
  });
  await installation;
  let response;
  env.handlers.fetch({
    request: {
      url: "https://app.test/lesson",
      method: "GET",
      mode: "navigate",
    },
    respondWith: (value) => {
      response = value;
    },
  });
  assert.equal((await response).path, "/index.html");
  let intercepted = false;
  for (const request of [
    { url: "https://external.test/", method: "GET" },
    { url: "https://app.test/", method: "POST" },
    { url: "https://app.test/api/private", method: "GET" },
  ]) {
    env.handlers.fetch({
      request,
      respondWith: () => {
        intercepted = true;
      },
    });
  }
  assert.equal(intercepted, false);
});

test("cached static asset survives offline and activation removes only previous app caches", async () => {
  const folder = await fixture();
  await buildServiceWorker(folder);
  const env = environment(
    await readFile(join(folder, "sw.js"), "utf8"),
    async () => {
      throw new Error("offline");
    },
  );
  let installation;
  env.handlers.install({
    waitUntil: (value) => {
      installation = value;
    },
  });
  await installation;
  let response;
  env.handlers.fetch({
    request: { url: "https://app.test/assets/app-abc.js", method: "GET" },
    respondWith: (value) => {
      response = value;
    },
  });
  assert.equal((await response).path, "/assets/app-abc.js");
  let activation;
  env.handlers.activate({
    waitUntil: (value) => {
      activation = value;
    },
  });
  await activation;
  assert.deepEqual(env.removed, ["lingoquest-static-v1-old"]);
});

test("update does not force activation during a running lesson", async () => {
  const folder = await fixture();
  await buildServiceWorker(folder);
  const source = await readFile(join(folder, "sw.js"), "utf8");
  const env = environment(source);
  let installation;
  env.handlers.install({
    waitUntil: (task) => {
      installation = task;
    },
  });
  await installation;
  assert.equal(env.activations, 0);
  assert.doesNotMatch(source, /cache\.put\(/);
});

test("offline status reports the controlling worker cache and rejects missing client assets", async () => {
  const folder = await fixture();
  const { version } = await buildServiceWorker(folder);
  const env = environment(await readFile(join(folder, "sw.js"), "utf8"));
  assert.equal(typeof env.handlers.message, "function");
  async function query(clientAssets) {
    let task;
    let result;
    env.handlers.message({
      data: { type: "OFFLINE_STATUS", clientAssets },
      ports: [
        {
          postMessage: (value) => {
            result = value;
          },
        },
      ],
      waitUntil: (value) => {
        task = value;
      },
    });
    await task;
    return result;
  }
  assert.equal((await query(["/assets/app-abc.js"])).ready, false);
  let installation;
  env.handlers.install({
    waitUntil: (value) => {
      installation = value;
    },
  });
  await installation;
  const ready = await query(["/assets/app-abc.js"]);
  assert.equal(ready.ready, true);
  assert.equal(ready.type, "OFFLINE_STATUS_RESULT");
  assert.equal(ready.version, version);
  assert.equal(ready.cached, 2);
  assert.equal(ready.total, 2);
  assert.equal((await query(["/assets/new-client.js"])).ready, false);
  assert.equal(
    (await query(["https://external.test/assets/app-abc.js"])).ready,
    false,
  );
  env.values.delete("https://app.test/index.html");
  assert.equal((await query(["/assets/app-abc.js"])).ready, false);
});

test("offline status ignores malformed or unrelated messages and handles cache failure", async () => {
  const folder = await fixture();
  await buildServiceWorker(folder);
  const source = await readFile(join(folder, "sw.js"), "utf8");
  const env = environment(source);
  assert.equal(typeof env.handlers.message, "function");
  for (const data of [
    null,
    {},
    { type: "OTHER" },
    { type: "OFFLINE_STATUS", clientAssets: "bad" },
  ]) {
    let intercepted = false;
    env.handlers.message({
      data,
      ports: [
        {
          postMessage: () => {
            throw new Error("unexpected reply");
          },
        },
      ],
      waitUntil: () => {
        intercepted = true;
      },
    });
    assert.equal(intercepted, false);
  }
  const failed = environment(source, undefined, { cacheError: true });
  let task;
  let result;
  failed.handlers.message({
    data: { type: "OFFLINE_STATUS", clientAssets: [] },
    ports: [
      {
        postMessage: (value) => {
          result = value;
        },
      },
    ],
    waitUntil: (value) => {
      task = value;
    },
  });
  await task;
  assert.equal(result.ready, false);
  assert.equal(result.error, true);
});

test("explicit offline repair restores evicted content using fixed reload requests", async () => {
  const folder = await fixture();
  const { version } = await buildServiceWorker(folder);
  const env = environment(await readFile(join(folder, "sw.js"), "utf8")),
    assets = ["/assets/app-abc.js"];
  let installation;
  env.handlers.install({
    waitUntil: (value) => {
      installation = value;
    },
  });
  await installation;
  env.values.delete("https://app.test/assets/app-abc.js");
  assert.equal(
    (await messageRequest(env, "OFFLINE_STATUS", assets)).ready,
    false,
  );
  const result = await messageRequest(env, "REPAIR_OFFLINE_CACHE", assets);
  assert.ok(result, "repair must reply through its waitUntil task");
  assert.equal(result.ready, true);
  assert.equal(result.type, "REPAIR_OFFLINE_CACHE_RESULT");
  assert.equal(result.version, version);
  assert.deepEqual(
    Array.from(
      env.downloads.at(-1),
      (request) => new URL(request.url).pathname,
    ),
    ["/assets/app-abc.js"],
  );
  assert.ok(
    env.downloads.at(-1).every((request) => request.cache === "reload"),
  );
  assert.ok(
    env.downloads
      .at(-1)
      .every((request) => /^sha256-[A-Za-z0-9+/]+=*$/.test(request.integrity)),
  );
  assert.deepEqual(env.removed, []);
  let response;
  env.handlers.fetch({
    request: { url: "https://app.test/assets/app-abc.js", method: "GET" },
    respondWith: (value) => {
      response = value;
    },
  });
  assert.equal((await response).path, "/assets/app-abc.js");
  assert.equal(
    (
      await messageRequest(env, "REPAIR_OFFLINE_CACHE", [
        "/assets/other-version.js",
      ])
    ).ready,
    false,
  );
});

test("repair downloads only one evicted video and leaves the remaining complete cache untouched", async () => {
  const folder = await fixture();
  await mkdir(join(folder, "media"));
  await Promise.all(
    Array.from({ length: 12 }, (_, i) =>
      writeFile(join(folder, `media/clip-${i}.mp4`), "video"),
    ),
  );
  await buildServiceWorker(folder);
  const env = environment(await readFile(join(folder, "sw.js"), "utf8"));
  let installation;
  env.handlers.install({
    waitUntil: (task) => {
      installation = task;
    },
  });
  await installation;
  const previousDownloads = env.downloads.length;
  const shell = env.values.get("https://app.test/index.html");
  env.values.delete("https://app.test/media/clip-7.mp4");
  assert.equal((await messageRequest(env, "REPAIR_OFFLINE_CACHE")).ready, true);
  const requests = env.downloads.slice(previousDownloads).flat();
  assert.deepEqual(
    Array.from(requests, (request) => new URL(request.url).pathname),
    ["/media/clip-7.mp4"],
  );
  assert.equal(env.values.get("https://app.test/index.html"), shell);
});

test("repair of a complete cache makes zero network requests", async () => {
  const folder = await fixture();
  await buildServiceWorker(folder);
  const env = environment(await readFile(join(folder, "sw.js"), "utf8"));
  let installation;
  env.handlers.install({
    waitUntil: (task) => {
      installation = task;
    },
  });
  await installation;
  const previousDownloads = env.downloads.length;
  const result = await messageRequest(env, "REPAIR_OFFLINE_CACHE");
  assert.equal(result.ready, true);
  assert.equal(result.cached, result.total);
  assert.equal(env.downloads.length, previousDownloads);
});

for (const fail of [false, true]) {
  test(`repair replaces a non-ok response while preserving other files${fail ? " on failure" : ""}`, async () => {
    const folder = await fixture();
    await buildServiceWorker(folder);
    const env = environment(
      await readFile(join(folder, "sw.js"), "utf8"),
      undefined,
      { addAllError: fail },
    );
    const shell = { ok: true, path: "/index.html" };
    const broken = { ok: false, status: 503 };
    env.values.set("https://app.test/index.html", shell);
    env.values.set("https://app.test/assets/app-abc.js", broken);
    const result = await messageRequest(env, "REPAIR_OFFLINE_CACHE");
    assert.equal(result.ready, !fail);
    assert.equal(Boolean(result.error), fail);
    assert.deepEqual(
      Array.from(
        env.downloads.flat(),
        (request) => new URL(request.url).pathname,
      ),
      ["/assets/app-abc.js"],
    );
    assert.equal(env.values.get("https://app.test/index.html"), shell);
    assert.equal(
      env.values.get("https://app.test/assets/app-abc.js") === broken,
      fail,
    );
    assert.deepEqual(env.removed, []);
  });
}

test("offline repair failure preserves existing cached files and does not claim readiness", async () => {
  const folder = await fixture();
  await buildServiceWorker(folder);
  const env = environment(
    await readFile(join(folder, "sw.js"), "utf8"),
    undefined,
    { addAllError: true },
  );
  const original = { ok: true, path: "/index.html" };
  env.values.set("https://app.test/index.html", original);
  const result = await messageRequest(env, "REPAIR_OFFLINE_CACHE", []);
  assert.ok(result);
  assert.equal(result.ready, false);
  assert.equal(result.error, true);
  assert.equal(env.values.get("https://app.test/index.html"), original);
  assert.equal(env.values.size, 1);
  assert.deepEqual(env.removed, []);
});

test("an HTTP error navigation uses offline shell and does not replace cached content", async () => {
  const folder = await fixture();
  await buildServiceWorker(folder);
  const env = environment(
    await readFile(join(folder, "sw.js"), "utf8"),
    async () => ({ ok: false, status: 503 }),
  );
  let installation;
  env.handlers.install({
    waitUntil: (value) => {
      installation = value;
    },
  });
  await installation;
  let response;
  env.handlers.fetch({
    request: { url: "https://app.test/", method: "GET", mode: "navigate" },
    respondWith: (value) => {
      response = value;
    },
  });
  assert.equal((await response).path, "/index.html");
});

async function updateRequest(
  env,
  data,
  source = { type: "window", id: "learner", url: "https://app.test/" },
) {
  let task, result;
  env.handlers.message({
    data,
    source,
    ports: [
      {
        postMessage: (value) => {
          result = value;
        },
      },
    ],
    waitUntil: (value) => {
      task = value;
    },
  });
  await task;
  return result;
}

async function installedUpdate(options) {
  const folder = await fixture();
  const built = await buildServiceWorker(folder);
  const env = environment(
    await readFile(join(folder, "sw.js"), "utf8"),
    undefined,
    options,
  );
  let installation;
  env.handlers.install({
    waitUntil: (task) => {
      installation = task;
    },
  });
  await installation;
  return { env, built };
}

test("update metadata never activates a waiting worker and requires a same-origin window", async () => {
  const { env, built } = await installedUpdate();
  assert.equal(env.activations, 0);
  const reply = await updateRequest(env, { type: "GET_APP_VERSION" });
  assert.equal(reply.type, "GET_APP_VERSION_RESULT");
  assert.equal(reply.version, built.version);
  assert.equal(env.activations, 0);
  assert.equal(
    await updateRequest(
      env,
      { type: "GET_APP_VERSION" },
      { type: "window", url: "https://other.test/" },
    ),
    undefined,
  );
  assert.equal(
    await updateRequest(
      env,
      { type: "GET_APP_VERSION" },
      { type: "sharedworker", url: "https://app.test/" },
    ),
    undefined,
  );
});

test("only an explicit confirmed update with a complete cache activates the worker", async () => {
  const { env } = await installedUpdate();
  assert.equal(
    await updateRequest(env, { type: "ACTIVATE_UPDATE" }),
    undefined,
  );
  assert.equal(env.activations, 0);
  const reply = await updateRequest(env, {
    type: "ACTIVATE_UPDATE",
    confirmed: true,
  });
  assert.equal(reply.type, "ACTIVATE_UPDATE_RESULT");
  assert.equal(reply.accepted, true);
  assert.equal(reply.ready, true);
  assert.equal(env.activations, 1);
  assert.deepEqual(env.removed, []);
});

test("an evicted or failed cache entry prevents requested activation without erasing saves or caches", async () => {
  for (const missing of [true, false]) {
    const { env } = await installedUpdate();
    if (missing) env.values.delete("https://app.test/assets/app-abc.js");
    else env.values.set("https://app.test/assets/app-abc.js", { ok: false });
    const reply = await updateRequest(env, {
      type: "ACTIVATE_UPDATE",
      confirmed: true,
    });
    assert.equal(reply.accepted, false);
    assert.equal(reply.ready, false);
    assert.equal(env.activations, 0);
    assert.deepEqual(env.removed, []);
  }
});

test("wrong-origin or malformed activation requests cannot bypass explicit confirmation", async () => {
  const { env } = await installedUpdate();
  for (const source of [
    undefined,
    null,
    { type: "window", url: "data:text/html,hi" },
    { type: "window", url: "https://other.test/" },
    { type: "window", url: "bad url" },
  ]) {
    // undefined is deliberately passed directly: a missing source must be refused.
    let task;
    env.handlers.message({
      data: { type: "ACTIVATE_UPDATE", confirmed: true },
      source,
      ports: [
        {
          postMessage() {
            throw new Error("must not reply");
          },
        },
      ],
      waitUntil: (value) => {
        task = value;
      },
    });
    await task;
  }
  env.handlers.message({
    data: { type: "ACTIVATE_UPDATE", confirmed: true },
    source: { type: "window", url: "https://app.test/" },
    ports: [],
    waitUntil() {
      throw new Error("missing port must not start");
    },
  });
  assert.equal(env.activations, 0);
});

test("cache-access failure reports a refused update rather than activating", async () => {
  const folder = await fixture();
  await buildServiceWorker(folder);
  const env = environment(
    await readFile(join(folder, "sw.js"), "utf8"),
    undefined,
    { cacheError: true },
  );
  const reply = await updateRequest(env, {
    type: "ACTIVATE_UPDATE",
    confirmed: true,
  });
  assert.equal(reply.accepted, false);
  assert.equal(reply.ready, false);
  assert.equal(reply.error, true);
  assert.equal(env.activations, 0);
});

test("vocabulary and listening narration are left out of the precache but other media stays in", async () => {
  const folder = await fixture();
  await mkdir(join(folder, "media/vocab/w"), { recursive: true });
  await mkdir(join(folder, "media/reader"), { recursive: true });
  await writeFile(join(folder, "media/vocab/w/1.m4a"), "word");
  await writeFile(join(folder, "media/reader/a.m4a"), "line");
  const { assets } = await buildServiceWorker(folder);
  assert.ok(assets.includes("/media/reader/a.m4a"));
  assert.ok(!assets.some((path) => path.startsWith("/media/vocab/")));
  await mkdir(join(folder, "media/listen/work"), { recursive: true });
  await writeFile(join(folder, "media/listen/work/1-0.m4a"), "line");
  const again = await buildServiceWorker(folder);
  assert.ok(!again.assets.some((path) => path.startsWith("/media/listen/")));
});
