# 原创短片与本地批量生成

当前视频库共 **84 条原创情景动画**：原有6条，加上26个学习单元各3条的78条配套短片。每条18秒，原始内容合计1512秒（25分12秒）。本轮为新增12个进阶单元制作36条短片；旧48条媒体保持原文件内容。这是有限、已制作的视频库，反复播放和复习轮不是新视频，也不是每次滑动时即时生成。

新增对白需先编写和审校，再运行批量制作与发布流程。当前没有每日自动更新任务；后续扩容可以复用下面的工具，不需要逐条手工剪片。

每条内容有独立英中对白、关联词句与理解检查，可继续去对应课程和情景练习。画面为程序绘制的原创几何插画，配音用本机macOS Samantha、Daniel语音合成；没有真人录像、第三方影视素材或付费生成API。复用插画模板不代表对话内容相同。

短片随三阶段课程递进：入门开口（第1–14单元）、句子进阶（第15–20单元）、连贯沟通（第21–26单元）。新增片段涵盖时态对比、数量、比较、请求建议、条件句、定语补充、转述与观点衔接；播放器通过关联课程提供阶段筛选。难度标签描述素材，不认证学习者水平。精读课文、语法对照和复述任务均为原创，不是《新概念英语》课文或官方配套录音。

## 新内容怎样变成视频

1. 在 `src/feed/expanded-clips.ts` 及 `src/feed/content/` 编写并校验生活对白、中文、关联词句和题目。
2. 导出脚本通过现有Vite的SSR加载实际TypeScript数据，生成78条单元配套媒体清单（含本轮新增36条）；逐单元检查3片齐全，不依赖固定总数或运行时网络生成服务。
3. macOS `say` 为每句合成声音，测量实际时长。超过单轮安全长度时适当加速；超过1.35倍仍无法容纳就报错，要求缩短脚本，不能悄悄截断单词。
4. Pillow绘制主题场景，加入粒子、轻微镜头运动和说话提示；FFmpeg合成MP4，并保存封面。
5. 完整解码、检查时长/视频音频格式和音量后，随静态PWA发布。

新增主题包括家居、办公室、书架课堂、商店、健康求助、日程、博物馆和路线图，也保留咖啡、出行、社交等原场景。静态插画先在两倍分辨率抗锯齿，再以输出分辨率进行逐帧动画，降低制作时间。

## 格式与字幕

- 540×960竖屏，24fps，18秒；H.264/yuv420p + AAC 44.1kHz单声道。
- 三轮字幕在0、6、12秒切换；每轮配音前留450ms，剩余时间可阅读、跟读。
- 字幕由播放器呈现，可切换双语/英文/关闭，不烧录进MP4。
- 84组MP4/JPEG共11,841,264字节（约11.8MB）；原始视频内容25分12秒，不包括重看与练习时间。

旧6条原稿在 `scripts/short-media-script.json`。78条单元配套片由 `scripts/export-short-media.mjs` 导出到 `scripts/expanded-short-media-script.json`，字幕、配音稿与前端数据同源，避免手工维护两套对白。新增条目追加在旧42条之后，保持旧调色与渲染输入；本轮已核对旧96个媒体文件SHA-256全部不变。

## 制作和检查

需要macOS、Pillow、numpy、FFmpeg。FFmpeg可显式传入，或使用只安装在临时目录的可选Python辅助包。它们只用于制作媒体，线上服务器不需要这些工具。

```sh
python3 -m pip install --target /private/tmp/lingoquest-media-deps imageio-ffmpeg
node scripts/export-short-media.mjs
PYTHONPATH=/private/tmp/lingoquest-media-deps python3 scripts/create-short-media.py \
  --manifest scripts/expanded-short-media-script.json --skip-existing --workers 3
```

也可以使用项目提供的批量入口。当前环境的FFmpeg只位于临时辅助包中，需保留 `PYTHONPATH`：

```sh
PYTHONPATH=/private/tmp/lingoquest-media-deps npm run media:generate
```

如果系统已安装FFmpeg并在PATH中，或已设置 `FFMPEG_BINARY`，可直接使用 `npm run media:generate`。媒体导出本身可直接运行 `npm run media:export`。

原6条默认入口仍保留。渲染单条新视频：

```sh
PYTHONPATH=/private/tmp/lingoquest-media-deps python3 scripts/create-short-media.py \
  --manifest scripts/expanded-short-media-script.json --only daily-study-1
```

`--skip-existing` 只有在MP4和JPEG都存在、输入清单及渲染脚本指纹匹配时跳过。指纹收据位于系统临时目录的 `lingoquest-media-cache/`，不会放入公开静态资源；临时目录清理后可重新渲染。`--workers` 限制在1–4个并行任务。清单拒绝重复ID、路径穿越、未知主题/配色、缺失对白或不符三轮结构的条目。

所有视频还可以再次完整解码检查：

```sh
node scripts/export-short-media.mjs --include-original --output /private/tmp/lingoquest-all-media.json
python3 scripts/audit-short-media.py --manifest /private/tmp/lingoquest-all-media.json \
  --ffmpeg /path/to/ffmpeg
python3 -m unittest discover -s scripts -p 'create_short_media_test.py'
node --test scripts/export-short-media.test.mjs
```

本轮84组素材均通过完整音视频解码、时长/分辨率/编码格式、封面格式与非静音检查；78条单元素材的渲染指纹与当前导出对白一致。导出器4项测试覆盖动态单元扩充、旧输入稳定、缺片拒绝和安全/长度校验；媒体生成器原3项测试继续通过。

## 手机播放与离线

MP4配音随视频缓存，可以离线播放；设备朗读和浏览器转写是另外的能力，可能依赖系统语音资源或联网。播放器有声偏好仍受手机浏览器自动播放策略限制，必要时须由用户点击一次启用声音；不能绕过浏览器限制承诺无交互有声播放。

静态缓存支持视频Range/206，满足离线播放和拖动。更新、缓存就绪及缓存恢复由应用安装页面检查。浏览器可能回收缓存，实际iOS/Android扬声器、后台行为和下载速度仍需真机验收。

完整媒体约11.8MB，首次离线下载受网络带宽影响，可能需要数分钟；可先在线学习，看到“离线学习已准备好”后再断网。缓存先下载应用基础资源，再以每批最多4个低优先级请求下载媒体，降低与当前视频的带宽争抢；资源失败不会标记全部就绪，缓存修复只补当前版本缺失或失败的资源。
