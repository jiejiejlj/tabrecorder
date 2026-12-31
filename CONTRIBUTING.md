# 参与 TabRecorder · 页录

欢迎[反馈问题、提出建议](https://github.com/jiejiejlj/tabrecorder/issues/new/choose)或直接提交改进。复现问题请用自制的有声演示页。公开反馈中请移除姓名、账号、会议链接和私人录制内容。

分支、提交、合并和标签规则见 [Git 工作流](docs/git-workflow-template.md)。没有写入权限时，先 Fork，再从自己的仓库提交 Pull Request（PR）。

## 修改与验证

1. 修改 `extension/` 中的源码。各功能的入口及新增文件的打包步骤见[录制台模块](docs/recorder.md)。在桌面 Chrome 的 `chrome://extensions/` 加载这个目录，修改后重新加载扩展，再打开录制台。
2. 提交前在项目根目录运行 `python tools/check.py` 和 `git diff --check`。修改录制台或构建逻辑后，按下列顺序完成构建和验证。需要 Python 3.10+ 和 Node.js（建议 24），无需安装第三方包。

   ```sh
   python tools/build.py
   python -m unittest discover -s tools
   python tools/check.py
   git diff --check
   ```

   构建会同步 `extension/recorder.html` 的版本号、`extension/LICENSE` 和语言包，生成 `dist/tabrecorder-extension.zip`。检查同步的差异并随源码一起提交。不要提交 `dist/`、录制文件或本地配置。
3. 按[验收步骤](TESTING.md)验证受影响的功能。涉及采集、编码或保存时，在 Chrome 中加载解压后的扩展，试录并打开导出文件。涉及权限和数据处理时，同时核对[隐私说明](PRIVACY.md)。
4. 用户能感知的变化写入[更新记录](CHANGELOG.md)的「未发布」区，按需使用「新增」「优化」「修复」等三级标题。普通功能 PR 保留现有版本号。

## 界面文案与翻译

在 [extension/i18n/locales/](extension/i18n/locales/) 中维护所有语言，以 `zh-CN.json` 为基准。新增文案时使用稳定的英文语义键和完整句子，保留变量占位符。请同时翻译帮助说明、无障碍标签、错误和确认提示。界面改动需检查各语言的窄窗口布局和录制中切换。

新增语言只需增加一份 JSON 源文件并构建。将生成的 `extension/i18n/locales.generated.js` 和 `extension/_locales/` 随源文件一起提交，详见[国际化维护指南](docs/i18n.md)。

## 实时转写

在 [extension/asr/](extension/asr/) 中维护模型加载、识别线程和字幕导出。模块分工与运行库更新步骤见[转写维护指南](docs/asr.md)。普通构建和自动检查无需下载模型。实录时按[验收步骤](TESTING.md#实时转写)使用自制语音，检查末句、时间轴和转写中断后的媒体保存。

## 提交与合并

按 [PR 模板](.github/pull_request_template.md)填写说明，标题写清改动效果。合并前核对差异，确认 **Build and check** 通过。压缩合并时用 PR 标题作为提交标题。

推送到 `dev` 并通过 [CI](.github/workflows/ci.yml) 后，可[下载开发版](README.md#安装-chrome-扩展)。若文件与 `main` 完全相同，CI 只检查稳定版，不上传附件。

## 版本来源

只在 [extension/manifest.json](extension/manifest.json) 中设置版本。显示版本优先取 `version_name`，没有该字段时取 `version`。直接加载源码目录和加载解压后的扩展时，录制台显示相同的版本号。

| 阶段 | `version` | `version_name` | 更新记录 |
| --- | --- | --- | --- |
| 开发 | `0.3.0` | `0.3.0-dev` | 保留最近正式版标题，新内容写入「未发布」 |
| 候选 | `0.3.0` | `0.3.0-rc.1` | 「未发布」留空，下一节为 `## 0.3.0` |
| 正式 | `0.3.0` | 移除字段 | 沿用已验收的本期说明 |

开发版的数字版本须高于最近正式版。候选序号从 1 开始。切换阶段后运行构建脚本，提交所有同步文件。可以用 `python tools/check.py --channel dev`、`--channel rc` 或 `--channel stable` 检查当前阶段。

## 发布正式版本

由维护者执行。版本号采用 `主版本.次版本.修订号`。在 0.x 阶段，修复通常递增修订号（如 0.1.1），新增功能通常递增次版本（如 0.2.0）。不兼容的变化请在更新记录中说明影响和迁移方法。

1. 在发布分支准备候选版和更新记录，核对 README 与隐私说明，构建并按 [TESTING.md](TESTING.md) 验收。更新候选版时可递增序号。
2. 验收通过后移除 `version_name`，运行 `python tools/build.py` 和 `python tools/check.py --channel stable --tag v0.3.0`。检查 `dist/release-notes.md`，解压 `dist/tabrecorder-extension.zip`，在 Chrome 中加载并验证扩展，再合并发布 PR。带 `--tag` 的本地检查不会创建标签或上传文件。
3. 切换到 `main` 并同步，确认当前提交已通过验收和 CI。获准后创建新标签，不移动已发布的标签。请将示例中的 `v0.3.0` 换成本次版本。

   ```sh
   git log -1 --oneline
   python tools/check.py --channel stable --tag v0.3.0
   git tag -a v0.3.0 -m "TabRecorder v0.3.0"
   ```

   **推送标签会公开发布。** 单独取得发布授权后再执行以下命令。

   ```sh
   git push origin refs/tags/v0.3.0
   ```

4. [Release 工作流](https://github.com/jiejiejlj/tabrecorder/actions/workflows/release.yml)会检查标签是否位于 `main` 的第一父提交历史，并核对版本和更新记录。发布后验证 [README 下载链接](README.md#安装-chrome-扩展)指向本次的 `tabrecorder-extension.zip`。
5. 回流后若 `dev` 仍为正式版，设置下一开发版本并重新构建。若已进入下一开发周期，保留开发标识和「未发布」内容。

**紧急修复**　在修复分支上递增修订号，只记录本次修复。构建并验收后从第 2 步继续。
