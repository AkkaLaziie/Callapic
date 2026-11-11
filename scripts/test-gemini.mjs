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

const request = gemini.buildRequestBody({
  settings: {
    protocol: "gemini",
    model: "gemini-3.1-flash-image",
    thinkingLevel: "high",
    thinkingSummaries: "auto",
  },
  prompt: "生成一只猫",
});
assert.equal(request.body.generation_config.thinking_level, "high");
assert.equal(request.body.generation_config.thinking_summaries, "auto");
assert.equal(
  request.body.input[0].text.includes(
    "只返回最终图片，不要返回解释、Markdown、代码块或多余文字。",
  ),
  false,
);

const transparentRequest = gemini.buildRequestBody({
  settings: {
    protocol: "gemini",
    model: "gemini-3.1-flash-image",
    thinkingLevel: "high",
    thinkingSummaries: "auto",
    outputMime: "image/jpeg",
  },
  prompt: "抠出人物",
  mode: "translucent",
  modeInstruction: "保留真实的透明层次。",
});
assert.equal(transparentRequest.body.response_format.mime_type, "image/png");
assert.equal(
  transparentRequest.body.input[0].text.includes("透明背景 PNG"),
  true,
);

console.log("Gemini thought parsing and request tests passed.");
