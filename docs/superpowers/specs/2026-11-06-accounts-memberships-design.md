# v0.14 个人账号、会员与全局管理

用户授权自主设计和实施；已选择邮箱注册与人工核款，未来接入验证码及自动支付。站点所有者邮箱通过部署环境配置预留，不写入公开前端。旧学习能力和本机档案保留。

## 架构与边界

现有 React PWA + 同源 `/api/` + 独立 Fastify 5/Node 22 服务 + better-sqlite3 SQLite/WAL。服务仅监听 127.0.0.1:8787，由现有 HTTPS Nginx 反代。数据、密钥、备份在静态站点之外，独立 systemd 低权限用户运行；不操作其他应用的容器或数据库。数据库迁移可重复执行，发布先备份并做恢复演练。

游客继续使用旧本机档案。账号身份由服务器会话决定，账号学习存储使用独立 `account-<uuid>` 命名空间，绝不进入游客档案目录。登录后首次初始化云进度；导入旧档需预览并明确选择，音频不自动上传。所有账号同步接口只使用会话中的 userId，并要求客户端 `X-Account-Id` 匹配，以拒绝旧标签页在会话切换后错传数据。

账号刷新启动需要联网验证身份；已登录页面短时断网可保存当前账号本地草稿并在重连后同步，管理操作必须在线。未验证身份时不展示账号缓存。退出清空账号显示并广播其他标签页，未同步内容必须允许导出，不悄悄丢弃。游客原离线体验继续保留。

## 身份与管理权限

邮箱 + 密码自助注册登录。无发信配置时邮箱明确标记未验证，不伪称发送验证码，找回密码显示管理员协助入口。邮件 SMTP 接口支持验证、验证码登录、密码重置，未配置返回明确不可用；手机验证码本轮关闭并说明未接入。账号角色 `user/admin/superadmin` 与会员 `free/plus/pro` 完全独立，导入学习 JSON 不能修改任何身份或权益。

密码采用 Node scrypt N=131072,r=8,p=1，随机盐，最大并发 2；不存明文。会话随机32字节，仅哈希入库，生产 `__Host-lingoquest` HttpOnly/Secure/SameSite=Strict cookie。每次请求重新检查用户状态/角色，退出、改密、禁用和改角色使旧会话失效。写请求严格校验 Origin 和自定义请求头，已登录请求同时验证会话 CSRF。持久化 IP/账号限流，错误不枚举用户，验证码10分钟、5次尝试、60秒重发、用途绑定和单次消费。

超级管理员由服务器 CLI 创建预留待激活账号，生成一次性限时激活令牌，绝不由首个注册用户获得。领取时设定密码并完成 TOTP，返回仅展示一次的恢复码。所有管理员须启用 TOTP，敏感操作要求最近10分钟重新验证。禁止禁用/删除/降权最后一个超级管理员。管理员可管理用户、查看服务器持有的学习记录、撤销会话、授予或撤销会员、管理套餐、核款和记录退款、查看统计与审计。不能查看密码、验证码、密钥或未上传的本机录音。

## 会员与人工收款

现有全部课程与离线媒体保持可用。会员权益由服务器执行，不以隐藏前端按钮保护已公开内容。

| 方案 | 初始建议价 | 实际权益 |
| --- | --- | --- |
| 免费 | 0 | 账号隔离、最新进度云同步、最多1份历史备份 |
| 进阶 Plus | 9.90元/30天，99元/365天 | 最多30份历史备份、恢复历史 |
| 专业 Pro | 19.90元/30天，199元/365天 | 最多90份历史备份、恢复历史、服务端学习报告导出 |

超级管理员具有全部服务权益。套餐名称、价格、上架状态可在后台调整，已创建订单保存价格与权益快照。历史备份压缩存储，每账号最多20MiB，数量与空间先到者为准；不是永久无限保留。报告只展示真实记录统计，不生成英语等级或考试成绩。

人工收款默认关闭，所有者先在后台填写实际收款说明和联系渠道再启用。用户创建订单、按说明转账、提交核款申请；只有管理员核对外部到账、填写唯一收款流水号及金额后才完成订单并发放权益。不能由用户的“已转账”按钮自动开通。重复核款幂等，金额用整数分；同档续期可叠加，跨档升级需联系管理员处理，避免无说明损失剩余权益。赠送会员标记赠送，不计收入。退款按钮仅记录管理员已在线下完成的退款并撤销相应授权，不假装系统已经转账。

## API 合同

所有响应 `{success:true,data:...}` 或 `{success:false,error:{code,message}}`，API no-store，生产不输出敏感日志。时间使用 ISO UTC，金额为人民币整数分。公开用户字段：`id,email,name,role,status,emailVerified,mfaEnabled,createdAt`。SessionData：`{user,csrfToken,reauthUntil,membership}`；匿名 user 为 null。Membership：`{planId,planName,expiresAt,snapshotLimit,reportExport,source}`。

