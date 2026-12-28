import { test } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import Database from 'better-sqlite3';
import { initializeBilling } from '../billing.mjs';

async function fixture(t) {
  const db = new Database(':memory:');
  db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT UNIQUE, username TEXT UNIQUE, reset_code_hash TEXT, avatar_updated_at TEXT, name TEXT, role TEXT, status TEXT,
    password_hash TEXT,email_verified INTEGER DEFAULT 0,mfa_secret TEXT,mfa_counter INTEGER DEFAULT -1,
    mfa_pending TEXT,mfa_pending_expires TEXT,recovery_hashes TEXT DEFAULT '[]',created_at TEXT,updated_at TEXT);
    CREATE TABLE audit_events(id TEXT PRIMARY KEY,actor_id TEXT,action TEXT,target_id TEXT,details TEXT,created_at TEXT);
    CREATE TABLE challenges(id TEXT PRIMARY KEY,user_id TEXT,code_hash TEXT);
    CREATE TABLE mail_outbox(id TEXT PRIMARY KEY,challenge_id TEXT,encrypted_payload TEXT,status TEXT);
    CREATE TABLE cloud_progress(user_id TEXT PRIMARY KEY,progress_json TEXT, updated_at TEXT DEFAULT '');
    CREATE TABLE progress_snapshots(id TEXT PRIMARY KEY,user_id TEXT);
    CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,created_at TEXT,last_seen_at TEXT,device TEXT);`);
  let current = new Date('2026-11-06T00:00:00Z');
  const now = () => new Date(current);
  for (const [id, role] of [['u', 'user'], ['v', 'user'], ['a', 'admin'], ['s', 'superadmin']]) {
    db.prepare('INSERT INTO users(id,email,name,role,status,password_hash,email_verified,mfa_secret,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run(id, `${id}@example.com`, id, role,
      'active', 'secret-hash', 0, role === 'user' ? null : 'secret', now().toISOString(), now().toISOString());
  }
  const app = Fastify();
  const revoked = [];
  const publicUser = (row) => ({ id: row.id, email: row.email, name: row.name, role: row.role,
    status: row.status, emailVerified: !!row.email_verified, mfaEnabled: !!row.mfa_secret, createdAt: row.created_at });
  const auth = {
    requireUser(req) {
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.headers['x-user']);
      if (!user || user.status !== 'active') throw Object.assign(new Error('Unauthorized'), { statusCode: 401 });
      return user;
    },
    requireAdmin(req, opts = {}) {
      const user = this.requireUser(req);
      if (user.role === 'user' || (opts.superOnly && user.role !== 'superadmin')) throw Object.assign(new Error('Forbidden'), { statusCode: 403 });
      if (opts.recent && req.headers['x-recent'] !== 'true') throw Object.assign(new Error('Reauthenticate'), { statusCode: 403 });
      return user;
    },
    publicUser,
    issueActivation: (id) => {
      assert.equal(db.prepare('SELECT status FROM users WHERE id=?').get(id).status, 'pending');
      return { activationToken: `activate-${id}`, expiresAt: new Date(now().getTime() + 3600000).toISOString() };
    },
    revokeSessions: (id) => revoked.push(id),
  };
  const ctx = { db, now, config: {}, auth, audit(actor, action, target, details) {
    db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?)').run(crypto.randomUUID(), actor, action, target, JSON.stringify(details), now().toISOString());
  } };
  ctx.memberships = initializeBilling(app, ctx);
  app.setErrorHandler((err, req, reply) => reply.code(err.statusCode || err.status || 500).send({ success: false, error: { code: err.code, message: err.message } }));
  await app.ready();
  t.after(async () => { await app.close(); db.close(); });
  async function call(method, url, body, user = 'u', recent = true) {
    const res = await app.inject({ method, url, payload: body, headers: { 'x-user': user, 'x-recent': String(recent) } });
    return { status: res.statusCode, ...res.json() };
  }
  async function enable() {
    assert.equal((await call('PUT', '/api/admin/settings/payments', { enabled: true, instructions: 'Bank transfer to real account', supportText: 'Contact owner', reason: 'Enable verified account' }, 's')).status, 200);
  }
  async function order(planId = 'plus', term = 'month') {
    const result = await call('POST', '/api/orders', { planId, term, idempotencyKey: crypto.randomUUID() });
    assert.equal(result.status, 200, JSON.stringify(result)); return result.data;
  }
  async function approve(order, receiptReference = crypto.randomUUID()) {
    await call('POST', `/api/orders/${order.id}/submit`, { payerName: 'Payer', reference: 'bank transfer' });
    return call('POST', `/api/admin/orders/${order.id}/approve`, { amountCents: order.amountCents, receiptReference, reason: 'Verified bank receipt' }, 's');
  }
  return { app, db, ctx, call, enable, order, approve, revoked, advance: (days) => { current = new Date(current.getTime() + days * 86400000); } };
}

test('manual payments default disabled; plans and membership enforce real defaults', async (t) => {
  const f = await fixture(t);
  assert.equal((await f.call('GET', '/api/payment-instructions')).data.enabled, false);
  assert.equal((await f.call('POST', '/api/orders', { planId: 'plus', term: 'month', idempotencyKey: 'request-1' })).status, 503);
  assert.deepEqual((await f.call('GET', '/api/plans')).data.items.map((p) => p.snapshotLimit), [1,30,90]);
  assert.equal((await f.call('GET', '/api/me/membership')).data.snapshotLimit, 1);
  assert.equal((await f.call('GET', '/api/me/membership', undefined, 's')).data.reportExport, true);
  assert.equal((await f.call('PUT', '/api/admin/settings/payments', { enabled: true, instructions: '', supportText: '', reason: 'test' }, 's')).status, 400);
});

test('submission cannot grant rights; ownership, immutable snapshot and idempotent approval', async (t) => {
  const f = await fixture(t); await f.enable();
  const payload = { planId: 'plus', term: 'month', idempotencyKey: 'request-1' };
  const order = (await f.call('POST', '/api/orders', payload)).data;
  assert.equal((await f.call('POST', '/api/orders', payload)).data.id, order.id);
  assert.equal((await f.call('POST', '/api/orders', { ...payload, planId: 'pro' })).status, 409);
  assert.equal((await f.call('POST', `/api/orders/${order.id}/submit`, { payerName: 'Name', reference: 'R' }, 'v')).status, 404);
  await f.call('PATCH', '/api/admin/plans/plus', { monthlyPriceCents: 1500, reason: 'New price' }, 's');
  await f.call('POST', `/api/orders/${order.id}/submit`, { payerName: 'Name', reference: 'R' });
  assert.equal((await f.call('GET', '/api/me/membership')).data.planId, 'free');
  assert.equal((await f.call('POST', `/api/admin/orders/${order.id}/approve`, { amountCents: 1500, receiptReference: 'receipt-1', reason: 'Received' }, 's')).status, 400);
  assert.equal((await f.call('POST', `/api/admin/orders/${order.id}/approve`, { amountCents: 990, receiptReference: 'receipt-1', reason: 'Received' }, 's', false)).status, 403);
  const result = await f.approve(order, 'receipt-1'); assert.equal(result.status, 200);
  const again = await f.approve(order, 'receipt-1'); assert.equal(again.status, 200);
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM membership_grants').get().n, 1);
  assert.equal((await f.call('GET', '/api/me/membership')).data.expiresAt, '2026-12-06T00:00:00.000Z');
  assert.equal((await f.call('GET', '/api/orders')).data.items[0].amountCents, 990);
});

test('receipt uniqueness, renewal, expiry, cross-plan rejection, refund and gifts revenue', async (t) => {
  const f = await fixture(t); await f.enable();
  const first = await f.order(); await f.approve(first, 'bank-1');
  const second = await f.order();
  assert.equal((await f.approve(second, 'bank-1')).status, 409);
  assert.equal((await f.approve(second, 'bank-2')).status, 200);
  assert.equal((await f.call('GET', '/api/me/membership')).data.expiresAt, '2027-01-05T00:00:00.000Z');
  assert.equal((await f.call('POST', '/api/orders', { planId: 'pro', term: 'month', idempotencyKey: 'cross-plan' })).status, 409);
  const refund = { reason: 'Completed external refund', refundReference: 'refund-1' };
  assert.equal((await f.call('POST', `/api/admin/orders/${first.id}/refund`, refund, 's')).status, 200);
  assert.equal((await f.call('POST', `/api/admin/orders/${first.id}/refund`, refund, 's')).status, 200);
  assert.equal((await f.call('GET', '/api/me/membership')).data.expiresAt, '2026-12-06T00:00:00.000Z');
  assert.equal((await f.call('GET', '/api/admin/overview', undefined, 's')).data.revenueCents, 990);
  f.advance(31);
  assert.equal((await f.call('GET', '/api/me/membership')).data.planId, 'free');
  assert.equal((await f.call('POST', '/api/admin/users/u/membership', { planId: 'pro', days: 7, reason: 'Support gift' }, 's')).status, 200);
  assert.equal((await f.call('GET', '/api/me/membership')).data.source, 'gift');
  assert.equal((await f.call('GET', '/api/admin/overview', undefined, 's')).data.revenueCents, 990);
});

test('administration protects roles, self, validation, revokes sessions and anonymizes', async (t) => {
  const f = await fixture(t);
  assert.equal((await f.call('GET', '/api/admin/users')).status, 403);
  assert.equal((await f.call('PATCH', '/api/admin/users/u', { role: 'admin', reason: 'Promote' }, 'a')).status, 403);
  assert.equal((await f.call('PATCH', '/api/admin/users/v', { role: 'admin', reason: 'Promote without optional MFA' }, 's')).status, 200);
  assert.ok(f.revoked.includes('v'));
  assert.equal(f.db.prepare('SELECT mfa_secret FROM users WHERE id=?').get('v').mfa_secret, null);
  assert.equal((await f.call('DELETE', '/api/admin/users/s', { reason: 'Remove' }, 's')).status, 409);
  assert.equal((await f.call('PATCH', '/api/admin/users/s', { status: 'disabled', reason: 'Disable' }, 's')).status, 409);
  assert.equal((await f.call('PATCH', '/api/admin/users/u', { status: 'disabled', reason: 'Policy' }, 'a')).status, 200);
  assert.ok(f.revoked.includes('u'));
  assert.equal((await f.call('PATCH', '/api/admin/users/u', { status: 'active', reason: 'Restore' }, 'a')).status, 200);
  assert.equal((await f.call('PATCH', '/api/admin/users/u', { password_hash: 'hack', reason: 'hack' }, 's')).status, 400);
  const list = await f.call('GET', '/api/admin/users?q=u%40example.com&page=1&limit=10', undefined, 'a');
  assert.equal(list.data.total, 1); assert.equal(list.data.items[0].password_hash, undefined);
  assert.equal((await f.call('GET', '/api/admin/users?page=0', undefined, 's')).status, 400);
  f.db.prepare('INSERT INTO cloud_progress(user_id,progress_json) VALUES(?,?)').run('u', '{}');
  f.db.prepare('INSERT INTO progress_snapshots VALUES(?,?)').run('snapshot', 'u');
  assert.equal((await f.call('DELETE', '/api/admin/users/u', { reason: 'User request' }, 'a')).status, 200);
  const deleted = f.db.prepare('SELECT * FROM users WHERE id=?').get('u');
  assert.equal(deleted.status, 'deleted'); assert.ok(!deleted.email.includes('u@example'));
  assert.equal(deleted.password_hash, null);
  assert.equal(f.db.prepare('SELECT count(*) n FROM cloud_progress').get().n, 0);
  assert.equal(f.db.prepare('SELECT count(*) n FROM progress_snapshots').get().n, 0);
});

test('invitation, activation rotation, membership revoke, plan/settings/audit authorization', async (t) => {
  const f = await fixture(t);
  const invite = await f.call('POST', '/api/admin/users', { email: 'new@example.com', name: 'New', role: 'user' }, 'a');
  assert.equal(invite.status, 200); assert.ok(invite.data.activationToken);
  assert.equal((await f.call('POST', '/api/admin/users', { email: 'new@example.com', name: 'New', role: 'user' }, 'a')).status, 409);
  assert.equal((await f.call('POST', '/api/admin/users', { email: 'admin@example.com', name: 'Admin', role: 'admin' }, 'a')).status, 403);
  assert.equal((await f.call('POST', `/api/admin/users/${invite.data.user.id}/activation`, { reason: 'Resend' }, 'a')).status, 200);
  assert.equal((await f.call('POST', '/api/admin/users/v/revoke-sessions', { reason: 'Security' }, 'a')).status, 200);
  await f.call('POST', '/api/admin/users/v/membership', { planId: 'pro', days: 10, reason: 'Gift' }, 'a');
  assert.equal((await f.call('POST', '/api/admin/users/v/membership', { planId: 'free', days: 0, reason: 'Revoke' }, 'a')).data.planId, 'free');
  await f.call('PATCH', '/api/admin/plans/pro', { active: false, name: 'Professional', yearlyPriceCents: 20000, reason: 'Catalog' }, 's');
  assert.equal((await f.call('GET', '/api/plans')).data.items.length, 2);
  assert.equal((await f.call('GET', '/api/plans?includeInactive=true', undefined, 'a')).data.items.length, 3);
  assert.equal((await f.call('GET', '/api/plans?includeInactive=true')).status, 403);
  assert.equal((await f.call('GET', '/api/admin/settings/payments', undefined, 'a')).data.enabled, false);
  const audit = (await f.call('GET', '/api/admin/audit?page=1&limit=5', undefined, 'a')).data;
  assert.equal(audit.items.length, 5); assert.ok(audit.total > 5);
  assert.equal(JSON.stringify(audit).includes('activate-'), false);
});

test('invalid orders and payment lifecycle changes fail closed', async (t) => {
  const f = await fixture(t); await f.enable();
  for (const body of [{ planId:'free',term:'month',idempotencyKey:'request-1' },{ planId:'plus',term:'bad',idempotencyKey:'request-1' },{planId:'plus',term:'month',idempotencyKey:''}]) {
    assert.equal((await f.call('POST','/api/orders',body)).status,400);
  }
  const first = await f.order();
  assert.equal((await f.call('POST',`/api/orders/${first.id}/cancel`)).data.status,'cancelled');
  assert.equal((await f.approve(first)).status,409);
  const second = await f.order('pro','year');
  assert.equal(second.amountCents,19900);
  await f.call('POST',`/api/orders/${second.id}/submit`,{payerName:'payer',reference:'ref'});
  assert.equal((await f.call('POST',`/api/admin/orders/${second.id}/reject`,{reason:'No receipt'},'s')).data.status,'rejected');
  assert.equal((await f.call('POST',`/api/admin/orders/${second.id}/refund`,{reason:'Invalid',refundReference:'x'},'s')).status,409);
  const third = await f.order(); f.advance(3);
  assert.equal((await f.call('POST',`/api/orders/${third.id}/submit`,{payerName:'payer',reference:'ref'})).status,409);
  assert.equal((await f.call('GET','/api/admin/orders?status=rejected',undefined,'s')).data.total,1);
  assert.equal((await f.call('GET','/api/admin/orders?status=hacked',undefined,'s')).status,400);
});

test('existing account reset invalidates credentials and requires new activation', async (t) => {
  const f = await fixture(t);
  f.db.prepare('INSERT INTO challenges VALUES(?,?,?)').run('old-reset','u','hash');
  f.db.prepare('INSERT INTO mail_outbox VALUES(?,?,?,?)').run('queued','old-reset','encrypted','pending');
  const reset = await f.call('POST', '/api/admin/users/u/activation', { reason: 'Verified recovery request' }, 'a');
  assert.equal(reset.status, 200);
  const user = f.db.prepare('SELECT * FROM users WHERE id=?').get('u');
  assert.equal(user.status, 'pending'); assert.equal(user.password_hash, null);
  assert.equal(user.recovery_hashes, '[]'); assert.ok(f.revoked.includes('u'));
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM challenges WHERE user_id=?').get('u').n,0);
  assert.deepEqual(f.db.prepare('SELECT status,encrypted_payload FROM mail_outbox WHERE id=?').get('queued'),{status:'cancelled',encrypted_payload:null});
  assert.equal((await f.call('PATCH', '/api/admin/users/u', { status: 'active', reason: 'Bypass' }, 'a')).status, 409);
});

test('catalog validation and pending order bounds reject malformed requests', async (t) => {
  const f = await fixture(t); await f.enable();
  for (const body of [{ monthlyPriceCents: -1 }, { yearlyPriceCents: 1.5 }, { active: 'true' }, { name: '' }]) {
    assert.equal((await f.call('PATCH', '/api/admin/plans/plus', { ...body, reason: 'Invalid' }, 's')).status, 400);
  }
  assert.equal((await f.call('PATCH', '/api/admin/plans/free', { active: false, reason: 'Invalid' }, 's')).status, 400);
  assert.equal((await f.call('PATCH', '/api/admin/plans/no-plan', { name: 'N', reason: 'Invalid' }, 's')).status, 404);
  assert.equal((await f.call('POST', '/api/orders', [] )).status, 400);
  assert.equal((await f.call('GET', '/api/orders?limit=101')).status, 400);
  assert.equal((await f.call('GET', '/api/orders?page=abc')).status, 400);
  assert.equal((await f.call('POST', '/api/orders/missing/submit', { payerName: 'P', reference: 'R' })).status, 404);
  await f.call('PATCH', '/api/admin/plans/pro', { active: false, reason: 'Delist' }, 's');
  assert.equal((await f.call('POST', '/api/orders', { planId:'pro', term:'month', idempotencyKey:'delisted-order' })).status, 400);
  for (let index = 0; index < 5; index++) await f.order();
  assert.equal((await f.call('POST', '/api/orders', { planId:'plus', term:'month', idempotencyKey:'sixth-order' })).status, 429);
  await f.call('PUT', '/api/admin/settings/payments', { enabled: false, instructions:'Saved', supportText:'Contact', reason:'Pause' }, 's');
  assert.equal((await f.call('GET','/api/payment-instructions')).data.instructions,'');
});

test('review state checks prevent conflicting receipts, inactive grants and duplicate refunds', async (t) => {
  const f = await fixture(t); await f.enable();
  const first = await f.order();
  const approveBody = { amountCents:first.amountCents,receiptReference:'receipt-a',reason:'Verified' };
  assert.equal((await f.call('POST',`/api/admin/orders/${first.id}/approve`,approveBody,'s')).status,409);
  await f.call('POST',`/api/orders/${first.id}/submit`,{payerName:'Name',reference:'Reference'});
  assert.equal((await f.call('POST',`/api/orders/${first.id}/cancel`)).status,409);
  await f.call('PATCH','/api/admin/users/u',{status:'disabled',reason:'Temporarily block'},'s');
  assert.equal((await f.call('POST',`/api/admin/orders/${first.id}/approve`,approveBody,'s')).status,409);
  await f.call('PATCH','/api/admin/users/u',{status:'active',reason:'Enable'},'s');
  assert.equal((await f.call('POST',`/api/admin/orders/${first.id}/approve`,approveBody,'s')).status,200);
  assert.equal((await f.call('POST',`/api/admin/orders/${first.id}/approve`,{...approveBody,receiptReference:'receipt-b'},'s')).status,409);
  assert.equal((await f.call('POST',`/api/orders/${first.id}/cancel`)).status,409);
  assert.equal((await f.call('POST',`/api/admin/orders/${first.id}/reject`,{reason:'Already paid'},'s')).status,409);
  const second = await f.order(); await f.approve(second,'receipt-c');
  await f.call('POST',`/api/admin/orders/${first.id}/refund`,{reason:'Refund sent',refundReference:'refund-a'},'s');
  assert.equal((await f.call('POST',`/api/admin/orders/${second.id}/refund`,{reason:'Duplicate',refundReference:'refund-a'},'s')).status,409);
  const all = await f.call('GET','/api/admin/orders',undefined,'a'); assert.equal(all.data.total,2);
});

test('administrator role changes preserve enrolled MFA, normal admin boundaries and rollback on audit failure', async (t) => {
  const f = await fixture(t);
  assert.equal((await f.call('PATCH','/api/admin/users/a',{name:'Changed',reason:'Peer'},'a')).status,403);
  assert.equal((await f.call('PATCH','/api/admin/users/missing',{name:'Changed',reason:'Absent'},'s')).status,404);
  f.db.prepare('UPDATE users SET mfa_secret=? WHERE id=?').run('enabled','u');
  assert.equal((await f.call('PATCH','/api/admin/users/u',{role:'admin',reason:'Promote enrolled user'},'s')).status,200);
  assert.equal((await f.call('POST','/api/admin/users/s/membership',{planId:'free',days:0,reason:'Revoke'},'s')).status,409);
  assert.equal((await f.call('POST','/api/admin/users/s/activation',{reason:'Own reset'},'s')).status,409);
  assert.equal((await f.call('POST','/api/admin/users',{email:'notemail',name:'Name',role:'user'},'s')).status,400);
  const invite = await f.call('POST','/api/admin/users',{email:'admin-new@example.com',name:'Administrator',role:'admin'},'s');
  assert.equal(invite.status,200); assert.equal(invite.data.user.status,'pending');
  const auditBefore = f.db.prepare('SELECT count(*) n FROM audit_events').get().n;
  f.db.exec(`CREATE TRIGGER audit_failure BEFORE INSERT ON audit_events BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END;`);
  assert.equal((await f.call('PATCH','/api/admin/users/v',{name:'Must rollback',reason:'Test'},'s')).status,500);
  assert.equal(f.db.prepare('SELECT name FROM users WHERE id=?').get('v').name,'v');
  assert.equal(f.db.prepare('SELECT count(*) n FROM audit_events').get().n,auditBefore);
});

test('disabled pending invitations can be restored without bypassing activation', async (t) => {
  const f = await fixture(t);
  const invite = (await f.call('POST','/api/admin/users',{email:'pending@example.com',name:'Pending',role:'user'},'s')).data;
  const url = `/api/admin/users/${invite.user.id}`;
  assert.equal((await f.call('PATCH',url,{status:'disabled',reason:'Disable pending'},'s')).status,200);
  const restored = await f.call('PATCH',url,{status:'active',reason:'Restore invitation'},'s');
  assert.equal(restored.status,200); assert.equal(restored.data.status,'pending');
  assert.equal((await f.call('POST',`${url}/activation`,{reason:'New invitation'},'s')).status,200);
});

test('payment approval rolls back both order and grant when durable audit fails', async (t) => {
  const f = await fixture(t); await f.enable();
  const order = await f.order('pro','year');
  await f.call('POST',`/api/orders/${order.id}/submit`,{payerName:'Payer',reference:'Transfer'});
  f.db.exec(`CREATE TRIGGER audit_failure BEFORE INSERT ON audit_events BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END;`);
  const body = { amountCents:19900,receiptReference:'year-receipt',reason:'Matched external receipt' };
  assert.equal((await f.call('POST',`/api/admin/orders/${order.id}/approve`,body,'s')).status,500);
  assert.equal(f.db.prepare('SELECT status FROM billing_orders WHERE id=?').get(order.id).status,'submitted');
  assert.equal(f.db.prepare('SELECT count(*) n FROM membership_grants').get().n,0);
  f.db.exec('DROP TRIGGER audit_failure');
  assert.equal((await f.call('POST',`/api/admin/orders/${order.id}/approve`,body,'s')).status,200);
  const membership = (await f.call('GET','/api/me/membership')).data;
  assert.equal(membership.expiresAt,'2027-11-06T00:00:00.000Z'); assert.equal(membership.reportExport,true);
  assert.equal((await f.call('POST',`/api/admin/orders/${order.id}/refund`,{reason:'Full external refund',refundReference:'year-refund'},'s')).status,200);
  assert.equal((await f.call('GET','/api/me/membership')).data.planId,'free');
});

test('stale orders cannot cross upgrade an active membership and superadmin role changes preserve an owner', async (t) => {
  const f = await fixture(t); await f.enable();
  const plus = await f.order(); const pro = await f.order('pro');
  await f.approve(plus);
  assert.equal((await f.approve(pro)).status,409);
  assert.equal(f.db.prepare('SELECT count(*) n FROM membership_grants').get().n,1);
  f.db.prepare("UPDATE users SET role='superadmin' WHERE id='a'").run();
  assert.equal((await f.call('PATCH','/api/admin/users/a',{role:'admin',reason:'Return to admin'},'s')).status,200);
  assert.equal((await f.call('PATCH','/api/admin/users/s',{role:'user',reason:'Remove last owner'},'s')).status,409);
});

test('submitted transfers remain reviewable after the order submission window closes', async (t) => {
  const f = await fixture(t); await f.enable();
  const order = await f.order();
  await f.call('POST',`/api/orders/${order.id}/submit`,{payerName:'Payer',reference:'Paid before expiry'});
  f.advance(4);
  const approved = await f.call('POST',`/api/admin/orders/${order.id}/approve`,{
    amountCents:order.amountCents,receiptReference:'weekend-receipt',reason:'Reviewed next business day',
  },'s');
  assert.equal(approved.status,200); assert.equal(approved.data.status,'paid');
  assert.equal((await f.call('GET','/api/me/membership')).data.expiresAt,'2026-12-10T00:00:00.000Z');
});

test('gifting same-plan days preserves paid entitlement and cross-plan replacement is explicit', async (t) => {
  const f = await fixture(t); await f.enable();
  const order = await f.order('pro','year'); await f.approve(order);
  const gift = await f.call('POST','/api/admin/users/u/membership',{planId:'pro',days:30,reason:'Loyalty gift'},'s');
  assert.equal(gift.status,200); assert.equal(gift.data.expiresAt,'2027-12-06T00:00:00.000Z');
  const original = f.db.prepare('SELECT revoked_at FROM membership_grants WHERE order_id=?').get(order.id);
  assert.equal(original.revoked_at,null);
  assert.equal((await f.call('POST','/api/admin/users/u/membership',{planId:'plus',days:30,reason:'Cross plan'},'s')).status,409);
  assert.equal((await f.call('GET','/api/me/membership')).data.expiresAt,'2027-12-06T00:00:00.000Z');
  assert.equal((await f.call('GET','/api/admin/overview',undefined,'s')).data.revenueCents,19900);
});

test('everyone has Pro until the configured moment, then returns to their own plan', async (t) => {
  const f = await fixture(t);
  f.ctx.config.proUntil = '2026-11-16T00:00:00.000Z';
  const mine = async (user = 'u') => (await f.call('GET', '/api/me/membership', undefined, user)).data;
  assert.deepEqual(await mine(), { planId: 'pro', planName: '专业 Pro', expiresAt: '2026-11-16T00:00:00.000Z',
    snapshotLimit: 90, reportExport: true, source: 'promotion' });
  assert.equal((await mine('s')).source, 'superadmin');
  // An account created during the offer has it without any extra step.
  f.db.prepare("INSERT INTO users(id,name,role,status) VALUES('n','n','user','active')").run();
  assert.equal((await mine('n')).planId, 'pro');
  assert.equal((await f.call('GET', '/api/admin/overview', undefined, 's')).data.activeMemberships, 4);
  assert.equal(f.db.prepare('SELECT count(*) n FROM membership_grants').get().n, 0);
  // Gifts still work: a lower plan waits underneath, a longer Pro wins.
  assert.equal((await f.call('POST', '/api/admin/users/u/membership', { planId: 'plus', days: 30, reason: 'Gift' }, 's')).data.planId, 'pro');
  assert.equal((await f.call('POST', '/api/admin/users/v/membership', { planId: 'pro', days: 60, reason: 'Gift' }, 's')).data.expiresAt, '2027-01-05T00:00:00.000Z');
  f.advance(10);
  assert.equal((await mine()).planId, 'plus');
  assert.equal((await mine('v')).planId, 'pro');
  assert.equal((await mine('n')).planId, 'free');
  assert.equal((await f.call('GET', '/api/admin/overview', undefined, 's')).data.activeMemberships, 2);
});
