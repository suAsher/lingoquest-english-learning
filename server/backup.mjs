import { readConfig } from "./config.mjs";
import { openDatabase, backupDatabase } from "./database.mjs";
import { isAbsolute } from "node:path";

const destination = process.argv[2];
if (!destination || !isAbsolute(destination))
  throw new Error("Provide an absolute private backup destination.");
const db = openDatabase(readConfig().database);
try {
  await backupDatabase(db, destination);
  process.stdout.write("Database backup completed.\n");
} finally {
  db.close();
}
