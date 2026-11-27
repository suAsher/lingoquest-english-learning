import {
  closeSync,
  constants,
  existsSync,
  fstatSync,
  openSync,
  readFileSync,
  realpathSync,
} from "node:fs";
import { isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";
import { createPersonalScriptStore } from "./personal-scripts.mjs";

const privatePath = (path) =>
  typeof path === "string" &&
  isAbsolute(path) &&
  !/\/var\/www\/|\/(public|dist)\//.test(path);
/** The operator supplies a 0600 JSON file, never text or credentials on the command line. */
export function readPrivateScriptFile(path) {
  if (!privatePath(path) || !privatePath(realpathSync(path)))
    throw new Error("A private absolute input path is required.");
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = fstatSync(fd);
    if (
      !stat.isFile() ||
      stat.size < 1 ||
      stat.size > 128 * 1024 ||
      (stat.mode & 0o077) !== 0
    )
      throw new Error(
        "Input must be a private 0600 JSON file smaller than 128 KiB.",
      );
    try {
      return JSON.parse(readFileSync(fd, "utf8"));
    } catch {
      throw new Error("Private input is not valid JSON.");
    }
  } finally {
    closeSync(fd);
  }
}

export function importOwnerScript(ctx, input, requestId) {
  const email = ctx.config.ownerEmail?.trim().toLowerCase();
  const owner = ctx.db
    .prepare("SELECT id,role,status FROM users WHERE email=?")
    .get(email ?? "");
  if (
    !owner ||
    owner.role !== "superadmin" ||
    !["pending", "active"].includes(owner.status)
  )
    throw new Error(
      "The configured owner must already exist as an active or pending superadmin.",
    );
  if (
    typeof requestId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
      requestId,
    )
  )
    throw new Error("A stable UUIDv4 import request ID is required.");
  const item = createPersonalScriptStore(ctx).create(
    owner.id,
    input,
    requestId,
  );
  return { id: item.id, revision: item.revision };
}

export async function runImportCli(args, env = process.env) {
  if (args.length !== 4 || args[0] !== "--input" || args[2] !== "--request-id")
    throw new Error(
      "Usage: node server/import-personal-script.mjs --input /absolute/private/input.json --request-id UUIDv4",
    );
  const input = readPrivateScriptFile(args[1]);
  const { readConfig } = await import("./config.mjs");
  const { openDatabase, createAudit } = await import("./database.mjs");
  const config = readConfig(env);
  if (!existsSync(config.database))
    throw new Error("The configured account database must already exist.");
  const db = openDatabase(config.database),
    now = () => new Date();
  try {
    return importOwnerScript(
      { db, config, now, audit: createAudit(db, now) },
      input,
      args[3],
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
  runImportCli(process.argv.slice(2))
    .then((result) => {
      process.stdout.write(
        `Owner private script available; id=${result.id}; revision=${result.revision}.\n`,
      );
    })
    .catch(() => {
      // Parse, filesystem and database errors must never disclose the private input or credentials.
      process.stderr.write(
        "Private script import failed. Check arguments, owner, file permissions and server configuration.\n",
      );
      process.exitCode = 1;
    });
}
