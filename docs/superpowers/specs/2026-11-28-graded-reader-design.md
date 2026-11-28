# 分级朗读 · v0.18（设计稿，待批准）

目标：解决两个最直接的困难——**读不流畅**和**不知道自己读得对不对**。用户读一篇难度合适的原创短文：先借助意群断句、点词释义和示范音读懂，再整篇朗读，系统把可能读错、可能漏读的词**直接标在原文上**，点词即可听标准音并单独重练。

沿用本项目的诚实原则：不出分数、等级或流利度结论；"可能读错"是音素对比的提示，不是判决；阅读辅助（看中文、看断句）与独立完成分开记录。

不在本版范围：大模型、用户自己导入文章（已有"我的讲稿"）、口语台阶练习（下一份设计）、新增服务器接口、付费语音服务。

## 用户流程

今天／发现 → 分级朗读 → 选一篇（标题、阶段、词数、约几分钟）→ 五步，可随时跳步、中途离开会续上：

1. **预读**：3–6 个关键词／短语，中文释义 + 示范音。
2. **精读**：全文显示。
   - 开关：**意群断句**（默认开，在意群之间加竖线和间距）、**逐句中文**（默认关，点句末"译"单句展开）。
   - 点任意词：弹出释义卡（优先文章词表，否则"本文未收录释义"，仍可听读音）。词表里的词有淡色下划线。
   - 播放：逐句 / 全文连播 / 单句循环，正常或慢速（慢速 = 音频 0.8 倍速）。当前句高亮。
3. **理解**：2 道中文选择题，确认读懂大意。只记录"本题选对"，不换算成阅读水平。
4. **朗读校验**：全文按预先切好的 2–4 段依次朗读（每段 ≤ 60 词、约 25 秒内，适配现有单次 30 秒 / 60 词的限制）。
   - 每段读完提交到现有跟读校验接口，结果映射回原文：
     - 绿色下划线：读音匹配
     - 橙色波浪线 + "可能读错"：音素有差异
     - 灰色删除线 + "可能漏读"：没识别到
     - 无标记：暂无法判断（短词、连读等）
   - 点有标记的词：听这个词 → 重练这个词（复用现有单词重练流程）→ 回到原段。
   - 某段可重读，以最近一次为准；不要求全部变绿才能继续。
5. **小结**：本次标出的词列表、朗读用时、与这篇**第一次**朗读对比（可能漏读数、用时）。可勾选词加入现有复习卡。可标记"我自己觉得读顺了"——明确为自评。

### 未登录、未开通或额度用完

跟读校验需要登录且服务器开启。否则第 4 步退化为：

- **本机录音回听**：录整篇，自己对照原文听（复用现有录音，音频不上传）；
- 浏览器支持语音识别时，可选**识别文字对照**：用 `compareScript` 标出漏词／多词／不同词，页面写明"识别文字对照，不判断读音"。

两种退化结果分开记录来源，不显示绿色"读音匹配"。

## 内容：首批 12 篇原创短文

定义在 `src/reader/content/*.ts`，随包发布。按现有课程阶段分三档（描述的是材料，不是学习者等级）：

| 阶段 | 篇数 | 词数 | 句长 | 话题举例 |
| --- | --- | --- | --- | --- |
| `foundation` 入门开口 | 4 | 60–90 | ≤ 12 词 | 我的早晨、新同事、周末买菜、问路 |
| `sentences` 句子进阶 | 4 | 90–120 | ≤ 16 词 | 一次出差、换手机、和朋友约饭、改会议时间 |
| `connected` 连贯沟通 | 4 | 120–160 | ≤ 20 词 | 一次系统故障、给客户的项目更新、学英语这一年、选工作 |

每篇数据结构：

```ts
interface ReaderPassage {
  id: string;
  titleZh: string;
  titleEn: string;
  stage: CurriculumStageId;
  sentences: {
    en: string;
    zh: string;
    chunks: string[];      // 意群，拼接后必须等于 en
  }[];
  glossary: { term: string; zh: string; note?: string }[];  // 词或短语
  preview: string[];       // glossary 中的 3–6 个 term
  questions: { promptZh: string; options: string[]; answer: number; whyZh: string }[];
  checkSegments: number[][]; // 句子下标分组，每组 ≤ 60 词
}
```

内容测试强制：chunks 拼接等于原句；词表词条确实出现在正文；`checkSegments` 覆盖全部句子、不重叠、每段 ≤ 60 词且 ≤ 500 字符；句长和总词数符合档位；题目答案下标有效。

### 示范音

沿用 `scripts/create-practice-audio.py` 的流程（macOS 合成音、AAC），新增 `reader-audio-script.json` 和 `src/reader/audio-manifest.json`，每句一条，另外给词表词条各生成一条。估计约 200 句 + 约 70 词条，体积 4–6 MB。慢速用播放倍速，不另外生成。文件缺失时回退到设备朗读（与现有练习相同）。页面注明"合成配音，不是真人录音"。

