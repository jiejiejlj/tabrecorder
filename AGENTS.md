# TabRecorder 开发约定

## Git Workflow

执行 Git 操作前，必须阅读并遵循 [Git 工作流](docs/git-workflow-template.md)。

## 版本与发布

- 面向用户的变化写入 [CHANGELOG.md](CHANGELOG.md) 的「未发布」。仅在发版或开启开发周期时按[版本与发布](docs/release.md)调整版本。正式标签 `vX.Y.Z` 只能指向已验收的 `main` 主线提交，推送后会公开发布。

## 源码和构建

- 本仓库只提供 Chrome 扩展。按[文档导航](docs/README.md)查找维护指南，在 [src/](src/) 按[录制台模块](docs/recorder.md)维护原生 JavaScript、HTML 片段与 CSS。构建工具放在 [tools/](tools/)，自动化测试放在 [tests/](tests/)。延续已有的中文界面和文档风格。
- 录制由用户授权启动，仅处理选定标签页。保持本机处理，不引入遥测、远程脚本或额外采集。涉及权限、存储和数据处理时核对 [PRIVACY.md](PRIVACY.md)。
- `src/manifest.json` 的 `version` 始终为 `X.Y.Z`。开发版和候选版加 `version_name`，分别为 `X.Y.Z-dev`、`X.Y.Z-rc.N`，正式版移除此字段。
- 在仓库根目录执行 `python tools/build.py`，生成可供 Chrome 加载的 `dist/extension/` 和 `dist/tabrecorder-extension.zip`。开发时可加 `--watch` 自动重建，随后在 Chrome 中重新加载扩展。不要手改或提交 `dist/` 中的产物，不提交录制素材。
- 新增或移动文件时，按[构建指南](docs/build.md#新增或移动文件)核对片段引用、样式顺序和脚本清单。
- 国际化逻辑集中在 [src/i18n/](src/i18n/)。按[国际化维护指南](docs/i18n.md)在 `src/i18n/locales/*.json` 同步维护所有语言的界面文案，使用语义键和完整句子。切换语言仅更新文字。改动界面后验证各语言和窄窗口。
- 实时转写逻辑集中在 [src/asr/](src/asr/)，详见[转写维护指南](docs/asr.md)。只将有效 PCM 的副本交给本机识别线程。转写中断时继续录制并保留定稿。模型由用户导入，不随程序打包。

## 验证

- 提交前运行 `python tools/check.py` 和 `git diff --check`。若改了构建或发布流程，在隔离副本中模拟版本升级，核对发布文件与更新说明。
- 涉及运行行为时，按 [TESTING.md](TESTING.md) 用自制素材验证受影响的入口和录制模式。交付时列明已执行的检查、实际结果和未验证的部分。
