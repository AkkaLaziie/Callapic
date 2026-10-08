使用 Interactions API 确实能够解决重复传输大图和本地存储庞大上下文的问题。在 Interactions API 中，服务端会将对话的“步骤（Steps）”和上下文状态进行持久化存储。

要实现从多轮对话中的某一轮创建分支，核心原理是：记下目标轮次的 `interaction_id`，然后在新的请求中通过将 `previous_interaction_id` 指定为该 ID，服务端就会自动从那一点分叉出一段新的对话历史，而无需客户端重新发送之前传输过的参考图或文本。

### 代码实现示例（PS UXP 插件 / Node 环境）

下面是一段在 UXP 插件中通过 REST API 使用 Interactions API 实现在指定轮次创建分支的代码：

#### 1. 结构化插件本地的数据模型

插件本地只需维护一个简易的 UI 列表（或树形节点），保存每轮对话的 `id`（即 API 返回的 `interaction_id`），不需要保存大量的 Base64 图片或完整历史文本：

```javascript
// 插件本地只需要记录节点关系，而不需要缓存大文件/图片数据
let interactionTree = [
  { stepName: "轮次 1 (生成原始图)", id: "interaction-abc-111" },
  { stepName: "轮次 2 (修改为雪山背景)", id: "interaction-abc-222" },
  { stepName: "轮次 3 (戴上太阳眼镜)", id: "interaction-abc-333" }
];
```

#### 2. 发起分支请求的逻辑

当用户在 PS 插件界面上选择在“轮次 2”（ID 为 `interaction-abc-222`）创建分支并提出新指令时，直接把该 ID 作为 `previous_interaction_id` 传给 API：

```javascript
/**
 * 使用 Interactions API 发起分支请求
 * @param {string} modelId - 模型 ID，如 'gemini-3.1-flash-image'
 * @param {string} targetInteractionId - 需要创建分支的那个轮次的 interaction_id
 * @param {string} newPrompt - 用户的新指令
 */
async function createBranchWithInteractions(modelId, targetInteractionId, newPrompt) {
  const API_KEY = "YOUR_GEMINI_API_KEY"; // 建议安全存储或由用户在插件设置中填写
  const url = `https://generativelanguage.googleapis.com/v1beta/interactions?key=${API_KEY}`;

  // 构造 Request Body
  const requestBody = {
    model: modelId,
    // 指定上一步的 interaction_id 即可继承截至该节点的完整历史（包含历史参考图和文本）
    previous_interaction_id: targetInteractionId,
    // 默认 store 为 true，会自动将新一轮的交互结果存储在服务端
    store: true, 
    input: newPrompt
    /* 如果在新一轮中需要附加新的参考图（如修改选区/图层），可以在 input 或 parts 中传入 */
  };

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      throw new Error(`HTTP 错误! status: ${response.status}`);
    }

    const data = await response.json();
    
    // API 会返回一个新的 interaction 对象，其中包含当前分支节点的 ID
    const newInteractionId = data.id; 
    console.log("新分支创建成功，新 Interaction ID:", newInteractionId);
    
    return data;
  } catch (error) {
    console.error("分支生成失败:", error);
  }
}
```

#### 3. 插件 UI 中的实际调用

```javascript
// 示例：用户选择在第 2 轮分叉，换成“热带雨林”背景
async function handleUserBranchAction() {
  const selectedModel = "gemini-3.1-flash-image"; // 也可为 gemini-nano-banana-2.1 或 gemini-3-pro-image
  
  // 获取第 2 轮保存的 interaction_id
  const targetNode = interactionTree[1]; // 假设索引 1 代表第 2 轮
  const branchFromId = targetNode.id; // 'interaction-abc-222'
  
  const newPrompt = "不要雪山了，把背景换成热带雨林";

  // 发起请求
  const result = await createBranchWithInteractions(selectedModel, branchFromId, newPrompt);

  if (result) {
    // 渲染生成的新图像或响应
    renderModelOutput(result);

    // 将新的分支节点挂载到 UI 树中
    interactionTree.push({
      stepName: "分支：热带雨林背景",
      id: result.id, // 保存新生成的 interaction_id，供后续继续对话使用
      parentId: branchFromId
    });
  }
}
```