import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sandbox = {
  console,
  URL,
  AbortController,
  setTimeout,
  clearTimeout,
  Promise,
  fetch: async () => {
    throw new Error("Network is not available in this test");
  },
  window: {
    Laziie: {
      constants: {
        PROTOCOLS: [
          {
            id: "openai",
            authHeader: "Authorization",
            authPrefix: "Bearer ",
          },
        ],
        GPT_IMAGE_26: "gpt-image-2.6-sunburst",
        OPENAI_CONTROLLER_MODEL: "gpt-6-astra",
        OPENAI_IMAGE_URL:
          "https://api.openai.com/v1/images/generations",
        OPENAI_RESPONSES_URL:
          "https://api.openai.com/v1/responses",
      },
      utils: {
        detectImageMime: (value, fallback) => fallback || "image/png",
        truncate: (value, length) => String(value || "").slice(0, length),
        buildApiError: (status, statusText, body) => {
          const error = new Error(body || statusText);
          error.status = status;
          return error;
        },
        sleep: async () => {},
      },
      logger: {
        warn: async () => {},
      },
    },
  },
};
vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(root, "src/openai-responses.js"), "utf8"),
  sandbox,
);
const responses = sandbox.window.Laziie.openaiResponses;

assert.equal(responses.resolveOutputSize({ imageSize: "auto" }), "auto");
assert.equal(
  responses.resolveApiSelection(
    {
      protocol: "openai",
      openaiApiMode: "auto",
      imagesEndpoint: "https://api.openai.com/v1/images/generations",
      responsesEndpoint: "https://api.openai.com/v1/responses",
    },
    "single",
  ).apiUsed,
  "images",
);
assert.equal(
  responses.resolveApiSelection(
    {
      protocol: "openai",
      openaiApiMode: "auto",
      imagesEndpoint: "https://api.openai.com/v1/images/generations",
      responsesEndpoint: "https://api.openai.com/v1/responses",
    },
    "multi",
  ).apiUsed,
  "responses",
);
assert.equal(
  responses.resolveOutputSize({
    imageSize: "1K",
    aspectRatio: "1:1",
  }),
  "1024x1024",
);
assert.equal(
  responses.resolveOutputSize({
    imageSize: "1K",
    aspectRatio: "1:1",
    customOutputSize: "1536x864",
  }),
  "1536x864",
);
assert.throws(
  () => responses.parseCustomSize("1000x1000"),
  /16 的倍数/,
);
assert.throws(
  () => responses.parseCustomSize("512x512"),
  /总像素不能少于/,
);
assert.throws(
  () => responses.parseCustomSize("5008x1008"),
  /单边不能超过/,
);

const request = responses.buildRequestBody({
  settings: {
    protocol: "openai",
    model: "gpt-image-2.6-sunburst",
    controllerModel: "gpt-6-astra",
    imageSize: "auto",
    quality: "high",
    complexity: "medium",
    background: "auto",
    outputFormat: "png",
    store: true,
  },
  prompt: "修改选中区域",
  mode: "inpaint",
  sources: [
    {
      slotName: "文档",
      fileId: "file-image",
      maskFileId: "file-mask",
    },
  ],
  previousResponseId: "resp-parent",
});

assert.equal(request.body.model, "gpt-6-astra");
assert.equal(
  request.body.tools[0].model,
  "gpt-image-2.6-sunburst",
);
assert.equal(request.body.tools[0].action, "edit");
assert.equal(request.body.tools[0].size, "auto");
assert.equal(request.body.tools[0].quality, "high");
assert.equal(request.body.tools[0].complexity, "medium");
assert.equal(
  request.body.input[0].content[0].text,
  "修改选中区域",
);
assert.equal(
  request.body.tools[0].input_image_mask.file_id,
  "file-mask",
);
assert.equal(request.body.previous_response_id, "resp-parent");
assert.equal(
  request.body.input[0].content.find(
    (item) => item.type === "input_image",
  ).file_id,
  "file-image",
);

const request25 = responses.buildRequestBody({
  settings: {
    model: "gpt-image-2.5-sunburst",
    imageSize: "1K",
    aspectRatio: "16:9",
    customOutputSize: "",
    quality: "auto",
    background: "transparent",
    outputFormat: "jpeg",
  },
  prompt: "抠图",
  mode: "cutout",
  sources: [
    {
      base64: "A".repeat(160),
      mimeType: "image/png",
    },
  ],
});
assert.equal(request25.body.tools[0].complexity, undefined);
assert.equal(request25.body.tools[0].background, "transparent");
assert.equal(request25.body.tools[0].output_format, "png");
assert.notEqual(request25.body.tools[0].size, "auto");
assert.equal(request25.body.input[0].content[0].text, "抠图");

const parsed = responses.parseResponse({
  id: "resp-image",
  status: "completed",
  output: [
    {
      id: "ig-1",
      type: "image_generation_call",
      status: "completed",
      revised_prompt: "a precise edit",
      result: "A".repeat(200),
    },
  ],
  usage: { total_tokens: 10 },
});
assert.equal(parsed.interactionId, "resp-image");
assert.equal(parsed.image.base64.length, 200);
assert.equal(parsed.revisedPrompt, "a precise edit");

assert.equal(
  responses.modelsUrl("https://api.openai.com/v1/responses"),
  "https://api.openai.com/v1/models",
);

let modelRequest = null;
sandbox.fetch = async (url, options) => {
  modelRequest = { url, options };
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    async text() {
      return JSON.stringify({
        data: [
          {
            id: "gpt-image-2.6-sunburst",
            owned_by: "openai",
          },
        ],
      });
    },
  };
};
const listed = await responses.listModels({
  endpoint: "https://api.openai.com/v1/responses",
  apiKey: "test-key",
  timeoutMs: 30000,
});
assert.equal(modelRequest.url, "https://api.openai.com/v1/models");
assert.equal(
  modelRequest.options.headers.Authorization,
  "Bearer test-key",
);
assert.equal(listed.models[0].id, "gpt-image-2.6-sunburst");

console.log("OpenAI Responses request and parsing tests passed.");
