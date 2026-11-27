import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createApp } from "../app.mjs";
import { readConfig } from "../config.mjs";
import { createPersonalScriptStore } from "../personal-scripts.mjs";

const study = () => ({ sentenceChecks: [], focusSentences: [], attempts: [] });
const input = (title = "My introduction") => ({
  title,
  text: "Hello everyone. I enjoy learning new things.",
  study: study(),
});
const data = (reply) => reply.json().data;
async function fixture(t) {
  const config = {
    ...readConfig({ LINGOQUEST_DATABASE: ":memory:" }),
    testPasswordHasher: {
      hash: async (value) => `test:${value}`,
      verify: async (value, hash) => hash === `test:${value}`,
    },
  };
  const app = await createApp({ config });
  t.after(() => app.close());
  const base = { origin: config.origin, "x-lingoquest-request": "1" };
  async function register(name) {
    const reply = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      headers: base,
      payload: {
        email: `${name}@scripts.example.test`,
        name,
        password: "a long isolated test passphrase",
      },
    });
    assert.equal(reply.statusCode, 200, reply.body);
    const session = data(reply);
    return {
      id: session.user.id,
      headers: {
        ...base,
        cookie: reply.cookies.map((c) => `${c.name}=${c.value}`).join("; "),
        "x-account-id": session.user.id,
        "x-csrf-token": session.csrfToken,
      },
    };
  }
  const a = await register("alice"),
    b = await register("bob");
  const call = (
    method,
    url = "/api/me/scripts",
    payload,
    who = a,
    override = {},
  ) =>
    app.inject({
      method,
      url,
      payload,
      headers: { ...(who?.headers ?? base), ...override },
    });
  return { app, db: app.context.db, a, b, call };
}

test("private scripts CRUD is isolated, revisioned, and never enters audit text", async (t) => {
  const h = await fixture(t);
  const created = await h.call("POST", undefined, input());
  assert.equal(created.statusCode, 200, created.body);
  assert.equal(created.headers["cache-control"], "no-store");
  const item = data(created);
  assert.match(item.id, /^[0-9a-f-]{36}$/);
  assert.equal(item.revision, 1);
  assert.deepEqual(item.study, study());
  assert.equal(data(await h.call("GET")).items[0].text, input().text);
  assert.deepEqual(
    data(await h.call("GET", undefined, undefined, h.b)).items,
    [],
  );
  for (const method of ["PUT", "DELETE"]) {
    assert.equal(
      (
        await h.call(
          method,
          `/api/me/scripts/${item.id}`,
          method === "PUT"
            ? { ...input("stolen"), expectedRevision: 1 }
            : { expectedRevision: 1 },
          h.b,
        )
      ).statusCode,
      404,
    );
  }
  const updated = await h.call("PUT", `/api/me/scripts/${item.id}`, {
    ...input("Updated"),
    expectedRevision: 1,
  });
  assert.equal(updated.statusCode, 200, updated.body);
  assert.equal(data(updated).revision, 2);
  for (const method of ["PUT", "DELETE"]) {
    const stale = await h.call(
      method,
      `/api/me/scripts/${item.id}`,
      method === "PUT"
        ? { ...input("stale"), expectedRevision: 1 }
        : { expectedRevision: 1 },
    );
    assert.equal(stale.statusCode, 409);
    assert.equal(stale.json().error.code, "SCRIPT_CONFLICT");
  }
  assert.equal(data(await h.call("GET")).items[0].title, "Updated");
  assert.equal(
    (
      await h.call("DELETE", `/api/me/scripts/${item.id}`, {
        expectedRevision: 2,
      })
    ).statusCode,
    200,
  );
  assert.deepEqual(data(await h.call("GET")).items, []);
  assert.equal(
    (
      await h.call("DELETE", `/api/me/scripts/${item.id}`, {
        expectedRevision: 2,
      })
    ).statusCode,
    404,
  );
  assert.equal(
    JSON.stringify(
      h.db.prepare("SELECT details FROM audit_events").all(),
    ).includes(input().text),
    false,
  );
});

