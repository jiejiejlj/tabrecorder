# 维护本机实时转写

[文档导航](README.md) · [录制台模块](recorder.md) · [导入模型](../README.md#实时转写) · [转写验收](../TESTING.md#实时转写)

实时转写默认关闭。开启后，识别线程在本机处理录制台已有的音频副本，无需额外采集权限。切换界面语言不改变识别语言。模型缓存、剪贴板和文件的处理范围见[隐私说明](../PRIVACY.md#可选的实时转写)。

## 修改入口

| 要修改的内容 | 源文件 |
| --- | --- |
| 转写开关、模型导入与缓存选项 | [asr/settings.html](../src/asr/settings.html)，由[录制设置](../src/settings/settings.html)引入 |
| 实时文字、历史定稿与复制按钮 | [asr/live.html](../src/asr/live.html) 由[监视区](../src/ui/monitor.html)引入，历史模板在 [results/results.html](../src/results/results.html)，两处共用 [asr/asr.css](../src/asr/asr.css) |
| 控件状态、模型缓存、会话、复制与导出 | [asr/index.js](../src/asr/index.js) |
| 模型文件顺序与摘要、PCM 转换、字幕时间轴和 TXT、SRT 排版 | [asr/core.js](../src/asr/core.js) |
| 运行库加载、识别流、分句与末句处理 | [asr/worker.js](../src/asr/worker.js) |
| 录制计时、文件写入和逐文件下载 | [recorder.js](../src/recorder.js)、[output/index.js](../src/output/index.js)、[results/index.js](../src/results/index.js) |

界面提示使用 `asr.*` 翻译键，修改时按[国际化指南](i18n.md)同步所有语言。用户识别出的文字按纯文本插入页面。

## 一场录制如何转写

1. **初始化时**，录制台用 `createTranscription(onChange)` 绑定控件。`enabled` 表示开关状态，`available` 在转写关闭或模型就绪时为真。从请求共享到保存结束，用 `setBusy(true)` 锁定模型导入和清除操作。
2. **开始录制时**，若已开启转写，`begin(format)` 会创建本场会话和识别流。连续录制可复用已加载的模型，每场单独保存定稿。
3. **每次收到音频时**，录制台按定时终点截取有效 PCM，再调用 `session.feed(pcm, seconds)`。识别线程只接收副本，原缓冲区可继续写入 WAV。仅保存视频时仍有 PCM，会议模式使用录制时的混音。
4. **收到最后一块采样后**，`session.finish(seconds)` 与媒体写入并行执行。Worker 补入短暂静音以取回末句。`seconds` 始终按累计有效帧数除以采样率计算。字幕起点不早于上句终点，终点不超过实际录制时长。
5. **识别结束后**，`files` 提供 TXT 和 SRT，`status` 提供空结果或中断提示的翻译键，`render(entry)` 填充历史记录。实时复制包含当前草稿，历史记录和导出文件只使用定稿。

## 模型和离线运行库

**用户导入的模型**不随扩展打包。多文件导入时，`pack()` 按 `core.js` 中的 `parts` 匹配文件名、字节数并按顺序拼接。单个合并包和缓存命中也要通过 `verify()` 的整包大小与 SHA-256 校验。

勾选「在此浏览器中记住模型」后，导入时会将模型写入 IndexedDB 的 `tabrecorder-asr` 数据库、`models` 对象仓库，键为 `zh-en`。写入失败时本页仍可使用。关闭转写会终止 Worker，点击「卸载并清除缓存」还会删除缓存。更换模型时应一并核对文件顺序、内存文件名、偏移、整包摘要和旧缓存处理。

**离线推理库**随扩展分发。普通[构建](build.md)直接复制 [vendor/](../src/asr/vendor/) 中的运行库及声明文件。`asr/worker.js` 以自身所在目录为基准，通过 `importScripts('vendor/sherpa.js')` 加载经典脚本，收到模型后通过 `import('./core.js')` 加载共享模块。

仅在更新运行库时，按 [tools/vendor_asr.py](../tools/vendor_asr.py) 指定的版本准备官方运行库归档。在仓库根目录运行 `python tools/vendor_asr.py <官方运行库归档路径>`。脚本核对归档摘要后生成 `src/asr/vendor/sherpa.js`。升级时同步核对[第三方声明](../src/asr/vendor/NOTICES.txt)和[转写测试](../tests/check-asr.js)中的 WASM 摘要。

## 验证与排查

运行 `python tools/check.py`。[转写测试](../tests/check-asr.js)使用合成采样和模拟 Worker，检查转换、时间轴、连续转写、中断和导出。[输出测试](../tests/check-output.js)覆盖字幕写入失败。两者都无需模型。真实模型导入、缓存、语音识别和字幕回放按[转写验收步骤](../TESTING.md#实时转写)在 Chrome 中验证。

| 现象 | 排查位置 |
| --- | --- |
| 提示模型不匹配 | 对照[导入清单](../README.md#实时转写)核对模型版本和文件，再查 `pack()` 与 `verify()` |
| 模型通过校验后仍无法运行 | 核对 `dist/extension/asr/` 下的 Worker 和运行库路径。检查 Worker 报错及启动后 30 秒内是否收到 `ready` |
| 转写中断，录制仍在继续 | 若已有 10 块音频待回执又收到新块，或停止后等待末句超过 3 秒，录制台会终止识别并保留定稿 |
| 没有 TXT 或 SRT | 无定稿时不生成文本文件。若仅目录写入失败，可在录制结果中手动下载对应文本文件 |
