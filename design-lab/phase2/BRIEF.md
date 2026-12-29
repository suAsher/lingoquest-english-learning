# 第二阶段：把方案 C（浅色）做进正式小程序

先完整读 `DESIGN.md`，再看 `miniprogram/app.wxss`、样板页 `miniprogram/pages/today/`（wxml、wxss、js），以及原型 `design-lab/variant-c/`（`app.js` 里各页的渲染、`style.css`、`design-lab/screenshots/variant-c/*-375x812.png`）。原型是样子和说法的参考，不是代码来源。

**2026-12-29 更新：用户要求样式和动态全部对齐最新 iOS（27）。`DESIGN.md` 和 `app.wxss` 已重写，以它们为准。原型只参考信息、说法、票和记号的想法，不再参考它的直角、粗线、方块按钮和字体。** 样板页「今天」已按新规范完成。

## 规则
- **只改分给你的页面文件**。不改 `app.wxss`、`app.json`、`app.js`、`lib/`（除非写明可以）、`src/`、`server/`、`package.json`、`DESIGN.md` 和测试。需要公共改动就写进你的交接文件。
- 不提交、不推送、不部署、不安装。不删除功能，不改学习算法、存档格式和接口；每个现有入口都还能到达，可以降级或收起。
- JS 只为新界面补展示用的数据和小交互。现有的 `data-*`、`bindtap` 名字、字段名保留，单元测试依赖它们。
- 页面样式删掉旧的 `rpx`、写死的颜色、大圆角和已经进了 `app.wxss` 的重复规则（`.line .info .name .go .range .chip .kind .sheet .shade .track .link .option .mark .report` 等）。页面 wxss 应该明显变短。
- 每屏最多一个橙色主按钮：同屏出现多个 `.btn` 时，只留最该做的一个，其余用 `secondary`、`ghost` 或 `.link`。
- 原有按钮文字尽量不改。真要改（更清楚、更诚实），逐条写进交接文件「旧 → 新」。绑定测试的类名（见 `design-lab/brief/03-system-audit.md` 第 6 节）保留。
- `<image>` 必须写尺寸。能点的 view 加 `hover-class="down"` 和 `aria-role="button"`。
- 主包很紧：你负责的 wxml+wxss+js 合计净增不超过 5 KB，最好是减少。

## 看真实效果
在仓库根目录：`node design-lab/shared/mp.mjs <你的场景.mjs> <截图目录>`（用法见文件开头），它在微信开发者工具里打开临时副本，自动排队。场景文件和截图放 `/private/tmp/claude-501/s/129462846789/scratchpad/<你的组名>/`。`store("rich")` 是有记录的人，`store("new")` 是新用户，`login()` 注册一个临时账号。截图用 Read 看。别的组也在改文件，如果报错指向不是你的文件，等一分钟再试。一次场景多截几张，不要一张一张跑。
单元测试：`npm run -s test:miniprogram`。

## 要做到
至少三轮“看真实截图→修改”，覆盖你的页面的主要状态：默认、作答中、答对、答错、完成、空、出错、长文字。用艺术指导的眼光看：主次、节奏、对齐、是否每页一个样、有没有多余的框和线。

## 交接文件 `design-lab/phase2/<组名>.md`（80 行内）
改了什么；文字「旧 → 新」；需要公共改动的建议；因有意改动而失败的测试；没做到的。
