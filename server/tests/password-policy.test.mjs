import test from "node:test";
import assert from "node:assert/strict";
import {
  newResetCode,
  normalizeResetCode,
  passwordSchema,
  usernameSchema,
} from "../auth.mjs";

test("new passwords need 8–128 characters and refuse the obvious ones", () => {
  for (const [password, accepted] of [
    ["River20", false],
    ["River202", true],
    ["a".repeat(10), false],
    ["12345678901", false],
    ["Password123", false],
    ["春天来了我们去公园", true],
    [`Ab1!${"x".repeat(124)}`, true],
    [`Ab1!${"x".repeat(125)}`, false],
  ])
    assert.equal(
      passwordSchema.safeParse(password).success,
      accepted,
      password,
    );
  const password = " leading password ";
  assert.equal(passwordSchema.parse(password), password);
  assert.equal(passwordSchema.safeParse(undefined).success, false);
  assert.equal(passwordSchema.safeParse(1234567890).success, false);
});

test("usernames are 3–20 word characters starting with a letter, lowercased, never reserved", () => {
  assert.equal(usernameSchema.parse("  Asher_01 "), "asher_01");
  for (const bad of [
    "ab",
    "1abc",
    "a b c",
    "名字abc",
    "a".repeat(21),
    "Admin",
    "a@b.cc",
  ])
    assert.equal(usernameSchema.safeParse(bad).success, false, bad);
});

test("recovery codes avoid look-alike characters and survive retyping", () => {
  const code = newResetCode();
  assert.match(code, /^([A-HJKMNP-Z2-9]{5}-){3}[A-HJKMNP-Z2-9]{5}$/);
  assert.notEqual(code, newResetCode());
  assert.equal(
    normalizeResetCode(code.toLowerCase().replace(/-/g, " ")),
    code.replace(/-/g, ""),
  );
});
