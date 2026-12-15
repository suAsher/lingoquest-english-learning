# LingoQuest 小程序

原生微信小程序，和网页版共用账号与学习记录（同一个服务器 API）。

- 「今天」提供两分钟情景热身和「今日三项」（词汇、听力、分级阅读），下方可做定级和写个人讲稿。「我的」可查看待练和生词本。AI 口语对话入口由服务端控制。
- v0.28.0 配套 API 通过 `GET /api/me/progress?sync=1` 确认支持完整进度和回执。旧 API 只保留本机待同步操作。本版已配套发布 `/content/vocab/forms.json` 和 `/content/listen/extras/`，详见 [验证记录](../docs/validation-0.28.0.md)。
- `lib/core.js` 由 `node scripts/build-miniprogram.mjs` 从网页版的 TypeScript 生成（`npm run build` 会自动生成），记录格式与网页版完全一致。不要手改。
- 开发版、体验版和正式版统一使用 `https://ashersucloud.xyz`。配置位于 `config.js`。
- 测试：`npm run test:miniprogram`（在 Node 里用真实 API 跑页面逻辑；界面效果需在微信开发者工具里看）。

## 界面和进度

- 底部导航和首页图标来自项目已有的 Lucide。要在有 Chrome 的开发机上重新生成 PNG，运行 `node scripts/build-mini-icons.mjs`。首页小狐狸与网站共用 `public/icon-192.png` 的图案。
- 热身切换情景时只在当前页面暂存回答。换词汇标签保留同一计划的练习卡。盲听答题草稿按账号与剧集保存，暂停位置只在本页保留。首页和剧集列表用 `lib/listen-action.js` 判断「开始听」「继续听」和「继续看原文」。
- 词汇、听力、阅读、热身和讲稿在主包。扩展练习、AI 对话入口和聊天页分别放入分包。AI 可用范围仍由服务端控制。

## 课程和音频

运行 `node scripts/build-miniprogram.mjs` 会同时生成共享逻辑、词表与故事（`lib/lessons.js`）、扩展题库（`pages/drills/lesson-extras.js`）和首批录音（`lib/first-clips.js`）。新增录音前须核对开发者工具的主包大小。扩展练习位于分包，首次打开可能需要下载。

游客可使用内置课程和首集对话，登录、同步和其他音频需要网络。若设备无法保存内置录音，播放器会尝试同一录音的 HTTPS 地址。首次同步账号进度时遇到网络错误，保留本机记录，联网后再试。不要通过清理数据排查连接问题。

## 发布检查

1. 微信公众平台 → 开发管理 → 开发设置 → 服务器域名，保留已有配置，把 `https://ashersucloud.xyz` 分别加入 request、downloadFile、uploadFile。不要填写路径、IP 或 www。
2. 在开发者工具更新项目信息，保持 `urlCheck` 开启，确认没有启用调试。分别用开发工具和真机打开最新版，核对「我的」底部版本号。点「检查连接」，验证真实接口和音频文件。内置课程能打开不能证明联网正常。若某项被微信拦截，核对同一 AppID 下对应的服务器域名和版本，分别记录 request 和 downloadFile 结果。
3. 在开发版本列表选择已上传的目标版本，设置体验版。用体验成员的手机核验授权登录、网络切换和与网页互相同步。不要在模拟器用所有者微信创建账号。
4. 核对小程序自己的备案、实际主体和[隐私指引](../docs/miniprogram-privacy.md)，再按微信后台流程提审。网站备案号仅用于网站。
