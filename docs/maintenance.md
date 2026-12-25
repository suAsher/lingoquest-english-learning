# LingoQuest 维护手册

从[项目技能](#项目技能)进入各项流程。工作区和 GitHub 以当次查询为准。生产环境默认不连接，核查与变更按授权范围执行。

## 交接快照

2026-12-25 核对。每次交接按下表分开更新，源码、部署和微信发布可能处于不同阶段。

| 范围 | 最后有记录的状态 | 下一步或核对依据 |
| --- | --- | --- |
| 源码 | 0.29.0 完成体验报告的 7 个 P2，内容见[项目说明](../README.md)。 | `npm run check:project` 检查 7 处版本、4 个项目技能入口及工作区。 |
| GitHub | [main](https://github.com/suAsher/lingoquest-english-learning/tree/main) 与 [开发分支](https://github.com/suAsher/lingoquest-english-learning/tree/feat/ai-roleplay-coach) 独立核对。 | `npm run check:project -- --remote` 只读查询 origin。双分支均有本地引用、4 个分支提交都等于 HEAD 且工作区干净才通过。新克隆可能只建了一个本地分支。 |
| 网页与 API | [12 月 25 日已部署 0.29.0](deployment.md)。网站备案和主域名切换已完成。 | 小程序 AI 开关已于 12 月 24 日为提审关闭。**正式版在线期间保持关闭**，个人主体没有「深度合成」类目。 |
| 微信版本 | 12 月 25 日 23:23 上传开发版 0.28.9，同时为体验版，12 月 26 日 00:01 提交审核，审核中。0.28.8 于 12 月 24 日真机复测通过。 | 12 月 24 日 22:35 提交审核，**12 月 25 日 09:37 正式版 0.28.8 已发布**。待手机核对项见[待办](#待办)。 |
| 备案与审核 | 12 月 24 日在后台核对，小程序备案已通过（京ICP备2026088986号-2X），服务类目为“教育服务 > 教育信息展示”。 | 主营类目已设置，代码审核已通过。隐私指引的昵称、头像说明曾被驳回，12 月 25 日改写后重新提交，管理员确认已审核通过。微信认证未做，不影响本次发布。另看[服务类目](miniprogram-category.md)与[隐私指引](miniprogram-privacy.md)，网站备案号不能代替小程序备案。 |

进度以本页[待办](#待办)为主，另看 [GitHub Issues](https://github.com/suAsher/lingoquest-english-learning/issues) 和 PR。公开反馈区只接受一般问题。仓库外的本机报告、备份、凭据和临时二维码不随分支同步。出现新证据时补日期、验证环境、完成项和限制，实际发版另记[部署记录](deployment.md)。

## 组成

| 部分 | 位置 | 说明 |
| --- | --- | --- |
| 网页版（PWA） | `src/` | React 19 + Vite。构建产物 `dist/` 是静态文件，由 nginx 提供。 |
| API | `server/` | Node 22 + Fastify + SQLite。账号、学习记录、会员、AI 对话、读音校验转发。 |
| 读音校验 | `speech-worker/` | Python（faster-whisper + 音素模型），只在服务器内部 127.0.0.1:8790。 |
| 小程序 | `miniprogram/` | 原生微信小程序，和网页版共用账号与学习记录。说明见 `miniprogram/README.md`。 |
| 部署 | `deploy/docker/` | docker compose：api、speech、web(nginx) 三个容器。说明见 `deploy/docker/README.md`。 |
| 镜像仓库 | registry.cn-shanghai.aliyuncs.com/ashersu | 站点与 API 发布会构建并推送 API 镜像。仅指定 `--speech` 时更新语音镜像。回退前先核对配置及数据库兼容性。 |
| 内容 | `src/vocab/data`、`src/listen/data`、`public/media` | 3,766 词、9 条故事线 110 集、配音。构建时会校验。 |

## 地址与账号

- [网站](https://ashersucloud.xyz/) · [原 IP 入口](https://123.57.212.113/) · [网站备案查询](https://beian.miit.gov.cn/)（京ICP备2026088986号-1）
- 服务器：`root@123.57.212.113`（Ubuntu 24.04，阿里云），密钥 `~/.ssh/id_ed25519`
- 小程序 AppID：`wxafa7d9f901da445b`（个人主体）
- 代码见 [GitHub 项目](https://github.com/suAsher/lingoquest-english-learning)。远端核对前确认 origin 指向该仓库。依赖锁文件分别在根目录和 `server/`。
- 密钥（DeepSeek、微信 AppSecret、会话与加密密钥）只在服务器 `/etc/lingoquest/api.env`，不在代码里。

## 日常

| 要做的事 | 怎么做 |
| --- | --- |
| 开发和本地发版预检 | 新克隆先 `npm ci` 和 `npm --prefix server ci`。运行 `npm run check:release` 构建，跑 Web、API、小程序及 PWA 测试，检查临时源码包后退出。另测 Playwright 和微信真机。 |
| 获准上线网页和 API | 见[发版流程](../.claude/skills/lingoquest-release/SKILL.md)。`sh scripts/deploy.sh` 会连接生产、上传、备份、发布并核验。语音服务需更新时加 `--speech`。 |
| 看服务器状态 | `ssh ... 'cd /opt/lingoquest/compose && docker compose ps'`，日志 `docker compose logs api` |
| 看 AI 花了多少 | 管理后台 → 概览 → “本月 AI 用量（tokens）”；上限在 `api.env` 的 `LINGOQUEST_LLM_MONTHLY_TOKENS` |
| 打开/关闭小程序里的 AI | `api.env` 里 `LINGOQUEST_LLM_MINIPROGRAM=true/false`，然后重建 api 容器 |
| 小程序界面走查 | 本机装有微信开发者工具时运行 `npm run test:miniprogram:ui`，见 `miniprogram/README.md` |
| 小程序预览 / 上传 | 见 `.claude/skills/lingoquest-miniprogram/SKILL.md` |
| 数据库备份 | 每天 03:20 起计划执行，保留最近 14 份。查文件和恢复演练结果，详见[备份说明](../deploy/docker/README.md#backups)。 |
| 证书 | 自动续期（IP 证书只有 6 天有效期，每天检查两次）；出问题先看 `certbot certificates` |
| 系统自检与告警 | 每 5 分钟自检，结果在管理后台“概览”；出问题时通过 Server酱推送到微信（`/etc/lingoquest/alert.env`） |
| 异地备份 | 每天 03:50 加密上传到 OSS `ashersu-lingoquest-backup`，保留 30 天；恢复步骤写在 `deploy/docker/offsite-backup.sh` 开头。加密密钥只在服务器上（运营者决定不另存），服务器整机丢失时异地副本无法解密 |
| 协议与隐私政策 | 改 `src/legal/content.ts` 后发布；联系方式是服务器的 `LINGOQUEST_CONTACT` |

## 出事了

| 现象 | 先做 |
| --- | --- |
| 网站打不开 | `docker compose ps`；`docker compose logs web`；`certbot certificates` 看证书是否过期 |
| 登录/保存失败 | `docker compose logs api`；`curl http://127.0.0.1:8787/api/health` |
| 新版本有问题 | 核实各组件实际版本、回退点和数据库兼容性，再按[回退手册](../deploy/docker/README.md#rollback)处理。 |
| 数据出错 | 先查备份可用性、恢复时间点和可能丢失的数据。获准恢复后先停写，保全原库和 WAL、SHM，再按[运维流程](../.claude/skills/lingoquest-server/SKILL.md)处理。 |
| 读音校验报“暂不可用” | `docker compose logs speech`；内存不足时 `free -h`（speech 约占 0.9GB） |

## 待办

**发版准备**

- [x] 2026-12-22 从临时克隆安装两套锁定依赖并完成构建。独立验证 Web 1,549 项、API 150 项、小程序 76 项、PWA 31 项和浏览器账号 4 项。发版复跑时一项表达练习测试偶发失败，调整测试等待模式切换后，单文件连续 3 次通过，全量本地预检和静态 ZIP 校验通过。
- [ ] 下次部署前复核代码、测试、数据库兼容性和上一版回退点。部署后核对网页哈希与 API 版本、公开反馈、AI 开关和旧账号同步，补部署记录。
- [x] 2026-12-23 提审前修复，已随 0.28.7 部署并上传微信开发版。iPhone 静音开关不再影响课程声音（12 月 24 日管理员真机确认）。复习多的日子保留少量新词，稳定词改为 120 天复习。146 道听力题改写错误选项，正确答案是唯一最长选项的比例降到 33%（剧集原为 65%）。首批录音移到分包，主包源码约 1,500 KB。
- [x] 2026-12-23 管理员决定暂时只供自己和朋友使用，保留现有配音。录音由 macOS 系统语音生成，[macOS 许可协议](https://www.apple.com/legal/sla/docs/macOS27.pdf) 2.F 只允许个人非商业用途，不允许公开分享。
- [ ] 以后拓展使用范围时更换全部配音。2026-12-24 管理员决定暂不更换配音，正式版沿用现有录音。目前不商用，仅自己和朋友使用，以后拓展时再换。

**网站域名与备案**

- [x] 工信部网站备案查询已核对，审核日期 2026-12-15，服务备案号京ICP备2026088986号-1。
- [x] 主域名上线，www 保留路径和参数跳转，旧 IP 保持可用。域名及 IP 都做 HTTPS 健康检查。域名证书续期演练通过。
- [x] API 主地址改为正式域名，旧 IP 列为附加来源。页脚备案号链接到工信部。`LINGOQUEST_CONTACT` 只提供项目公开问题区，未公开个人邮箱。
- [ ] 在真机登录原账号，核对旧地址本机独有的访客数据、录音、讲稿和未同步记录。确认保存后再更换主屏幕图标。

**微信小程序**

- [x] 开发、体验、正式三个版本统一使用 `https://ashersucloud.xyz`。开启开发工具域名校验，不再自动切换调试模式。
- [x] 0.28.6 小程序临时预览通过打包。用隔离游客记录在模拟器走查续学、安静精读、听力失败和词汇重练。详见[复验方法](../miniprogram/README.md#0286-体验复验)。没有切换体验版、提审或变更生产环境。
- [x] [0.28.5 本地提审准备](miniprogram-category.md)通过测试和微信预览打包，尚未部署配套 API，未上传开发版本列表。
- [x] 微信开发版 0.28.4 已上传。开发者工具已验证内置课程、首集暂停续听、切换词卡、分级阅读和「我的 → 检查连接」。
- [x] 0.28.2 在开发者工具关闭调试并保持域名校验，使用正式域名验证 request、downloadFile 和 uploadFile，均返回 HTTP 200。上传仅向不保存文件的健康检查地址发送固定测试文本。
- [ ] 0.28.2 在手机上打开词汇和听力曾被微信拦截。用当前待验版本（最新为 0.28.6 临时预览）扫码，在「我的」确认版本和渠道，点「检查连接」记录两项结果。保留原有本机记录，另测「新工作」第二集的在线录音。
- [x] 2026-12-15 首次提交小程序备案，2026-12-19 补件重提，2026-12-24 已通过，备案号 京ICP备2026088986号-2X。
- [ ] 后台类目已设为“教育服务 > 教育信息展示”。听力音频、互动答题和计分是否被认可，以微信审核结果为准，见[服务类目核对清单](miniprogram-category.md)。
- [ ] 微信认证未做。后台说明完成认证后才有“被搜索”和“被分享”能力，目前名称搜索处于受限状态，违规记录为空。
- [x] 2026-12-24 按[隐私指引草稿](miniprogram-privacy.md)填写并提交后台指引，联系邮箱由管理员指定，只在微信后台填写。
- [x] 上述指引于 12 月 25 日被驳回，原因是昵称、头像的说明不符合接口使用场景。当天改写后重新提交，管理员确认已审核通过。代码审核与发布不受影响，无需重新上传代码。
- [x] 0.28.8 已上传至开发版本列表，12 月 24 日管理员确认已选为体验版。若提审更新的版本，需重新上传并设置。
- [x] 2026-12-24 管理员确认 0.28.8 体验版真机复测通过，项目为 iPhone 静音播放、微信登录、跨端同步和 AI 对话。
- [ ] 真机补测后台切换和断网重试。
- [x] 2026-12-24 22:35 已提交 0.28.8 代码审核，常规审核。
- [x] 审核已通过，12 月 25 日在后台核对。
- [x] 2026-12-25 09:37 正式版 0.28.8 已发布，由管理员扫码确认。这是首个正式版，没有更早的线上版本可回退，遇到严重问题可在后台暂停服务。
- [ ] 用手机核对正式版的播放、登录、同步、更换头像和昵称，以及 AI 入口，并确认非体验成员能否扫码打开。

**2026-12-25 体验报告**

微信电脑版正式版的 8 种学习场景实操，13 项发现已逐条对照代码核实。

- [x] 5 个 P1 已在 0.28.9 源码修复：点词短语、讲稿分句、句型判定、跨页续听、阅读错题。
- [x] 2026-12-25 网页和 API 已部署 0.28.9。在线的 0.28.8 小程序可以继续使用。
- [x] 2026-12-25 23:23 小程序 0.28.9 已上传开发版，后台显示同时为体验版。
- [x] 2026-12-26 管理员确认 0.28.9 已在手机上试过，00:01 提交审核，常规审核，后台预计 1 至 7 天。
- [ ] 小程序 0.28.9 审核通过后发布，需要管理员扫码。阅读记录新增可选的首次成绩，如需回退 API，先确认没有发布新小程序。
- [x] 7 个 P2 已在 0.29.0 源码完成：起点和文字定级、近义选项、拼句位置、指路纠正、讲稿带上自己的句子、同系列续学、讨论课追问。
- [x] 2026-12-25 网页和 API 已部署 0.29.0，学习记录和讲稿的格式没有变化。
- [ ] 上传小程序 0.29.0。要等 0.28.9 提交审核后再上传，否则会覆盖正在试用的体验版。
- [ ] 以后再看：「明天要开项目会」短课，讲稿手动合并或拆开句子，练讲稿时遮住原句，听写指出拼错的字母。
- 讲稿的句子编号由 `splitScript` 决定，已发布版本按它校验云端讲稿，不要改。调整显示分句只改 `scriptSentences`。

**其他事项**

- [x] 2026-12-23 的协议调整已随 0.28.8 部署并上传微信开发版。提审须用 0.28.8 或更新版本，0.28.7 及以前是旧协议。小程序用户下次登录会再确认一次协议。
- [ ] 审阅《用户协议》《隐私政策》，确认长期使用的私密联系渠道。公开问题区不收集个人账号或找回信息。
- [ ] 按管理员 2026-12-19 的决定暂缓密钥轮换。后续单独确认后再按[运维技能](../.claude/skills/lingoquest-server/SKILL.md)处理 DeepSeek、微信密钥和消费上限。
- [ ] 你的所有者账号：网页版“账号与安全”里设账号名、生成找回码。
- [ ] 旧腾讯云服务器（只剩搬家提示页和 openclaw、twopurse）：决定到期是否续费。

**可以继续做（不依赖备案）**
- [ ] 如需在小程序开放生成式 AI，先单独核实平台要求、主体资格、服务范围及隐私说明，再由管理员决定。0.28.5 本地 API 已取消开发版、体验版的开关例外，线上实际配置需获准后另行核对。
- [x] L3 自然语速、957 个学术词、4 条新故事线（v0.27.0）。
- [ ] 产品路线下一步：学术词专项练习（雅思阅读/听力场景）、雅思口语题库、分级朗读补 L3 文章（见 `docs/superpowers/specs/2026-12-01-learning-system-design.md`）。
- [x] 网页与 API 更新至 v0.28.4。小程序上传、验收与正式提审分别记录，见[部署记录](deployment.md)。

## 项目技能

在 Git 根目录打开项目。`.claude/skills/` 存放唯一正文，`.agents/skills/` 通过相对符号链接复用。若从仓库上层打开、工具未刷新或系统未检出符号链接，直接使用下列文件。修改正文后运行 `npm run check:project` 核对入口。

| 场景 | 对应技能 |
| --- | --- |
| 项目信息、待办、环境、构建和测试 | [lingoquest-development](../.claude/skills/lingoquest-development/SKILL.md) |
| 升版、打包、GitHub 同步、部署与发布记录 | [lingoquest-release](../.claude/skills/lingoquest-release/SKILL.md) |
| 小程序预览、真机验收、上传、体验、审核与正式版 | [lingoquest-miniprogram](../.claude/skills/lingoquest-miniprogram/SKILL.md) |
| 运维、证书、开关、备份和回退 | [lingoquest-server](../.claude/skills/lingoquest-server/SKILL.md) |

## 历史与设计

- 每次发布的记录：`docs/deployment.md`
- 账号与权限设计：`docs/superpowers/specs/2026-12-02-account-redesign.md`
- 小程序隐私保护指引草稿：`docs/miniprogram-privacy.md`
