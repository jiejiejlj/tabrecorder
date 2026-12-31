# 参与 TabRecorder · 页录

[文档导航](docs/README.md) · [Git 工作流](docs/git-workflow-template.md) · [测试与验收](TESTING.md) · [版本与发布](docs/release.md)

欢迎[反馈问题或提出建议](https://github.com/jiejiejlj/tabrecorder/issues/new/choose)。请提供页录版本、Chrome 版本、操作系统、安装方式和可复现的步骤。用自制素材演示，公开反馈中请移除私人录音、账号、会议链接和敏感截图。

## 开始开发

1. 从 `dev` 建立日常开发分支，按[分支约定](docs/git-workflow-template.md#branch-definitions)命名。没有仓库写入权限时，可先 Fork，再提交 Pull Request。
2. 准备 Python 3.10+。自动检查另需 Node.js，建议使用 24。无需安装第三方包。以下命令都在仓库根目录执行。
3. 运行 `python tools/build.py --watch`。首次构建完成后，打开 `chrome://extensions/`，开启「开发者模式」，加载 **`dist/extension/`**。
4. 编辑 [src/](src/) 下的源码。监听进程重建完成后，在 Chrome 中重新加载扩展，再打开录制台。按 Ctrl+C 停止监听。只构建一次可用 `python tools/build.py`。

## 修改与验证

| 改动范围 | 从哪里开始 | 重点验证 |
| --- | --- | --- |
| 页面布局、设置和结果列表 | [控件与源码对照](docs/recorder.md#定位页面元素) | [模式切换、窄窗口、回放和下载](TESTING.md#录制工作台验收) |
| 采集、编码、计时或保存 | [录制流程](docs/recorder.md#一场录制的边界) | 用自制素材试录，检查导出文件、授权中断、停止时的末块和设备释放 |
| 界面文字与新语言 | [国际化维护](docs/i18n.md) | [所有语言及录制中切换](TESTING.md#中英文切换) |
| 模型、实时识别或字幕 | [转写维护](docs/asr.md) | [末句、字幕时间和识别中断后的媒体保存](TESTING.md#实时转写) |
| 页面组装、打包或发布工具 | [构建与调试](docs/build.md) | [监听和重建](TESTING.md#页面与构建)，在隔离副本中[模拟版本升级](TESTING.md#版本与发布流程) |

涉及权限、数据处理或存储时，对照[隐私说明](PRIVACY.md)核实行为。录制由用户授权启动，范围限于选定标签页和用户明确开启的会议麦克风。音视频与识别在本机处理，保持扩展无需远程脚本和遥测。

## 提交与合并

提交前运行以下命令。第一条会重新构建、检查安装包并运行 [tests/](tests/) 下的测试。浏览器实录和交互按改动范围单独验收。

```sh
python tools/check.py
git diff --check
```

- 提交源码、相关测试与说明。生成的 `dist/`、录制素材、模型权重及本地配置留在本机。
- 用户能感知的变化写入[更新记录](CHANGELOG.md)的「未发布」，普通功能 PR 保持现有版本号。
- 按 [PR 模板](.github/pull_request_template.md)说明改动、实际验证结果及未测项。日常 PR 目标为 `dev`，合并前确认 **Build and check** 通过。压缩合并时用 PR 标题作为提交标题。

开发版附件、候选版、正式版和紧急修复见[版本与发布](docs/release.md)。