test("all private routes require live identity, matching account, CSRF, and origin", async (t) => {
  const h = await fixture(t);
  for (const method of ["GET", "POST", "PUT", "DELETE"]) {
    const path = ["PUT", "DELETE"].includes(method)
      ? `/api/me/scripts/${randomUUID()}`
      : undefined;
    const body =
      method === "GET" ? undefined : { ...input(), expectedRevision: 1 };
    assert.equal((await h.call(method, path, body, null)).statusCode, 401);
    assert.equal(
      (await h.call(method, path, body, h.a, { "x-account-id": h.b.id }))
        .statusCode,
      409,
    );
    if (method !== "GET") {
      assert.equal(
        (await h.call(method, path, body, h.a, { "x-csrf-token": "invalid" }))
          .statusCode,
        403,
      );
      assert.equal(
        (
          await h.call(method, path, body, h.a, {
            origin: "https://wrong.example",
          })
        ).statusCode,
        403,
      );
    }
  }
  h.db.prepare("UPDATE users SET status='disabled' WHERE id=?").run(h.a.id);
  assert.equal((await h.call("GET")).statusCode, 401);
});

test("request IDs make lost create responses safely retryable without overwriting edits", async (t) => {
  const h = await fixture(t),
    requestId = randomUUID();
  const first = data(
    await h.call("POST", undefined, { ...input(), requestId }),
  );
  assert.equal(first.revision, 1);
  await h.call("PUT", `/api/me/scripts/${first.id}`, {
    ...input("Edited afterwards"),
    expectedRevision: 1,
  });
  const retry = data(
    await h.call("POST", undefined, { ...input(), requestId }),
  );
  assert.equal(retry.id, first.id);
  assert.equal(retry.title, "Edited afterwards");
  assert.equal(retry.revision, 2);
  assert.equal(data(await h.call("GET")).items.length, 1);
  const other = data(
    await h.call("POST", undefined, { ...input(), requestId }, h.b),
  );
  assert.notEqual(other.id, first.id);
});

test("reusing a create request ID with changed draft content returns conflict and preserves both intent and server data", async (t) => {
  const h = await fixture(t),
    requestId = randomUUID();
  const first = data(
    await h.call("POST", undefined, { ...input(), requestId }),
  );
  const alternatives = [
    input("New title"),
    { ...input(), text: "A different introduction." },
    { ...input(), study: { ...study(), sentenceChecks: [0] } },
  ];
  for (const changed of alternatives) {
    const retry = await h.call("POST", undefined, { ...changed, requestId });
    assert.equal(retry.statusCode, 409);
    assert.equal(retry.json().error.code, "SCRIPT_CONFLICT");
  }
  const all = data(await h.call("GET")).items;
  assert.equal(all.length, 1);
  assert.equal(all[0].id, first.id);
  assert.equal(all[0].title, input().title);
  assert.equal(all[0].revision, 1);
});

test("an older local script table gains fingerprints without inventing an original request body", async (t) => {
  const h = await fixture(t),
    requestId = randomUUID();
  const first = data(
    await h.call("POST", undefined, { ...input(), requestId }),
  );
  h.db.exec("ALTER TABLE personal_scripts DROP COLUMN request_hash");
  createPersonalScriptStore(h.app.context);
  assert.equal(data(await h.call("GET")).items[0].id, first.id);
  assert.equal(
    (await h.call("POST", undefined, { ...input(), requestId })).statusCode,
    409,
  );
  assert.equal(
    (
      await h.call("PUT", `/api/me/scripts/${first.id}`, {
        ...input("Still editable"),
        expectedRevision: 1,
      })
    ).statusCode,
    200,
  );
});

