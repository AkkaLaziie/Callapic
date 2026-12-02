import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  AbortController,
  URL,
  fetch: async () => {
    throw new Error("Network is not available in this test");
  },
  window: {
    Laziie: {
      constants: {
        PROTOCOLS: [
          {
            id: "gemini",
            authHeader: "x-goog-api-key",
            authPrefix: "",
          },
        ],
        DEFAULT_SETTINGS: { protocol: "gemini" },
        RETRY_COUNT: 0,
        RETRY_DELAY_MS: 0,
        OUTPUT_MIME: "image/jpeg",
        GEMINI_API_REVISION: "2026-05-20",
      },
      utils: {
        parseNumericInput: (value) => Number(value),
        detectImageMime: (base64, fallback) => fallback || "image/png",
        truncate: (value, size) => String(value || "").slice(0, size),
      },
      logger: {
        info: async () => {},
        warn: async () => {},
      },
    },
  },
};
vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(root, "src/gemini.js"), "utf8"),
  sandbox,
);
const gemini = sandbox.window.Laziie.gemini;

const finalImage = "F".repeat(160);
const thoughtImage = "T".repeat(160);
const result = gemini.parseInteractionResponse({
  id: "interaction-1",
  status: "completed",
  steps: [
    {
      type: "thought",
      signature: "signature",
      summary: [
        { type: "text", text: "先确定猫的姿态和冬日光线。" },
        {
          type: "image",
          mime_type: "image/png",
          data: thoughtImage,
        },
      ],
    },
    {
      type: "model_output",
      content: [
        {
          type: "image",
          mime_type: "image/jpeg",
          data: finalImage,
        },
      ],
    },
  ],
});

assert.equal(result.thoughtSummaries.length, 1);
assert.equal(result.thoughtSummaries[0], "先确定猫的姿态和冬日光线。");
assert.equal(result.thoughtImages.length, 1);
assert.equal(result.thoughtImages[0].base64, thoughtImage);
assert.equal(result.image.base64, finalImage);

const headers = gemini.buildHeaders({
  protocol: "gemini",
  apiKey: "test-key",
});
assert.equal(headers["x-goog-api-key"], "test-key");
assert.equal(headers["Api-Revision"], "2026-05-20");

const flashRequest = gemini.buildRequestBody({
  settings: {
    protocol: "gemini",
    model: "gemini-3.1-flash-image",
    thinkingLevel: "high",
    thinkingSummaries: "auto",
  },
  prompt: "生成一只猫",
});
assert.equal(flashRequest.body.generation_config.thinking_level, "high");
assert.equal(flashRequest.body.generation_config.thinking_summaries, "auto");
assert.equal(flashRequest.body.response_format.mime_type, "image/jpeg");
assert.equal(flashRequest.body.input[0].text, "生成一只猫");

const translucentRequest = gemini.buildRequestBody({
  settings: {
    protocol: "gemini",
    model: "gemini-3.1-flash-image",
  },
  prompt: "提取透明材质主体",
  mode: "translucent",
});
assert.equal(
  translucentRequest.body.input[0].text,
  "提取透明材质主体",
);

const nanoBananaRequest = gemini.buildRequestBody({
  settings: {
    protocol: "gemini",
    model: "gemini-nano-banana-2.1",
  },
  prompt: "生成一张透明背景贴纸",
});
assert.equal(nanoBananaRequest.body.response_format.mime_type, "image/jpeg");

const unknownModelRequest = gemini.buildRequestBody({
  settings: {
    protocol: "gemini",
    model: "custom-gemini-image-model",
    outputMime: "image/png",
  },
  prompt: "生成一张图",
});
assert.equal(unknownModelRequest.body.response_format.mime_type, "image/jpeg");

assert.equal(
  gemini.buildModelsUrl({
    endpoint:
      "https://generativelanguage.googleapis.com/v1beta/interactions",
    model: "models/gemini-nano-banana-2.1",
  }),
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1",
);

let modelRequest = null;
sandbox.fetch = async (url, options) => {
  modelRequest = { url, options };
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    text: async () =>
      JSON.stringify({
        name: "models/gemini-nano-banana-2.1",
        displayName: "Gemini Nano Banana 2.1",
      }),
  };
};
const validation = await gemini.testConnection({
  protocol: "gemini",
  endpoint: "https://generativelanguage.googleapis.com/v1beta/interactions",
  model: "gemini-nano-banana-2.1",
  apiKey: "test-key",
  timeoutMs: 30000,
});
assert.equal(
  modelRequest.url,
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1",
);
assert.equal(modelRequest.options.method, "GET");
assert.equal(modelRequest.options.body, undefined);
assert.equal(modelRequest.options.headers["x-goog-api-key"], "test-key");
assert.equal(validation.httpStatus, 200);
assert.equal(validation.status, "available");
assert.equal(validation.model, "models/gemini-nano-banana-2.1");

modelRequest = null;
sandbox.fetch = async (url, options) => {
  modelRequest = { url, options };
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    text: async () =>
      JSON.stringify({
        models: [
          {
            name: "models/gemini-3.1-flash-image",
            displayName: "Gemini 3.1 Flash Image",
          },
        ],
      }),
  };
};
const listed = await gemini.listModels({
  protocol: "gemini",
  endpoint:
    "https://generativelanguage.googleapis.com/v1beta/interactions",
  apiKey: "test-key",
  timeoutMs: 30000,
});
assert.equal(
  modelRequest.url,
  "https://generativelanguage.googleapis.com/v1beta/models",
);
assert.equal(listed.models[0].id, "gemini-3.1-flash-image");

console.log("Gemini thought parsing and request tests passed.");
