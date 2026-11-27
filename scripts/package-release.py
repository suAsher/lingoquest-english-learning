"""Package an already-built LingoQuest PWA for root-path HTTPS deployment."""

from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import json

root = Path(__file__).resolve().parent.parent
build = root / "dist"
version = json.loads((root / "package.json").read_text())["version"]
required = ["index.html", "sw.js", "manifest.webmanifest", "icon-192.png", "icon-512.png"]
if not all((build / name).is_file() for name in required):
    raise SystemExit("Run npm run build before creating a release.")

destination = root / "release"
destination.mkdir(exist_ok=True)
archive = destination / f"LingoQuest-PWA-{version}.zip"
with ZipFile(archive, "w", compression=ZIP_DEFLATED) as package:
    for file in sorted(build.rglob("*")):
        if file.is_file():
            package.write(file, file.relative_to(build))
    package.writestr("DEPLOYMENT.txt", f"LingoQuest · 英语漫游 v{version}\n\n"
                     "这是 PWA 部署包，不是 APK/EXE/DMG 或 App Store 原生安装包。\n"
                     "请把本压缩包内容部署在 HTTPS 静态站点根目录，再通过浏览器安装。\n"
                     "本ZIP只包含前端。账号、云同步、私人讲稿、会员和管理后台需要独立API与数据库，并将/api反向代理到127.0.0.1:8787；详见源码docs/accounts.md、docs/personal-scripts.md与docs/deployment.md。不能仅上传ZIP就宣称账号服务已开通。\n"
                     "v0.15新增我的讲稿：粘贴原稿、逐句或全文示范、慢速循环、文字差异核对及最长10分钟本机录音。登录账号讲稿可跨设备读取，游客讲稿只在本机。讲稿单独导出JSON，普通学习备份不包含讲稿。v0.16增加本站模型跟读校验，提供逐词音素对照与重练，不生成专业百分制分数；静态包须配套账号API和本地语音服务，不能仅靠静态离线包完成跟读校验。\n"
                     "iOS：Safari 分享 → 添加到主屏幕。\n"
                     "安卓：Chrome 菜单 → 安装应用。\n"
                     "Windows/Mac：Chrome/Edge 地址栏安装按钮。\n"
                     "本版提供个人日课、12种沟通表达用途、24个跨场景复习情境和12个连续生活场景；对话每段3–5轮，承接此前选择。\n"
                     "底部入口为今天/发现/复习/我的：今天优先续练，按近期证据安排表达与对话；原12单元、84轮基础练习和旧课程保留在可展开入口。\n"
                     "2分钟安排1个表达；10分钟安排1个表达+1段对话；20分钟安排2个表达+2段对话。分钟是份量参考，达到当天目标后不无限补任务。\n"
                     "表达库保留最近720条回应证据和最多60次表达复习历史；用途和回应次数不等于词汇量、永久掌握或口语等级。\n"
                     "对话与表达复习附1206条本地合成配音（约43.94MB，非真人），原266条基础配音及84段短片继续保留。\n"
                     "我的→一周对照计划：先选一个场景留下第一次尝试，完成后的第7天起用新条件回访；当前每档一组固定对照，不是每周自动生成。\n"
                     "提示、回应方式、重试与核对来源分别保留。文字和已确认转写仅核对本题范例，口述为用户自查，不提供自动发音或流利度评分。\n"
                     "我的保留原26单元、84段配音短片、29个情景、33项课程及海港、守城、轻量游戏和旧存档。\n"
                     "首批12单元不是完整流利沟通或考试课程，没有四六级/雅思题库、完整模考或分数预测。\n"
                     "新版就绪后可明确保存更新当前窗口；异常恢复保留数据，原始恢复包不直接用于普通导入。\n"
                     "Progress12使用独立v12存档键，优先迁移v11并保留旧值；只继承仍保留的真实回应，不补造历史。新练习保存成功才推进；普通保存和学习备份上限8,000,000 UTF-8字节。\n"
                     "游客进度继续按本机档案保存；登录账号后，已同步的学习进度可跨设备读取。旧本机档案需明确预览导入，不会自动归属某账号；旧窗口的新写入不自动合并到新版。\n"
                     "提供邮箱密码账号、独立全局管理后台、免费/Plus/Pro云备份权益；人工核款仅由管理员确认实际到账后开通。邮件与短信验证码、自动支付未配置时明确不可用，不存在默认万能验证码或公开管理员密码。\n"
                     "个人表达任务的录音仅供当前回听和下载，离开前请主动下载；连续对话及原基础训练仍可明确保存录音到本机录音库，按档案隔离，全浏览器共用25MiB预算（单条8MiB），支持回听、下载、删除，应用不上传录音库音频、不自动淘汰。\n"
                     "学习JSON不含音频，重要录音须另外下载；导入学习备份不会删除录音。清除站点数据会丢失本机记录与录音。\n"
                     "安装弹窗可检查离线就绪并重新下载缺失内容；首次完整下载可能需要数分钟。\n"
                     "浏览器语音转写须明确同意并主动启动，可能将声音发送到在线识别服务；可编辑确认后再提交，不评价发音。依赖浏览器、设备与网络。\n")
with ZipFile(archive) as package:
    if package.testzip() is not None:
        raise SystemExit("Release archive validation failed.")
print(f"Created {archive} ({archive.stat().st_size:,} bytes)")
