# LingoQuest 小程序

原生微信小程序，和网页版共用账号与学习记录（同一个服务器 API）。

- 「今天」包含两分钟情景、词汇定级与复习、听力、分级精读及个人讲稿。「我的」可查看待练和生词本。AI 口语对话入口由服务端控制。
- v0.28.0 配套 API 通过 `GET /api/me/progress?sync=1` 确认支持完整进度和回执。旧 API 只保留本机待同步操作。本版已配套发布 `/content/vocab/forms.json` 和 `/content/listen/extras/`，详见 [验证记录](../docs/validation-0.28.0.md)。
- `lib/core.js` 由 `node scripts/build-miniprogram.mjs` 从网页版的 TypeScript 生成（`npm run build` 会自动生成），记录格式与网页版完全一致。不要手改。
- 开发版和体验版访问 `https://123.57.212.113`，正式版使用 `https://ashersucloud.xyz`。配置位于 `config.js`。
- 测试：`npm run test:miniprogram`（在 Node 里用真实 API 跑页面逻辑；界面效果需在微信开发者工具里看）。

## 上线步骤

1. 在 mp.weixin.qq.com 注册个人小程序，记下 AppID，把 `project.config.json` 的 `appid` 改成它。
2. 开发管理 → 开发设置 → 服务器域名：request 合法域名与 downloadFile 合法域名填 `https://ashersucloud.xyz`（需已备案、已配好证书）。
3. 生成 AppSecret 后写进服务器 `/etc/lingoquest/api.env`（`LINGOQUEST_WECHAT_APPID`、`LINGOQUEST_WECHAT_SECRET`），即可开启微信登录。
4. 微信开发者工具导入本目录 → 预览 → 上传 → 在后台提交审核。小程序本身也需要完成小程序备案。
