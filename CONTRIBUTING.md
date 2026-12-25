# 参与 TabRecorder · 页录

欢迎[反馈问题、提出建议](https://github.com/jiejiejlj/tabrecorder/issues/new/choose)或直接提交改进。复现问题请用自制的有声演示页。公开反馈中请移除姓名、账号、会议链接和私人录制内容。

## 开始开发

项目只长期维护 `main`，让它随时可以发布。每项独立改动从最新的 `main` 创建一个短期分支。没有仓库写入权限时，先 Fork，再从自己的分支向本仓库的 `main` 提交 Pull Request（PR）。

在已经克隆的仓库中，可以这样开始一次修复。示例中的 `origin` 指向本仓库，使用 Fork 时请从上游仓库同步 `main`。

```sh
git switch main
git pull --ff-only origin main
git switch -c fix/wav-duration
```

| 改动 | 分支示例 | 提交或 PR 标题示例 |
| --- | --- | --- |
| 功能 | `feat/recording-pause` | `feat: 支持暂停录制` |
| 修复 | `fix/wav-duration` | `fix(wav): 修正时长计算` |
| 文档 | `docs/install` | `docs: 补充扩展安装步骤` |
| 重构 | `refactor/audio-export` | `refactor: 提取音频导出逻辑` |
| 维护 | `chore/project-standards` | `chore: 统一开发与发布流程` |
| 发版准备 | `release/0.2.0` | `chore(release): v0.2.0` |

提交信息和 PR 标题遵循 Conventional Commits，写清改动的效果。性能、测试、构建和持续集成改动也可分别使用 `perf`、`test`、`build` 和 `ci`。

## 修改与验证

1. 修改 `extension/` 中的源码。在桌面 Chrome 的 `chrome://extensions/` 加载这个目录，修改后重新加载扩展，再打开录制台。
2. 修改录制台或构建逻辑后，在项目根目录运行下列命令。需要 Python 3.10+ 和 Node.js（建议 24），无需安装第三方包。

   ```sh
   python tools/build.py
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

推送工作分支后发起 PR，说明动机、影响、验证结果和未测范围。维护者检查差异，待 **Build and check** 通过后使用 **Squash and merge**，用 PR 标题作为合并提交的标题，然后删除已合并的工作分支。合并不会发布新版本。

## 发布正式版本（维护者）

采用 `主版本.次版本.修订号`。在 0.x 阶段，修复通常递增修订号（如 0.1.1），新增功能通常递增次版本（如 0.2.0）。不兼容的变化请在更新记录中说明影响和迁移方法。

1. 从 `main` 创建发布准备分支。只在 `extension/manifest.json` 的 `version` 字段设置程序版本。将「未发布」中的本期内容移到紧随其后的 `## 0.2.0` 等版本标题下，保留空的 `## 未发布`。核对 README、隐私说明的适用版本和验收结果。
2. 运行 `python tools/build.py` 和 `python tools/check.py --tag v0.2.0`，检查 `dist/release-notes.md`。在 Chrome 中验证 `dist/` 下的 HTML 和解压后的 ZIP，再提交发布准备 PR。带 `--tag` 的本地检查不会创建标签或上传文件。
3. 合并后，确认当前 `main` 对应已验收的提交且 CI 通过。以下命令以 `v0.2.0` 为例，执行时替换为本次版本。**推送标签会公开发布。**

   ```sh
   git switch main
   git pull --ff-only origin main
   git log -1 --oneline
   python tools/check.py --tag v0.2.0
   git tag -a v0.2.0 -m "TabRecorder v0.2.0"
   git push origin refs/tags/v0.2.0
   ```

4. 查看 [Release 工作流](https://github.com/jiejiejlj/tabrecorder/actions/workflows/release.yml)。它会确认提交已进入 `main`，核对标签、版本和更新记录，再把该版本的说明和两个文件发布到 GitHub Releases。验证 README 中的下载链接，保持附件名 `tabrecorder-extension.zip` 和 `tabrecorder.html` 不变。已发布版本如需修复，请使用新版本号。
