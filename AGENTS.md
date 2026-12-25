# TabRecorder 开发约定

开始前查看 `git status -sb` 和 [CONTRIBUTING.md](CONTRIBUTING.md)，保留工作区中已有的改动。

## 分支和提交

- 长期保留 `main`（正式版）和 `dev`（集成开发）。日常从最新 `dev` 创建 `feat/...`、`fix/...`、`docs/...`、`chore/...` 等短期分支，向 `dev` 提交 PR。已有对应工作分支时继续使用它。日常开发不直接提交或推送到长期分支。
- 一项独立改动一个 PR。提交和 PR 标题使用 Conventional Commits，例如 `fix(wav): 修正导出时长`。普通 PR 用 Squash and merge。`release/X.Y.Z` 从 `dev` 创建，向 `main` 发起 PR，用 Create a merge commit 保留历史。紧急修复从 `main` 创建 `hotfix/...`，合并到 `main` 后同步回 `dev`。同步长期分支用快进或合并提交，不做 squash，不删除长期分支。
- 面向用户的变化写入 [CHANGELOG.md](CHANGELOG.md) 的「未发布」。仅在发版或开启开发周期时调整版本。正式标签 `vX.Y.Z` 只能指向已验收的 `main` 主线提交，推送后会公开发布。

## 源码和构建

- 编辑 `extension/` 下的原生 JavaScript、HTML 和 CSS。保持扩展可直接加载、单文件版可从本机离线打开。延续已有的中文界面和文档风格。
- 录制由用户授权启动，仅处理选定标签页。保持本机处理，不引入遥测、远程脚本或额外采集。涉及权限、存储和数据处理时核对 [PRIVACY.md](PRIVACY.md)。
- `extension/manifest.json` 的 `version` 始终为 `X.Y.Z`。开发版和候选版加 `version_name`，分别为 `X.Y.Z-dev`、`X.Y.Z-rc.N`，正式版移除此字段。执行 `python tools/build.py` 同步录制台版本、许可证和单文件版。不要手改 `standalone/tabrecorder.html` 或 `extension/LICENSE`。提交同步后的差异，不提交 `dist/` 或录制素材。
- 按[国际化维护指南](docs/i18n.md)在 `extension/locales/*.json` 同步维护所有语言的界面文案，使用语义键和完整句子。切换语言仅更新文字。不要手改生成的 `extension/locales.generated.js` 或 `extension/_locales/`。改动界面后验证各语言和窄窗口。

## 验证

- 提交前运行 `python tools/check.py` 和 `git diff --check`。若改了构建或发布流程，在隔离副本中模拟版本升级，核对发布文件与更新说明。
- 涉及运行行为时，按 [TESTING.md](TESTING.md) 用自制素材验证受影响的入口和录制模式。交付时列明已执行的检查、实际结果和未验证的部分。
