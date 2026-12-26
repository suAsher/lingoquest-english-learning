import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const read = (path) => readFileSync(new URL("../../" + path, import.meta.url));
const json = (path) => JSON.parse(read(path));
const content = require("../../miniprogram/lib/content");
const unpack = require("../../miniprogram/lib/lessons");
const drills = require("../../miniprogram/pages/drills/lesson-extras");
const clips = require("../../miniprogram/pages/drills/first-clips");

test("no network or storage is required to open any word or lesson on first launch", async () => {
  for (const name of ["words", "forms"]) {
    assert.deepEqual(unpack(name), json("src/vocab/data/" + name + ".json"));
  }
  const words = await content.loadWords();
  const original = json("src/vocab/data/words.json");
  assert.equal(words.length, original.length);
  assert.ok(
    words.every(
      (item, i) => item.rank === i + 1 && item.word === original[i][0],
    ),
  );
  assert.equal(
    (await content.wordFinder())(words.at(-1).word).word,
    words.at(-1).word,
  );
  const files = readdirSync(
    new URL("../../src/listen/data/", import.meta.url),
  ).filter((f) => f.endsWith(".json"));
  for (const name of files) {
    const id = name.slice(0, -5);
    assert.deepEqual(
      await content.loadStory(id),
      json("src/listen/data/" + name),
    );
    assert.deepEqual(drills("extras/" + id), json("src/listen/extras/" + name));
    assert.throws(() => unpack("extras/" + id));
  }
  await assert.rejects(content.loadStory("unknown"), /找不到/);
});

test("first episode, starter scenes and the first vocabulary cards have exact bundled clips", () => {
  const core = require("../../miniprogram/lib/core");
  const first = unpack("data/work").episodes[0];
  for (const [key, data] of Object.entries(clips))
    assert.deepEqual(Buffer.from(data, "base64"), read("public" + key));
  first.lines.forEach((_, i) =>
    assert.ok(clips[core.lineAudioUrl("work", 1, i)]),
  );
  for (const s of core.scenes)
    assert.ok(clips[core.starterLesson(undefined, "2026-12-15", s.id).audio]);
  for (let i = 1; i <= 5; i++) {
    assert.ok(clips[core.wordAudioUrl(i)]);
    assert.ok(clips[core.exampleAudioUrl(i)]);
  }
});

test("phone playback uses packaged bytes, retries the filed HTTPS source once, and ignores stale callbacks", (t) => {
  const paths = [],
    results = [];
  const player = {
    offEnded() {},
    offError() {},
    stop() {},
    play() {
      paths.push(this.src);
    },
    onEnded(fn) {
      this.ended = fn;
    },
    onError(fn) {
      this.failed = fn;
    },
  };
  const writes = [];
  const fs = {
    writeFileSync(path, data, enc) {
      writes.push([path, enc]);
    },
  };
  globalThis.wx = {
    env: { USER_DATA_PATH: "wxfile://usr" },
    getFileSystemManager: () => fs,
    createInnerAudioContext: () => player,
  };
  t.after(() => {
    delete globalThis.wx;
  });
  const audio = require("../../miniprogram/lib/audio");
  const file = "/media/listen/work/1-0.m4a";
  audio.play(file, (ok) => results.push(ok));
  assert.ok(paths[0].startsWith("wxfile://usr/"));
  assert.deepEqual(writes, [[paths[0], "base64"]]);
  player.failed();
  assert.equal(paths[1], "https://ashersucloud.xyz" + file);
  const stale = player.failed;
  player.ended();
  audio.play(file, (ok) => results.push(ok));
  stale();
  player.ended();
  assert.equal(writes.length, 1);
  assert.deepEqual(results, [true, true]);
  fs.writeFileSync = () => {
    throw Error("Storage full");
  };
  audio.play("/media/vocab/w/1.m4a", (ok) => results.push(ok));
  assert.equal(paths.at(-1), "https://ashersucloud.xyz/media/vocab/w/1.m4a");
  player.failed();
  assert.deepEqual(results, [true, true, false]);
  player.play = () => {
    paths.push(player.src);
    throw Error("playback not allowed");
  };
  audio.play(file, (ok) => results.push(ok));
  assert.deepEqual(paths.slice(-2), [paths[0], paths[1]]);
  player.failed();
  assert.deepEqual(results, [true, true, false, false]);
});