test("a late create retry cannot resurrect a deleted script during the tombstone window", async (t) => {
  const h = await fixture(t),
    requestId = randomUUID();
  const first = data(
    await h.call("POST", undefined, { ...input(), requestId }),
  );
  await h.call("DELETE", `/api/me/scripts/${first.id}`, {
    expectedRevision: 1,
  });
  const retry = await h.call("POST", undefined, { ...input(), requestId });
  assert.equal(retry.statusCode, 410);
  assert.equal(retry.json().error.code, "SCRIPT_DELETED");
  assert.deepEqual(data(await h.call("GET")).items, []);
  const tombstone = h.db
    .prepare("SELECT * FROM personal_script_tombstones WHERE user_id=?")
    .get(h.a.id);
  assert.equal(tombstone.request_id, requestId);
  assert.equal(JSON.stringify(tombstone).includes(input().text), false);
  assert.equal(
    (await h.call("POST", undefined, { ...input(), requestId }, h.b))
      .statusCode,
    200,
  );
});

test("tombstones expire after thirty days, are bounded to one thousand, and creation is rate limited", async (t) => {
  const h = await fixture(t);
  const first = data(
    await h.call("POST", undefined, { ...input(), requestId: randomUUID() }),
  );
  const stamp = new Date().toISOString();
  const add = h.db.prepare(
    "INSERT INTO personal_script_tombstones(user_id,request_id,deleted_at) VALUES(?,?,?)",
  );
  for (let i = 0; i < 1002; i++) add.run(h.a.id, randomUUID(), stamp);
  const expired = randomUUID();
  add.run(h.a.id, expired, "2020-01-01T00:00:00.000Z");
  await h.call("DELETE", `/api/me/scripts/${first.id}`, {
    expectedRevision: 1,
  });
  assert.equal(
    h.db
      .prepare(
        "SELECT count(*) n FROM personal_script_tombstones WHERE user_id=?",
      )
      .get(h.a.id).n,
    1000,
  );
  assert.equal(
    (await h.call("POST", undefined, { ...input(), requestId: expired }))
      .statusCode,
    200,
  );
  for (let i = 0; i < 28; i++)
    await h.call("POST", undefined, { ...input(), text: "" });
  assert.equal((await h.call("POST", undefined, input())).statusCode, 429);
  assert.equal((await h.call("POST", undefined, input(), h.b)).statusCode, 200);
});

test("invalid scripts, indices, revisions, IDs and oversized request bodies are rejected unchanged", async (t) => {
  const h = await fixture(t);
  const invalid = [
    null,
    [],
    {},
    { ...input(), title: " " },
    { ...input(), text: "x".repeat(10001) },
    { ...input(), text: "hello ".repeat(1501) },
    { ...input(), study: { ...study(), sentenceChecks: [99] } },
    { ...input(), study: { ...study(), attempts: Array(21).fill({}) } },
    { ...input(), requestId: "bad" },
    { ...input(), userId: h.b.id },
  ];
  for (const body of invalid) {
    assert.equal(
      (await h.call("POST", undefined, body)).statusCode,
      400,
      JSON.stringify(body).slice(0, 120),
    );
  }
  assert.equal(
    (await h.call("POST", undefined, { ...input(), text: "x".repeat(140000) }))
      .statusCode,
    413,
  );
  const saved = data(await h.call("POST", undefined, input()));
  for (const revision of [
    undefined,
    -1,
    0,
    1.2,
    "1",
    Number.MAX_SAFE_INTEGER + 1,
  ]) {
    assert.equal(
      (
        await h.call("PUT", `/api/me/scripts/${saved.id}`, {
          ...input(),
          expectedRevision: revision,
        })
      ).statusCode,
      400,
    );
    assert.equal(
      (
        await h.call("DELETE", `/api/me/scripts/${saved.id}`, {
          expectedRevision: revision,
        })
      ).statusCode,
      400,
    );
  }
  assert.equal(
    (
      await h.call("PUT", "/api/me/scripts/invalid-id", {
        ...input(),
        expectedRevision: 1,
      })
    ).statusCode,
    400,
  );
  assert.equal(
    (
      await h.call("PUT", `/api/me/scripts/${randomUUID()}`, {
        ...input(),
        expectedRevision: 1,
      })
    ).statusCode,
    404,
  );
  assert.equal(data(await h.call("GET")).items[0].revision, 1);
});

