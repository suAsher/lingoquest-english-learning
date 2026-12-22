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

需要本地联调时，在隔离目录用两个终端运行 `LINGOQUEST_ORIGIN=http://localhost:5173 npm run api:dev` 和 `npm run dev -- --host localhost --port 5173 --strictPort`。避免继承生产环境变量或使用真实账号库。离线安装体验用构建后的 `npm run preview -- --host localhost`。

## 验证与交接

按修改范围重跑测试，记录执行环境、结果和限制。新克隆先构建。整套发布预检见 [lingoquest-release](../lingoquest-release/SKILL.md)。

```sh
NODE_OPTIONS=--no-experimental-webstorage npm test -- --maxWorkers=3
npm --prefix server test
npm run test:miniprogram
npm run test:pwa
```

需要验证登录、访客迁移和权限时，关闭占用 8787 和 4175 的本项目测试服务。用已安装的 Chrome，独立运行两组，避免所有者激活影响普通账号。先确认端口未被其他程序占用，不结束不明进程。

```sh
unset PLAYWRIGHT_BASE_URL LINGOQUEST_E2E_DIR
npm run test:accounts -- --grep 'password-only owner' --output=test-results/owner
npm run test:accounts -- --grep-invert 'password-only owner' --output=test-results/others
```

浏览器页面另用 `npm run test:e2e`，确认已清除远端目标，按用例需要提供隔离的本机 API。遇到失败先记录证据、假设、复现和复验结果。更新手册的日期、已完成与未验项，发布历史只记录实际发布。
