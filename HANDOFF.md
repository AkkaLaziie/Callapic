# Vaegny AI 交接文档

## 1. 当前基线

- 项目目录：`D:\ps-ai-plugin`
- 当前提交：`2b2b37d Add interactive session sample and switch output to JPEG`
- 插件版本：`v0.1.0`
- 上一条提交：`a1f218f Refine history and reference controls`

## 2. 项目定位

这是一个自用的 Photoshop UXP 插件，用于调用生图 API，在 Photoshop 中完成生成、参考图合成、局部修改和结果置入。

当前目标模型：

- 主模型：Nano Banana 2
- 模型 ID：`gemini-3.1-flash-image`
- API：Gemini Interactions API
- 默认接口：`https://generativelanguage.googleapis.com/v1beta/interactions`
- GPT-Image 目前只是 UI 占位，没有后端接入

## 3. 技术结构

主要文件：

- `index.html`：插件页面结构
- `styles.css`：全部 UI 样式
- `src/app.js`：主界面逻辑、生成流程、历史页、预设、设置
- `src/constants.js`：默认配置、枚举、存储 key
- `src/gemini.js`：Gemini Interactions API 请求、重试、返回图片解析
- `src/photoshop.js`：Photoshop UXP 交互，获取文档、图层、选区、置入结果
- `src/sessions.js`：当前会话存储，仍是旧版扁平结构
- `src/presets.js`：提示词预设存储
- `src/storage.js`：设置和 API Key 存储
- `src/logger.js`：日志和日志持久化
- `src/utils.js`：通用工具
- `scripts/validate.mjs`：必填文件和语法校验
- `doc/a.jpg`、`doc/b.jpg`、`doc/b2.jpg`、`doc/c.jpg`、`doc/c2.jpg`：历史页交互样例图片

## 4. 当前已实现功能

### 生成页

- 七种功能模式：
  - 自由生成
  - 局部重绘
  - 扩图
  - 一键抠图
  - 半透明抠图
  - 移除物体
  - 多参考合成
- 最多 5 张参考图
- 参考图来源：
  - 选区
  - 图层
  - 当前文档
  - 本地上传
- 参考图可拖拽排序、单独删除、全部清空
- 提示词输入和字数限制
- 模型选择 UI
- 输出参数：
  - 宽高比两行布局及窄屏翻页
  - 图片大小：`512`、`1K`、`2K`、`4K`
  - 思考强度：`minimal`、`high`
  - 思考过程：关闭、展示
- 高级参数：
  - 随机种子
  - 最大输出 tokens
  - 停止序列
  - 联网搜索
  - 服务端保存
  - 自动置入
- 生成结果可作为智能对象置入 Photoshop
- 从选区获取图片时，结果尺寸大于选区会尝试自动加蒙版

### 输出格式

- 当前全局输出 MIME 为 `image/jpeg`
- API 实测该接口的 `response_format.mime_type` 只接受 `image/jpeg`
- 真正的 PNG 透明通道输出尚未解决，一键抠图和半透明抠图目前无法得到真实透明 PNG。此问题留待日后讨论

### 设置页

- 接口地址
- API Key
- 模型 ID
- 超时时间
- 默认宽高比、图片大小、思考强度、思考过程
- 自定义请求头 JSON
- 自动重试固定为 5 次、间隔 15 秒
- API Key 使用 UXP secureStorage，浏览器调试时回退到 localStorage

### 提示词预设

- 初始 6 条预设
- 新增、编辑、删除、应用
- 初始预设覆盖提醒
- `不再提醒` 逻辑
- 初始预设标题和提示词覆盖已支持，并兼容旧数据
- 顶部预设按钮会同步初始预设标题

### 日志

- 常驻底部日志 Dock
- 默认折叠，可展开、拖拽调整高度
- 支持复制和清空
- API 请求、重试、参考图、设置保存、会话操作都会写入日志

### 会话历史

当前版本只有基础能力：

- 会话列表
- 新建空会话
- 清空历史
- 删除单个会话
- 会话卡片显示轮数和缩略图
- 历史页有一张可展开的交互样例卡片，仅作为前端调试样例，不接后端
- 样例使用 `doc/a.jpg`、`b.jpg`、`b2.jpg`、`c.jpg`、`c2.jpg`
- 样例展示真实分支测试关系：
  - A
  - B 从 A 继续
  - C 从 A 分叉
  - B2 从 B 继续
  - C2 从 C 继续

## 5. API 分支测试结论

`scripts/test-gemini-branch.mjs` 已经用于真实接口测试。

测试结果确认：

- 同一个旧 `interaction_id` 可以再次作为 `previous_interaction_id`
- 从 A 创建 B
- 再从 A 创建 C
- B2 可以从 B 继续
- C2 可以从 C 继续
- 所有 interaction id 唯一

因此 Gemini Interactions API 支持真正的服务端分支。

测试脚本运行方式：

```powershell
cd D:\ps-ai-plugin
$env:HTTPS_PROXY = "http://127.0.0.1:7897"
$env:GEMINI_API_KEY = Read-Host "Gemini API Key"
node --use-env-proxy scripts/test-gemini-branch.mjs
Remove-Item Env:GEMINI_API_KEY
```

注意：Node 24 的内置 `fetch` 不会自动读取 `HTTPS_PROXY`，必须加 `--use-env-proxy`。


## 6. 下一阶段任务入口

下一阶段主要任务以下列文件为准：

- `doc/会话设计方案.md`

该文件描述完整的目标交互和数据模型，本轮没有将该方案写入交接文档。

建议实现顺序：

1. 先重构 `src/sessions.js`
2. 再改 `src/constants.js` 的持久化 key
3. 再改 `index.html` 的 Dock 和历史页结构
4. 再改 `src/app.js` 的行为逻辑
5. 最后改 `styles.css`
6. 每一阶段都用无头 Chrome 做 DOM 和交互校验
7. 最后用 UXP Debugger 在 Photoshop 中实测（暂时跳过此步骤）

## 7. 开发校验命令

```powershell
node --check src\app.js
node --check src\gemini.js
node --check src\sessions.js
node --check src\presets.js
npm run validate
```

浏览器调试文件：

- `file:///D:/ps-ai-plugin/index.html`

Photoshop 调试：

- 使用 VS Code 中的 UXP Debugger
- `.vscode/` 只用于本机调试，不要提交

## 8. 仓库状态原则

- 不要提交 `.vscode/`
- 不要擅自删除 `doc/`、`scripts/ `中的文档和测试脚本
- 提交前必须确认 `.vscode/` 没有进入暂存区
- 每次更改均做 Git 提交，除非用户要求不提交
- 每次提交默认不更新版本号，除非完成了阶段性功能/有较大篇幅修改/用户要求更新