## 技术设计

### 复用

| 需要 | 复用 |
| --- | --- |
| 录音、编码、提交、取消、额度提示 | `usePronunciationCapture` + `validResult` / `validCapabilities`，接口 `/api/me/pronunciation` 不变 |
| 单词重练 | `PronunciationPractice` 的单词模式 |
| 分词 | `scripts/words.ts` 的 `scriptWords` |
| 识别文字对照 | `compareScript` + `SpeechDraft` |
| 播放 | `practice/audio.ts` 的播放与停止逻辑（扩展为可加载阅读清单） |
| 本机录音 | `recordings/storage.ts` |

**服务器不改。** 跟读校验已经支持 sentence 类型，每段一次请求。

### 新增模块 `src/reader/`

- `types.ts`、`content/`、`content.ts`（索引与 `findPassage`）
- `align.ts`：`mapResultToPassage(segmentText, result)`。把接口返回的逐词结果对回本段原文的词位置：先去掉 Insertion，数量与原文分词一致时按顺序对应；不一致时用 `compareScript` 按词形对齐，对不上的词标"暂无法判断"。**绝不**把对不上的词标成读对。
- `state.ts`：`ReaderState` 解析与校验（同 coach/practice 的写法）。
- `ReaderHome.tsx`（列表）、`ReaderPassage.tsx`（五步容器）、`ReaderText.tsx`（正文渲染：断句、标记、点词）、`WordCard.tsx`、`ReaderCheck.tsx`（分段朗读）、`ReaderSummary.tsx`、`reader.css`。

### 进度存储

在 `Progress` 增加可选字段 `reader?: ReaderState`，随现有学习进度同步到云端（游客存本机）：

```ts
interface ReaderState {
  passages: Record<string, {
    openedAt: string;
    step: 1 | 2 | 3 | 4 | 5;          // 续读位置
    aids: { translationSentences: number; glossLookups: number };
    questions: { answered: number; correct: number } | null;
    checks: {                          // 最多保留 20 次
      at: string;
      source: "phoneme" | "transcript" | "self";
      segments: number;
      matched: number; review: number; omitted: number; uncertain: number;
      speechSeconds: number;
    }[];
    selfReadSmoothly: string | null;   // 自评日期
  }>;
}
```

- 只存计数，不存音频、转写或原始逐词结果（与现有跟读校验的隐私承诺一致）。
- 服务器的进度校验器由 `src/learning/validation.ts` 打包生成，需要重新运行 `build-account-runtime.mjs` 并部署 API。实现时确认 v12 是否接受新增可选字段；如果需要升到 v13，按现有迁移链补一步并加迁移测试。
- 加入复习卡的词沿用现有 `ReviewCard`，词条 ID 用 `reader:<passageId>:<term>`。

### 入口

- 新页面 `#/reader`，加入 `Page` 类型和面包屑"分级朗读"。
- "今天"页加入口卡：有读到一半的文章显示"继续读《…》"，否则推荐下一篇。本版**不**改动每日日课的自动编排。

### 额度

一篇文章约 2–4 次校验加若干单词重练，现有每人每天 60 次够读 5–8 篇。全站每月 14,400 秒，按每篇约 75 秒计约 190 篇；用户增多后需要再评估服务器容量，本版不改额度。

### 可访问性与手机

- 点词用一个事件委托处理，每个词不做成独立按钮；词表另有列表，键盘和读屏用户可以从列表查释义。
- 标记同时用颜色和线型 + 文字说明，不只靠颜色。
- 正文字号默认 19px，可调大；手机上意群竖线不换行到行首。

## 测试

- 内容校验测试（上面列的约束），覆盖全部 12 篇。
- `align.ts` 单元测试：数量一致、插入词、数量不一致回退、全部不确定、空结果。
- `state.ts`：合法 / 非法存档、超过 20 次截断。
- 组件测试（假接口）：断句开关、点词释义、逐句中文、分段提交与原文标记、单词重练回到原段、未开通时的退化路径、续读位置。
- Playwright：游客从列表读到小结的完整路径；登录用户用模拟的跟读校验接口走一遍分段校验。
- 服务器测试保持全部通过（只因打包的进度校验器变化）。

## 发布

版本 0.18.0。部署流程同 0.17.0：先备份数据库，新 API 包在服务器上跑测试，再切换符号链接；新音频走现有 `/media` 路径并通过 `check-media`。

## 待决定

1. 首批 12 篇的话题是否要偏向你的工作场景（技术客户沟通），还是先以生活场景为主？本稿是 8 篇生活 + 4 篇职场。
2. "今天"页是否在本版就把阅读排进日课？本稿只加入口卡，不改编排。
