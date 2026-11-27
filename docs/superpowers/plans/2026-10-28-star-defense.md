# 星语守城实现计划

**Goal:** Deliver a real, original hero-merge tower-defense game with useful English commands, lasting growth and safe offline continuation.

**Architecture:** Deterministic500ms domain snapshots; Progress7 transactional persistence; fullscreen React/SVG presentation; existing learning activities retained.

无Git仓库，跳过commit/worktree；用户已授权自主决策和部署。各worker独占责任文件，不覆盖其他编辑。

- [x] 领域：`src/defense/{types,catalog,defaults,engine,state}.ts`及其测试。先写经济/合成/实际技能/胜败/严格解析RED测试，再实现8关5波、3英雄、12遗物、4指令、3种永久升级。`reduceDefense(state,{type:'summon',runId,slot})`应扣60金币并填空格；`tick`最多4步，旧runId无效。运行`npm test -- src/defense`。
- [x] 兼容：`src/learning/{types,engine,validation,storage,profiles}.ts`及测试，`useLearningProgress`测试。先验证6→7迁移保留旧字节，再加defense字段及key7，导出导入往返；坏新版不能静默回退。运行全部learning/hook测试。
- [x] 美术：`src/defense/DefenseArt.tsx`，原创游侠/法师/冰灵、4敌人、小星球SVG，避免重复defs ID，角色升级可辨。
- [x] 展现：`src/components/Defense{Game,Lobby,Battle,Results}.tsx`和`src/styles/defense*.css`。先写真实操作/保存失败/暂停组件测试，再完成大厅、局内战场、道具三选一、英文技能与复盘，390px可用。
- [x] 接线：`src/hooks/useDefenseActions.ts`及测试，以最新Progress更新领域状态，500ms tick不积压、隐藏/关闭/保存失败暂停。App挂载全屏游戏；ArcadeHub突出星语守城，旧三游戏保留；每日路线增加可选游戏入口。版本0.8，覆盖率纳入新增模块。
- [x] 验收：新增`tests/e2e/defense.spec.ts`，真实召唤→合成→开波→技能→道具→Boss→下一关/永久升级；刷新相同run/隐藏不偷跑、v6迁移/备份/档案隔离、手机布局与离线。独立代码审查并修复；全unit/coverage/PWA/media/build及完整本地E2E。
- [x] 发布：更新README/实际部署说明/部署包内容，生成0.8包与归档SHA，核对服务器旧current后原子换链、共享旧hash资源；可信HTTPS、范围请求、公网重点E2E。保留0.7和全部学习媒体，无新付费依赖。

Completed 2026-10-28:491 unit/integration tests; coverage96.33% statements/91.93% branches.24 PWA/8 media checks and build passed. Full local browser77 passed/3 desktop skips; public defense5 passed/1 desktop skip (1.1min), including actual5-wave victory, permanent growth, migration and offline. Release310bd82788d5e309, archiveSHA256bd66844fa0df8786153311760928cca886c345a98089e270a38155001746748b, prior6b396af59c415abf retained. Same pure-IP/query HTML and trusted HTTPS/health/mediaRange verified. Independent review found no remainingP1/P2 after foreground clock fix; skill wording matches slowing behavior.
