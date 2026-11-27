import test from "node:test";
import assert from "node:assert/strict";
import { passwordSchema } from "../auth.mjs";

test("new passwords require 10–128 characters without trimming", () => {
  for (const [length, accepted] of [
    [9, false],
    [10, true],
    [128, true],
    [129, false],
  ]) {
    assert.equal(
      passwordSchema.safeParse("a".repeat(length)).success,
      accepted,
      `${length} characters`,
    );
  }
  const password = " leading password ";
  assert.equal(passwordSchema.parse(password), password);
  assert.equal(passwordSchema.safeParse(undefined).success, false);
  assert.equal(passwordSchema.safeParse(1234567890).success, false);
});
