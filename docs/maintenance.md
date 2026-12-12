# LingoQuest 维护手册

一页看懂“东西在哪、怎么改、怎么上线、出事怎么办”。细节见各链接。

## 组成

| 部分 | 位置 | 说明 |
| --- | --- | --- |
| 网页版（PWA） | `src/` | React 19 + Vite。构建产物 `dist/` 是静态文件，由 nginx 提供。 |
| API | `server/` | Node 22 + Fastify + SQLite。账号、学习记录、会员、AI 对话、读音校验转发。 |
| 读音校验 | `speech-worker/` | Python（faster-whisper + 音素模型），只在服务器内部 127.0.0.1:8790。 |
| 小程序 | `miniprogram/` | 原生微信小程序，和网页版共用账号与学习记录。说明见 `miniprogram/README.md`。 |
| 部署 | `deploy/docker/` | docker compose：api、speech、web(nginx) 三个容器。说明见 `deploy/docker/README.md`。 |
| 镜像仓库 | registry.cn-shanghai.aliyuncs.com/ashersu | 每次发布推送带版本号的镜像（lingoquest-api、lingoquest-speech）；基础镜像（node、python、nginx）也在这里。回滚就是换回旧版本号。 |
| 内容 | `src/vocab/data`、`src/listen/data`、`public/media` | 3,766 词、9 条故事线 110 集、配音。构建时会校验。 |

## 地址与账号

- 网站：https://123.57.212.113 （备案通过后改为 https://ashersucloud.xyz）
- 服务器：`root@123.57.212.113`（Ubuntu 24.04，阿里云），密钥 `~/.ssh/id_ed25519`
- 小程序 AppID：`wxafa7d9f901da445b`（个人主体）
- 代码：github.com/suAsher/lingoquest-english-learning（`main` 与 `feat/ai-roleplay-coach` 同步）
- 密钥（DeepSeek、微信 AppSecret、会话与加密密钥）只在服务器 `/etc/lingoquest/api.env`，不在代码里。

## 日常

| 要做的事 | 怎么做 |
| --- | --- |
| 改完代码上线 | `sh scripts/deploy.sh`（会先跑全部测试、备份数据库，再发布并核对）。读音校验有改动加 `--speech`。 |
| 看服务器状态 | `ssh ... 'cd /opt/lingoquest/compose && docker compose ps'`，日志 `docker compose logs api` |
| 看 AI 花了多少 | 管理后台 → 概览 → “本月 AI 用量（tokens）”；上限在 `api.env` 的 `LINGOQUEST_LLM_MONTHLY_TOKENS` |
| 打开/关闭小程序里的 AI | `api.env` 里 `LINGOQUEST_LLM_MINIPROGRAM=true/false`，然后重建 api 容器 |
| 小程序预览 / 上传 | 见 `.claude/skills/lingoquest-miniprogram/SKILL.md` |
| 数据库备份 | 每天 03:20 自动，保留 14 份；手动 `systemctl start lingoquest-backup.service` |
| 证书 | 自动续期（IP 证书只有 6 天有效期，每天检查两次）；出问题先看 `certbot certificates` |
| 系统自检与告警 | 每 5 分钟自检，结果在管理后台“概览”；出问题时通过 Server酱推送到微信（`/etc/lingoquest/alert.env`） |
| 异地备份 | 每天 03:50 加密上传到 OSS `ashersu-lingoquest-backup`，保留 30 天；恢复步骤写在 `deploy/docker/offsite-backup.sh` 开头。加密密钥只在服务器上（运营者决定不另存），服务器整机丢失时异地副本无法解密 |
| 协议与隐私政策 | 改 `src/legal/content.ts` 后发布；联系方式是服务器的 `LINGOQUEST_CONTACT` |

## 出事了

| 现象 | 先做 |
| --- | --- |
| 网站打不开 | `docker compose ps`；`docker compose logs web`；`certbot certificates` 看证书是否过期 |
| 登录/保存失败 | `docker compose logs api`；`curl http://127.0.0.1:8787/api/health` |
| 新版本有问题 | 回滚：站点 `ln -sfn` 回 `previous-web.txt` 里的目录；API 把 `previous-api.txt` 里的 `API_TAG` 写回 `compose/.env` 后 `docker compose up -d api` |
| 数据出错 | 停 api，用 `/var/lib/lingoquest/backups/` 里的备份替换，见 `deploy/docker/README.md` |
| 读音校验报“暂不可用” | `docker compose logs speech`；内存不足时 `free -h`（speech 约占 0.9GB） |

## 待办（2026-12-12）

**等备案通过（阿里云初审 → 工信部短信核验 → 管局审核）**
- [ ] 你：接 95187 来电；收到工信部短信后按时回复。
- [ ] 签发域名证书，启用 `deploy/docker/domain.conf`，主地址切到 https://ashersucloud.xyz，`LINGOQUEST_ICP` 填备案号（网页底部显示）。
- [ ] 小程序后台“服务器域名”：request / downloadFile / uploadFile 合法域名填 `https://ashersucloud.xyz`。
- [ ] 上传小程序正式版本，你在后台提交审核。

**你来做（随时可以）**
- [ ] 审阅《用户协议》《隐私政策》；正式上线前补一个联系方式（填服务器 `LINGOQUEST_CONTACT`，目前显示“暂未公开”）。
- [ ] 小程序备案（小程序后台单独提交，个人主体也需要）。
- [ ] 隐私保护指引：补上 `docs/miniprogram-privacy.md` 里的联系方式，核对后填到小程序后台。
- [ ] 换掉聊天里出现过的密钥：DeepSeek key、小程序 AppSecret（自己写进服务器，命令见 `.claude/skills/lingoquest-server`），并在 DeepSeek 控制台设消费上限。
- [ ] 你的所有者账号：网页版“账号与安全”里设账号名、生成找回码。
- [ ] 手机上用新地址重新“添加到主屏幕”，删掉旧图标。
- [ ] 旧腾讯云服务器（只剩搬家提示页和 openclaw、twopurse）：决定到期是否续费。

**可以继续做（不依赖备案）**
- [ ] 真机完整体验一遍网页版新地址和小程序，收集问题。
- [ ] 小程序正式版开放 AI：先在后台看能否选“深度合成”类目；个人主体不行就注册个体工商户、迁移小程序主体，再办生成式 AI 登记/备案。拿到后服务器设 `LINGOQUEST_LLM_MINIPROGRAM=true`（测试版已开放）。
- [x] L3 自然语速、957 个学术词、4 条新故事线（v0.27.0）。
- [ ] 产品路线下一步：学术词专项练习（雅思阅读/听力场景）、雅思口语题库、分级朗读补 L3 文章（见 `docs/superpowers/specs/2026-12-01-learning-system-design.md`）。
- [x] 网页与 API 更新至 v0.28.0。小程序开发版已上传，正式提审另行安排，见[部署记录](deployment.md)。

## 给 Claude 的技能

仓库里 `.claude/skills/` 有三个技能，在本项目里打开 Claude Code 就会自动加载：
- `lingoquest-release`：版本号、测试、部署、记录、推送的完整流程
- `lingoquest-server`：服务器运维、证书、备份、回滚、开关
- `lingoquest-miniprogram`：小程序构建、测试、开发者工具命令行、预览上传

## 历史与设计

- 每次发布的记录：`docs/deployment.md`
- 账号与权限设计：`docs/superpowers/specs/2026-12-02-account-redesign.md`
- 小程序隐私保护指引草稿：`docs/miniprogram-privacy.md`
