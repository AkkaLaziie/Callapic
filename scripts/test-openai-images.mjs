import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sandbox = {
  console,
  URL,
  Uint8Array,
  Blob,
  FormData,
  fetch: async () => {
    throw new Error("Network is not available in this test");
  },
  window: {
    Laziie: {
      constants: {},
      utils: {
        detectImageMime: (value, fallback) => fallback || "image/png",
        base64ToUint8Array: () => new Uint8Array([1, 2, 3]),
        buildApiError: (status, statusText, body) => {
          const error = new Error(body || statusText);
          error.status = status;
          return error;
        },
        sleep: async () => {},
      },
      logger: { warn: async () => {} },
      openaiResponses: {
        resolveOutputSize: () => "1536x864",
      },
    },
  },
};
vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(root, "src/openai-images.js"), "utf8"),
  sandbox,
);
const images = sandbox.window.Laziie.openaiImages;

const body = images.buildRequestBody({
  settings: {
    model: "gpt-image-2.6-sunburst",
    quality: "high",
    background: "auto",
    outputFormat: "png",
  },
  prompt: "生成一张图",
  mode: "free",
  sources: [],
});
assert.equal(body.model, "gpt-image-2.6-sunburst");
assert.equal(body.prompt, "生成一张图");
assert.equal(body.size, "1536x864");
assert.equal(body.n, 1);
assert.equal(
  images.editEndpoint(
    "https://api.openai.com/v1/images/generations",
  ),
  "https://api.openai.com/v1/images/edits",
);
const editForm = images.buildEditForm({
  settings: {
    model: "gpt-image-2.6-sunburst",
    quality: "high",
    background: "auto",
    outputFormat: "png",
  },
  prompt: "让背景变成蓝色",
  mode: "inpaint",
  sources: [
    {
      base64: "A".repeat(160),
      maskBase64: "B".repeat(160),
      mimeType: "image/png",
    },
    { base64: "B".repeat(160), mimeType: "image/png" },
  ],
});
assert.equal(editForm.get("prompt"), "让背景变成蓝色");
assert.equal(editForm.getAll("image[]").length, 2);
assert.equal(editForm.get("mask") instanceof Blob, true);

const parsed = images.parseResponse({
  data: [
    {
      b64_json: "A".repeat(160),
      revised_prompt: "revised",
    },
  ],
});
assert.equal(parsed.image.base64.length, 160);
assert.equal(parsed.revisedPrompt, "revised");

console.log("OpenAI Images API request tests passed.");
