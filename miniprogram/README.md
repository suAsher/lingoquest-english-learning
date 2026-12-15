# LingoQuest 小程序

原生微信小程序，和网页版共用账号与学习记录（同一个服务器 API）。

- 「今天」包含两分钟情景、词汇定级与复习、听力、分级精读及个人讲稿。「我的」可查看待练和生词本。AI 口语对话入口由服务端控制。
- v0.28.0 配套 API 通过 `GET /api/me/progress?sync=1` 确认支持完整进度和回执。旧 API 只保留本机待同步操作。本版已配套发布 `/content/vocab/forms.json` 和 `/content/listen/extras/`，详见 [验证记录](../docs/validation-0.28.0.md)。
- `lib/core.js` 由 `node scripts/build-miniprogram.mjs` 从网页版的 TypeScript 生成（`npm run build` 会自动生成），记录格式与网页版完全一致。不要手改。
- 开发版、体验版和正式版统一使用 `https://ashersucloud.xyz`。配置位于 `config.js`。
- 测试：`npm run test:miniprogram`（在 Node 里用真实 API 跑页面逻辑；界面效果需在微信开发者工具里看）。

## 发布检查

1. 微信公众平台 → 开发管理 → 开发设置 → 服务器域名，保留已有配置，把 `https://ashersucloud.xyz` 分别加入 request、downloadFile、uploadFile。不要填写路径、IP 或 www。
2. 在开发者工具更新项目信息，保持 `urlCheck` 开启，确认没有启用调试。用新游客存储加载词表、剧集和音频。出现「微信未允许访问」时先核对平台设置。
3. 在开发版本列表选择已上传的目标版本，设置体验版。用体验成员的手机核验授权登录、网络切换和与网页互相同步。不要在模拟器用所有者微信创建账号。
4. 核对小程序自己的备案、实际主体和[隐私指引](../docs/miniprogram-privacy.md)，再按微信后台流程提审。网站备案号仅用于网站。
