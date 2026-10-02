# Vaegny AI

Vaegny AI 是一个面向 Photoshop UXP 的自用生图与修图插件。目前接入 Nano Banana 2（Gemini Interactions API，模型 ID：`gemini-3.1-flash-image`），GPT-Image 仅保留界面占位，模型 ID 为 `gpt-image-2.5-sunburst`。

## 已实现功能

- 自由生成、局部重绘、扩图、一键抠图、半透明抠图、移除物体、多参考合成。
- 参考图固定五个槽位，支持选区、可见图层、当前文档、本地多选上传和拖拽调序。
- 生成结果作为 Photoshop 智能对象置入；从选区生成且结果大于选区时，自动添加图层蒙版。
- 多轮会话：保留 Interactions API 的 `previous_interaction_id`，可继续当前会话并迭代图片。
- 输出参数：宽高比、512px / 1K / 2K / 4K、思考等级、思考过程、随机种子、停止序列、服务端保存、联网搜索、自动置入。
- 半透明抠图固定请求透明 PNG。
- 常驻底部日志坞，支持展开、折叠、拖拽调整高度、复制和清空。
- API 地址、API Key、模型 ID 和默认参数可在设置页修改；API Key 保存在本机安全存储中。

## 目录说明

- `manifest.json`：Photoshop UXP 插件清单。
- `index.html`：插件面板结构。
- `styles.css`：面板样式，优先使用“苹方-简”。
- `src/constants.js`：默认参数、协议、模式和输出选项。
- `src/gemini.js`：Gemini Interactions API 请求、参考图命名、图片解析和自动重试。
- `src/photoshop.js`：选区、图层、当前文档捕获，以及智能对象置入。
- `src/app.js`：面板交互、会话、日志和生成流程。
- `scripts/validate.mjs`：开发者静态自检脚本。

## 安装与调试

1. 使用 VS Code 的 `UXP Debugger` 扩展加载本目录。
2. 重新加载插件后，在 Vaegny AI 面板打开“设置”。
3. 填写 Gemini API Key，确认接口地址和模型 ID。
4. 返回“生成”，选择参考图和功能，输入提示词后点击“生成”。

VS Code 扩展的准确名称是 **UXP Debugger**。

## 参数说明

### 随机种子

随机种子用于控制生成结果的随机性。相同模型、提示词和参数下，填入相同种子通常能得到更接近的结果，便于重复测试。留空时由模型随机选择种子。

### 停止序列

停止序列是一组文本规则。模型生成文本时遇到其中任意一段就停止继续输出。当前功能固定要求只返回图片，因此在多数生图流程中影响很小。通常留空即可，只有接口要求限制文本输出时才需要配置。

### 单次请求超时

单次请求超时是指一次 HTTP 请求最多等待多久，不是重试间隔。当前网络错误、超时、HTTP 429 和 HTTP 5xx 会自动重试最多 5 次，每次间隔 15 秒，并在底部日志中记录每次重试。

## 鉴权与网络权限

- 设置页只选择协议，不再要求用户手填“鉴权请求头”和“鉴权前缀”。
- Gemini 协议会自动补充请求头 `x-goog-api-key`，不需要 `Bearer` 前缀。
- `manifest.json` 的 `requiredPermissions.network.domains` 不能删除。Photoshop UXP 会对网络请求做域名白名单校验，删除后 API 请求会被系统拦截。
- 如果以后更换 API 域名，需要把新域名加入该白名单并重新加载插件。

## 关于本地校验命令

`npm run validate` 是开发者自检命令，普通用户不需要执行。它只检查文件是否存在、JSON/JavaScript 语法是否正确、入口引用是否完整，不会验证真实 Photoshop API 行为或真实生成效果。

## 用户反馈与已知验证边界

本版本已通过静态语法和结构校验。选区捕获改为“原文档保存 Alpha 通道 -> 复制文档 -> 在副本上去选区并裁剪 -> 关闭副本不保存”，避免直接保存原文档导致弹窗或报错。智能对象置入、蒙版恢复和 UXP 真机速度仍需在 Photoshop 2026 中实际确认。
