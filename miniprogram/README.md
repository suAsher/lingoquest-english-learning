# LingoQuest 小程序

原生微信小程序，和网页版共用账号与学习记录（同一个服务器 API）。

- 页面：今天、核心词汇（记忆曲线复习）、剧集听力（盲听 + 逐句精听）、我的；AI 口语对话入口只在服务器允许时出现。
- `lib/core.js` 由 `node scripts/build-miniprogram.mjs` 从网页版的 TypeScript 生成（`npm run build` 会自动生成），记录格式与网页版完全一致。不要手改。
- 服务器地址在 `config.js`（默认 `https://ashersucloud.xyz`）。
- 测试：`npm run test:miniprogram`（在 Node 里用真实 API 跑页面逻辑；界面效果需在微信开发者工具里看）。

## 上线步骤

1. 在 mp.weixin.qq.com 注册个人小程序，记下 AppID，把 `project.config.json` 的 `appid` 改成它。
2. 开发管理 → 开发设置 → 服务器域名：request 合法域名与 downloadFile 合法域名填 `https://ashersucloud.xyz`（需已备案、已配好证书）。
3. 生成 AppSecret 后写进服务器 `/etc/lingoquest/api.env`（`LINGOQUEST_WECHAT_APPID`、`LINGOQUEST_WECHAT_SECRET`），即可开启微信登录。
4. 微信开发者工具导入本目录 → 预览 → 上传 → 在后台提交审核。小程序本身也需要完成小程序备案。
