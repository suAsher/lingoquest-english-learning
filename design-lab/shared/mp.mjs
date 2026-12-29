/*
 * 在微信开发者工具里打开小程序的临时副本，操作真实页面并截图。不碰线上、不碰真实账号。
 * 用法：node design-lab/shared/mp.mjs <场景文件.mjs> <截图目录>
 * 场景文件：export default async ({ go, tab, tap, find, data, set, shot, sleep, store, login, mini, server }) => { … }
 *   store("rich" | "new")   写入示例学习记录（新用户用 "new"），之后再打开页面
 *   go("/pages/x/index?…")、tab("today") 打开页面；tap("button", "文字")；shot("名字")
 * SIZE=375x667 换机型，只能用开发者工具内置的尺寸（375x667 是电脑小窗口，327x327 最小，361x804 是窄安卓）。会改掉开发者工具默认机型，用完再跑一次 430x932。
 * 同一时间只能一个人用，工具自己排队（最多等 15 分钟）。
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { start, sleep } from "../../tests/miniprogram-ui/harness.mjs";
import { draft, seed } from "./mp-seed.mjs";
const [scene, dir] = process.argv.slice(2);
const out = resolve(dir); mkdirSync(out, { recursive: true });
const lock = resolve(tmpdir(), "lingoquest-devtools.lock");
const hold = lock.replace(".lock", ".hold");
for (let i = 0; ; i += 1) {
  if (!process.env.COORD && existsSync(hold)) { if (i % 20 === 0) console.log("协调者正在用开发者工具，稍等…"); await sleep(3000); if (i > 300) throw new Error("等开发者工具超时"); continue; }
  try { mkdirSync(lock); writeFileSync(resolve(lock, "pid"), String(process.pid)); break; } catch {
    try { process.kill(Number(readFileSync(resolve(lock, "pid"), "utf8")), 0); } catch (e) { if (e.code === "ESRCH") { rmSync(lock, { recursive: true, force: true }); continue; } }
    try { if (Date.now() - statSync(lock).mtimeMs > 15 * 60_000) { rmSync(lock, { recursive: true }); continue; } } catch { continue; }
    if (i > 300) throw new Error("等开发者工具超时"); if (i % 20 === 0) console.log("开发者工具有人在用，排队中…"); await sleep(3000);
  }
}
/** SIZE=375x667 时，只给这个临时项目写一份机型设置；开发者工具自己的设置不动。 */
async function size(folder) {
  const [w, h] = (process.env.SIZE || "").split("x").map(Number); if (!h) return;
  const base = resolve(homedir(), "Library/Application Support/微信开发者工具");
  for (const id of readdirSync(base).filter((name) => /^[0-9a-f]{32}$/.test(name))) {
    const at = (key) => resolve(base, id, "WeappLocalData", `localstorage_${createHash("md5").update(key).digest("hex")}.json`);
    if (!existsSync(at("reduxPersist:toolbar"))) continue;
    const bar = JSON.parse(readFileSync(at("reduxPersist:toolbar"), "utf8")), list = bar.device.list;
    const i = list.findIndex(({ info }) => info?.screenWidth === w && info.screenHeight === h);
    if (i < 0) throw new Error(`开发者工具没有 ${w}x${h} 这种机型，可选：` + [...new Set(list.map(({ info }) => `${info.screenWidth}x${info.screenHeight}`))].join(" "));
    bar.device.current = i; bar.deviceInfo = list[i].info;
    writeFileSync(at(`toolbar_${folder}`), JSON.stringify(bar));
  }
}
let s;
// 被中断时也要关掉模拟器窗口、让出锁，否则下一次会连到旧窗口。
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, async () => { try { await s?.close(); } finally { rmSync(lock, { recursive: true, force: true }); process.exit(1); } });
try {
  s = await start({ prepare: size });
  const { mini, prefix, server, problems } = s;
  const current = () => mini.currentPage();
  const data = async () => (await current()).data();
  const find = async (selector, words = "", ms = 8000) => {
    for (const end = Date.now() + ms; ;) {
      try { for (const e of await (await current()).$$(selector)) if ((await e.text()).includes(words) && String(await e.attribute("disabled")) !== "true" && parseFloat((await e.size()).height) > 0) return e; } catch (error) { if (!/top of page stack/.test(error.message)) throw error; }
      if (Date.now() > end) throw new Error(`${(await current())?.path} 上没有可点的「${words || selector}」`); await sleep(200);
    }
  };
  const settle = async () => { await sleep(500); for (let i = 0; i < 40; i += 1) { try { if (!(await data()).loading) break; } catch {} await sleep(200); } await sleep(400); };
  const write = (values) => mini.evaluate((items) => { for (const [key, value] of Object.entries(items)) wx.setStorageSync(key, value); }, Object.fromEntries(Object.entries(values).map(([k, v]) => [prefix + k, v])));
  const kit = {
    mini, server, sleep, data, find, write,
    go: async (url) => { await mini.reLaunch(url); await settle(); },
    push: async (url) => { await mini.navigateTo(url); await settle(); },
    tab: async (name) => { await mini.reLaunch(`/pages/${name}/index`); await settle(); },
    tap: async (selector, words) => { await (await find(selector, words)).tap(); await sleep(500); },
    set: async (patch) => { await (await current()).setData(patch); await sleep(300); },
    shot: async (name) => { await sleep(300); await mini.screenshot({ path: resolve(out, `${name}.png`) }); },
    /** 滚到某处再截，用来看长页面的下半部分 */
    down: async (top) => { await mini.pageScrollTo(top); await sleep(500); },
    store: async (kind, drafts = draft()) => { await mini.evaluate((p) => { for (const k of wx.getStorageInfoSync().keys) if (k.startsWith(p)) wx.removeStorageSync(k); }, prefix); if (kind === "rich") await write({ guest: seed(Object.keys(drafts).length > 0), ...drafts, "goal.guest": "career" }); },
    login: async () => { await mini.navigateTo("/pages/login/index"); await settle(); await (await find(".switch view", "注册")).tap(); await sleep(300); const f = await (await current()).$$("input"); await f[0].input("ui_" + Date.now().toString(36)); await f[2].input("River-2026-xy"); await (await find(".agree")).tap(); await (await find("button", "创建账号")).tap(); await sleep(2500); await (await find(".kept")).tap(); await (await find("button", "进入学习")).tap(); await settle(); },
  };
  await (await import(pathToFileURL(resolve(scene)).href)).default(kit);
  console.log("页面报错", problems.length, [...new Set(problems)].slice(0, 5));
} catch (error) { console.log("失败：", error.message); process.exitCode = 1; } finally { if (s) await s.close(); rmSync(lock, { recursive: true, force: true }); }
process.exit();
