---
name: lingoquest-server
description: 用于 LingoQuest 阿里云生产运维，核对 Docker Compose 服务、HTTPS 域名与证书、健康告警、备份恢复、版本回退、微信登录及 AI 开关和额度。
---

# LingoQuest 服务器运维

## 先确定操作范围

- 默认只查仓库，不自动连接生产。按用户授权区分线上只读核查与变更。重启、回退、恢复数据、修改配置或 DNS、轮换密钥和开放小程序 AI 均需明确授权。发布流程见 [lingoquest-release](../lingoquest-release/SKILL.md)。
- 先看[维护清单](../../../docs/maintenance.md)和[部署记录](../../../docs/deployment.md)，将历史记录、本地代码和本次实测分开报告。正式域名为 `https://ashersucloud.xyz`，旧 IP 保留兼容。网站备案与小程序备案分别跟踪。
- 容器、证书和回退步骤见 [Docker 运维说明](../../../deploy/docker/README.md)。核对目标主机与环境覆盖项，部署脚本中的 `LINGOQUEST_HOST` 是 SSH 目标，API 配置中的同名项是监听地址。

## 获准后只读排查

在目标主机的 `/opt/lingoquest/compose` 下按问题选用以下命令。日志只取所需片段，分享前去掉凭证和个人信息。

```sh
docker compose ps
curl -fsS http://127.0.0.1:8787/api/health
readlink /var/www/lingoquest/current
systemctl list-timers 'lingoquest*'
docker compose logs --tail 50 api
```

不需要登录服务器逐条执行时，在仓库根目录运行 `sh scripts/check-live.sh --server`，一次得到版本、容器、日志错误数、AI 开关、最近备份、回退点和数据可读性。它与当前 `dist` 比较公开文件，所以 `dist` 必须是线上那次构建。

- 核对健康响应的 `data.status` 和 `data.version`、容器镜像标签和网页目录。自检通过本机回环检查 HTTPS，公网访问和微信真机网络需分别验证。
- `deploy/docker/healthcheck.sh` 写入 `/var/lib/lingoquest/health-status.json`，配置告警后可能发送消息，排查时不要手动触发。证书问题核对域名和旧 IP 各自到期时间、续期服务记录及 Nginx 日志。

## 配置与密钥

- Compose 的 `.env` 管理镜像标签，`/etc/lingoquest/api.env` 管理 API 运行配置。按目标版本的 `server/config.mjs`、`server/roleplay-config.mjs` 和 `server/roleplay.mjs` 核对。小程序 AI 由 `LINGOQUEST_LLM_MINIPROGRAM` 单独控制，正式版在用或审核期间保持 `false`。小程序包里已没有 AI 页面，恢复前须先核实类目、隐私和平台要求。公开联系方式只用项目反馈入口。
- 按维护清单暂缓 DeepSeek 和微信密钥轮换。不得输出环境文件、完整 Compose 展开结果或密钥。获准变更后由管理员通过私密渠道录入，先保留受限回退副本，检查值和文件权限后原子替换。重建受影响容器，复查健康及相关功能。

## 备份与回退

- 先核对本地备份文件、异地上传记录及可恢复性。定时器存在不能证明备份成功。异地文件解密需要对应的 `backup.key`，读取库内加密数据还需要原 `LINGOQUEST_ENCRYPTION_KEY`。
- 回退网页或 API 前核实目标和数据库兼容性。线上已写入新字段的学习记录后，API 不能回退到不认识这些字段的版本，允许的最低版本见[维护手册](../../../docs/maintenance.md)的待办和发布记录。恢复数据库另需确认恢复时间点与可能丢失的数据，停写并保全当前 SQLite 主库及 WAL、SHM 文件。按 [Docker 运维说明](../../../deploy/docker/README.md#rollback) 执行和复验。
- 记录时间、操作范围、版本、验证结果、未验证项和回退点。若部署中断，先查各组件实际状态，避免重复发布覆盖回退记录。
