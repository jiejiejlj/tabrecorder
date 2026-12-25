# TabRecorder 开发约定

开始前查看 `git status -sb` 和 [贡献指南](CONTRIBUTING.md)，保留工作区中已有的改动。按[开发流程与分支规范](docs/development-workflow.md)确认任务类型、当前分支和目标分支。

## 维护项目约定

已有流程变更时，在同一个 PR 中更新对应指南。新增可复用的流程时，优先补充已有文档。独立主题可在 `docs/` 下单独成文，写明适用场景、操作步骤和验证方法，在本文和 [README 开发与反馈](README.md#开发与反馈)中添加入口。分支进度、提交哈希和临时测试结果写入 PR 或交接说明。

## 分支和提交

- 日常任务复用对应的工作分支，或从最新 `dev` 创建短期分支。一个独立改动一个 PR，显式指定目标 `dev`，使用 Squash and merge。提交和 PR 标题遵循 Conventional Commits。
- 日常开发不直接提交或推送到长期分支，不删除 `main` 或 `dev`。发布、紧急修复和发版后同步按[分支选择表](docs/development-workflow.md#选择分支)操作。
- 面向用户的变化写入 [CHANGELOG.md](CHANGELOG.md) 的「未发布」。仅在发版或开启开发周期时调整版本。正式标签 `vX.Y.Z` 只能指向已验收的 `main` 主线提交，推送后会公开发布。

## 源码和构建

- 编辑 `extension/` 下的原生 JavaScript、HTML 和 CSS。保持扩展可直接加载、单文件版可从本机离线打开。延续已有的中文界面和文档风格。
- 录制由用户授权启动，仅处理选定标签页。保持本机处理，不引入遥测、远程脚本或额外采集。涉及权限、存储和数据处理时核对 [PRIVACY.md](PRIVACY.md)。
- `extension/manifest.json` 的 `version` 始终为 `X.Y.Z`。开发版和候选版加 `version_name`，分别为 `X.Y.Z-dev`、`X.Y.Z-rc.N`，正式版移除此字段。执行 `python tools/build.py` 同步录制台版本、许可证和单文件版。不要手改 `standalone/tabrecorder.html` 或 `extension/LICENSE`。提交同步后的差异，不提交 `dist/` 或录制素材。
- 按[国际化维护指南](docs/i18n.md)在 `extension/locales/*.json` 同步维护所有语言的界面文案，使用语义键和完整句子。切换语言仅更新文字。不要手改生成的 `extension/locales.generated.js` 或 `extension/_locales/`。改动界面后验证各语言和窄窗口。

## 验证

- 提交前运行 `python tools/check.py` 和 `git diff --check`。若改了构建或发布流程，在隔离副本中模拟版本升级，核对发布文件与更新说明。
- 涉及运行行为时，按 [TESTING.md](TESTING.md) 用自制素材验证受影响的入口和录制模式。按 [Agent 交接清单](docs/development-workflow.md#agent-交接)报告分支进度、已执行的检查、实际结果和未验证的部分。
