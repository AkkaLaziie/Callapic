# Laziie AI

Laziie AI 是一个运行在 Adobe Photoshop UXP 面板中的 AI 图像生成与编辑插件。它适配 Gemini Interactions API 和 OpenAI Images / Responses API，并支持多种参数，让生成结果更加可控。

## 主要功能

- 内置多种提示词预设，可自由删改
- 使用选区、图层、当前文档或本地文件作为参考图，最多 5 张
- 支持宽高比、尺寸、输出格式、透明背景、渲染质量等参数，以及高级参数
- 支持多轮会话、会话历史记录、会话分支、结果预览
- GPT-Image 模型支持蒙版编辑
- 可将生成结果直接作为智能对象置入当前 Photoshop 文档，并按当前活动选区生成蒙版

## 环境要求

- Adobe Photoshop 27.0 或更高版本（低版本理论上也兼容，但未经测试）
- 可访问 Gemini 或 OpenAI API 的网络环境

## 安装与使用

1. 下载并解压 Release。
2. 将解压好的插件文件夹放入 Photoshop 的 `Plug-ins` 目录（通常位于安装目录下）。
3. 启动 Photoshop，点击顶部菜单栏—增效工具 ，选择 Laziie AI。
4. 在插件设置页填写接口地址、API Key 和模型信息，并保存设置。
5. 返回生成页，输入提示词，选择模型和参数后点击生成。



API Key 保存在本机 UXP secureStorage 中，不会写入项目文件。