test("title edits preserve training while changed text resets previous completion evidence", async (t) => {
  const h = await fixture(t);
  const payload = {
    ...input(),
    study: {
      ...study(),
      sentenceChecks: [0],
      focusSentences: [1],
      attempts: [
        {
          id: randomUUID(),
          at: new Date().toISOString(),
          scope: "full",
          index: null,
          source: "typed",
          expectedWords: 7,
          matchedWords: 7,
          missingWords: 0,
          extraWords: 0,
          changedWords: 0,
          completed: false,
        },
      ],
    },
  };
  const saved = data(await h.call("POST", undefined, payload));
  const renamed = data(
    await h.call("PUT", `/api/me/scripts/${saved.id}`, {
      ...payload,
      title: "Renamed",
      expectedRevision: 1,
    }),
  );
  assert.deepEqual(renamed.study.sentenceChecks, [0]);
  const changed = data(
    await h.call("PUT", `/api/me/scripts/${saved.id}`, {
      ...payload,
      text: "A fresh sentence. Another one.",
      expectedRevision: 2,
    }),
  );
  assert.deepEqual(changed.study, study());
});

test("twenty-script quota is per account and deleting one makes space without erasing another", async (t) => {
  const h = await fixture(t);
  for (let i = 0; i < 20; i++)
    assert.equal(
      (await h.call("POST", undefined, input(`Script ${i}`))).statusCode,
      200,
    );
  const full = await h.call("POST", undefined, input("Overflow"));
  assert.equal(full.statusCode, 409);
  assert.equal(full.json().error.code, "SCRIPT_LIMIT");
  assert.equal(
    (await h.call("POST", undefined, input("Other account"), h.b)).statusCode,
    200,
  );
  const item = data(await h.call("GET")).items[0];
  await h.call("DELETE", `/api/me/scripts/${item.id}`, {
    expectedRevision: item.revision,
  });
  assert.equal(
    (await h.call("POST", undefined, input("Replacement"))).statusCode,
    200,
  );
  assert.equal(data(await h.call("GET")).items.length, 20);
});

test("account deletion erases private scripts and invalidates access", async (t) => {
  const h = await fixture(t);
  await h.call("POST", undefined, input(), h.b);
  const toDelete = data(
    await h.call("POST", undefined, input("Delete first"), h.b),
  );
  await h.call(
    "DELETE",
    `/api/me/scripts/${toDelete.id}`,
    { expectedRevision: 1 },
    h.b,
  );
  h.db
    .prepare(
      "UPDATE users SET role='superadmin',mfa_secret='test-enrolled' WHERE id=?",
    )
    .run(h.a.id);
  h.db
    .prepare("UPDATE sessions SET reauth_until=? WHERE user_id=?")
    .run("2099-01-01T00:00:00.000Z", h.a.id);
  const deleted = await h.call("DELETE", `/api/admin/users/${h.b.id}`, {
    reason: "Test deletion",
  });
  assert.equal(deleted.statusCode, 200, deleted.body);
  assert.equal(
    h.db
      .prepare("SELECT count(*) n FROM personal_scripts WHERE user_id=?")
      .get(h.b.id).n,
    0,
  );
  assert.equal(
    h.db
      .prepare(
        "SELECT count(*) n FROM personal_script_tombstones WHERE user_id=?",
      )
      .get(h.b.id).n,
    0,
  );
  assert.equal(
    (await h.call("GET", undefined, undefined, h.b)).statusCode,
    401,
  );
});

test("corrupt saved JSON fails closed rather than silently clearing private records", async (t) => {
  const h = await fixture(t);
  const saved = data(await h.call("POST", undefined, input()));
  h.db
    .prepare("UPDATE personal_scripts SET content_json='invalid' WHERE id=?")
    .run(saved.id);
  const reply = await h.call("GET");
  assert.equal(reply.statusCode, 500);
  assert.equal(reply.body.includes("SyntaxError"), false);
  assert.equal(
    h.db.prepare("SELECT count(*) n FROM personal_scripts").get().n,
    1,
  );
});
