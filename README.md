# Callapic

Callapic 是一个基于 Photoshop UXP 的 AI 生图插件，通过调用生成式 AI 接口进行图片生成与编辑，支持自定义参数、多轮会话、本地会话历史和蒙版编辑。

## 功能特性

- 无需安装本地模型或引擎，对设备性能与空间无要求，开箱即用
- 内置多种提示词模板，可自由增删、编辑
- 使用选区、图层、当前文档或本地文件作为参考图，最多 5 张
- 支持宽高比、尺寸、输出格式、透明背景、思考等级、渲染质量等参数
- 支持多轮会话、会话历史记录管理、会话分支、生成结果预览、思考过程展示
- 支持使用 GPT-Image 模型上传蒙版编辑图像
- 生成结果可自动置入当前 Photoshop 文档，并按当前活动选区生成精确蒙版
- 集中管理 API 配置，支持按模型保存自定义默认参数、主题色、双接口模式（OpenAI 限定），拖拽模型标签可排序（生成页模型卡片与之同步）

## 环境要求

- Windows 10/11、macOS（理论上兼容但尚未实际测试）
- Adobe Photoshop 24.0 及更高版本
- Gemini / OpenAI 官方 API Key

## 快速开始

1. 下载并解压 [Release](https://github.com/AkkaLaziie/Callapic/releases) 中的压缩包（如果你安装了 Creative Cloud，也可下载 .ccx 文件双击打开，按提示安装）。
2. 将解压好的插件文件夹放入 Photoshop 的 `Plug-ins` 目录（通常位于软件安装目录下）。
3. 启动 Photoshop，点击顶部菜单栏—增效工具 ，选择 Callapic。
4. 在插件设置页新增模型，填写接口地址、API Key 和模型信息，并保存设置。
5. 返回生成页，输入提示词，选择模型和参数后点击生成。

## 许可与致谢 

本项目基于 [MIT](LICENSE) 开源。代码均由 DeepSeek-flash 模型通过 Codex 生成并迭代完善，部分界面布局与交互设计参考了 [星月AI](https://www.starmoonai.com/app/ps_plugin_ai) 的公开界面。

## 声明

本项目为独立第三方开源项目，与 Adobe、Google（Gemini）或 OpenAI 不存在隶属、合作、赞助或其他官方关联，也未获得其背书；相关产品名称和商标归各自权利人所有。
