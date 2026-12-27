---
name: lingoquest-development
description: 用于英语漫游 LingoQuest 的项目交接、进度和待办核对、开发环境、网页与 API 开发、共享数据构建、测试排障，以及只读比较本地和 GitHub。涉及上线或推送时再读发布技能。
---

# LingoQuest 开发与交接

## 先核对状态

从含 `package.json`、`server/` 和 `miniprogram/` 的 Git 根目录运行。若打开的是上层目录，进入 `lingoquest-english-learning/`，不要把同级私有备份、预览码和体验报告加进 Git。

1. 运行 `git status -sb`、`git log -3 --oneline` 和 `npm run check:project`。保留用户改动。读[维护手册与待办](../../../docs/maintenance.md)、[部署历史](../../../docs/deployment.md)和[项目说明](../../../README.md)。
2. 问到 GitHub 时核实 origin 指向 `suAsher/lingoquest-english-learning`，用 `npm run check:project -- --remote` 实查。检查工作区及本地、远端 main 和 feat/ai-roleplay-coach 的完整提交号。缺本地分支、远端查询失败、提交不同要分别说明。不要仅凭同一版本号或本地缓存宣布同步。
3. 交接分开写源码、远端、网页/API、微信各渠道、备案和下一步。线上没有授权就只引用带日期记录。GitHub Issues 和项目待办分别核对。只问状态时不要推送、连接生产或变更后台。

## 构建和本机开发

- 先看两份 package.json、锁文件和 `node -v`。用可直接加载项目 TypeScript 的 Node，已验证 26.13.0，另需 Python 3。新克隆按顺序执行下列命令。已有依赖的工作区避免无故重装，干净验证用临时克隆。
- 网页在 `src/`，学习记录、词汇、听力、角色对话和讲稿共用模型。改动共享校验器后检查 `scripts/build-account-runtime.mjs` 的三个产物，避免把浏览器专用 API 引入服务端。只改 API 可用 `npm --prefix server run build` 后跑 API 测试。
- 从目标侧修改源文件。完整 build 会检查媒体、构建 PWA 和 API 运行文件、导出课程并重建小程序。用 `git status --short` 检查生成物，已跟踪的内容和相应源码一起评审。小程序专用步骤见 [lingoquest-miniprogram](../lingoquest-miniprogram/SKILL.md)。

```sh
npm ci
npm --prefix server ci
npm run build
```

## 功能放在哪里

- 学习规则写在 `src/study/`，网页页面在 `src/home/`，小程序页面在 `miniprogram/pages/`。规则由构建打进 `miniprogram/lib/core.js`，两端共用，不要在小程序里另写一份。
- 新功能先看[成长证据设计](../../../docs/superpowers/specs/2026-12-26-growth-evidence-design.md)。小程序不放 AI 问答、对话、公开发布和录音采集，这些只在网页版考虑。

### 给学习记录加字段

旧版网页和小程序会继续读写同一份云端记录，漏一处就可能丢数据或同步失败。新字段一律可选，并同时改：

1. `src/learning/types.ts` 的类型和 `src/learning/validation.ts` 的校验。
2. `src/learning/storage.ts` 的 `KNOWN_FIELDS`。客户端用它告诉服务端自己认识哪些字段。
3. `server/progress.mjs` 的 `needsExactClient` 和 `carryOver`，旧客户端保存时由服务端保留它不认识的字段。
4. 重新构建小程序，它的 `KNOWN_FIELDS` 来自 `core.js`。再检查 `miniprogram/lib/progress.js` 的读取、合并和保存是否保留新字段。
5. 服务端测试，覆盖旧客户端保存后新字段仍在。

含新字段的版本上线后，API 不能回退到不认识该字段的版本。先部署 API，再上传小程序。

需要本地联调时，在隔离目录用两个终端运行 `LINGOQUEST_ORIGIN=http://localhost:5173 npm run api:dev` 和 `npm run dev -- --host localhost --port 5173 --strictPort`。避免继承生产环境变量或使用真实账号库。离线安装体验用构建后的 `npm run preview -- --host localhost`。

## 验证与交接

按修改范围重跑测试，记录执行环境、结果和限制。新克隆先构建。整套发布预检见 [lingoquest-release](../lingoquest-release/SKILL.md)。

```sh
NODE_OPTIONS=--no-experimental-webstorage npm test -- --maxWorkers=3
npm --prefix server test
npm run test:miniprogram
npm run test:pwa
npm run test:media
npm run test:practice-media
npm run test:conversation-media
```

Web 测试最慢，可在两个终端分别加 `--shard=1/2` 和 `--shard=2/2` 同时跑，两份都通过才算通过。

需要验证登录、访客迁移和权限时，关闭占用 8787 和 4175 的本项目测试服务。用已安装的 Chrome，独立运行两组，避免所有者激活影响普通账号。先确认端口未被其他程序占用，不结束不明进程。

```sh
unset PLAYWRIGHT_BASE_URL LINGOQUEST_E2E_DIR
npm run test:accounts -- --grep 'password-only owner' --output=test-results/owner
npm run test:accounts -- --grep-invert 'password-only owner' --output=test-results/others
```

朗读和讲稿用 `npx playwright test -c playwright.scripts.config.ts`，它也占用 8787 和 4175，不与账号测试同时跑。

其余浏览器测试在一个终端启动静态服务，另一个终端运行测试。直接用 `npm run test:e2e` 会占用 4173，并由 `vite preview` 把 `/api` 转给 8787，同时跑账号测试时会互相影响。4173 可能被所有者的其他项目占用，不要结束它。

```sh
node scripts/serve-build.mjs 4197
```

```sh
PLAYWRIGHT_BASE_URL=http://localhost:4197 npx playwright test --shard=1/2 --output=test-results/pages1 $(ls tests/e2e/*.spec.ts | grep -vE 'accounts|personal-scripts|script-playback|pronunciation')
```

静态服务没有接口，注册按钮是灰的，所以上面排除了要登录的四个文件，它们由前面两组带接口的配置跑，混进来每项会白等 5 分钟。另开一个终端跑 `--shard=2/2`，`--output` 换成别的目录。小程序界面走查和 Web 测试不要与页面测试同时跑，机器过载时开发者工具会断开、用例会超时。

页面改版后，旧用例可能只是没跟上新界面。先在页面上确认功能正常，再改用例，不要为了通过而删断言。遇到失败先记录证据、假设、复现和复验结果。更新手册的日期、已完成与未验项，发布历史只记录实际发布。
