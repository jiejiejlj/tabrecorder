# 维护本机实时转写

扩展的实时转写逻辑集中在 [src/asr/](../src/asr/)。转写默认关闭。开启后使用录制台已有的音频，不单独申请采集权限。模型导入步骤见 [README](../README.md#实时转写)，缓存和数据处理见[隐私说明](../PRIVACY.md#可选的实时转写)。

| 修改内容 | 位置 |
| --- | --- |
| 模型开关与导入界面 | [settings.html](../src/asr/settings.html) |
| 实时转写区域与样式 | [live.html](../src/asr/live.html)、[asr.css](../src/asr/asr.css) |
| 模型导入与缓存、转写状态、实时文字、历史记录和导出文件 | [index.js](../src/asr/index.js) |
| 模型文件顺序与摘要、PCM 转换、时间轴、TXT 和 SRT 排版 | [core.js](../src/asr/core.js) |
| 运行库加载、流式识别、分句和末句处理 | [worker.js](../src/asr/worker.js) |
| 离线推理库和第三方声明 | [vendor/](../src/asr/vendor/) |
| 录制计时、会话起止和文件名前缀 | [recorder.js](../src/recorder.js) |
| 媒体与字幕写入、失败时保留字幕副本 | [output/](../src/output/) |
| 历史列表、预览和逐文件下载 | [results/](../src/results/) |

## 一场录制如何转写

1. 录制台调用 `createTranscription(onChange)` 绑定控件。模型状态变化时，回调通知录制台更新开始按钮和提示。用 `enabled` 判断用户是否开启转写，用 `available` 判断是否可以开始录制。转写关闭或模型就绪时均可开始。请求共享到保存结束期间用 `setBusy(true)` 锁定模型操作。
2. 开始录制时调用 `begin(format)`。关闭转写时没有会话。开启时，每场独立创建识别流并清空实时区，已加载的模型可复用。
3. 录制台按剩余时长截取有效采样，将同一段 PCM 用于 WAV 和 `session.feed(pcm, seconds)`。转写只向 Worker 转交副本。这里的 `seconds` 是累计录制帧数除以采样率。只录视频时也有 PCM，会议模式使用录制时的混音。
4. 停止时先等音频处理节点送完剩余采样，再调用 `session.finish(seconds)`，同时完成媒体写入。识别线程补入短暂静音，取回最后一句。字幕时间以实际录制时长为上限，起点不早于上句终点。若积压已有 10 块仍需送入新音频，或停止时等待超过 3 秒，转写中断，录制台仍可保存媒体和已有定稿。
5. 结束结果中的 `files` 提供 TXT 和 SRT，`status` 提供空结果或中断提示的翻译键，`render(entry)` 填充历史记录。临时文字只参与实时预览和实时复制。没有定稿时不生成文本文件。目录写入失败的文件仍可手动下载。

## 模型和离线运行库

手动导入和读取缓存都要校验模型的字节数和 SHA-256。仅在用户勾选记住模型时写入 IndexedDB，数据库为 `tabrecorder-asr`，对象仓库为 `models`，键为 `zh-en`。关闭转写会结束 Worker，清除缓存还会删除对应的模型。更换模型时一起核对文件顺序、内存文件名、合并后的摘要及旧缓存处理。

普通构建直接使用仓库中的运行库。需要重新生成时，按 [tools/vendor_asr.py](../tools/vendor_asr.py) 指定的版本准备官方运行库归档，运行 `python tools/vendor_asr.py <官方运行库归档路径>`。脚本核对归档摘要后生成 `src/asr/vendor/sherpa.js`。升级时核对[第三方声明](../src/asr/vendor/NOTICES.txt)和[自动检查](../tests/check-asr.js)中的 WASM 摘要。

`src/asr/worker.js` 通过 `importScripts('vendor/sherpa.js')` 加载经典脚本，收到模型后通过 `import('./core.js')` 加载与页面共用的模块。两个路径都相对 Worker 所在目录。[构建脚本](../tools/build.py)保留原目录结构。改动路径或加载方式后运行 `python tools/build.py`、`python tools/check.py` 和 `git diff --check`，再按[转写验收步骤](../TESTING.md#实时转写)测试解压后的扩展。
