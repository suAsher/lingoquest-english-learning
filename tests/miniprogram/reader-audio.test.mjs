import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { readerAudio, readerPassages } = require("../../miniprogram/lib/core");
const manifest = require("../../src/reader/audio-manifest.json");

test("mini reader keeps every text and URL without synthesis metadata", () => {
  assert.deepEqual(readerAudio, {
    entries: manifest.entries.map(({ text, url }) => ({ text, url })),
  });
  const narration = new Map(readerAudio.entries.map((r) => [r.text, r.url]));
  for (const passage of readerPassages) {
    for (const { en } of passage.sentences) {
      assert.ok(narration.get(en), `Missing audio for ${passage.id}: ${en}`);
    }
  }
});
