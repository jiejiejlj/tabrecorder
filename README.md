# TabRecorder · 页录

**Pick a tab. We'll record it.**

TabRecorder 可以录制你指定的 Chrome 标签页，将有声视频、独立 WAV 或两者保存到本机。适合留存已获许可的课程、产品演示和会议回放。导出的 WAV 可直接交给语音转写工具。

**桌面版 Chrome** · **本机处理** · **无需服务器** · **[MIT](LICENSE)**

## 选择使用方式

| 使用场景 | 操作 |
| --- | --- |
| 临时录一次 | [下载单文件版](https://github.com/jiejiejlj/tabrecorder/releases/latest/download/tabrecorder.html)，用桌面版 Chrome 打开。 |
| 经常录制 | [下载扩展 ZIP](https://github.com/jiejiejlj/tabrecorder/releases/latest/download/tabrecorder-extension.zip)，解压到固定位置，再按下方步骤安装。 |

![TabRecorder 录制本地演示课件及实时声音](assets/recording.png)

## 安装 Chrome 扩展

1. 使用桌面版 Chrome 116 或更新版本，建议选择较新的稳定版。把扩展 ZIP 解压到一个固定的文件夹。
2. 打开 `chrome://extensions/`，开启「开发者模式」，点击「加载已解压的扩展程序」。
3. 选择解压后直接包含 `manifest.json` 的文件夹。如果下载的是完整源码，选择其中的 **extension** 文件夹。
4. 打开浏览器工具栏的扩展菜单，将「TabRecorder · 页录」固定到工具栏。加载后保留这个目录。更新本地文件后，到扩展管理页点「重新加载」。

## 第一次录制

不确定参数怎么选时，把鼠标移到旁边的问号上查看说明。点击问号可固定说明，按 Esc 或点击空白处收起。

1. 在同一 Chrome 个人资料中打开来源标签页，将播放器暂停在起点，保持播放器自身有声。
2. 点击工具栏图标打开录制台，已打开时会切回原来的录制台。使用单文件版时，在同一个浏览器里打开下载的 HTML 即可。
3. 在左侧选「视频 + WAV」「有声视频」或「仅 WAV」，查看预计输出的文件和大小。音频转写建议先用 16 kHz、16 位、单声道。WAV 参数只影响独立音频文件。
4. 建议先选「试录 30 秒」。默认在停止后手动下载。长录制请先在底栏点「选择文件夹」，给浏览器授权写入专用文件夹。
5. 点击底栏的「选择标签页并录制」，在 Chrome 共享框选择来源标签页并勾选共享标签页音频。不要选窗口或屏幕。看到右侧计时开始后播放内容，确认音量条有变化。
6. 可以切换去其他程序工作。保留录制台与来源标签页，避免刷新、关闭或电脑休眠。来源网页在后台自行暂停或降帧时，录制也会受影响。
7. 录制时可在底栏延长 10 分钟或取消定时。结束时先暂停播放器，再点「停止录制」。选择过文件夹时，等显示「已保存」。手动下载模式请在「录制结果」中逐个下载文件，在关闭页面前确认下载完成。

## 功能与限制

- 视频支持三种分辨率和帧率上限，优先尝试 MP4，也可选 WebM。实际编码能力由浏览器和设备决定。
- WAV 支持 8 至 48 kHz 的七档采样率、单声道或双声道、16／24／32 位整数 PCM。单份接近 2 GB 会自动分卷。
- 定时包括中途暂停与等待，默认 1 小时，可手动停止、延长或取消定时。来源网页播放结束时请检查是否已停止。
- 默认尝试关闭所选标签页的本机回放声音。若浏览器不能确认该设置，录制台会停止本次尝试，避免意外外放。
- 录制按播放时间进行。扩展不提供受限内容解锁、后台下载或语音识别。请遵守适用的录制许可与平台规则。

## 开发与反馈

扩展由原生 JavaScript、HTML 和 CSS 组成，可以直接加载 `extension/` 开发。修改后，在扩展管理页点击「重新加载」，再打开录制台。用 Python 3.10 或更新版本运行 `python tools/build.py`，即可同步单文件版并在 `dist/` 生成发布文件。录制时不需要 Python。

欢迎提交改进。请从 `main` 创建短期分支，按[贡献指南](CONTRIBUTING.md)检查后发起 Pull Request。合并到 `main` 不会更新下载文件，正式版本通过 [GitHub Releases](https://github.com/jiejiejlj/tabrecorder/releases) 发布。

| 路径 | 内容 |
| --- | --- |
| [extension/](extension) | Manifest V3 扩展，包括工具栏入口、录制台和 PCM 音频处理模块 |
| [standalone/](standalone) | 可独立打开的 HTML 文件 |
| [tools/build.py](tools/build.py) | 从扩展源码生成单文件 HTML 和扩展 ZIP |
| [tools/check.py](tools/check.py) | 检查 JavaScript 语法、构建产物、版本号和更新记录 |
| [assets/](assets) | 用本地演示素材录制的界面截图 |

提交 [Issue](https://github.com/jiejiejlj/tabrecorder/issues) 时请说明 Chrome 版本、系统、录制模式和复现步骤。请勿上传涉及他人隐私的录音、视频或截图。

[隐私说明](PRIVACY.md) · [更新记录](CHANGELOG.md) · [测试范围](TESTING.md) · [MIT 许可证](LICENSE)
