/** Playback while WeChat is still fetching the subpackage that holds the bundled recordings. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const lib = new URL("../../miniprogram/lib/", import.meta.url);
const clips = require("../../miniprogram/pages/drills/first-clips");
const bundled = "/media/listen/work/1-0.m4a";
const site = (path) => "https://ashersucloud.xyz" + path;

/** Loads audio.js the way WeChat does: a subpackage arrives later, through a callback. */
function load(t) {
  const requests = [];
  const played = [];
  const options = [];
  const player = {
    offEnded() {},
    offError() {},
    stop() {},
    play() {
      played.push(this.src);
    },
    onEnded(fn) {
      this.ended = fn;
    },
    onError(fn) {
      this.failed = fn;
    },
  };
  const wx = {
    env: { USER_DATA_PATH: "wxfile://usr" },
    getFileSystemManager: () => ({ writeFileSync() {} }),
    createInnerAudioContext: () => player,
    setInnerAudioOption: (value) => options.push(value),
  };
  const run = (name, need) => {
    const module = { exports: {} };
    new Function("require", "module", "wx", readFileSync(new URL(name, lib), "utf8"))(need, module, wx);
    return module.exports;
  };
  const localAudio = run("local-audio.js", (path, done, failed) =>
    path === "./clip-list"
      ? require("../../miniprogram/lib/clip-list")
      : void requests.push({ done, failed }),
  );
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const audio = run("audio.js", (path) =>
    path === "./local-audio" ? localAudio : { mediaUrl: site },
  );
  return { audio, player, played, requests, options };
}
const settle = () => new Promise((done) => setImmediate(done));

test("lessons play with the iPhone silent switch on", (t) => {
  const { audio, options } = load(t);
  audio.play("/media/listen/work/2-0.m4a");
  audio.play("/media/listen/work/2-1.m4a");
  assert.deepEqual(options, [{ obeyMuteSwitch: false }]);
});

test("a bundled clip waits for its package while other clips start at once", async (t) => {
  const { audio, played, requests } = load(t);
  audio.play("/media/listen/work/2-0.m4a");
  assert.deepEqual(played, [site("/media/listen/work/2-0.m4a")]);
  assert.equal(requests.length, 0);
  audio.play(bundled);
  assert.equal(played.length, 1);
  requests[0].done(clips);
  await settle();
  assert.match(played[1], /^wxfile:/);
  t.mock.timers.tick(5000);
  assert.equal(played.length, 2);
  audio.play(bundled);
  assert.match(played[2], /^wxfile:/);
  assert.equal(requests.length, 1);
});

test("a slow package falls back to the website, and is used if that fails too", (t) => {
  const { audio, player, played, requests } = load(t);
  const results = [];
  audio.play(bundled, (ok) => results.push(ok));
  t.mock.timers.tick(3000);
  assert.deepEqual(played, [site(bundled)]);
  requests[0].done(clips);
  player.failed();
  assert.match(played[1], /^wxfile:/);
  player.failed();
  assert.deepEqual(results, [false]);
});

test("a failed package download is tried again on the next playback", async (t) => {
  const { audio, played, requests } = load(t);
  audio.play(bundled);
  requests[0].failed(new Error("timeout"));
  await settle();
  assert.deepEqual(played, [site(bundled)]);
  audio.play(bundled);
  assert.equal(requests.length, 2);
});

test("stopping while the package downloads keeps the clip silent", async (t) => {
  const { audio, played, requests } = load(t);
  audio.play(bundled);
  audio.stop();
  requests[0].done(clips);
  await settle();
  t.mock.timers.tick(5000);
  assert.deepEqual(played, []);
});
