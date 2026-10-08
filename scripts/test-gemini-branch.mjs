const endpoint =
  process.env.GEMINI_INTERACTIONS_URL ||
  "https://generativelanguage.googleapis.com/v1beta/interactions";
const apiKey = process.env.GEMINI_API_KEY || "";
const model = process.env.GEMINI_IMAGE_MODEL || "gemini-3.1-flash-image";

const proxyConfigured = Boolean(
  process.env.HTTPS_PROXY ||
    process.env.https_proxy ||
    process.env.HTTP_PROXY ||
    process.env.http_proxy,
);
if (proxyConfigured && !process.execArgv.includes("--use-env-proxy")) {
  console.error(
    "检测到代理环境变量，但 Node 没有启用代理解析。请改用：node --use-env-proxy scripts/test-gemini-branch.mjs",
  );
  process.exit(1);
}

if (!apiKey) {
  console.error("缺少 GEMINI_API_KEY。");
  process.exit(1);
}

function buildPayload(previousInteractionId, label) {
  const payload = {
    model,
    store: true,
    response_format: {
      type: "image",
      mime_type: "image/jpeg",
      image_size: "512",
    },
    input: [
      {
        type: "text",
        text: `生成一张用于测试的简单图片。测试标识：${label}。不要文字，只返回图片。`,
      },
    ],
  };
  if (previousInteractionId) {
    payload.previous_interaction_id = previousInteractionId;
  }
  return payload;
}

async function request(payload) {
  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    const cause = error?.cause?.message || error?.cause?.code || "";
    throw new Error(`fetch failed${cause ? `: ${cause}` : ""}`);
  }
  const bodyText = await response.text();
  let data = null;
  try {
    data = JSON.parse(bodyText);
  } catch (error) {
    data = { raw: bodyText };
  }
  if (!response.ok) {
    const message =
      data?.error?.message ||
      data?.message ||
      data?.raw ||
      `HTTP ${response.status}`;
    throw new Error(`HTTP ${response.status}: ${message}`);
  }
  const interactionId = data?.id || data?.interaction_id || "";
  if (!interactionId) {
    throw new Error(`响应中没有 interaction id：${bodyText.slice(0, 500)}`);
  }
  return { interactionId, data };
}

async function main() {
  console.log(`Endpoint: ${endpoint}`);
  console.log(`Model: ${model}`);
  console.log("");

  const first = await request(buildPayload("", "A"));
  console.log(`A  原始轮次: ${first.interactionId}`);

  const second = await request(buildPayload(first.interactionId, "B"));
  console.log(`B  从 A 继续: ${second.interactionId}`);

  const branch = await request(buildPayload(first.interactionId, "C"));
  console.log(`C  再次从 A 分叉: ${branch.interactionId}`);

  const secondContinue = await request(buildPayload(second.interactionId, "B2"));
  console.log(`B2 从 B 继续: ${secondContinue.interactionId}`);

  const branchContinue = await request(buildPayload(branch.interactionId, "C2"));
  console.log(`C2 从 C 继续: ${branchContinue.interactionId}`);

  const ids = [
    first.interactionId,
    second.interactionId,
    branch.interactionId,
    secondContinue.interactionId,
    branchContinue.interactionId,
  ];
  const idsUnique = new Set(ids).size === ids.length;

  console.log("");
  console.log(`分支创建成功: yes`);
  console.log(`两条链独立继续成功: yes`);
  console.log(`所有 interaction id 唯一: ${idsUnique ? "yes" : "no"}`);
}

main().catch((error) => {
  console.error("");
  console.error("测试失败：");
  console.error(error.message);
  process.exit(1);
});
