# LingoQuest / 英语漫游

网页（`src/`，React + Vite）、接口（`server/`，Fastify + SQLite）、微信小程序（`miniprogram/`，原生 WXML/WXSS/JS）。

## 小程序界面
- 改任何页面前先读 [DESIGN.md](DESIGN.md)。它是唯一的设计规范：想法和配色来自方案 C，形状、字号、控件和动态对齐 iOS 27。
- 颜色、圆角、字号、动画只用 `miniprogram/app.wxss` 里的变量和类。缺了就先加到那里，并写进 `DESIGN.md`。
- 样板页是 `miniprogram/pages/today/`。
- 看效果用真实的微信开发者工具，不用浏览器代替：`SIZE=375x667 node design-lab/shared/mp.mjs <场景.mjs> <截图目录>`，写法见文件开头。它打开临时副本，不碰线上和真实账号。
- 开发者工具不等于真机。声音、键盘、振动、玻璃模糊要在手机上再看。

## 不能破坏
- 学习算法和记录格式在 `src/study/`，构建时生成 `miniprogram/lib/core.js`，不要手改生成的文件。
- 小程序里没有 AI，也不录音。
- 主包构建上限 1,900,000 字节，见 `scripts/build-miniprogram.mjs`。
- 已发布版本还在用的录音不能覆盖，见 `scripts/retired-listen-audio.json`。

## 测试
`npm test`、`npm run test:miniprogram`、`npm run test:miniprogram:ui`（要用微信开发者工具，约 5 分钟）、`npm --prefix server test`。
发布和上传前先问项目所有者。
