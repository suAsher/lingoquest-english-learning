import {
  openSync,
  writeFileSync,
  closeSync,
  unlinkSync,
  realpathSync,
} from "node:fs";
import { isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { initializeAuthTables } from "./session.mjs";
import { token, digest } from "./security.mjs";

/** Bootstrap credentials are delivered only through an exclusively created private file. */
export async function reserveOwner(ctx, output) {
  if (!output || !isAbsolute(output))
    throw new Error("An absolute private output file path is required");
  const { db, config, now } = ctx;
  const email = config.ownerEmail?.trim().toLowerCase();
  if (!email) throw new Error("Owner email is required");
  initializeAuthTables(db);
  const existing = db.prepare("SELECT * FROM users WHERE email=?").get(email);
  if (
    existing &&
    (existing.role !== "superadmin" || existing.status !== "pending")
  )
    throw new Error("Owner identity already exists and cannot be replaced");
  const fd = openSync(output, "wx", 0o600);
  try {
    const result = db.transaction(() => {
      const id = existing?.id ?? randomUUID(),
        stamp = now(),
        activationToken = token();
      const expiresAt = new Date(+stamp + 86400000).toISOString();
      if (!existing)
        db.prepare(
          "INSERT INTO users(id,email,name,role,status,created_at,updated_at) VALUES(?,?,?,'superadmin','pending',?,?)",
        ).run(
          id,
          email,
          "站点所有者",
          stamp.toISOString(),
          stamp.toISOString(),
        );
      db.prepare("DELETE FROM activation_tokens WHERE user_id=?").run(id);
      db.prepare(
        "INSERT INTO activation_tokens(token_hash,user_id,expires_at) VALUES(?,?,?)",
      ).run(digest(activationToken), id, expiresAt);
      const link = new URL("/", config.origin);
      link.hash = `/activate?token=${activationToken}`;
      writeFileSync(
        fd,
        `LingoQuest owner activation\n${link.href}\nExpires: ${expiresAt}\nKeep this one-time link private.\n`,
        { encoding: "utf8" },
      );
      ctx.audit?.(null, "auth.owner_reserved", id, {});
      return { userId: id, expiresAt };
    })();
    closeSync(fd);
    return result;
  } catch (error) {
    closeSync(fd);
    unlinkSync(output);
    throw error;
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== "--output")
    throw new Error(
      "Usage: node server/owner.mjs --output /absolute/private/activation.txt",
    );
  const { readConfig } = await import("./config.mjs");
  const { openDatabase, createAudit } = await import("./database.mjs");
  const config = readConfig(),
    db = openDatabase(config.database),
    now = () => new Date();
  try {
    const result = await reserveOwner(
      { db, config, now, audit: createAudit(db, now) },
      args[1],
    );
    process.stdout.write(
      `Owner activation written to private output file. Expires: ${result.expiresAt}\n`,
    );
  } finally {
    db.close();
  }
}
function isCliEntry() {
  try {
    return (
      Boolean(process.argv[1]) &&
      import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
    );
  } catch {
    // Node stdin/eval entry points are not filesystem paths.
    return false;
  }
}
if (isCliEntry()) {
  main().catch((error) => {
    process.stderr.write(
      `${error.code === "EEXIST" ? "Output file already exists; choose a new private path." : error.message}\n`,
    );
    process.exitCode = 1;
  });
}
