# 开发流程与分支规范

**日常改动从最新的 `dev` 开始，向 `dev` 提交 PR，使用 Squash and merge。** GitHub 的默认分支是 `main`，创建 PR 时请显式选择目标分支。

开发者和 Agent 共用这份流程。构建、验收、版本号和正式发布的具体步骤见[贡献指南](../CONTRIBUTING.md)。下文的分支名和版本号均为示例。

## 选择分支

`main` 保存正式版历史，`dev` 集成下一版。保留两个长期分支。日常工作不直接在长期分支上提交或推送。一个独立改动对应一个 PR，同一任务有工作分支时继续使用。

| 本次任务 | 从哪里开始 | 工作分支示例 | PR 目标 | 合并方式 |
| --- | --- | --- | --- | --- |
| 新功能、普通修复 | 最新 `dev` | `feat/recording-pause`、`fix/wav-duration` | `dev` | Squash and merge |
| 文档、重构、测试或维护 | 最新 `dev` | `docs/install`、`refactor/audio-export`、`test/wav-header`、`chore/build` | `dev` | Squash and merge |
| 准备正式版 | 最新 `dev` | `release/0.3.0` | `main` | Create a merge commit |
| 已发布版本需要立即修复 | 最新 `main` | `hotfix/0.2.1` | `main` | Squash and merge |
| 发版后同步，`dev` 能快进 | 将 `dev` 快进到已发布的 `main` | 无 | 无 | 维护者执行快进 |
| 发版后同步，两个分支已经分叉 | 最新 `dev`，合入 `main` | `chore/sync-main` | `dev` | Create a merge commit |
| 开启下一开发周期 | 同步后的 `dev` | `chore/start-next-dev` | `dev` | Squash and merge |

普通修复随下一版交付。只有需要绕过尚未发布的开发内容、立即修复线上版本时才走 `hotfix/`。发布和同步要保留分支间的提交关系，方便判断哪些改动已经进入正式版或回到开发分支。

## 开始或继续任务

在仓库根目录先检查本地状态。下文假设 `origin` 指向本仓库。使用 Fork 时，从上游仓库获取基线，推送到自己的 Fork，向上游开 PR。

```sh
git status -sb
git branch -vv
git remote -v
git fetch origin
```

**继续已有任务时**，检查当前分支、未提交的差异及已有 PR。切换设备时，如果只有远端工作分支，可用 `git switch --track origin/fix/wav-duration`。本地已有同名分支时切回它，先确认工作区和跟踪关系，再用 `git pull --ff-only` 同步。若历史分叉，先查看两侧提交，保留双方工作。

**开始独立任务时**，先保护已有改动，不把其他任务的文件带进新分支。下面直接从刚获取的远端基线创建本地分支，首次推送时再关联同名远端分支。

```sh
git switch --no-track -c fix/wav-duration origin/dev
git status -sb
```

## 修改与提交

