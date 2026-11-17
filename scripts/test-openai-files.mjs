import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let request = null;
const sandbox = {
  console,
  URL,
  Uint8Array,
  TextEncoder,
  Date,
  JSON,
  fetch: async (url, options) => {
    request = { url, options };
    if (options.method === "DELETE") {
      return {
        ok: true,
        status: 200,
        statusText: "OK",
      };
    }
    return {
      ok: true,
      status: 200,
      statusText: "OK",
      async text() {
        return JSON.stringify({
          id: "file-123",
          bytes: 1234,
          created_at: 123,
          filename: "mask.png",
          purpose: "vision",
        });
      },
    };
  },
  window: {
    Laziie: {
      utils: {
        base64ToUint8Array: () => new Uint8Array([1, 2, 3]),
        buildApiError: (status, statusText, body) => {
          const error = new Error(body || statusText);
          error.status = status;
          return error;
        },
      },
    },
  },
};
vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(root, "src/openai-files.js"), "utf8"),
  sandbox,
);
const files = sandbox.window.Laziie.openaiFiles;

const uploaded = await files.uploadFile({
  endpoint: "https://api.openai.com/v1/responses",
  apiKey: "test-key",
  base64: "AQID",
  mimeType: "image/png",
  filename: "mask.png",
});
assert.equal(
  request.url,
  "https://api.openai.com/v1/files",
);
assert.equal(request.options.headers.Authorization, "Bearer test-key");
assert.equal(
  request.options.headers["Content-Type"].startsWith(
    "multipart/form-data; boundary=",
  ),
  true,
);
assert.equal(request.options.body instanceof Uint8Array, true);
assert.equal(uploaded.id, "file-123");

const deleted = await files.deleteFile({
  endpoint: "https://api.openai.com/v1/responses",
  apiKey: "test-key",
  fileId: "file-123",
});
assert.equal(
  request.url,
  "https://api.openai.com/v1/files/file-123",
);
assert.equal(request.options.method, "DELETE");
assert.equal(deleted, true);

console.log("OpenAI Files API upload tests passed.");
