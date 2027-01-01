import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import test from "node:test";

const read = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const folder = new URL("../public/media/sentence/", import.meta.url);

test("every sentence of 中英拆句 has the recording of its own words", () => {
  const { entries } = read("./sentence-audio-script.json");
  const manifest = read("../src/sentence/audio-manifest.json");
  assert.deepEqual(
    Object.entries(manifest).sort(),
    entries.map(({ text, id }) => [text, id]).sort(),
  );
  for (const { id, text, voice } of entries) {
    const own = createHash("sha256")
      .update(`sentence|${voice}|${text}`)
      .digest("hex");
    assert.equal(id, own.slice(0, 24), text);
    assert.ok(statSync(new URL(id + ".m4a", folder)).size > 1000, text);
  }
  const files = readdirSync(folder).filter((name) => name.endsWith(".m4a"));
  assert.equal(files.length, entries.length);
});
