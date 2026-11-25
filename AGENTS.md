# 仓库维护指南

## 项目结构

本项目是一个无外部依赖的 Adobe Photoshop UXP 插件。`host.html` 是 Photoshop 宿主入口，`index.html` 和 `styles.css` 定义 WebView 面板。由浏览器加载的模块位于 `src/`：

- `host-*.js`：UXP 宿主、通信桥接以及文件和资源处理。
- `webview-*.js`：WebView 到宿主的适配层。
- 模型服务与共享状态模块，例如 `gemini.js`、`openai-*.js`、`models.js` 和 `sessions.js`。

Node.js 校验和测试工具位于 `scripts/`，运行时图标位于 `assets/`。`doc/` 包含被忽略的本地参考资料，不代表已发布行为。

## 构建

本项目没有打包器或编译构建步骤。使用 VSCode 扩展 UXP Debugger 将插件加载到 Photoshop，或将仓库文件夹复制到 Photoshop 的 `Plug-ins` 目录，然后从 Photoshop 菜单打开面板。

## 代码风格与命名约定

使用两个空格缩进、双引号、分号，以及多行字面量末尾逗号。运行时文件以传统脚本方式加载，并通过 `window.Laziie` 暴露 API；不要在 `src/` 中引入 ES 模块或仅限 Node.js 的 API。

变量、函数和 DOM ID 使用 `camelCase`，构造函数使用 `PascalCase`，CSS 选择器和文件名使用 `kebab-case`。优先使用具名函数和 `async`/`await`。项目未配置代码检查工具；请遵循周边代码风格并运行校验。

## 测试规范

测试使用 Node.js 的 `node:assert/strict`，未使用测试框架，也没有覆盖率门槛。测试文件命名为 `scripts/test-<module>.mjs`，必要时使用 `vm` 沙箱模拟 UXP/Photoshop API，并将新套件加入 `npm test`。

需要 Node.js 18 或更高版本。
```powershell
npm run validate                 # 检查清单、版本、文件引用和 JS 语法
npm test                         # 运行全部 Node 测试套件
node scripts/test-photoshop.mjs  # 运行单个测试套件
node scripts/headless-check.mjs  # 检查 WebView DOM 与布局（需要 Chrome；不能代表 UXP 实机表现）
```
先运行相关测试，再运行 `npm run validate` 和 `npm test`。修改 UI 时，还需运行无头 Chrome 检查，并验证受影响的各面板尺寸。使用 `$env:SHOTS="1"` 生成截图。

## 提交与拉取请求规范

使用简短、句式化的提交主题，例如 `Fix mask preview alignment` 或 `Add OpenAI file cleanup`。发布提交可使用 `Release 0.2.5 ...`。无关改动应分开提交。

每次小改动都暂存，较大改动默认提交，版本号只在用户要求或阶段性大改时更新。

拉取请求应概述行为变化、列出已运行的测试并关联相关 Issue。布局变更需附修改前后截图，并注明 Photoshop 和 API 模式的验证范围。

发布时，请确保 `package.json`、`manifest.json` 和 `src/constants.js` 中的版本号一致。

## 安全与配置

不要提交 API Key、`.env` 文件、日志或导出的会话数据。运行时密钥应保存在 UXP `secureStorage` 中。新增模型服务域名或文件权限时，必须在 `manifest.json` 中声明，并通过 `scripts/validate.mjs` 的校验。
