# 录制台模块

[工具栏入口](../src/launch.js)负责打开或复用录制台。[recorder.html](../src/recorder.html) 只加载一个原生 ES 模块 [recorder.js](../src/recorder.js)，由它协调一场录制的开始、计时和结束。

| 要修改的行为 | 源码位置 |
| --- | --- |
| 录制模式、音频预设、时长校验、文件数量和容量估算 | [settings/](../src/settings/) |
| 共享范围、麦克风授权、混音、PCM 采样、视频编码和设备释放 | [capture/](../src/capture/) |
| 分块写入、WAV 文件头和分卷、文件夹保存与失败处理 | [output/](../src/output/) |
| 历史记录、播放器、待下载计数、下载确认和预览地址释放 | [results/](../src/results/) |
| 录制状态、预览、音量、帮助弹框与显示格式 | [ui/](../src/ui/) |
| 界面文案、语言选择、数字和日期格式 | [国际化维护指南](i18n.md) |
| 模型、实时转写、字幕生成和历史文字 | [转写维护指南](asr.md) |

## 定位页面元素

| 界面区域 | HTML 片段 | 样式 |
| --- | --- | --- |
| 页面骨架、首次使用说明与页脚 | [recorder.html](../src/recorder.html) | [studio.css](../src/studio.css) |
| 页眉、监视区、底栏 | [header.html](../src/ui/header.html)、[monitor.html](../src/ui/monitor.html)、[controls.html](../src/ui/controls.html) | [ui/studio.css](../src/ui/studio.css) |
| 录制模式、预计输出、音视频参数与时长 | [settings/settings.html](../src/settings/settings.html) | [settings.css](../src/settings/settings.css) |
| 模型导入与实时转写 | [asr/settings.html](../src/asr/settings.html)、[asr/live.html](../src/asr/live.html) | [asr.css](../src/asr/asr.css) |
| 结果列表、单场记录与文件模板 | [results.html](../src/results/results.html) | [results.css](../src/results/results.css) |
| 帮助弹框 | [help.html](../src/ui/help.html) | [help.css](../src/ui/help.css) |

在页面中单独一行写入 `<!-- include: ui/header.html -->` 即可插入片段。路径始终相对 `src/`，片段可以嵌套。例如，转写设置由录制设置引入，实时文字由监视区引入。保持整页元素 ID 唯一。页眉中的 `{{version}}` 由清单提供，修改版本时只需编辑 [manifest.json](../src/manifest.json)。

新增样式表时按层叠顺序加入 [tools/build.py](../tools/build.py) 的 `CSS_FILES`。构建会把完整页面和合并后的样式写入 `dist/extension/recorder.html` 与 `dist/extension/studio.css`。开发时运行 `python tools/build.py --watch`，每次重建后在 Chrome 重新加载 `dist/extension/`。

## 一场录制的边界

1. 点击开始时读取设置，按当时的界面语言确定文件名前缀。在这次点击触发的调用中请求标签页共享。仅在会议模式勾选麦克风、且已确认共享范围和音轨后请求麦克风。
2. 采集模块选定实际支持的视频格式后，输出模块打开文件。文件就绪后再次检查轨道，再连接采样节点并启动编码器。准备失败时先释放设备，再撤销写入。
3. 录制台按有效 PCM 帧数计时，超过定时终点的采样会被截掉。WAV 和转写收到的采样范围一致，识别线程只取得副本。设置估算与实际分卷都使用 [wav.js](../src/output/wav.js) 中的格式参数。
4. 手动停止、定时结束、共享中断或写入失败都进入同一结束流程。先停麦，等待最后的采样和视频块，再并行完成媒体写入和末句识别。字幕写入失败时保留手动下载入口。
5. 每条历史记录独立管理文件和预览地址。移除记录会释放该条记录的播放器和地址，已保存的文件保持原样。切换语言仅刷新文字。

## 新增或移动脚本

页面模块用带 `.js` 后缀的相对路径导入，并同步修改 [tools/build.py](../tools/build.py) 的 `PAGE_MODULES`。独立加载的 AudioWorklet、Worker 和第三方资源在 `runtime_files()` 中列出，移动时同时更新调用路径。

根目录的 `package.json` 让 Node.js 直接导入 `dist/extension/` 下的扩展模块执行测试，无需安装依赖。运行 `python tools/check.py` 后，按[验收步骤](../TESTING.md)检查受影响的模式。
