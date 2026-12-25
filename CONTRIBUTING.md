# 参与 TabRecorder · 页录

欢迎[反馈问题、提出建议](https://github.com/jiejiejlj/tabrecorder/issues/new/choose)或直接提交改进。复现问题请用自制的有声演示页。公开反馈中请移除姓名、账号、会议链接和私人录制内容。

## 开始开发

先按[开发流程与分支规范](docs/development-workflow.md)选择分支。普通改动从最新的 `dev` 开始，向 `dev` 提交 Pull Request（PR）。没有仓库写入权限时，先 Fork，再从自己的分支向上游提交 PR。

新建分支或换设备继续已有工作时，参见[开始或继续任务](docs/development-workflow.md#开始或继续任务)。Agent 同时遵循 [AGENTS.md](AGENTS.md) 中的项目约定。

## 修改与验证

1. 修改 `extension/` 中的源码。在桌面 Chrome 的 `chrome://extensions/` 加载这个目录，修改后重新加载扩展，再打开录制台。
2. 提交前在项目根目录运行 `python tools/check.py` 和 `git diff --check`。修改录制台或构建逻辑后，按下列顺序完成构建和验证。需要 Python 3.10+ 和 Node.js（建议 24），无需安装第三方包。

   ```sh
   python tools/build.py
   python -m unittest discover -s tools
   python tools/check.py
   git diff --check
   ```

   构建会同步 `extension/recorder.html` 的版本号、`extension/LICENSE` 和 `standalone/tabrecorder.html`。检查差异并一并提交实际变化。单文件版由脚本生成，请直接修改对应的扩展源码。不要提交 `dist/`、录制文件或本地配置。
3. 按[验收步骤](TESTING.md)验证受影响的功能。涉及采集、编码或保存时，用两种入口分别试录并打开导出文件。涉及权限和数据处理时，同时核对[隐私说明](PRIVACY.md)。
4. 用户能感知的变化写入[更新记录](CHANGELOG.md)的「未发布」区，按需使用「新增」「优化」「修复」等三级标题。普通功能 PR 保留现有版本号。

## 界面文案与翻译

在 `extension/locales/` 中维护所有语言，以 `zh-CN.json` 为基准。新增文案时使用稳定的英文语义键和完整句子，保留变量占位符。请同时翻译帮助说明、无障碍标签、错误和确认提示。界面改动需检查各语言的窄窗口布局和录制中切换。

新增语言只需增加一份 JSON 源文件并构建。将生成的 `extension/locales.generated.js`、`extension/_locales/` 和单文件版随源文件一起提交，详见[国际化维护指南](docs/i18n.md)。

## 提交与合并

按[修改与提交](docs/development-workflow.md#修改与提交)检查提交范围和标题，再按[推送与合并](docs/development-workflow.md#推送与合并)核对 PR 目标与合并方式。开发版附件、CI 通道和公开发布的触发条件见 [CI 与发布](docs/development-workflow.md#ci-与发布)。

## 版本来源

只在 [extension/manifest.json](extension/manifest.json) 中设置版本。显示版本优先取 `version_name`，没有该字段时取 `version`。从源码直接加载、构建 ZIP 或离线 HTML 都使用同一标识。

| 阶段 | `version` | `version_name` | 更新记录 |
| --- | --- | --- | --- |
| 开发 | `0.3.0` | `0.3.0-dev` | 保留最近正式版标题，新内容写入「未发布」 |
| 候选 | `0.3.0` | `0.3.0-rc.1` | 「未发布」留空，下一节为 `## 0.3.0` |
| 正式 | `0.3.0` | 移除字段 | 沿用已验收的本期说明 |

开发版的数字版本须高于最近正式版。候选序号从 1 开始。切换阶段后运行构建脚本，提交所有同步文件。可以用 `python tools/check.py --channel dev`、`--channel rc` 或 `--channel stable` 检查当前阶段。

## 发布正式版本

由维护者执行。版本号采用 `主版本.次版本.修订号`。在 0.x 阶段，修复通常递增修订号（如 0.1.1），新增功能通常递增次版本（如 0.2.0）。不兼容的变化请在更新记录中说明影响和迁移方法。

1. 从最新 `dev` 创建 `release/0.3.0`。按上表准备候选版和更新记录，核对 README 与隐私说明，构建并按 [TESTING.md](TESTING.md) 验收。候选版可在同一分支上递增序号。
2. 验收通过后移除 `version_name`，运行 `python tools/build.py` 和 `python tools/check.py --channel stable --tag v0.3.0`，检查 `dist/release-notes.md`。在 Chrome 中验证 `dist/` 下的 HTML 和解压后的 ZIP，再向 `main` 提交发布准备 PR。带 `--tag` 的本地检查不会创建标签或上传文件。
3. 用 **Create a merge commit** 合并。确认当前 `main` 对应已验收的提交且 CI 通过。以下命令以 `v0.3.0` 为例，执行时替换为本次版本。**推送标签会公开发布。**

   ```sh
   git switch main
   git pull --ff-only origin main
   git log -1 --oneline
   python tools/check.py --channel stable --tag v0.3.0
   git tag -a v0.3.0 -m "TabRecorder v0.3.0"
   git push origin refs/tags/v0.3.0
   ```

4. 查看 [Release 工作流](https://github.com/jiejiejlj/tabrecorder/actions/workflows/release.yml)。它会沿 `main` 的第一父提交历史核对标签指向的提交，再检查正式版本和更新记录，最后将本期说明和两个文件发布到 GitHub Releases。验证 README 中的下载链接，保持附件名 `tabrecorder-extension.zip` 和 `tabrecorder.html` 不变。
5. 按[同步判断表](docs/development-workflow.md#ci-与发布)检查远端分支。若可快进，切回 `dev`，确认本地与 `origin/dev` 一致，再运行 `git merge --ff-only origin/main`、`git push origin dev`。从同步后的 `dev` 创建短期分支，设置下一开发版本和 `-dev` 后缀，重新构建并向 `dev` 提交 PR。
6. 若两个分支已分叉，从最新的 `dev` 创建同步分支并合并 `origin/main`，保留下一版本的开发标识和未发布内容，重新构建。同步 PR 用 **Create a merge commit** 合并回 `dev`，保留双方历史。

### 紧急修复

需要单独修复正式版时，从最新 `main` 创建 `hotfix/X.Y.Z`，递增修订号，写入本次修复的版本说明。按正式版流程构建、验收并向 `main` 发起 PR。用 **Squash and merge** 合并后检查主线、推送新标签并同步回 `dev`，保留在开发中的功能。不要移动已发布的标签。
