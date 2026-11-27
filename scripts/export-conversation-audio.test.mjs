import test from "node:test";
import assert from "node:assert/strict";
import { buildConversationAudioManifest } from "./export-conversation-audio.mjs";

test("deduplicates materialized narration and gives each text a content-derived path", () => {
  const manifest = buildConversationAudioManifest(["Coffee or tea?", "Tea, please.", " Tea,   please. "]);
  assert.equal(manifest.entries.length, 2);
  assert.deepEqual(manifest.units, ["cafe", "directions", "appointment"]);
  assert.ok(manifest.entries.every(entry => /^\/media\/conversation\/[a-f0-9]{24}\.m4a$/.test(entry.url)));
});
test("a content edit changes only the edited narration URL", () => {
  const one = buildConversationAudioManifest(["Hi.", "Thank you."]);
  const two = buildConversationAudioManifest(["Hello.", "Thank you."]);
  assert.notEqual(one.entries[0].url, two.entries[0].url);
  assert.equal(one.entries[1].url, two.entries[1].url);
  assert.deepEqual(one, buildConversationAudioManifest(["Hi.", "Thank you."]));
});
test("includes all supplied scene and expression collections without renaming existing audio", () => {
  const legacy = buildConversationAudioManifest(["Tea, please."]);
  const expanded = buildConversationAudioManifest(["Tea, please.", "Could you repeat that?"], ["cafe", "shopping", "expressions"]);
  assert.deepEqual(expanded.units, ["cafe", "shopping", "expressions"]);
  assert.equal(legacy.entries[0].url, expanded.entries[0].url);
  for (const units of [[], ["../unsafe"], ["cafe", "cafe"], [55]])
    assert.throws(() => buildConversationAudioManifest(["Hello."], units));
});
test("rejects empty, non-string, unbounded or unreasonably long scripts", () => {
  for (const invalid of [[], null, [""], [55], ["a".repeat(501)], Array(2001).fill("Hi.")])
    assert.throws(() => buildConversationAudioManifest(invalid));
});
