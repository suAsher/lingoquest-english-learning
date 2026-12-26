---
name: lingoquest-release
description: 用于 LingoQuest 的版本升级、发版前检查、静态打包、GitHub 分支同步、标签与 Release、网站和 API 部署及发布记录。仅查状态或构建时不执行对外动作。
---

# LingoQuest 版本与发布

先看[维护手册](../../../docs/maintenance.md)和[开发流程](../lingoquest-development/SKILL.md)。按当前授权区分本地构建、提交、推送哪些分支、标签或 GitHub Release、生产部署及微信各阶段。已明确授权的范围直接执行。其余默认本地核查，不自动连接生产。以下命令从仓库根目录运行。

## 哪些事要先问

- 所有者的长期约定是，一个版本做完后连续完成测试、提交推送、部署和上传体验版，中途不逐步询问。
- **撤回审核、提交审核、发布正式版每次都要单独取得同意**，发布还需要管理员扫码。删除服务器数据、改 DNS 或安全组、强推和轮换密钥同样先问。
- 当前任务另有说明时，以当前说明为准。

## 版本与本地预检

1. 确认目标版本和范围。只改手册和工具可保留产品版本。发新版时同步根目录与 server 的 package.json、两份 package-lock.json 的顶层 version 及 packages[""].version、miniprogram/config.js，共 7 处。用 `node scripts/bump-version.mjs 新版本号` 一次改完，数量不符时它不会写入任何文件。网页 `src/components/AppChrome.tsx` 和 API `server/app.mjs` 分别读取对应 package.json。保留旧版本的历史记录。
2. 新克隆先安装两套依赖。运行 `npm run check:release`，依次检查版本和 Skill 入口、完整构建、Web / API / 小程序 / PWA 测试及临时源码包必需文件，结束于本机。再按变更运行账号、浏览器、覆盖率及微信工具验收。用 `git diff --check`、`git status -sb` 复查生成物。确认版本、测试或打包异常已处理，再推进相应发布。
3. 需要单独交付静态包时，在本次成功构建后执行 `python3 scripts/package-release.py`。输出 `release/LingoQuest-PWA-版本.zip`，仅含前端。源码同步不自动上传 ZIP。
4. 更新 README 用户变更和手册待办，按文件暂存、检查 `git diff --cached`，排除凭据、数据库、临时二维码、个人信息及无关改动。记录已验证范围，提交后核对工作区和提交号。

## GitHub 同步

- 仓库为 `suAsher/lingoquest-english-learning`。核对 origin 与实际推送目标。先查 `git ls-remote --symref origin HEAD 'refs/heads/*' 'refs/tags/*'`，获取目标分支最新提交再用 `git merge-base --is-ancestor` 逐个确认可快进。遇到分叉、未预期的新提交或保护规则时保留现场，报告差异。
- 只有在当前 HEAD 已核准且两个分支都获准同步时，才使用 `git push --atomic git@github.com:suAsher/lingoquest-english-learning.git HEAD:refs/heads/feat/ai-roleplay-coach HEAD:refs/heads/main`。本机的 origin 是没有凭据的 HTTPS 地址，只用来读取。只推一个分支时仅指定该分支。不要强推、重置或强制移动 main。需要对齐本地分支时先确认工作区干净，切换到目标分支，用 `git merge --ff-only` 快进到已核准提交，再回到原分支。
- 推送后先 `git fetch origin`，再从远端回读目标提交。双分支对齐用 `npm run check:project -- --remote`。单分支按授权目标单独比对。若要求标签或 GitHub Release，另核对名称、目标提交、说明与附件，创建后回读链接和状态，勿覆盖已有版本。

## 网站、API 与微信

- 获准部署网站/API 后，从已验收的干净提交构建。检查目标环境、忽略文件、包内容、数据库迁移与回退兼容性。数据库变化先在脱敏副本演练。按 [Docker 手册](../../../deploy/docker/README.md)记录现有网页、API、可选 speech、配置和备份恢复点。
- `sh scripts/deploy.sh` **会连接生产并变更服务**。仅在语音服务也需发布且获授权时加 `--speech`。脚本上传后先备份再更新容器和站点。失败时确认停在哪一步，保留可回退版本，按 [运维技能](../lingoquest-server/SKILL.md)排查。不要假定已自动回滚。
- 本次已构建并通过全部测试时，可用 `sh scripts/deploy.sh --skip-build --skip-tests` 避免重复。之后没有再改源码才可以跳过。
- 部署后保留当次 `dist`，运行 `sh scripts/check-live.sh --server`。它只读，核对新旧地址的版本、公开文件哈希、音频分段下载、容器、备份、回退点、AI 开关，以及库里每份讲稿和学习记录能否被新代码读取。出现“读不了”时先停下处理，不要上传小程序。
- 再按本次影响范围以游客身份走一遍主要学习流程、账号和隐私入口。多个浏览器同时打开线上站点会变慢，单独复测后再判断是否超时。微信按[小程序技能](../lingoquest-miniprogram/SKILL.md)分别确认预览、开发版上传、体验版、提审、审核和正式发布。
- 实际发布后补[部署记录](../../../docs/deployment.md)。写明日期、来源提交、范围、构建标识与镜像、微信阶段、验证依据、未验项和回退点。同步更新[待办](../../../docs/maintenance.md)，记录变更也在授权范围内提交同步。
