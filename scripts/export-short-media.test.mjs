import test from "node:test";
import assert from "node:assert/strict";
import { buildMediaManifest } from "./export-short-media.mjs";

const clip = (id, text = "We can talk after lunch.") => ({
  id,
  seconds: 18,
  scenes: [0, 1, 2].map((index) => ({
    start: index * 6,
    end: (index + 1) * 6,
    en: text,
    zh: "我们午饭后可以聊聊。",
  })),
});

test("manifest accepts all staged units without a fixed expansion size", () => {
  const units = ["introductions", "present-actions", "connected-opinions"];
  const source = units.flatMap((unit) =>
    [1, 2, 3].map((n) => clip(`daily-${unit}-${n}`)),
  );
  const result = buildMediaManifest(source, { expectedUnitIds: units });
  assert.equal(result.length, 9);
  assert.equal(result[3].art, "office");
  assert.equal(result[6].art, "greetings");
});

test("new media appended to a batch never changes existing rendering inputs", () => {
  const old = ["introductions", "preferences"].flatMap((unit) =>
    [1, 2, 3].map((n) => clip(`daily-${unit}-${n}`)),
  );
  const before = buildMediaManifest(old);
  const after = buildMediaManifest([...old, clip("daily-present-actions-1")]);
  assert.deepEqual(after.slice(0, old.length), before);
});

test("declared unit coverage cannot silently omit a clip", () => {
  assert.throws(
    () =>
      buildMediaManifest([clip("daily-present-actions-1")], {
        expectedUnitIds: ["present-actions"],
      }),
    /Missing authored clip/,
  );
});

test("manifest rejects unsafe, duplicate, unknown and overlong scripts", () => {
  for (const source of [
    [clip("../escape")],
    [clip("daily-present-actions-1"), clip("daily-present-actions-1")],
    [clip("daily-unknown-1")],
    [
      clip(
        "daily-present-actions-1",
        "one two three four five six seven eight nine ten eleven twelve thirteen",
      ),
    ],
    [{ ...clip("daily-present-actions-1"), scenes: [] }],
  ])
    assert.throws(() => buildMediaManifest(source));
});