- GET `/api/config`：`{registrationEnabled,emailOtpEnabled,smsEnabled:false,manualPaymentsEnabled,supportText}`。
- GET `/api/session`；POST `/api/auth/register` `{email,name,password}`；POST `/api/auth/login` `{email,password,totp?,recoveryCode?}`；POST `/api/auth/logout`；POST `/api/auth/logout-all`；POST `/api/auth/reauth` `{password,totp?,recoveryCode?}`。
- POST `/api/auth/activation/prepare` `{token}` -> `{email,name,role,totpSecret?,totpUri?}`；POST `/api/auth/activate` `{token,name,password,totp?}` -> `{session,recoveryCodes?}`。
- POST `/api/auth/password/change` `{currentPassword,newPassword,totp?}`；POST `/api/auth/email/code` `{email,purpose:'verify'|'login'|'reset'}`；POST `/api/auth/email/verify` `{code}`；POST `/api/auth/email/login` `{email,code,totp?}`；POST `/api/auth/password/reset` `{email,code,password,totp?}`。
- POST `/api/auth/mfa/prepare` `{password}` -> `{secret,uri}`；POST `/api/auth/mfa/enable` `{code}` -> `{recoveryCodes}`。
- GET `/api/me/progress` -> `{revision,progress,updatedAt}`，未创建为 revision0/progress null；PUT 同路径 `{expectedRevision,progress}` -> 同形。冲突409，不自动覆盖。
- GET `/api/me/snapshots` -> `{items:[{id,createdAt,bytes}]}`；POST 同路径创建；POST `/api/me/snapshots/:id/restore` `{expectedRevision}`；GET `/api/me/report` -> 结构化报告，仅授权用户；管理可读 `/api/admin/users/:id/progress`。
- GET `/api/plans` -> `{items:[{id,name,monthlyPriceCents,yearlyPriceCents,snapshotLimit,reportExport,active}]}`；GET `/api/me/membership` -> Membership；GET `/api/payment-instructions` -> `{enabled,instructions,supportText}`。
- POST `/api/orders` `{planId,term:'month'|'year',idempotencyKey}`；GET `/api/orders` -> `{items}`；POST `/api/orders/:id/submit` `{payerName,reference}`；POST `/api/orders/:id/cancel`。Order：`{id,planId,planName,term,amountCents,status,createdAt,expiresAt,payerName?,reference?,reviewNote?}`，状态 pending/submitted/paid/rejected/cancelled/refunded。
- GET `/api/admin/overview`；GET `/api/admin/users?q=&page=&limit=` -> `{items,total,page,limit}`；POST users `{email,name,role}` -> `{user,activationToken,expiresAt}`；PATCH `/users/:id` `{name?,status?,role?,reason}`；DELETE `/users/:id` `{reason}` 软删除身份并清除学习数据；POST `/users/:id/revoke-sessions` `{reason}`；POST `/users/:id/activation` `{reason}` -> 一次性激活信息；POST `/users/:id/membership` `{planId,days,reason}`（free表示撤销）。
- GET `/api/admin/orders?status=&page=&limit=`；POST `/orders/:id/approve` `{amountCents,receiptReference,reason}`；POST `/orders/:id/reject` `{reason}`；POST `/orders/:id/refund` `{reason,refundReference}`，均需要近期重新验证。
- PATCH `/api/admin/plans/:id` `{name?,monthlyPriceCents?,yearlyPriceCents?,active?,reason}`；GET/PUT `/api/admin/settings/payments` `{enabled,instructions,supportText,reason?}`；GET `/api/admin/audit?page=&limit=`。

服务器模块共用 ctx：`{db,config,now,auth,audit,memberships}`。db为better-sqlite3连接，now()返回Date。`auth.requireUser(request)` 返回数据库 user（snake_case）；`auth.requireAdmin(request,{superOnly?,recent?})`；`auth.publicUser(row)`；`auth.issueActivation(userId)` 返回 `{activationToken,expiresAt}`；`auth.revokeSessions(userId)`。`audit(actorId,action,targetId,details)`不得含密码或令牌。`memberships.get(user)`返回Membership。auth模块初始化自身表；billing/admin模块初始化自身表；progress模块初始化自身表，避免共享迁移文件冲突。

## 验收

必须覆盖真实注册/登录/激活/TOTP、CSRF、越权、封禁会话、跨标签页身份变化、Progress导入不能提权、OTP重放/限流/未配置通道、会员到期和手动核款幂等、订单金额/用户归属、历史恢复权益校验、CAS冲突保留两份、首次迁移选择、本机学习回归、API不缓存、Node22启动、重启持久化、数据库备份恢复。新后端与前端核心覆盖率至少80%，然后独立安全审查与公网验收。真实短信、邮件送达、自动支付不在未配置状态冒充已验收。

依据：[OWASP 身份认证](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)、[密码存储](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)、[密码恢复](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)、[Fastify 5 Node要求](https://fastify.dev/docs/latest/Guides/Migration-Guide-V5/)。
