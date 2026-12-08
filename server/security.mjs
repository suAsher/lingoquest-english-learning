import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { HttpError } from "./errors.mjs";

const SCRYPT_PARAMETERS = Object.freeze({
  N: 131072,
  r: 8,
  p: 1,
  maxmem: 192 * 1024 * 1024,
});
const HASH_FORMAT =
  /^scrypt\$131072\$8\$1\$([A-Za-z0-9_-]{22})\$([A-Za-z0-9_-]{86})$/;
// A correctly shaped, nonmatching hash preserves the KDF cost for unknown accounts.
export const DUMMY_PASSWORD_HASH = `scrypt$131072$8$1$${Buffer.alloc(16).toString("base64url")}$${Buffer.alloc(64).toString("base64url")}`;
let activeDerivations = 0;
let waitingDerivations = [];

async function acquireDerivation() {
  if (activeDerivations < 2) {
    activeDerivations += 1;
    return;
  }
  if (waitingDerivations.length >= 16) {
    throw new HttpError(503, "AUTH_BUSY", "验证服务繁忙，请稍后重试。");
  }
  await new Promise((resolve) => {
    waitingDerivations = [...waitingDerivations, resolve];
  });
}

function releaseDerivation() {
  const [next, ...rest] = waitingDerivations;
  waitingDerivations = rest;
  if (next) next();
  else activeDerivations -= 1;
}

async function derivePassword(password, salt) {
  await acquireDerivation();
  try {
    return await new Promise((resolve, reject) => {
      scrypt(password, salt, 64, SCRYPT_PARAMETERS, (error, result) => {
        if (error) reject(error);
        else resolve(result);
      });
    });
  } finally {
    releaseDerivation();
  }
}

function validPassword(password) {
  return (
    typeof password === "string" &&
    password.length > 0 &&
    Buffer.byteLength(password) <= 1024
  );
}

export async function hashPassword(password) {
  if (!validPassword(password)) throw new TypeError("Invalid password");
  const salt = randomBytes(16);
  const hash = await derivePassword(password, salt);
  return `scrypt$131072$8$1$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

export async function verifyPassword(password, encoded) {
  if (!validPassword(password) || typeof encoded !== "string") return false;
  const match = HASH_FORMAT.exec(encoded);
  if (!match) return false;
  const salt = Buffer.from(match[1], "base64url");
  const expected = Buffer.from(match[2], "base64url");
  if (
    salt.toString("base64url") !== match[1] ||
    expected.toString("base64url") !== match[2]
  )
    return false;
  const actual = await derivePassword(password, salt);
  return timingSafeEqual(actual, expected);
}

export function token() {
  return randomBytes(32).toString("base64url");
}

export function digest(value, key) {
  const hash =
    key === undefined ? createHash("sha256") : createHmac("sha256", key);
  return hash.update(value).digest("hex");
}

export function safeEqual(a, b) {
  if (
    !(typeof a === "string" || Buffer.isBuffer(a)) ||
    !(typeof b === "string" || Buffer.isBuffer(b))
  )
    return false;
  const first = Buffer.from(a);
  const second = Buffer.from(b);
  return first.length === second.length && timingSafeEqual(first, second);
}

// The default context keeps every existing MFA ciphertext readable.
export function createCipher(secretKey, context = "LingoQuest:mfa:v1") {
  if (typeof secretKey !== "string" || Buffer.byteLength(secretKey) < 32)
    throw new Error("Invalid encryption key");
  if (typeof context !== "string" || !/^LingoQuest:[a-z-]+:v\d+$/.test(context))
    throw new Error("Invalid cipher context");
  const CIPHER_CONTEXT = Buffer.from(context);
  const key = createHash("sha256").update(secretKey).digest();
  return Object.freeze({
    encrypt(value) {
      if (typeof value !== "string") throw new TypeError("Invalid plaintext");
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(CIPHER_CONTEXT);
      const ciphertext = Buffer.concat([
        cipher.update(value, "utf8"),
        cipher.final(),
      ]);
      return [
        "v1",
        iv.toString("base64url"),
        cipher.getAuthTag().toString("base64url"),
        ciphertext.toString("base64url"),
      ].join(".");
    },
    decrypt(encoded) {
      try {
        if (typeof encoded !== "string" || encoded.length > 32768)
          throw new Error();
        const parts =
          /^v1\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]*)$/.exec(
            encoded,
          );
        if (!parts) throw new Error();
        const [iv, tag, ciphertext] = parts
          .slice(1)
          .map((part) => Buffer.from(part, "base64url"));
        if (
          [iv, tag, ciphertext].some(
            (part, index) => part.toString("base64url") !== parts[index + 1],
          )
        )
          throw new Error();
        const decipher = createDecipheriv("aes-256-gcm", key, iv);
        decipher.setAAD(CIPHER_CONTEXT);
        decipher.setAuthTag(tag);
        return Buffer.concat([
          decipher.update(ciphertext),
          decipher.final(),
        ]).toString("utf8");
      } catch {
        throw new Error("Invalid encrypted value");
      }
    },
  });
}
