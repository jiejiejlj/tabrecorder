# 录制台模块

[文档导航](README.md) · [构建与调试](build.md) · [录制工作台验收](../TESTING.md#录制工作台验收)

点击工具栏图标时，[launch.js](../src/launch.js) 打开录制台，或切回已有的录制台。页面骨架在 [src/recorder.html](../src/recorder.html)，唯一的页面脚本入口是 [src/recorder.js](../src/recorder.js)。页面在构建时组装，排查界面问题时可从 Chrome 开发者工具复制元素 ID，回到 `src/` 查找对应片段。

## 定位页面元素

下表中的文件路径均相对 [src/](../src/)。HTML 决定元素位置，CSS 控制外观，JavaScript 负责行为和动态状态。

| 界面区域与示例 ID | HTML | CSS | 交互与状态 |
| --- | --- | --- | --- |
| 页面布局、使用说明、页脚 | [recorder.html](../src/recorder.html) | [studio.css](../src/studio.css) | [recorder.js](../src/recorder.js) |
| 页眉、版本和语言菜单 `#language` | [ui/header.html](../src/ui/header.html) | [ui/studio.css](../src/ui/studio.css) | [i18n/index.js](../src/i18n/index.js) |
| 模式、麦克风、输出估算、音视频参数和时长 `#setup` | [settings/settings.html](../src/settings/settings.html) | [settings/settings.css](../src/settings/settings.css) | [settings/index.js](../src/settings/index.js) |
| 模型导入 `#modelOptions` | [asr/settings.html](../src/asr/settings.html) | [asr/asr.css](../src/asr/asr.css) | [asr/index.js](../src/asr/index.js) |
| 监视区、音量、剩余时间 `#remaining` | [ui/monitor.html](../src/ui/monitor.html) | [ui/studio.css](../src/ui/studio.css) | [ui/studio.js](../src/ui/studio.js)、[ui/format.js](../src/ui/format.js) |
| 实时文字与复制 `#live` | [asr/live.html](../src/asr/live.html) | [asr/asr.css](../src/asr/asr.css) | [asr/index.js](../src/asr/index.js) |
| 底栏、文件夹、开始与停止 `#start` | [ui/controls.html](../src/ui/controls.html) | [ui/studio.css](../src/ui/studio.css) | [recorder.js](../src/recorder.js) 绑定操作，[ui/studio.js](../src/ui/studio.js) 控制按钮状态 |
| 历史列表、记录和文件模板 `#recordings` | [results/results.html](../src/results/results.html) | [results/results.css](../src/results/results.css) | [results/index.js](../src/results/index.js) |
| 帮助弹框 `#asrHelp` 等 | [ui/help.html](../src/ui/help.html) | [ui/help.css](../src/ui/help.css) | [ui/help.js](../src/ui/help.js) |

例如，要修改「实时转写」旁的问号，按钮在 `asr/settings.html`，它的 `popovertarget="asrHelp"` 指向 `ui/help.html` 中的弹框。要改说明文字，沿 `data-i18n` 的键去[语言源文件](../src/i18n/locales/)修改。弹框的悬停、固定和定位由 `ui/help.js` 统一处理。

## 一场录制的边界

### 读取设置与授权

[settings/index.js](../src/settings/index.js) 的 `readSettings()` 读取模式、是否录入麦克风、输出格式和时长。`estimate()` 与实际分卷共用 [output/wav.js](../src/output/wav.js) 中的格式参数。只改了预估大小或分卷规则时，也要核对另一处的结果。

[recorder.js](../src/recorder.js) 的 `start()` 暂停旧记录的回放，用当时的界面语言生成文件名前缀。在启动点击的调用链中，[capture/index.js](../src/capture/index.js) 的 `prepare()` 请求共享并核对标签页与音轨。仅在会议模式且用户勾选麦克风时，才继续申请麦克风权限。

### 采集、计时与写入

采集模块选定实际视频格式后，[output/index.js](../src/output/index.js) 打开文件。采集模块在开始前再次检查轨道。若准备失败，先释放设备，再撤销已打开的写入。

| 数据 | 处理位置 | 交付方式 |
| --- | --- | --- |
| 标签页与会议麦克风 | [capture/audio.js](../src/capture/audio.js) | 混音送入视频编码和音频采样，会议麦克风可单独暂停或恢复。 |
| PCM 音频 | [capture/pcm-worklet.js](../src/capture/pcm-worklet.js)、[recorder.js](../src/recorder.js) 的 `update()` | 按有效帧数计时，截去定时终点之后的采样。WAV 使用有效数据，转写线程接收其副本。 |
| 视频 | [capture/video.js](../src/capture/video.js) | 按支持情况尝试编码器，每个视频块交给 `writeVideo()`。 |
| 转写与字幕 | [asr/index.js](../src/asr/index.js)、[asr/worker.js](../src/asr/worker.js) | 只保存视频时也可转写。识别中断时继续录制，保留已有定稿。详见[转写维护](asr.md)。 |

### 停止与历史记录

1. 手动停止、定时结束、共享中断和录制中写入失败都由 `end()` 协调。停止麦克风后，等待采集模块送完最后的视频块和 PCM。
2. `output.finish()` 接收转写结束的 Promise，并行完成媒体写入和末句识别。各文件分别报告结果。字幕写入目录失败时仍可手动下载。
3. [results/index.js](../src/results/index.js) 克隆 `#recording` 和 `#file` 模板。每场分别维护预览地址和待下载状态。移除时只释放该场播放器与地址，磁盘文件保留。

切换语言只刷新文字和无障碍标签。请保留当前录制、播放位置、文件名前缀和下载地址，具体写法见[国际化维护](i18n.md#增加或修改一条文案)。异步错误通过 [errors.js](../src/errors.js) 保留翻译键，显示时再按当前语言生成提示。

## 新增或移动脚本

页面模块、Worker 和 AudioWorklet 的打包方式不同。按[新增或移动文件](build.md#新增或移动文件)更新路径与资源清单，再根据[测试对照表](../TESTING.md)选择受影响的测试。
