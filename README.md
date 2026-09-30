# Vaegny AI

Vaegny AI 是一个自用的 Photoshop UXP 面板，当前重点接入 Nano Banana 2，模型 ID 为 `gemini-3.1-flash-image`。GPT-Image 目前只保留界面占位，模型 ID 为 `gpt-image-2.5-sunburst`，没有后端请求。

## 已实现功能

- 从当前文档、选中图层、选区、本地图片获取参考图。
- 单次最多 5 张参考图。
- 局部重绘、扩图、一键抠图、半透明物体抠图、移除物体、多参考合成。
- 多轮图片迭代。每轮记录服务端返回的 `interaction.id`，下一轮以 `previous_interaction_id` 继续会话。
- 输出仅请求图片。抠图和半透明抠图会固定请求 PNG，并尽可能保留透明通道。
- 生成结果作为智能对象置入 Photoshop。
- 从选区获取参考图时，如果返回图片大于选区，会自动尝试添加图层蒙版。
- 可修改 API 地址、API Key、鉴权方式、模型 ID、请求头、超时时间及默认生成参数。
- API Key 优先使用 UXP secure storage，保存失败时退回插件本地存储。
- 本地会话历史、缩略图、运行日志。
- 官方 Interactions API 图片参数：`response_format`、`generation_config`、`tools`、`store` 等。

## 安装到 Photoshop

1. 打开 Photoshop 2026。
2. 打开 VS Code 里的 UXP Debugger。
3. 选择 `Add Plugin`，加载 `D:\ps-ai-plugin\manifest.json`。
4. 在 UXP Debugger 里执行 `Load`。
5. 在 Photoshop 的 `插件` 菜单打开 `Vaegny AI` 面板。
6. 进入“设置”，填入 Gemini API Key，确认接口地址：
   `https://generativelanguage.googleapis.com/v1beta/interactions`
7. 保存设置后回到“生成”页使用。

## 推荐工作流

### 局部重绘

1. 在 Photoshop 中建立选区。
2. 点击“选区”，把选区加入参考图。
3. 选择“局部重绘”，填写修改要求。
4. 生成后，结果会置入原文档。
5. 如果返回图片大于选区，插件会尝试自动添加蒙版。

### 半透明物体抠图

1. 选择“半透明抠图”。
2. 添加原图作为参考。
3. 生成后会请求透明 PNG，并保留玻璃、烟雾、水、头发等透明层次。
4. 如果接口返回 JPEG，插件会提示透明通道可能不可用。

### 多参考合成

1. 添加最多 5 张参考图。
2. 选择“多参考合成”。
3. 在提示词中说明每张图的用途、主体优先级和期望风格。

### 多轮迭代

1. 第一次生成后保持“继续当前会话”开启。
2. 输入修改要求，再次点击“生成”。
3. 插件会把上一轮 `interaction.id` 作为 `previous_interaction_id` 发送。
4. 新添加的参考图会随本轮请求一起发送；已经发送过的参考图不会重复上传。
5. 需要从头开始时点击“新会话”。

## 参数说明

- `宽高比`：默认 `auto`。其他值按官方文档提供。
- `图片大小`：`512`、`1K`、`2K`、`4K`。界面显示为 `512px`，请求发送官方值 `512`。
- `思考等级`：图片模型提供 `minimal`、`high`。默认使用 `high`。
- `思考摘要`：`none` 或 `auto`。这里请求的是摘要，不是模型原始思维链。
- `联网搜索`：发送 `tools: [{ "type": "google_search" }]`。
- `服务端保存`：对应 `store`。多轮会话需要保持开启。
- `随机种子`、`最大输出 tokens`、`停止序列`：对应 `generation_config` 字段。
- `随机种子`：控制生成起点的数字。相同种子、相同提示词和参数时，结果更容易接近；留空则由服务端随机选择。
- `停止序列`：模型遇到指定文本后停止继续生成。图像生成通常不需要填写，建议保持空白。

## 自定义接口

设置页可以修改接口地址和鉴权请求头。但 UXP 插件会受 `manifest.json` 网络权限限制。如果换成其他域名，需要把该域名加入：

这层限制不能完全删除。UXP 出于安全原因只允许访问清单中声明的域名；如果删除网络权限，默认 Gemini 接口也会无法请求。使用默认接口时不需要修改，只有更换域名时才需要添加。

```json
"requiredPermissions": {
  "network": {
    "domains": [
      "https://generativelanguage.googleapis.com",
      "https://你的域名"
    ]
  }
}
```

修改后需要在 UXP Debugger 中重新加载插件。

## 日志

日志会写入：

- 插件本地存储，供“日志”页显示。
- Photoshop 插件数据目录下的 `vaegny-ai.log`。

日志不会记录 API Key、完整请求 body 或图片 Base64。

## 开发者自检（普通使用不需要）

```powershell
npm run validate
```

该命令会检查 JSON、必需文件、HTML 引用和所有 JavaScript 文件语法。完整 API 生成与 Photoshop 图层操作仍需要在 Photoshop 里用真实文档和 API Key 验证。

这是开发者自检命令，普通安装和使用插件不需要执行。它不会代替真实 API 和 Photoshop 运行测试。

## 目录结构

```text
.
├── manifest.json
├── index.html
├── styles.css
├── src
│   ├── app.js
│   ├── constants.js
│   ├── gemini.js
│   ├── logger.js
│   ├── photoshop.js
│   ├── sessions.js
│   ├── storage.js
│   └── utils.js
└── scripts
    └── validate.mjs
```

## 已知边界

- GPT-Image 只有 UI 占位，点击生成不会调用 GPT。
- Gemini 当前官方参考表对 `ImageResponseFormat.mime_type` 只列出 `image/jpeg`，但官方示例又使用了 `image/png`。插件默认请求 PNG；普通模式若被接口拒绝，会自动以 JPEG 兼容模式重试。抠图和半透明抠图不会用 JPEG 重试。
- Photoshop 智能对象置入、选区蒙版、图层可见性切换必须用真实 Photoshop 运行时验证。不同 UXP 小版本可能对批量动作描述符有细微差异。
- 自定义接口若不是 Google Interactions API 兼容格式，需要另写适配器。
