# TabRecorder · 页录

**Pick a tab. We'll record it.**

TabRecorder 可以录制你指定的 Chrome 标签页，将有声视频、独立 WAV 或两者保存到本机。适合留存已获许可的课程、产品演示和会议回放。开发版还可以在本机实时转写中英文语音，导出 TXT 文本和 SRT 字幕。

**桌面版 Chrome** · **本机处理** · **无需服务器** · **[MIT](LICENSE)**

## 选择使用方式

| 使用场景 | 操作 |
| --- | --- |
| 临时录一次 | [下载单文件版](https://github.com/jiejiejlj/tabrecorder/releases/latest/download/tabrecorder.html)，用桌面版 Chrome 打开。 |
| 经常录制 | [下载扩展 ZIP](https://github.com/jiejiejlj/tabrecorder/releases/latest/download/tabrecorder-extension.zip)，解压到固定位置，再按下方步骤安装。 |

上方链接始终指向最新正式版，历史版本见 [GitHub Releases](https://github.com/jiejiejlj/tabrecorder/releases)。想试用新功能，可在 [dev 的 CI 记录](https://github.com/jiejiejlj/tabrecorder/actions/workflows/ci.yml?query=branch%3Adev+event%3Apush)中打开最近一次成功的开发版构建，登录 GitHub 后下载 Artifacts 中的 `tabrecorder-dev-…`。附件保留 14 天。解压后可直接打开 HTML，或继续解压其中的扩展 ZIP。

录制台顶部显示版本号。带 `-dev` 的是开发版，带 `-rc.1` 等后缀的是候选版。重要录制建议使用正式版。

![TabRecorder 录制本地演示课件及实时声音](assets/recording.png)

## 切换语言 / Language

在录制台右上角的语言菜单中选择「简体中文」或「English」。录制和回放都不会中断。首次打开时按浏览器偏好选择语言，未匹配时使用英文。扩展版和单文件版分别记住选择，移动本地文件或浏览器禁用存储后可能需要重选。

Use the language menu in the top right to switch between English and 简体中文, even while recording. Chrome controls the language of its own sharing and permission dialogs.

## 安装 Chrome 扩展

1. 使用桌面版 Chrome 116 或更新版本，建议选择较新的稳定版。把扩展 ZIP 解压到一个固定的文件夹。
2. 打开 `chrome://extensions/`，开启「开发者模式」，点击「加载已解压的扩展程序」。
3. 选择解压后直接包含 `manifest.json` 的文件夹。如果下载的是完整源码，选择其中的 **extension** 文件夹。
4. 打开浏览器工具栏的扩展菜单，将 TabRecorder 固定到工具栏。加载后保留这个目录。更新本地文件后，到扩展管理页点「重新加载」。

## 第一次录制

不确定参数怎么选时，把鼠标移到旁边的问号上查看说明。点击问号可固定说明，按 Esc 或点击空白处收起。

1. 在同一 Chrome 个人资料中打开来源标签页，将播放器暂停在起点，保持播放器自身有声。
2. 点击工具栏图标打开录制台，已打开时会切回原来的录制台。使用单文件版时，在同一个浏览器里打开下载的 HTML 即可。
3. 在左侧选「录屏」「录音」或「会议」，再查看保存内容和预计大小。录屏可另外保存 WAV，录音保存 WAV，会议可选择视频、WAV 或两者。语音建议先用 16 kHz、16 位、单声道。WAV 参数不改变视频音轨。
4. 建议先选「试录 30 秒」。默认在停止后手动下载。长录制请先在底栏点「选择文件夹」，给浏览器授权写入专用文件夹。
5. 点击底栏的「选择标签页并录制」，在 Chrome 共享框选择来源标签页并勾选共享标签页音频。不要选窗口或屏幕。看到右侧计时开始后播放内容，确认音量条有变化。
6. 可以切换去其他程序工作。保留录制台与来源标签页，避免刷新、关闭或电脑休眠。来源网页在后台自行暂停或降帧时，录制也会受影响。
7. 录制时可在底栏延长 10 分钟或取消定时。结束时先暂停播放器，再点「停止录制」。选择过文件夹时，等显示「已保存」。手动下载模式请在「录制结果」中逐个下载文件，在关闭页面前确认下载完成。

## 实时转写

首次打开时默认关闭。录屏、录音和会议都能转写，只保存视频也可以。中文和英文共用一个模型，切换界面语言不改变识别语言。

1. 开启「实时转写」，点「导入本地模型」。已有验证版的 `zh-en-small.bin` 可以直接选择。
2. 没有模型时，手动[下载官方中英双语小模型压缩包](https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-streaming-zipformer-small-bilingual-zh-en-2023-02-16.tar.bz2)（约 458 MB），解压到能看到 `tokens.txt` 的目录。打开「导入本地模型」，在该目录全选 ONNX 和 TXT 文件。使用顶层文件，跳过 `64` 和 `96` 子目录。程序从中选取下列文件并校验合并后的内容。

   - `encoder-epoch-99-avg-1.int8.onnx`
   - `decoder-epoch-99-avg-1.onnx`
   - `joiner-epoch-99-avg-1.int8.onnx`
   - `tokens.txt`

3. 希望下次直接使用时，在导入前勾选「在此浏览器中记住模型」。只缓存约 60 MB 的模型数据。看到「模型已就绪」后再开始录制。无需联网，运行时需要数百 MB 内存。关闭转写可卸载模型，「卸载并清除缓存」可删除本机缓存。
4. 录制时右侧会显示正在修订的文字和已确认的句子，可以复制全文。停止后在「录制结果」查看按时间排列的文本。识别到语音时会额外生成同名 TXT 和 SRT。默认逐个下载，已选文件夹时一并保存。SRT 可与视频一起放入支持外挂字幕的播放器。

会议中开启麦克风后，转写使用与录制相同的混音，不区分发言人。字幕时间依据录制的音频和模型时间戳估算，整场共用一条时间轴。噪声、口音、中英混说、数字和专有名词可能造成错漏，请对照原音确认。设备负载过高时会停止转写，继续录制，并保留已确认的句子。

## 录制在线会议

会议模式会保留本机播放。会议标签页通常只播放其他人的声音。需要录下自己的发言时，在共享前开启「同时录入我的麦克风」，并允许录制台使用麦克风。如果会议页已播放自己的声音，保持开关关闭即可。

开启后，视频和 WAV 都会包含混音。录制台会请求浏览器消除回声，仍建议佩戴耳机，避免外放的声音被重复录入。**在会议中静音不会暂停录制台的麦克风。** 可在底栏独立暂停或恢复录入。停止录制后开关复位。

## 管理录制结果

- 默认在「录制结果」逐个点击下载，使用 Chrome 的下载位置，通常是系统的 Downloads 文件夹。若浏览器设置了下载前询问，请按提示选择位置。
- 「已发起下载」只表示已向浏览器发出请求。请在 Chrome 中确认文件已保存。取消或失败后可选择「再次下载」，确认后重试。选过文件夹的录制会直接写入该目录，无需再次下载。
- 本页按录制时间保留多次结果，最新一条排在最前。展开记录可以回看、试听和下载。移除一条不会删除磁盘文件。刷新或关闭页面后列表会清空，未保存的录制无法恢复。
- 多次长录制会占用浏览器临时存储空间。建议先选专用文件夹，保存后及时移除不再需要的预览。

## 功能与限制

- 视频支持三种分辨率和帧率上限，优先尝试 MP4，也可选 WebM。实际编码能力由浏览器和设备决定。
- WAV 支持 8 至 48 kHz 的七档采样率、单声道或双声道、16／24／32 位整数 PCM。单份接近 2 GB 会自动分卷。
- 定时包括中途暂停与等待，默认 1 小时，可手动停止、延长或取消定时。来源网页播放结束时请检查是否已停止。
- 录屏和录音默认尝试关闭所选标签页的本机回放声音。若浏览器不能确认该设置，录制台会停止本次尝试，避免意外外放。
- 录制按播放时间进行。扩展不提供受限内容解锁或后台下载。请遵守适用的录制许可与平台规则。

## 开发与反馈

扩展由原生 JavaScript、HTML 和 CSS 组成，可以直接加载 `extension/` 开发。修改后，在扩展管理页点击「重新加载」，再打开录制台。用 Python 3.10 或更新版本运行 `python tools/build.py`，即可同步单文件版并在 `dist/` 生成发布文件。录制时不需要 Python。

推理使用随程序提供的 [sherpa-onnx WebAssembly](https://github.com/k2-fsa/sherpa-onnx/releases/tag/v1.12.20)，第三方声明见 [NOTICES.txt](extension/asr/vendor/NOTICES.txt)。模型权重由使用者单独导入。普通构建不下载依赖。

| 路径 | 内容 |
| --- | --- |
| [贡献指南](CONTRIBUTING.md) | 构建、验证和发布 |
| [Git 工作流](docs/git-workflow-template.md) | 分支、提交和合并 |
| [AGENTS.md](AGENTS.md) | Agent 开始任务前的检查项和项目约定 |
| [extension/](extension) | Manifest V3 扩展，包括工具栏入口、录制台和 PCM 音频处理模块 |
| [extension/i18n/](extension/i18n/) | 扩展版和单文件版共用的语言包、语言选择和文案更新逻辑 |
| [extension/asr/](extension/asr/) | 两个入口共用的本地模型加载、实时转写和字幕导出逻辑 |
| [standalone/](standalone) | 可独立打开的 HTML 文件 |
| [tools/build.py](tools/build.py) | 从扩展源码生成单文件 HTML 和扩展 ZIP |
| [tools/check.py](tools/check.py) | 检查 JavaScript 语法、构建产物、版本号和更新记录 |
| [docs/i18n.md](docs/i18n.md) | 维护翻译、新增语言和验证切换效果 |
| [docs/asr.md](docs/asr.md) | 维护转写会话、字幕时间轴和离线推理库 |
| [assets/](assets) | 用本地演示素材录制的界面截图 |

提交 [Issue](https://github.com/jiejiejlj/tabrecorder/issues) 时请说明 Chrome 版本、系统、录制模式和复现步骤。请勿上传涉及他人隐私的录音、视频或截图。

[隐私说明](PRIVACY.md) · [更新记录](CHANGELOG.md) · [测试范围](TESTING.md) · [MIT 许可证](LICENSE)
