/**
 * Opens an isolated copy of the mini program in WeChat DevTools and drives its real controls.
 * The copy uses a local API with an in-memory database, its own storage keys and no WeChat login,
 * so production, the owner's WeChat account and existing study records are never touched.
 * DevTools rejects the guest AppID in automation mode, so the copy keeps the project's AppID.
 */
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { createReadStream, existsSync, realpathSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import automator from "miniprogram-automator";
import { createApp } from "../../server/app.mjs";
import { readConfig } from "../../server/config.mjs";

export const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const shots = join(root, "test-results/miniprogram-ui");
const dist = join(root, "dist");
const cli =
  process.env.WECHAT_DEVTOOLS_CLI ||
  "/Applications/wechatwebdevtools.app/Contents/MacOS/cli";
const types = {
  ".json": "application/json",
  ".m4a": "audio/mp4",
  ".mp3": "audio/mpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Serves the API and the built course files from one local origin, as production does. */
async function startServer() {
  const app = await createApp({
    config: readConfig({ NODE_ENV: "test", LINGOQUEST_DATABASE: ":memory:" }),
  });
  await app.ready();
  const requests = [];
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname,
    );
    requests.push(path);
    if (path.startsWith("/api/")) return app.routing(req, res);
    const file = resolve(dist, `.${path}`);
    const info =
      file.startsWith(dist + sep) && (await stat(file).catch(() => null));
    if (!info || !info.isFile()) return res.writeHead(404).end();
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
    const start = range ? Number(range[1]) : 0;
    const end =
      range && range[2]
        ? Math.min(Number(range[2]), info.size - 1)
        : info.size - 1;
    if (start > end)
      return res
        .writeHead(416, { "Content-Range": `bytes */${info.size}` })
        .end();
    res.writeHead(range ? 206 : 200, {
      "Content-Type": types[extname(file)] || "application/octet-stream",
      "Content-Length": end - start + 1,
      "Accept-Ranges": "bytes",
      ...(range
        ? { "Content-Range": `bytes ${start}-${end}/${info.size}` }
        : {}),
    });
    createReadStream(file, { start, end }).pipe(res);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    requests,
    db: app.context.db,
    async close() {
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
      await app.close();
    },
  };
}

/** Copies the source and rewrites the API address, storage prefix and WeChat login of the copy. */
async function copyProject(origin) {
  const folder = realpathSync(
    await mkdtemp(join(tmpdir(), "lingoquest-mp-ui-")),
  );
  await cp(join(root, "miniprogram"), folder, { recursive: true });
  const prefix = `lqui.${Date.now()}.`;
  for (const name of await readdir(folder, { recursive: true })) {
    if (!name.endsWith(".js")) continue;
    const file = join(folder, name);
    const source = await readFile(file, "utf8");
    const changed = source
      .replace(/(["'`])lq\./g, `$1${prefix}`)
      .replace(
        /\bwx\.login\(/g,
        "(({ fail }) => fail && fail({ errMsg: 'login:fail ui test' }))(",
      );
    if (changed !== source) await writeFile(file, changed);
  }
  const configFile = join(folder, "config.js");
  const config = await readFile(configFile, "utf8");
  const local = config.replace("https://ashersucloud.xyz", origin);
  if (local === config || local.includes("ashersucloud"))
    throw new Error("无法把副本改为本地接口，请检查 miniprogram/config.js");
  await writeFile(configFile, local);
  const projectFile = join(folder, "project.config.json");
  const project = JSON.parse(await readFile(projectFile, "utf8"));
  project.projectname = "lingoquest-ui-test";
  project.setting.urlCheck = false;
  await writeFile(projectFile, JSON.stringify(project, null, 2));
  return { folder, prefix };
}

export async function start({ prepare } = {}) {
  if (!existsSync(cli))
    throw new Error(
      "没有找到微信开发者工具，可用 WECHAT_DEVTOOLS_CLI 指定 cli 路径",
    );
  if (!existsSync(join(dist, "content/vocab")))
    throw new Error("缺少 dist，请先运行 npm run build");
  const server = await startServer();
  let project, mini;
  const problems = [];
  async function close() {
    if (mini) {
      await mini
        .evaluate((prefix) => {
          for (const key of wx.getStorageInfoSync().keys)
            if (key.startsWith(prefix)) wx.removeStorageSync(key);
        }, project.prefix)
        .catch(() => {});
      await mini.close().catch(() => {});
    }
    await server.close();
    if (project) await rm(project.folder, { recursive: true, force: true });
  }
  try {
    project = await copyProject(server.origin);
    if (prepare) await prepare(project.folder);
    await rm(shots, { recursive: true, force: true });
    await mkdir(shots, { recursive: true });
    mini = await automator.launch({
      cliPath: cli,
      projectPath: project.folder,
      timeout: 90000,
      trustProject: true,
    });
    mini.on("exception", (error) =>
      problems.push(error.message || JSON.stringify(error)),
    );
    mini.on("console", (entry) => {
      if (entry.type === "error")
        problems.push(
          entry.args
            .map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg)))
            .join(" "),
        );
    });
  } catch (error) {
    await close();
    throw error;
  }
  return { mini, server, problems, close, prefix: project.prefix };
}
