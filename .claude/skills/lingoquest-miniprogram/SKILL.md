---
name: lingoquest-miniprogram
description: Work on the LingoQuest WeChat mini program (miniprogram/) — build the shared core, test pages in Node, drive the WeChat developer tool by CLI and miniprogram-automator, make preview QR codes, upload a version. Use for anything 小程序.
---

# LingoQuest mini program

Native WeChat mini program in `miniprogram/`, AppID `wxafa7d9f901da445b` (personal). It shares accounts and the learning record with the web app.

## How it fits together
- `lib/core.js` is generated from the web app's TypeScript by `node scripts/build-miniprogram.mjs` (also part of `npm run build`). Never edit it; change the TypeScript.
- `lib/api.js` sends `X-LingoQuest-Client: miniprogram` and a bearer token (no cookies). `lib/progress.js` reads/writes the same record as the web (`/api/me/progress`, revision check) or, signed out, a guest record on the phone that moves into a new account on first sign-in.
- `lib/auth.js`: WeChat one-tap (`wx.login` → openid; first visit creates an account). Only openid is used; session_key is discarded. Nickname/avatar only when the learner picks them (`chooseAvatar`, `type="nickname"`).
- `config.js`: release builds use `https://ashersucloud.xyz`; develop/trial builds use `https://123.57.212.113` and switch on debug mode automatically (IP is only allowed in debug mode).
- Content is downloaded from `/content/` (words, listening stories) and `/media/` on the server.

## Test
```sh
npm run test:miniprogram      # page logic in Node against a real in-memory API (fake wx)
```
In the real simulator (the developer tool must be open with 设置 → 安全 → 服务端口 on):
```sh
CLI=/Applications/wechatwebdevtools.app/Contents/MacOS/cli
$CLI islogin
$CLI open --project "$PWD/miniprogram"
$CLI preview --project "$PWD/miniprogram" --qr-format image --qr-output miniprogram-preview.png
```
For automated walkthroughs, install `miniprogram-automator` in a scratch folder and use `automator.launch({ cliPath, projectPath })`; tap real elements (`page.$$("button")[i].tap()`) rather than `callMethod`. Don't press WeChat one-tap in the simulator: it creates a real account for the owner's WeChat.

## Release
After the domain filing and the server-domain settings in the mini program console:
```sh
$CLI upload --project "$PWD/miniprogram" -v <version> -d "<what changed>"
```
Then the owner submits the uploaded version for review in mp.weixin.qq.com. Privacy guide draft: `docs/miniprogram-privacy.md`. AI conversations stay hidden in the mini program unless `LINGOQUEST_LLM_MINIPROGRAM=true` on the server.