1. 按[修改与验证](../CONTRIBUTING.md#修改与验证)完成构建和检查。按 [TESTING.md](../TESTING.md) 验证受影响的入口。面向用户的变化记录在 [CHANGELOG.md](../CHANGELOG.md) 的「未发布」，日常任务保留当前版本。
2. 查看 `git diff` 和 `git status -sb`。用 `git add -- <文件路径>` 逐项暂存本次修改及对应的生成文件。运行 `git diff --cached --stat`、`git diff --cached --check` 并检查暂存内容，排除本地配置、测试用模型、录制素材和 `dist/`。
3. 提交和 PR 标题使用 Conventional Commits，写明改动效果。常用类型有 `feat`、`fix`、`docs`、`refactor`、`test`、`perf`、`build`、`ci` 和 `chore`。例如 `feat: 支持暂停录制`、`fix(wav): 修正导出时长`、`docs: 补充扩展安装步骤`、`chore(release): v0.3.0`。

只在本机使用的临时实验可按具体路径加入 `.git/info/exclude`。团队都需要忽略的文件才写入 [`.gitignore`](../.gitignore)。忽略规则不会删除本地文件，也不会使已跟踪文件退出版本控制。

## 推送与合并

以下以普通修复为例，各步骤按本次任务范围执行。已有 PR 时推送到原工作分支即可更新它。

| 操作 | 执行与核对 |
| --- | --- |
| 提交到本地 | `git commit -m "fix(wav): 修正导出时长"`，用 `git log -1 --oneline` 确认提交 |
| 首次推送 | `git push -u origin fix/wav-duration`，用 `git status -sb` 核对远端跟踪分支 |
| 检查 PR 范围 | `git log --oneline origin/dev..HEAD` 和 `git diff --stat origin/dev...HEAD`，确认只有本任务的改动 |
| 创建 PR | 在 GitHub 选择 `fix/wav-duration` → `dev`，或用 `gh pr create --base dev --head fix/wav-duration`，按 [PR 模板](../.github/pull_request_template.md) 填写动机、影响、验证结果和未测范围 |
| 合并 | 核对目标、最新提交和差异，等待 **Build and check** 通过。按[分支选择表](#选择分支)选择合并方式，普通 PR 用 PR 标题作为合并后的提交标题 |
| 收尾 | 确认 PR 已合并，清理已合并的短期分支，保留 `main` 和 `dev`。用 `git fetch origin --prune` 刷新远端引用，下一项独立工作从新的基线开始 |

## CI 与发布

| 事件 | 仓库实际执行的操作 |
| --- | --- |
| 仅推送短期分支，尚未开 PR | 当前 [CI](../.github/workflows/ci.yml) 没有为该分支配置单独的 push 检查 |
| 新建或更新目标为 `dev` / `main` 的 PR | 分别按 `dev` / `stable` 通道检查。候选版先在本地按 `rc` 验收，转正式后再向 `main` 提交发布 PR |
| 推送到 `dev`，包括合并日常 PR | 检查通过后上传开发版附件 `tabrecorder-dev-<提交哈希>`，保留 14 天。若文件树与 `main` 完全相同，按稳定版检查并跳过附件 |
| 推送到 `main`，包括合并发布 PR | 按 `stable` 检查。合并本身不会创建 GitHub Release |
| 新建并推送正式标签 `vX.Y.Z` | [Release 工作流](../.github/workflows/release.yml) 核对标签指向的提交是否位于 `main` 第一父提交历史、版本与更新记录是否匹配。通过后公开发布并更新默认下载 |

程序显示版本取自 [extension/manifest.json](../extension/manifest.json)。合并 PR、上传开发版附件和发布 Release 都不会自动改写版本号。发版或开启新周期时，按[版本来源](../CONTRIBUTING.md#版本来源)修改并构建。

发布完成后，维护者按[正式发布步骤](../CONTRIBUTING.md#发布正式版本)同步分支。先执行 `git fetch origin`，再用 `git log --oneline --left-right origin/dev...origin/main` 查看两侧独有的提交。

| 输出 | 处理方式 |
| --- | --- |
| 无输出或只有 `<` | `dev` 已包含 `main` 的历史，无需再次合入。若两个分支仍指向同一正式版，检查是否需要开启下一开发周期 |
| 只有 `>` | `dev` 可以快进到 `main`，按贡献指南同步后开启下一开发周期 |
| 同时有 `<` 和 `>` | 走同步 PR，保留下一版本的开发标识和未发布内容，重新构建并检查 |

同步时保留历史，不做 squash 或强推，不移动已发布的标签。

## Agent 交接

从 [AGENTS.md](../AGENTS.md) 进入流程。先确认用户要完成的操作，区分本地提交、推送、开 PR、合并和公开发布。根据已授权的范围执行，交接时说明完成到哪一步。再次接手时用 Git 和 PR 的实际状态核对进度。

- **改动**　说明工作分支、目标分支和本次范围。
- **进度**　有提交时附短哈希，有 PR 时附链接和状态。区分本地已提交、远端已同步、已合并及已发布。
- **验证**　列出执行过的检查、结果、未测范围和剩余的本地改动。

分支或 CI 规则变化时，同一项改动中更新本文，并核对 [AGENTS.md](../AGENTS.md)、[贡献指南](../CONTRIBUTING.md) 和 [PR 模板](../.github/pull_request_template.md) 的入口与检查项。
