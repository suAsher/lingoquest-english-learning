// Offline by default. Never fetch, update refs, or contact the deployed services.
import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(join(root, path), "utf8");
const branches = ["main", "feat/ai-roleplay-coach"];

function git(...args) {
  const result = spawnSync("git", args, {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_OPTIONAL_LOCKS: "0" },
    timeout: 30000,
  });
  // A remote URL or an authentication error can contain sensitive data.
  if (result.status !== 0) throw new Error(`git ${args[0]} 失败，无法核实`);
  return result.stdout.trim();
}

function checkSources() {
  const versions = new Map();
  for (const prefix of ["", "server/"]) {
    const pkg = prefix + "package.json";
    const lock = prefix + "package-lock.json";
    const data = JSON.parse(read(lock));
    versions.set(pkg, JSON.parse(read(pkg)).version);
    versions.set(lock, data.version);
    versions.set(lock + ' packages[""]', data.packages?.[""]?.version);
  }
  const config = createRequire(import.meta.url)("../miniprogram/config.js");
  versions.set("miniprogram/config.js", config.version);
  const version = versions.get("package.json");
  if (!version || new Set(versions.values()).size !== 1) {
    for (const [key, value] of versions) console.error(key, value ?? "缺失");
    throw new Error("项目版本不一致或缺失");
  }
  console.log(`源码 v${version}，${versions.size} 处版本一致`);
  for (const role of ["development", "release", "miniprogram", "server"]) {
    const name = "lingoquest-" + role;
    const file = `skills/${name}/SKILL.md`;
    const source = realpathSync(join(root, ".claude", file));
    const entry = realpathSync(join(root, ".agents", file));
    if (
      source !== entry ||
      !read(".claude/" + file)
        .split(/\r?\n/)
        .includes("name: " + name)
    )
      throw new Error(`请检查 ${name} 的名称和项目链接`);
  }
  console.log("4 个项目 Skill 的名称和入口一致");
}

function parseRefs(output) {
  return new Map(
    output.split("\n").map((line) => {
      const [sha, ref] = line.split(/\s+/);
      return [ref, sha];
    }),
  );
}

function checkGit(remote) {
  const head = git("rev-parse", "HEAD");
  const dirty = Boolean(
    git("status", "--porcelain", "--untracked-files=normal"),
  );
  console.log(`HEAD ${head}，${dirty ? "有未提交文件" : "工作区干净"}`);
  const local = parseRefs(
    git("for-each-ref", "--format=%(objectname) %(refname)", "refs/heads"),
  );
  const origin = remote
    ? parseRefs(git("ls-remote", "--heads", "origin"))
    : null;
  let equal = !dirty;
  for (const branch of branches) {
    const ref = "refs/heads/" + branch;
    const here = local.get(ref);
    const there = origin?.get(ref);
    console.log(
      branch,
      "本地",
      here ?? "未创建",
      ...(remote ? ["origin", there ?? "缺失"] : []),
    );
    if (here !== head || there !== head) equal = false;
  }
  if (!remote) return console.log("离线检查结束，未查询 origin。");
  if (!equal)
    throw new Error("尚未满足工作区干净且本地和 origin 两个分支都与 HEAD 一致");
  console.log("工作区干净，本地和 origin 两个分支均与 HEAD 一致。");
}

try {
  if (process.argv.slice(2).some((arg) => arg !== "--remote"))
    throw new Error("用法 npm run check:project [-- --remote]");
  checkSources();
  checkGit(process.argv.includes("--remote"));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
