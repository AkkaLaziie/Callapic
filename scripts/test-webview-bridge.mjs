import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const hostMessages = [];
let messageListener = null;

const host = {
  postMessage(message) {
    hostMessages.push(message);
    if (message.method !== "bootstrap") return;
    queueMicrotask(() => {
      messageListener?.({
        data: {
          type: "laziie:rpc-result",
          protocol: 2,
          id: message.id,
          ok: true,
          result: { storage: {}, logs: [] },
        },
      });
    });
  },
};

const window = {
  uxpHost: host,
  addEventListener(type, listener) {
    if (type === "message") messageListener = listener;
  },
  Laziie: {
    logger: {
      ingest() {},
      ingestMany() {},
    },
  },
};

const document = {
  createElement() {
    const listeners = {};
    return {
      addEventListener(type, listener) {
        listeners[type] = listener;
        if (type === "load") queueMicrotask(listener);
      },
      set src(value) {
        this.value = value;
      },
    };
  },
  body: {
    appendChild() {},
    replaceChildren() {},
  },
};

const sandbox = {
  console,
  window,
  document,
  setTimeout,
  clearTimeout,
  queueMicrotask,
};

vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(root, "src/webview-bridge.js"), "utf8"),
  sandbox,
);

const bridge = window.Laziie.webviewBridge;
const progress = [];
const request = bridge.request(
  "asset:generate",
  { prompt: "progress test" },
  1000,
  (update) => progress.push(update),
);

await new Promise((resolve) => queueMicrotask(resolve));
const outbound = hostMessages.find(
  (message) =>
    message.type === "laziie:request-chunk" &&
    message.method === "asset:generate",
);
assert.ok(outbound, "asset generation request should reach the host");

messageListener({
  data: {
    type: "laziie:progress",
    protocol: 2,
    id: outbound.id,
    progress: {
      stage: "return-result",
      title: "返回结果",
      detail: "测试进度",
      progress: 58,
    },
  },
});
messageListener({
  data: {
    type: "laziie:rpc-result",
    protocol: 2,
    id: outbound.id,
    ok: true,
    result: { assetId: "progress-asset" },
  },
});

const result = await request;
assert.equal(result.assetId, "progress-asset");
assert.deepEqual(progress, [
  {
    stage: "return-result",
    title: "返回结果",
    detail: "测试进度",
    progress: 58,
  },
]);

console.log("WebView bridge progress tests passed.");
