# 构建与调试

[文档导航](README.md) · [录制台模块](recorder.md) · [测试与验收](../TESTING.md)

## 首次加载

在仓库根目录用 Python 3.10 或更新版本执行以下命令。构建只使用 Python 标准库，无需安装 npm 包或下载转写模型。

```sh
python tools/build.py
```

构建成功后，终端会打印 ZIP 的 SHA-256 和文件名。同一批文件生成两份产物。

| 产物 | 用途 |
| --- | --- |
| `dist/extension/` | 在 `chrome://extensions/` 开启「开发者模式」，点「加载已解压的扩展程序」，选中这个目录。 |
| `dist/tabrecorder-extension.zip` | 用于分发和安装验证。解压后选择直接包含 `manifest.json` 的目录。 |

**从旧版源码迁移时**，请在 Chrome 里重新选择 `dist/extension/`。如果仍指向旧的加载目录，点击「重新加载」不会切换到新路径。`src/recorder.html` 仅包含页面骨架，Chrome 所需的语言文件也要在构建时生成。

## 修改后预览

```sh
python tools/build.py --watch
```

监听启动时先构建一次，随后跟踪 `src/` 和根目录 [LICENSE](../LICENSE) 的变化。每次成功后，**在 Chrome 扩展管理页点「重新加载」，再打开录制台**。重新加载前先保存需要的录制结果。

- 按 Ctrl+C 停止监听。改动 [tools/build.py](../tools/build.py) 后需要重新启动监听。
- 页面片段或语言文件有误时，终端会显示失败原因。修正并保存源码后会自动重试。失败期间可继续查看上次成功组装的页面。
- 每次构建会替换整个 `dist/extension/`。请把录制素材、模型和本地配置保存在其他目录。

## 从源码到安装包

| 编辑位置 | 构建结果（相对 `dist/extension/`） |
| --- | --- |
| [src/recorder.html](../src/recorder.html) 与引用的 HTML 片段 | 展开嵌套引用，生成完整的 `recorder.html`。 |
| [src/ui/header.html](../src/ui/header.html) 中的 `{{version}}` | 取 [src/manifest.json](../src/manifest.json) 的 `version_name`，未设置时取 `version`。 |
| [src/studio.css](../src/studio.css) 和模块样式 | 按 `CSS_FILES` 的顺序合并为 `studio.css`，各段开头的注释标明源码路径。 |
| [src/i18n/locales/](../src/i18n/locales/) 中的 JSON | 生成页面使用的 `i18n/locales.generated.js` 和 Chrome 使用的 `_locales/<语言>/messages.json`。 |
| 清单、脚本、图标和 [转写运行库](../src/asr/vendor/) | 按构建清单保留相对路径。页面仍使用原生 ES 模块。 |
| 仓库根目录 [LICENSE](../LICENSE) | 复制为扩展内的 `LICENSE`。 |

构建目录与 ZIP 使用相同的运行文件。源码片段、独立的模块样式表、翻译源文件、测试和模型权重都不会单独放进安装包。

## 新增或移动文件

[构建脚本](../tools/build.py)管理运行文件清单。按文件类型选择接入方式。

### HTML 片段

在需要插入的位置单独写一行引用。路径从 `src/` 开始，即使引用写在子目录里也一样。例如 [ui/monitor.html](../src/ui/monitor.html) 通过下列标记引入 [asr/live.html](../src/asr/live.html)。

```html
<!-- include: asr/live.html -->
```

片段可以继续引用其他片段。组装后整页只能有一个 `{{version}}` 和一个模块入口 `recorder.js`。保持元素 ID 唯一，移动控件时一起核对 `for`、`popovertarget`、`aria-controls`、`aria-describedby` 和 `aria-labelledby` 的目标。

### CSS、脚本和资源

- **样式表**放在对应功能目录，把相对路径按层叠顺序加入 `CSS_FILES`。共用布局和主题变量放在顶层 `src/studio.css`。
- **页面模块**使用带 `.js` 后缀的相对路径静态导入，同步更新 `PAGE_MODULES`。自动检查会对照从 `recorder.js` 出发能找到的模块。
- **独立资源**在 `runtime_files()` 中登记，例如 AudioWorklet、识别 Worker 和第三方声明。移动文件时同步更新实际加载路径。扩展图标路径取自清单的 `icons`。
- **新增语言**只需按[国际化维护指南](i18n.md#新增一种语言)添加 JSON，构建脚本会自动发现。

## 常见问题

| 现象 | 先检查什么 |
| --- | --- |
| Chrome 提示找不到本地化文件，或页面只有骨架 | 确认加载的路径是 `dist/extension/`，且最近一次构建成功。 |
| 修改后界面没有变化 | 查看监听终端的错误，确认编辑的是 `src/`，再重新加载正确的扩展目录。加载 ZIP 解压副本时需要重新解压。 |
| 提示 `Missing source file` 或 `Circular HTML include` | 从报错路径回查引用，确认路径相对 `src/` 且没有循环。 |
| 页面模块清单检查失败 | 比对静态导入与 `PAGE_MODULES`，检查移动后残留的旧路径和未引用的模块。 |
| 单独运行 JavaScript 测试时报模块缺失 | 先构建，再运行对应测试。完整检查可直接执行 `python tools/check.py`。 |
