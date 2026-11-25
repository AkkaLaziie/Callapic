# Laziie AI

Laziie AI 是一个运行在 Adobe Photoshop UXP 面板中的 AI 图像生成与编辑插件。它支持 Gemini Interactions API 和 OpenAI Images / Responses API，可将生成结果直接作为智能对象置入当前 Photoshop 文档。

## 主要功能

- 自由生成、局部重绘、扩图、抠图、移除物体和多参考合成
- 使用选区、图层、当前文档或本地文件作为参考图，最多支持 5 张
- 为 GPT-Image 模型提供独立蒙版工作流，可将 Photoshop 选区作为编辑蒙版
- 分别管理 API 连接、API Key 和模型配置
- 支持宽高比、尺寸、输出格式、背景、质量及高级参数
- 自动将结果置入 Photoshop，并可按选区生成蒙版
- 提供多轮会话、会话分支、置顶、重命名和结果预览
- 支持提示词预设、操作日志和本地设置持久化

## 环境要求

- Adobe Photoshop 27.0 或更高版本
- UXP Developer Tool
- 用于运行校验脚本的 Node.js 18 或更高版本
- 可访问 Gemini 或 OpenAI API 的网络环境

项目不需要打包或构建，插件会直接加载当前目录中的 `manifest.json`。

## 安装与使用

1. 启动 Photoshop，并打开 UXP Developer Tool。
2. 点击 **Add Plugin**，选择本项目的 `manifest.json`。
3. 点击 **Load** 加载插件，然后在 Photoshop 的 **窗口 > 插件** 中打开 **Laziie AI**。
4. 在插件设置页填写 API 地址、API Key 和模型信息，并保存设置。
5. 返回生成页，选择模式和参考图，输入提示词后点击 **生成**。

API Key 保存在本机 UXP secureStorage 中，不会写入项目文件。

## 开发校验

```powershell
npm run validate
npm test
node scripts/headless-check.mjs
```

`headless-check.mjs` 需要本机安装 Chrome，也可通过 `CHROME_PATH` 指定浏览器路径。

## 项目结构

- `index.html`：插件面板结构
- `styles.css`：面板样式
- `src/`：界面、API、会话、存储与 Photoshop 交互逻辑
- `scripts/`：校验、单元测试和无头浏览器测试
- `manifest.json`：UXP 插件清单与权限配置
