// Runs inside the API container through scripts/check-live.sh. Read-only: prints counts, never
// names or content. "unchanged" means today's code would store the record exactly as it is.
import { existsSync } from "node:fs";
import { createRequire } from "node:module";

const here = process.cwd();
const Database = createRequire(here + "/index.mjs")("better-sqlite3");
const load = (file) =>
  import(
    ["/runtime/", "/server/runtime/"]
      .map((folder) => here + folder + file)
      .find((path) => existsSync(path))
  );
const scripts = await load("scripts-validator.mjs");
const progress = await load("progress-validator.mjs");
const db = new Database(process.env.LINGOQUEST_DATABASE, { readonly: true });

function check(label, rows, read) {
  let bad = 0;
  let unchanged = 0;
  for (const row of rows)
    try {
      if (read(row)) unchanged += 1;
    } catch {
      bad += 1;
    }
  console.log(
    `${label}: ${rows.length} 份，读不了 ${bad}，内容不变 ${unchanged}`,
  );
  if (bad) process.exitCode = 1;
}
check("讲稿", db.prepare("SELECT * FROM personal_scripts").all(), (row) =>
  scripts.parseScriptDocument({
    ...JSON.parse(row.content_json),
    id: row.id,
    revision: row.revision,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }),
);
check(
  "学习记录",
  db.prepare("SELECT progress_json FROM cloud_progress").all(),
  ({ progress_json: json }) =>
    progress.serializeProgress(progress.parseProgress(json)) === json,
);
const count = (sql) => db.prepare(sql).get().n;
console.log(
  `用户 ${count("SELECT count(*) n FROM users WHERE status='active'")}，绑定微信 ${count("SELECT count(*) n FROM wechat_identities")}`,
);
