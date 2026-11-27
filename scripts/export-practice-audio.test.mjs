import test from "node:test";
import assert from "node:assert/strict";
import { buildPracticeAudioManifest } from "./export-practice-audio.mjs";

const unit = {
  id: "intro",
  version: 1,
  expressions: [{ english: "Hello." }],
  dialogue: [{ en: "Hello." }, { en: "Thank you." }],
  guided: [{ partner: "Hello.", accepted: ["Good morning.", "Hi."] }],
  challenge: [],
  transfer: [
    { partner: "How are you?", accepted: ["I'm well.", "Fine, thanks."] },
  ],
};
test("exports all authored dialogue, partners and example responses, deduplicated", () => {
  const result = buildPracticeAudioManifest([unit]);
  assert.equal(result.entries.length, 7);
  assert.deepEqual(
    new Set(result.entries.map((entry) => entry.text)),
    new Set([
      "Hello.",
      "Thank you.",
      "Good morning.",
      "Hi.",
      "How are you?",
      "I'm well.",
      "Fine, thanks.",
    ]),
  );
  assert.ok(
    result.entries.every((entry) =>
      /^\/media\/practice\/[a-f0-9]{24}\.m4a$/.test(entry.url),
    ),
  );
});
test("content-derived resource hashes are stable and distinct", () => {
  const a = buildPracticeAudioManifest([unit]);
  const b = buildPracticeAudioManifest([
    { ...unit, expressions: [{ english: "Goodbye." }] },
  ]);
  assert.notEqual(
    a.entries.find((e) => e.text === "Hello.").url,
    b.entries.find((e) => e.text === "Goodbye.").url,
  );
  assert.deepEqual(a, buildPracticeAudioManifest([unit]));
});
test("rejects missing units, duplicate units and empty scripts", () => {
  assert.throws(() => buildPracticeAudioManifest([]));
  assert.throws(() => buildPracticeAudioManifest([unit, unit]));
  assert.throws(() =>
    buildPracticeAudioManifest([{ ...unit, dialogue: [{ en: "" }] }]),
  );
});
