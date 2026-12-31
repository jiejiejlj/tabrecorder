# 版本与发布

[文档导航](README.md) · [Git 工作流](git-workflow-template.md) · [发布模拟](../TESTING.md#版本与发布流程) · [更新记录](../CHANGELOG.md)

本页供维护者使用。普通功能改动只更新「未发布」，在发布或开启开发周期时再调整版本。只想试用开发版时，直接看[安装说明](../README.md#安装-chrome-扩展)。

## 版本来源

版本只在 [src/manifest.json](../src/manifest.json) 中设置。`version` 始终为三段数字，录制台优先显示 `version_name`，没有该字段时显示 `version`。构建脚本将显示版本填入页眉，解压目录和 ZIP 中的版本一致。

下表以 `0.3.0` 为例。执行检查和标签命令时，请替换为本次版本。

| 阶段 | `version` | `version_name` | 更新记录 | 本地检查 |
| --- | --- | --- | --- | --- |
| 开发 | `0.3.0` | `0.3.0-dev` | 新条目写在「未发布」，下方保留最近正式版 | `python tools/check.py --channel dev` |
| 候选 | `0.3.0` | `0.3.0-rc.1` | 清空「未发布」内容，紧接着写 `## 0.3.0` 和本期说明 | `python tools/check.py --channel rc` |
| 正式 | `0.3.0` | 移除字段 | 保留空的「未发布」与已验收的本期说明 | `python tools/check.py --channel stable --tag v0.3.0` |

开发版数字版本必须高于更新记录中最近的正式版。候选序号从 1 开始，后续候选版递增。0.x 阶段通常为修复递增修订号，为新功能递增次版本号。不兼容的变化应说明影响和迁移办法。

## CI 和开发版附件

[CI](../.github/workflows/ci.yml) 对目标为 `dev`、`main` 的 PR 和两个分支上的推送运行检查。

- `dev` 通常按开发版检查。推送到 `dev` 时，若内容与 `origin/main` 完全一致，按正式版检查。
- `main` 按正式版检查。发布前还要用匹配的 `--tag` 检查标签和本期说明。
- 只有推送到 `dev` 且通过开发版检查时，才上传 `tabrecorder-dev-<提交哈希>` 附件，保留 14 天。附件中包含 `tabrecorder-extension.zip`。

## 发布正式版本

### 准备发布分支

1. 按[分支流程](git-workflow-template.md#branching-and-merging)从 `dev` 建立 `release/<版本>`。整理候选版清单和更新记录，核对 [README](../README.md) 与[隐私说明](../PRIVACY.md)。
2. 执行候选版检查，解压安装包，在 Chrome 中按[验收步骤](../TESTING.md)实录、回放并检查文件。需要新的候选包时递增候选序号。
3. 验收通过后移除 `version_name`，执行表中的正式版检查，核对下列产物。用正式 ZIP 再次确认版本和录制功能，再将发布 PR 合入 `main`。

| 产物 | 核对内容 |
| --- | --- |
| `dist/extension/` | 清单和录制台显示同一正式版本，目录可直接加载 |
| `dist/tabrecorder-extension.zip` | 解压根目录含 `manifest.json`，文件与构建目录一致 |
| `dist/release-notes.md` | 本次带 `--tag` 的检查成功后生成，只含本期说明正文 |

### 标签与公开发布

本地 `--tag` 参数只用于校验和提取说明。切换到已同步的 `main`，确认当前提交已经验收且 CI 通过，再运行以下命令复核。

```sh
git log -1 --oneline
python tools/check.py --channel stable --tag v0.3.0
```

取得创建标签的授权后，使用 `git tag -a v0.3.0 -m "TabRecorder v0.3.0"` 创建新标签。不要移动已发布的标签。

**推送正式标签会触发公开发布，需单独取得发布授权。** 获准后执行 `git push origin refs/tags/v0.3.0`。

[Release 工作流](../.github/workflows/release.yml)核对标签指向的提交位于 `main` 的第一父提交历史，重新构建并检查标签、版本与更新说明。成功后，核对 [Releases](https://github.com/jiejiejlj/tabrecorder/releases) 中的说明及 [README 下载链接](../README.md#安装-chrome-扩展)对应的 ZIP。

### 回流与紧急修复

按[同步规则](git-workflow-template.md#branch-synchronization)将 `main` 的独有改动回流到 `dev`。如果回流后仍是正式版，开启下一开发周期时设置更高的数字版本及 `-dev` 标识。若已进入下一开发周期，保留开发标识和「未发布」内容。

紧急修复从 `main` 建立 `hotfix/<版本>`，递增修订号，本期只记录修复内容。完成正式版构建与验收后合入 `main`，沿用上述标签、发布和回流步骤。
