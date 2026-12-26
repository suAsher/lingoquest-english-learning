---
name: lingoquest-miniprogram
description: 用于英语漫游 LingoQuest 微信小程序开发、内置课程和音频构建、Node 测试、微信开发者工具与 miniprogram-automator 走查、预览扫码、域名排查、真机验收、备案类目核对、开发版上传、体验版、提审和发布。
---

# 英语漫游 LingoQuest 微信小程序

从仓库根目录执行命令。先看[维护手册](../../../docs/maintenance.md)的待办、[小程序复验步骤](../../../miniprogram/README.md)和[部署记录](../../../docs/deployment.md)。分别核对源码版本、已部署 API、微信开发版、体验版和正式版。历史记录不能证明当前后台状态，未核实的写明待验。

## 开发与构建

- 原生项目在 `miniprogram/`。核对 `project.config.json` 的 AppID 与后台账号。三个渠道在 `config.js` 统一使用 `https://ashersucloud.xyz`，保持 `urlCheck: true`。渠道由 `lib/api.js` 通过 `X-LingoQuest-Mp-Env` 发送。版本取自 `config.js`，与根目录及服务端的包版本核对，发版流程见 [lingoquest-release](../lingoquest-release/SKILL.md)。
- 修改共享规则和课程时改 `src/` 或生成脚本。不要手改生成的 `miniprogram/lib/{core,lessons,clip-list}.js` 和 `miniprogram/pages/drills/{lesson-extras,first-clips}.js`。词表、词形与听力课文随包生成，扩展题库和内置录音在 `pages/drills` 分包，「今天」会预下载。没有页面的分包不能预下载。《新工作》首集、热身片段及前五词和例句有内置录音，其余音频或本机写入失败时走 HTTPS 的 `/media/`。
- 登录后用 Bearer 令牌访问共用 API。`lib/progress.js` 按修订号同步学习记录，仅在账号没有相应学习记录且无待同步操作时转入游客进度。游客讲稿须单独确认保存。不要清理已有本机数据。

使用能直接导入项目 TypeScript 的 Node，先生成再测试。日常只重建小程序可运行 `node scripts/build-miniprogram.mjs`，交付前运行完整构建。

```sh
node -v
npm run build
npm run test:miniprogram
git status --short -- miniprogram
```

Node 测试使用模拟微信能力和本地数据。构建会检查 `core.js` 和主包源码大小，主包超过 1,900,000 字节即报错，另用开发者工具核对实际主包和分包。录音移到分包后，主包源码约 1,500 KB。每次改动后重新测量。

### 微信的限制

- `wx.showModal` 的 `confirmText` 和 `cancelText` 最多 4 个汉字，超过时弹窗不出现，调用直接失败。0.29.1 的一键登录因此一直提示“请重试”，0.33.0 才修好。开发者工具和 Node 测试可能放过这类问题，新弹窗要在真机点一次。
- 登录报错时先问清用的是正式版还是体验版，再查服务器日志。请求来源里的 `servicewechat.com/<appid>/0/` 是开发版或体验版，其余数字是正式版。“Tencent Security Team”是微信审核的测试请求，会产生测试账号，审核结束前不要清理。
- 正式版和体验版在同一部手机上共用本机数据。让别人退出登录前，确认该账号有密码或找回码。

## 隔离走查与临时预览

`miniprogram/app.js` 启动会请求 `/api/config`，回到前台会重试同步。默认用隔离副本、本地 API 和独立游客存储。运行 `npm run test:miniprogram:ui`（先 `npm run build`）会自动准备这个副本，用 `miniprogram-automator` 点真实控件，约 4 分钟，会播放首集声音，截图在 `test-results/miniprogram-ui/`。改动页面后、上传开发版前运行，并看一遍截图。不要用所有者微信试一键登录，未绑定的微信可能新建账号。不要把隔离配置带入预览或上传。

仅在获准使用微信工具及相应网络环境后操作。先确认服务端口已启用，按需检查登录和生成临时预览。二维码保存在临时目录，勿提交。需要管理员扫码时停在该步骤。

```sh
CLI=/Applications/wechatwebdevtools.app/Contents/MacOS/cli
"$CLI" islogin
qr_dir=$(mktemp -d) && "$CLI" preview --project "$PWD/miniprogram" --qr-format image --qr-output "$qr_dir/preview.png" && printf '%s\n' "$qr_dir/preview.png"
```

## 分阶段发布

1. **真机预验**　在同一 AppID 核对 request、downloadFile 和 uploadFile 域名，保持调试关闭。用手机在「我的」核对版本及渠道，点「检查连接」分别记录接口和音频下载，再实际播放《新工作》第 2 集。此检查不测 uploadFile，首集可离线播放。头像经 `wx.request` 提交，另用测试账号和无个人信息的图片验证。
2. **上传开发版**　临时预览不会写入开发版本列表。获得上传授权、核对目标版本后，在当前 shell 设置 `CHANGE_NOTE` 为本次变更说明，执行下方命令，再回读开发版本列表。

```sh
CLI=/Applications/wechatwebdevtools.app/Contents/MacOS/cli
version=$(node -p "require('./miniprogram/config.js').version") &&
  "$CLI" upload --project "$PWD/miniprogram" -v "${version:?版本为空}" -d "${CHANGE_NOTE:?请填写本次变更说明}"
```

3. **体验版**　按授权选择已上传的目标版本。用体验成员真机复验网络、游客续学、拒绝可选授权、登录、跨端双向同步、前后台切换和断网重试。记录版本、渠道、结果及未验项。
4. **提审**　先取得同意。确认服务器 `LINGOQUEST_LLM_MINIPROGRAM=false`，正式版在用或审核期间都保持关闭。已有版本在审时，需先经同意撤回，撤回后重新排队。版本描述最多 200 字，写明本次更新、无需登录、体验路径、没有 AI 对话，以及没有付费、视频、直播、公开发布和录音采集。测试账号选“无需登录账号即可使用”，默认常规审核，不购买加急。在[微信公众平台](https://mp.weixin.qq.com/)核对小程序自身备案、运营主体、[服务类目](../../../docs/miniprogram-category.md)和[隐私指引](../../../docs/miniprogram-privacy.md)。网站备案号不能替代小程序备案。备案服务内容与运营类目分开核验，确认音频和互动评分的适用范围。只公开项目反馈入口。**审核员会按路径打开 `app.json` 里的每个页面，没有入口的页面也算。** 0.28.9 因包里留有「AI 口语对话」页被驳回（个人主体未开放深度合成类目），0.29.1 起已移除，不要加回来。暂不开放的功能要从包里删掉，不能只靠服务端开关。每次提审都要点开版本自带的隐私指引核对，昵称头像用途须与已通过的写法一致：“用于设置你的个人资料，你主动选择头像、填写昵称后，作为账号头像和昵称在个人中心展示”。提交后回到版本管理，确认状态为“审核中”并记下时间。
5. **正式发布**　审核通过不会自动上线。再次取得同意后发布，由管理员扫码，回读后台状态。已发出的小程序码不用更换，用户会陆续收到新版本。正式版再验联网、登录、学习与同步。失败时保留证据和上一个可用版本，按后台可用选项评估回退。更新维护手册和部署记录，写明日期、版本、提交、各阶段结果和未完成项。
