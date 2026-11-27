import test from 'node:test';
import assert from 'node:assert/strict';
import crypto, { createHash, createHmac } from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword, token, digest, safeEqual, createCipher } from '../security.mjs';
import { newTotp, verifyTotp, recoveryCodes } from '../totp.mjs';
import { HttpError } from '../errors.mjs';

test('passwords use independent salts and the production scrypt work factor', async () => {
  const password = 'Test password — only a fixture';
  const hashes = await Promise.all(Array.from({ length: 3 }, () => hashPassword(password)));
  assert.equal(new Set(hashes).size, 3);
  for (const hash of hashes) {
    assert.match(hash, /^scrypt\$131072\$8\$1\$[\w-]{22}\$[\w-]{86}$/);
    assert.equal(hash.includes(password), false);
  }
  assert.equal(await verifyPassword(password, hashes[0]), true);
  assert.equal(await verifyPassword('wrong password', hashes[0]), false);
  assert.equal(await verifyPassword(password, DUMMY_PASSWORD_HASH), false);
});

test('password verification rejects malformed or attacker-selected cost encodings', async () => {
  for (const value of [null, '', 'invalid', 'scrypt$1$8$1$salt$hash', 'scrypt$1073741824$8$1$salt$hash']) {
    assert.equal(await verifyPassword('password', value), false);
  }
  assert.equal(await verifyPassword(null, 'invalid'), false);
  await assert.rejects(hashPassword(null), /Invalid password/);
  await assert.rejects(hashPassword(''), /Invalid password/);
  await assert.rejects(hashPassword('a'.repeat(1025)), /Invalid password/);
  const malformedSalt = `scrypt$131072$8$1$${'A'.repeat(21)}B$${'A'.repeat(86)}`;
  assert.equal(await verifyPassword('password', malformedSalt), false);
});

test('at most two scrypt jobs run together and queued work survives a KDF error', async (t) => {
  let running = 0;
  let peak = 0;
  const original = crypto.scrypt;
  t.mock.method(crypto, 'scrypt', (password, salt, length, options, callback) => {
    assert.equal(options.N, 131072);
    assert.equal(options.r, 8);
    assert.equal(options.p, 1);
    running += 1;
    peak = Math.max(peak, running);
    setImmediate(() => {
      running -= 1;
      callback(password === 'failure' ? new Error('KDF failed') : null, Buffer.alloc(length));
    });
  });
  syncBuiltinESMExports();
  try {
    const results = await Promise.allSettled(['first', 'failure', 'third', 'fourth'].map(hashPassword));
    assert.equal(peak, 2);
    assert.deepEqual(results.map((result) => result.status), ['fulfilled', 'rejected', 'fulfilled', 'fulfilled']);
    assert.equal(running, 0);
  } finally {
    crypto.scrypt = original;
    syncBuiltinESMExports();
  }
});

test('scrypt holds at most sixteen waiting jobs and rejects excess hashing or verification', async (t) => {
  let callbacks = [];
  let completed = 0;
  const original = crypto.scrypt;
  const turn = () => new Promise(resolve => setImmediate(resolve));
  const track = promise => promise.then(
    value => { completed += 1; return { value }; },
    error => { completed += 1; return { error }; },
  );
  t.mock.method(crypto, 'scrypt', (password, _salt, length, _options, callback) => {
    callbacks = [...callbacks, () => callback(password === 'failure' ? new Error('KDF failed') : null, Buffer.alloc(length))];
  });
  syncBuiltinESMExports();
  const accepted = Array.from({ length: 18 }, (_, index) => track(hashPassword(index === 0 ? 'failure' : `job-${index}`)));
  let overflowHash, overflowVerify;
  const excess = [
    track(hashPassword('overflow')).then(result => { overflowHash = result; return result; }),
    track(verifyPassword('overflow', DUMMY_PASSWORD_HASH)).then(result => { overflowVerify = result; return result; }),
  ];
  try {
    await turn();
    assert.equal(callbacks.length, 2);
    for (const result of [overflowHash, overflowVerify]) {
      assert.ok(result?.error instanceof HttpError, 'the seventeenth waiting job must reject immediately');
      assert.equal(result.error.statusCode, 503);
      assert.equal(result.error.code, 'AUTH_BUSY');
      assert.equal(result.error.message.includes('overflow'), false);
    }
  } finally {
    while (completed < 20) {
      const ready = callbacks;
      callbacks = [];
      ready.forEach(finish => finish());
      await turn();
    }
    await Promise.all(excess);
    crypto.scrypt = original;
    syncBuiltinESMExports();
  }
  const results = await Promise.all(accepted);
  assert.equal(results.filter(result => result.error).length, 1);
  assert.equal(results[0].error.message, 'KDF failed');
  const recovered = await hashPassword('queue recovered');
  assert.equal(await verifyPassword('queue recovered', recovered), true);
});

