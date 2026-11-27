# 私人讲稿训练 · v0.15

用户已批准开发并上线。目标是把用户自己的英文稿子练到可以完整读下来；文字核对不代表发音评分、流利度或考试等级。沿用免费优先，不接付费服务。

## 用户流程

今天／我的 → 我的讲稿 → 粘贴并保存 → 全文听示范 → 逐句慢放和循环 → 录音回听或自愿启用浏览器转写 → 查看疑似漏词、替换词、多读词 → 重练重点句 → 整篇录音与自查。原稿不被自动改写。保留最近20次训练来源和完成自查。

登录用户的讲稿和训练记录通过独立账号API保存；游客讲稿按本机档案保存。录音仍留本机，可主动保存到现有录音库和下载。讲稿提供独立JSON导入／导出，旧学习存档格式保持不变。账号讲稿不进入游客档案目录。未保存的稿件保留本机恢复草稿，并明确显示待保存状态；版本冲突不自动覆盖云端。

用户提供的GMI自我介绍属于私人数据：不进入公共静态包或公开示例。上线后通过私有服务器工具仅导入指定所有者账号，重复执行不覆盖已有稿件。普通用户使用自己的稿件或不含个人信息的短示例。

## 共享契约

类型定义在 `src/scripts/types.ts`，校验和文本分句在 `src/scripts/model.ts`，文字对齐在 `src/scripts/compare.ts`。服务端打包复用校验，防止浏览器与API规则不一致。

- 每个用户／本机档案最多20篇；标题1–100字符；正文1–10000字符且最多1500英文词，最多200句。仅保存纯文本，不渲染HTML。
- `ScriptInput = { title: string, text: string, study: ScriptStudy }`
- `ScriptStudy = { sentenceChecks: number[], focusSentences: number[], attempts: ScriptAttempt[] }`
- `ScriptAttempt = { id: string, at: string, scope: 'sentence' | 'full', index: number | null, source: 'recognition' | 'edited' | 'typed' | 'self', expectedWords: number, matchedWords: number, missingWords: number, extraWords: number, changedWords: number, completed: boolean }`
- 句子索引从0开始，最近20次记录，数组去重和边界校验。`completed`是用户自查，不能从转写一致自动推断。文本改动后重置study。
- `ScriptDocument = ScriptInput & { id: string, revision: number, createdAt: string, updatedAt: string }`；ID为UUIDv4，revision为正整数。
- `emptyStudy(): ScriptStudy`，`normalizeScriptInput(value: unknown): ScriptInput`，`parseScriptDocument(value: unknown): ScriptDocument`，`splitScript(text: string): string[]`，`countWords(text: string): number`。
- `ScriptRepository`提供 `list(): Promise<ScriptDocument[]>`, `create(input: ScriptInput, requestId?: string): Promise<ScriptDocument>`, `update(id: string, expectedRevision: number, input: ScriptInput): Promise<ScriptDocument>`, `remove(id: string, expectedRevision: number): Promise<void>`。新建requestId随恢复草稿持久保存，恢复时沿用，明确另存时更新；服务端用初始请求指纹区分安全重试和改稿冲突。
- `createLocalScriptRepository(profileId)` 仅游客；`createCloudScriptRepository(api)` 仅已验证账号。局部写入使用浏览器锁和revision比较，多标签冲突可恢复。

## API与安全

- GET `/api/me/scripts` → `{ items: ScriptDocument[] }`
- POST `/api/me/scripts` body ScriptInput加requestId → ScriptDocument
- PUT `/api/me/scripts/:id` body `{ expectedRevision, ...ScriptInput }` → ScriptDocument
- DELETE `/api/me/scripts/:id` body `{ expectedRevision }` → `{ deleted: true }`
- 沿用真实会话、CSRF、Origin、X-Account-Id校验和限速。所有读写按session user_id限定；身份失效关闭账号界面。冲突409 SCRIPT_CONFLICT，找不到404 SCRIPT_NOT_FOUND；最多20篇，正文与历史限制在共享校验器执行。删除账号同时删除讲稿。API no-store，不缓存私人数据到Service Worker。
- 独立 personal_scripts 表，用户外键／删除清理；数据库备份涵盖新表；不调整角色、会员或收款配置。

## 音频

设备TTS按句播放，正常／慢速、单句循环、当前句高亮、停止；离页、切账号、隐藏、更新或启动麦克风立即停播，错误可重试。没有可用英语音色时明确提示。

浏览器识别必须主动同意并点击开始，可能联网处理。累计最终结果，正确处理重复result事件、超时、空录音、权限拒绝、浏览器不支持和旧回调。编辑过识别结果必须标为edited，手打为typed。对齐仅指出文字差异，姓名和缩写可能识别错误。

整篇录音最多10分钟、8MiB，尽可能指定64kbps以适配存储。保留旧训练时限，录音仅经主动操作保存／下载。录音成功本身不记为读对；整篇自查必须主动确认。系统音色、识别和真机麦克风兼容性不冒充已验证。

## 验收与发布

先测试后实现。单元／集成覆盖>=80%；真实API账号隔离、越权、CSRF、冲突、删除清理；浏览器桌面／手机稿件CRUD、刷新恢复、逐句音频、转写差异、录音回听、导出、账号切换；已有账号和学习流程回归。独立安全／正确性审查。备份生产库，安装独立API发布目录并切换，前端哈希包原子切换，可信TLS与公网流程验证，保留回滚目录。
