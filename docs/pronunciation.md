# 跟读校验

## 使用方法

v0.16 的跟读校验使用本站服务器上的开源模型，不需要用户注册 Azure、购买语音服务或填写密钥。上线记录见 [部署说明](deployment.md)。

登录后，在“我的讲稿”选择单词或逐句练习，打开“跟读校验”；词句收藏、复习卡也有相同入口：

1. 先听示范，不熟悉时听慢速。
2. 勾选同意本次录音上传本站，再点“开始跟读”。
3. 读完点“结束校验”，等待本次分析。单次最多30秒，录制在29秒停止，为编码留出余量。
4. 查看识别文字、逐词读音对照及需要重练的词。点“听这个词”再“重练这个词”，之后回到原句。
5. 整篇介绍先逐句练，再用“录音回听”的全文录音练连贯表达。

结果区分读音匹配、疑似差异和暂无法判断。它比较录音中识别出的音素与目标读音；不是百分制专业发音评分，也不预测四六级或雅思成绩。转写模型独立识别，不把目标答案当成提示。短单词、连读、口音、姓名、公司名和缩写可能无法可靠判断；不要仅凭一个提示改掉本来正确的读音。参考音素采用 eSpeak 标记，与常见词典音标有部分差异。

本轮结果只在当前练习显示，不自动改变词卡记忆评级或讲稿完成记录。录音静音、信息不足或服务失败时不生成通过或零分。

## 处理方式与隐私

麦克风须由用户主动授权。普通录音库和“录音回听”仍保留本机；只有选择跟读校验并同意后，该次录音和目标文字才通过本站认证接口上传。本地服务不把声音发送到 Azure 或其他第三方语音平台，也不在运行时下载模型。

音频、原文、转写及逐词结果不写入服务器数据库、日志或公开目录。只保存90天的用量与HMAC请求指纹，限制重复提交；月度站点总量保留400天。账号隔离、CSRF、WAV字节校验、请求大小限制和单次30秒限制在API与语音服务两侧执行。

隐藏页面、切换目标／账号、暂停和离开会取消待提交操作。已收到的计算可能继续到完成或45秒硬截止，期间语音服务继续持有忙碌锁，避免取消后并发挤占服务器。不会自动重试或把取消结果写入学习历史。

## 资源与费用

复用现有腾讯云CPU，不新增付费语音API或云订阅；现有服务器和网络费用仍按原服务计算。当前每人每天60次、全站每月14,400秒、全站同时1次校验；日期使用UTC。限额保护现有服务器与其他服务，不代表外部厂商的免费额度。失败或取消的已提交请求仍计入预留用量，静音在API校验阶段被拒绝时不计量。

服务器繁忙或额度已用完会明确提示，仍可听示范和普通录音回听。跟读校验需要联网；安装PWA不会把这些模型装到手机上。

## 部署配置

API 私有环境文件新增：

```dotenv
LINGOQUEST_PRONUNCIATION_ENABLED=true
LINGOQUEST_PRONUNCIATION_PROVIDER=local
LINGOQUEST_PRONUNCIATION_MONTHLY_SECONDS=14400
LINGOQUEST_PRONUNCIATION_USER_DAILY_REQUESTS=60
```

默认关闭；本地模式无需 Speech 密钥。API固定调用 `http://127.0.0.1:8790/assess`，不接受外部端点配置或重定向。独立 `lingoquest-speech.service` 仅监听本机，动态非特权用户、只读文件系统、限制CPU和内存。健康检查只返回就绪状态，音频只在内存处理。

- 程序：`/opt/lingoquest/speech-current` 指向带摘要的发布目录。
- Python：`/opt/lingoquest/speech-runtime` 和 `speech-venv`，不依赖 `/root` 权限。
- 固定模型：`/opt/lingoquest/speech-models/asr`、`phoneme`。
- 强制模型文件摘要、禁止运行时网络下载，1次计算，45秒硬超时后进程退出由systemd恢复；API等待上限55秒。
- 关闭：把 `LINGOQUEST_PRONUNCIATION_ENABLED` 改为 `false` 并重启API。旧录音、朗读、账号和学习内容不依赖该服务。回滚保留兼容密码管理员的API版本，不恢复旧数据库覆盖用户新数据。

Azure适配器作为未启用的可选实现保留，只有显式选择 `provider=azure`、核实F0资源并配置服务端凭据才会调用。上线配置为local，不会因为本地识别失败自动转到收费服务。

## 模型来源与验证边界

- [Systran faster-whisper-base.en](https://huggingface.co/Systran/faster-whisper-base.en/tree/3d3d5dee26484f91867d81cb899cfcf72b96be6c)，MIT，CPU INT8独立词语转写。原模型的[已知限制](https://github.com/openai/whisper/blob/main/model-card.md)包括幻觉和口音差异，因此转写相同不是发音正确证据。
- [Meta Wav2Vec2-LV60 eSpeak](https://huggingface.co/facebook/wav2vec2-lv-60-espeak-cv-ft/tree/ae45363bf3413b374fecd9dc8bc1df0e24c3b7f4)，Apache-2.0；[Sonari INT8 ONNX转换](https://huggingface.co/duyentq/sonari-wav2vec2-phoneme-int8)，固定权重版本 `f0652c415244e59f472e23fe3c629cea1e694a11`。权重SHA256 `cd51f95340d31f72ffefc1b734bb6fae91f2f8b0964eb450a838ef7344a72876`；官方词表SHA256 `d732ab2456c0c017930001dc9af0b41b3b93d25b2eb9740bf9d925508d7d87d0`。使用自由CTC解码后对照参考，不用强制目标对齐来伪造识别成功。
- [eSpeak NG](https://github.com/espeak-ng/espeak-ng)，服务器发行版软件包，生成英语参考读音；保留软件包自带许可证。

实际声音测试与发布结果记录在部署说明和验证产物。合成音可检验线路与明显正误样本，少量公开真人片段可检验模型基本行为，但都不能证明对所有中国学习者、所有口音的准确率。页面提示保留不确定性，不输出未经校准的数字成绩。浏览器手机尺寸测试不等于真实iOS／Android麦克风验收。
