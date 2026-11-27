# v0.7 每日路线与学习小游戏

用户授权设计并引入有趣的小游戏、用心理机制促进坚持，同时需要清楚的日常使用方式。继续现有免费PWA/静态托管，不增加付费API或新媒体服务。当前26单元/192词句/84视频均保留。

## 玩法与动机

采用独立短关卡与课程连接的方案：词句寻宝（4组英文/含义配对）、句子拼桥（3个打乱词块句子）、听音快递（3题听词句选择含义）。每关约2–3分钟，为建议而非计时考核。优先选择到期已学词句，再用当前单元补充；去除重复英文/含义，拼句限制3–14词且重复词块有独立ID。本关题组持久化冻结，重开才换组合，可续关、撤回、提示和重试。听音有重听/慢速/文字降级；用文字时明确标记，不把它记为纯听力表现。内容难度取所选单元，默认推荐当前主线单元。

短反馈、可见的节点/桥/投递成果、可选择的玩法与单元、不同题组和明确终点用于支持兴趣。错了不扣生命、不清成长、不做假对手或赌博抽奖。连击仅为本关视觉反馈，没有额外XP。主动回忆设计参考[Karpicke/Roediger2008](https://doi.org/10.1126/science.1152408)，自主选择与胜任感参考[Ryan/Deci2000](https://www.selfdeterminationtheory.org/SDT/documents/2000_RyanDeci_SDT.pdf)；这是设计依据，不保证个体学习结果。

完整通关每种玩法每日首次5XP，三种合计最多15，重玩仍可练但无额外游戏XP。只认引擎核验的全部题目结果；预览、提示、开局、点击结算不奖励。游戏正确不自动延长间隔复习或标记掌握。结算页可对已学且到期的词句逐个主动自评，才调用现有reviewWord（同卡同日继续去重）；未学词句需去对应课程理解。

## 每日3/10/15分钟

默认15分钟：一关复习游戏→主线课程/情景的一小步→换另一种游戏巩固→30–90秒自主表达。10分钟：一关→一小步→开口；3分钟：一关即可结束，开口可选。允许分多次完成，不强制每天整单元。建议时长不冒充实际计时，不要求凑满XP。当天路线固定所选单元与主线任务；正确确认一轮回应或向前读完一节讲解才记录学习小步。自主表达需用户点击“我已说过并自查”，明确自评，不上传或自动评分。任务全部完成有结束提示，可收工也可自由继续。

## 入口和交互

今日探索保留随心刷/剧情/轻课堂，新增第四个“小游戏”tab；现有主线条增加“今日路线”入口，手机四个tab同排，避免首屏字幕被挤出。DailyJourney为独立page，不额外挤入底部导航。ArcadeHub选择玩法/单元；GamePlayer复用App级Dialog，任何页面都能启动并返回。弹窗、隐藏、切档案/离页停止TTS；DailyJourney复用本机SpeakingRecorder，游戏/课程弹窗开启时停止录音。点按和键盘均可操作，减少动画偏好下关闭装饰运动。

## 存档与接口合同

Progress canonical升级v6，读取v6→v5→v4→v3→v2→默认v1；旧源字节、CAS、锁、未保存保护和档案隔离保留。新增games字段：

```ts
type GameMode = 'match' | 'build' | 'listen';
type DailyMinutes = 3 | 10 | 15;
interface GameResult { answer: string | null; mistakes: number; hinted: boolean; }
interface GameSession {
  unitId: string; seed: number; startedOn: string; wordIds: string[];
  results: Record<string, GameResult>;
}
interface DailyLearningTask { kind: 'course' | 'scenario'; id: string; }
interface DailyPlan {
  day: string; unitId: string; task: DailyLearningTask; learningDone: boolean;
}
interface GameState {
  sequence: number; minutes: DailyMinutes;
  sessions: Partial<Record<GameMode, GameSession>>;
  log: Record<string, GameMode[]>;
  spokenDays: string[]; dailyPlan: DailyPlan | null;
}
```

至多每玩法1关记录（共3关），完成关保留结算，开新关替换该玩法；seed为递增sequence派生，题目ID冻结。每次答题/提示带expectedSeed，拒绝旧窗口对新题组操作。校验模式、单元、词ID、独立英文/含义、题目数、正确答案、错误次数、提示、日期、序号与有界日志；只保存已确认的正确答案和错误次数，不存任意错答文本。

DailyStats不新增字段，games.log当日数量计入history.activities，XP恒等式增加5×游戏种类数；v1–v5空games迁移不改变旧XP/活动数。games.log出现的日期须有相应history；无游戏奖励的开口自评不伪造历史XP。

games模块提供 createInitialGames, getGameBoard(mode,session), getGameSummary(mode,session), startGame(progress,mode,{unitId?,restart?},date?), revealGameHint(progress,mode,seed,questionId), submitGameAnswer(progress,mode,seed,questionId,answer,date?)，以及独立parseGameState。反馈{progress,correct,complete,awardedXP,message}。GameBoard含mode/unitId/seed/questions/choices；question{id,english,meaning,sentence,translation,tokens:{id,text}[]}，choices{id,label}。match/listen答词ID，build答完整句子，规范化只匹配本关目标句，不断言其他表达错误。

daily-journey提供 ensureDailyPlan(progress,date?), setDailyMinutes, recordDailyLearning(progress,task,date?), confirmDailySpeaking(progress,date?), getRecommendedGameMode, getDailyJourney(progress,date?)。路线冻结推荐任务；若当天已有真实课程/情景完成可纳入，昨天完成不算今天。recordDailyLearning仅由App在正确回应或向前推进讲解后调用。getDailyJourney返回{plan,unit,minutes,tasks:[{id,title,description,estimate,done,action:'game'|'learn'|'speak',mode?}],completedTasks,totalTasks,complete,dueCount}；15分钟需两种game、10需一种、3仅一种，开口完成取spokenDays自行确认。

## 验证与发布

TDD覆盖三种互动、重复词块、冻结续关、提示/慢速降级、错误重试、旧seed拒绝、完整核验/每日XP去重、主动自评不自动掌握、每日路线当天/换日/分钟选择/真实进度。v5迁移、备份、旧窗口、保存失败和档案隔离；至少80%覆盖核心/UI。完整本地回归，公网游戏/每日/升级/离线重点验收；检查手机首屏、键盘与减少动画。v0.7原子发布保留v0.6，不清站点数据，不新增付费服务。
