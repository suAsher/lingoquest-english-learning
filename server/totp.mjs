import { randomBytes } from "node:crypto";
import { Secret, TOTP } from "otpauth";

const TOTP_OPTIONS = Object.freeze({
  issuer: "LingoQuest",
  algorithm: "SHA1",
  digits: 6,
  period: 30,
});

export function newTotp(email) {
  const secret = new Secret({ size: 20 });
  const otp = new TOTP({ ...TOTP_OPTIONS, label: email, secret });
  return { secret: secret.base32, uri: otp.toString() };
}

/** Return the counter to persist atomically with authentication, or null on failure. */
export function verifyTotp(secret, code, now, lastCounter = -1) {
  if (typeof secret !== "string" || !/^[A-Z2-7]{26,128}$/.test(secret))
    return null;
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return null;
  const timestamp = now instanceof Date ? now.getTime() : now;
  const previous = lastCounter === null ? -1 : lastCounter;
  if (
    !Number.isSafeInteger(timestamp) ||
    timestamp < 0 ||
    !Number.isSafeInteger(previous) ||
    previous < -1
  )
    return null;
  const otp = new TOTP({ ...TOTP_OPTIONS, secret });
  const delta = otp.validate({ token: code, timestamp, window: 1 });
  if (delta === null) return null;
  const counter = Math.floor(timestamp / 30_000) + delta;
  return counter > previous ? counter : null;
}

export function recoveryCodes() {
  return Array.from({ length: 10 }, () => {
    const value = randomBytes(8).toString("hex");
    return `${value.slice(0, 8)}-${value.slice(8)}`;
  });
}
