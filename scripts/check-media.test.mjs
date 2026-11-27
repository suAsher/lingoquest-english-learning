import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkMediaFiles } from "./check-media.mjs";

async function fixture(run) {
  const root = await mkdtemp(join(tmpdir(), "lq-media-"));
  try {
    await mkdir(join(root, "media"));
    await run(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
const clip = {
  id: "sample",
  videoSrc: "/media/sample.mp4",
  posterSrc: "/media/sample.jpg",
};
const mp4 = Buffer.concat([
  Buffer.from([0, 0, 0, 24]),
  Buffer.from("ftypisom"),
  Buffer.alloc(1100),
]);
const jpg = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  Buffer.alloc(1100),
]);
test("declared media must exist instead of silently shrinking the precache", async () =>
  fixture(async (root) => {
    await assert.rejects(checkMediaFiles([clip], root), /sample/);
  }));
test("valid complete declarations return exact file count and bytes", async () =>
  fixture(async (root) => {
    await writeFile(join(root, "media/sample.mp4"), mp4);
    await writeFile(join(root, "media/sample.jpg"), jpg);
    assert.deepEqual(await checkMediaFiles([clip], root), {
      clips: 1,
      files: 2,
      bytes: mp4.length + jpg.length,
    });
  }));
test("invalid resource paths and duplicate IDs cannot pass release validation", async () =>
  fixture(async (root) => {
    await assert.rejects(
      checkMediaFiles([{ ...clip, videoSrc: "/../outside.mp4" }], root),
      /路径/,
    );
    await assert.rejects(checkMediaFiles([clip, clip], root), /重复/);
  }));
test("wrong content and zero-length placeholders are rejected", async () =>
  fixture(async (root) => {
    await writeFile(join(root, "media/sample.mp4"), Buffer.alloc(1200));
    await writeFile(join(root, "media/sample.jpg"), jpg);
    await assert.rejects(checkMediaFiles([clip], root), /格式/);
    await writeFile(join(root, "media/sample.mp4"), Buffer.alloc(0));
    await assert.rejects(checkMediaFiles([clip], root), /为空|过小/);
  }));