test('opaque tokens and digests have cryptographic entropy and keyed separation', () => {
  const tokens = Array.from({ length: 50 }, token);
  assert.equal(new Set(tokens).size, tokens.length);
  for (const value of tokens) {
    assert.match(value, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(Buffer.from(value, 'base64url').length, 32);
  }
  assert.equal(digest('value'), createHash('sha256').update('value').digest('hex'));
  assert.equal(digest('value', 'key'), createHmac('sha256', 'key').update('value').digest('hex'));
  assert.notEqual(digest('value', 'key'), digest('value', 'other'));
  assert.equal(safeEqual('same', 'same'), true);
  assert.equal(safeEqual('same', 'diff'), false);
  assert.equal(safeEqual('short', 'longer'), false);
  assert.equal(safeEqual(null, 'value'), false);
  assert.equal(safeEqual(Buffer.from('same'), Buffer.from('same')), true);
});

test('MFA secret encryption uses independent IVs and authenticated ciphertext', () => {
  const cipher = createCipher('test encryption secret is at least 32 bytes');
  const secret = 'JBSWY3DPEHPK3PXP';
  const first = cipher.encrypt(secret);
  const second = cipher.encrypt(secret);
  assert.notEqual(first, second);
  assert.equal(first.includes(secret), false);
  assert.equal(cipher.decrypt(first), secret);
  assert.equal(cipher.decrypt(cipher.encrypt('')), '');
  assert.throws(() => createCipher('short'), /Invalid encryption key/);
  assert.throws(() => createCipher(null), /Invalid encryption key/);
  assert.throws(() => cipher.encrypt(null), /Invalid plaintext/);
  const otherCipher = createCipher('another encryption secret with 32 bytes');
  assert.throws(() => otherCipher.decrypt(first), /Invalid encrypted value/);
  for (const invalid of [null, '', 'v2.bad.bad.bad', 'v1.!.!.!', `${first}x`]) {
    assert.throws(() => cipher.decrypt(invalid), /Invalid encrypted value/);
  }
  const parts = first.split('.');
  const tampered = [parts[0], parts[1], parts[2], `${parts[3][0] === 'A' ? 'B' : 'A'}${parts[3].slice(1)}`].join('.');
  assert.throws(() => cipher.decrypt(tampered), /Invalid encrypted value/);
});

// RFC 6238's SHA-1 shared secret. Expected 6-digit token is the final six digits.
const rfcSecret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

test('TOTP validates RFC vectors, narrow clock drift, and rejects replay', () => {
  const timestamp = new Date(59_000);
  assert.equal(verifyTotp(rfcSecret, '287082', timestamp), 1);
  assert.equal(verifyTotp(rfcSecret, '755224', 0, null), 0);
  assert.equal(verifyTotp(rfcSecret, '287082', timestamp, 0), 1);
  assert.equal(verifyTotp(rfcSecret, '287082', timestamp, 1), null);
  assert.equal(verifyTotp(rfcSecret, '287082', new Date(89_000)), 1);
  assert.equal(verifyTotp(rfcSecret, '287082', new Date(119_000)), null);
  assert.equal(verifyTotp(rfcSecret, '081804', new Date(1_111_111_109_000)), 37_037_036);
  assert.equal(verifyTotp(rfcSecret, '287082', 59_000), 1);
});

test('TOTP rejects malformed secrets, dates, codes, and replay state', () => {
  for (const code of [null, 287082, '', '12345', '1234567', 'abcdef']) {
    assert.equal(verifyTotp(rfcSecret, code, new Date(59_000)), null);
  }
  for (const secret of [null, '', 'invalid!', 'A']) {
    assert.equal(verifyTotp(secret, '287082', new Date(59_000)), null);
  }
  assert.equal(verifyTotp(rfcSecret, '287082', new Date('invalid')), null);
  assert.equal(verifyTotp(rfcSecret, '287082', -1), null);
  assert.equal(verifyTotp(rfcSecret, '287082', new Date(59_000), NaN), null);
  assert.equal(verifyTotp(rfcSecret, '000000', new Date(59_000)), null);
});

test('TOTP enrollment returns a fresh interoperable authenticator URI', () => {
  const first = newTotp('learner@example.test');
  const second = newTotp('learner@example.test');
  assert.match(first.secret, /^[A-Z2-7]{32}$/);
  assert.notEqual(first.secret, second.secret);
  const uri = new URL(first.uri);
  assert.equal(uri.protocol, 'otpauth:');
  assert.equal(uri.hostname, 'totp');
  assert.equal(uri.searchParams.get('secret'), first.secret);
  assert.equal(uri.searchParams.get('issuer'), 'LingoQuest');
  assert.equal(uri.searchParams.get('digits'), '6');
  assert.equal(uri.searchParams.get('period'), '30');
});

test('recovery codes have independent entropy and are ready to hash for storage', () => {
  const codes = recoveryCodes();
  assert.equal(codes.length, 10);
  assert.equal(new Set(codes).size, 10);
  assert.deepEqual(codes.filter((code) => !/^[a-f0-9]{8}-[a-f0-9]{8}$/.test(code)), []);
  assert.equal(new Set(codes.map((code) => digest(code))).size, 10);
  assert.equal(codes.some((code) => recoveryCodes().includes(code)), false);
});
