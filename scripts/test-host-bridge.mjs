import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const replies = [];
const progressMessages = [];
const messageListeners = [];
const view = {
  addEventListener() {},
  postMessage(message) {
    if (message?.type === "laziie:rpc-chunk") replies.push(message);
    if (message?.type === "laziie:progress") progressMessages.push(message);
  },
};
const sentUploads = [];
const deletedFiles = [];
const suppressedResizeGrippers = [];
let generatedParams = null;
let writtenDebugFile = null;
const importedDebugFile = {
  name: "import.json",
  async read(options) {
    assert.equal(options.format, "utf8");
    return "{\"laziie-studio.settings.v1\":\"{}\"}";
  },
};
const uxpStorage = {
  formats: { utf8: "utf8" },
  localFileSystem: {
    async getFileForSaving(suggestedName, options) {
      assert.equal(suggestedName, "export.json");
      assert.deepEqual(Array.from(options.types), ["json"]);
      return {
        name: suggestedName,
        async write(text, writeOptions) {
          assert.equal(writeOptions.format, "utf8");
          writtenDebugFile = text;
        },
      };
    },
    async getFileForOpening(options) {
      assert.deepEqual(Array.from(options.types), ["json", "txt"]);
      return importedDebugFile;
    },
  },
};

const sandbox = {
  console,
  require(moduleName) {
    assert.equal(moduleName, "photoshop");
    return {
      core: {
        suppressResizeGripper(options) {
          suppressedResizeGrippers.push(options);
        },
      },
    };
  },
  URL,
  setTimeout() {
    return 0;
  },
  document: {
    getElementById(id) {
      return id === "pluginWebview" ? view : null;
    },
  },
  window: {
    addEventListener(type, listener) {
      if (type === "message") messageListeners.push(listener);
    },
    Laziie: {
      constants: { VERSION: "test" },
      storage: {
        getUxpStorage: () => uxpStorage,
      },
      logger: {
        getAll: () => [],
        subscribe() {},
        info: async () => {},
        warn: async () => {},
        error: async () => {},
      },
      utils: {
        createPngThumbnail: async () =>
          "data:image/png;base64,bWFzay1wcmV2aWV3",
      },
      photoshop: {
        preparePlacementSelection: async () => ({
          documentId: 77,
          selectionBounds: {
            left: 10,
            top: 20,
            right: 30,
            bottom: 40,
          },
          selectionChannelName: "Callapic Placement Selection test",
        }),
        discardPlacementSelection: async (selection) => {
          assert.equal(
            selection.selectionChannelName,
            "Callapic Placement Selection test",
          );
          return true;
        },
        captureLocalEditPair: async (options) => {
          assert.equal(options.captureImage, false);
          return {
            image: null,
            mask: {
              base64: "mask-base64",
              width: 640,
              height: 480,
              mimeType: "image/png",
            },
            maskPreview: {
              base64: "mask-preview",
              width: 640,
              height: 480,
              mimeType: "image/png",
            },
            width: 640,
            height: 480,
            resized: false,
            documentId: 77,
            documentName: "test.psd",
            selectionBounds: { left: 10, top: 20, right: 300, bottom: 400 },
            selectionChannelName: "Callapic mask test",
          };
        },
        deleteLocalEditChannel: async () => true,
      },
      openaiFiles: {
        uploadFile: async (options) => {
          sentUploads.push(options.filename);
          return {
            id: options.filename.includes("mask")
              ? `mask-file-${sentUploads.length}`
              : `image-file-${sentUploads.length}`,
          };
        },
        deleteFile: async (options) => {
          deletedFiles.push(options.fileId);
          return true;
        },
      },
      assetManager: {
        compactAssets: async () => ({ removed: 0 }),
        generate: async (params) => {
          generatedParams = params;
          await params.onProgress?.({
            stage: "return-result",
            title: "返回结果",
            detail: "测试进度",
            progress: 58,
          });
          return {
            assetId: "result-asset",
            mimeType: "image/png",
            width: 1,
            height: 1,
          };
        },
      },
    },
  },
};
vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(rootDir, "src/host-bridge.js"), "utf8"),
  sandbox,
);
assert.equal(messageListeners.length, 1);
assert.equal(suppressedResizeGrippers.length, 1);
assert.equal(suppressedResizeGrippers[0].type, "panel");
assert.equal(suppressedResizeGrippers[0].target, "laziieStudioPanelV2");
assert.equal(suppressedResizeGrippers[0].value, true);

function callRpc(id, method, params) {
  const start = replies.length;
  messageListeners[0]({
    source: view,
    data: {
      type: "laziie:rpc",
      id,
      method,
      params,
    },
  });
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + 2000;
    const poll = () => {
      const reply = replies.slice(start).find((item) => item.id === id);
      if (reply) {
        if (!reply.ok) reject(new Error(reply.error));
        else resolve(JSON.parse(reply.chunk));
        return;
      }
      if (Date.now() >= deadline) {
        reject(new Error(`Timed out waiting for ${method}`));
        return;
      }
      setTimeoutReal(poll, 0);
    };
    poll();
  });
}

const setTimeoutReal = globalThis.setTimeout;
const exportedDebug = await callRpc("debug-export", "debug:exportFile", {
  fileName: "export.json",
  text: "{\"laziie-studio.settings.v1\":\"{}\"}",
});
assert.equal(exportedDebug.canceled, false);
assert.equal(
  writtenDebugFile,
  "{\"laziie-studio.settings.v1\":\"{}\"}",
);
const importedDebug = await callRpc(
  "debug-import",
  "debug:pickImportFile",
  {},
);
assert.equal(importedDebug.name, "import.json");
assert.equal(
  importedDebug.text,
  "{\"laziie-studio.settings.v1\":\"{}\"}",
);

const placementSelection = await callRpc(
  "prepare-placement-selection",
  "photoshop:preparePlacementSelection",
  {},
);
assert.equal(placementSelection.documentId, 77);
assert.equal(
  placementSelection.selectionChannelName,
  "Callapic Placement Selection test",
);
assert.equal(
  await callRpc(
    "discard-placement-selection",
    "photoshop:discardPlacementSelection",
    { selection: placementSelection },
  ),
  true,
);

const prepared = await callRpc("prepare", "openai:prepareLocalEdit", {
  targetWidth: 640,
  targetHeight: 480,
  settings: { apiKey: "must-not-upload-yet" },
});
assert.equal(prepared.width, 640);
assert.equal(prepared.height, 480);
assert.equal(
  prepared.maskPreviewDataUrl,
  "data:image/png;base64,mask-preview",
);
assert.match(prepared.maskCacheId, /^mask-/);
assert.equal(sentUploads.length, 0);

const responsesResult = await callRpc("responses", "asset:generate", {
  settings: {
    protocol: "openai",
    endpoint: "https://api.openai.com/v1/responses",
    apiKey: "test-key",
  },
  prompt: "masked edit",
  mode: "inpaint",
  sources: [
    {
      base64: "base-image",
      mimeType: "image/png",
      maskCacheId: prepared.maskCacheId,
    },
  ],
});
assert.equal(sentUploads.length, 2);
assert.equal(generatedParams.sources[0].maskFileId, "mask-file-2");
assert.equal(generatedParams.sources[0].fileId, "image-file-1");
assert.deepEqual(Array.from(responsesResult.maskFileIds), [
  "image-file-1",
  "mask-file-2",
]);
const responseProgress = progressMessages.filter(
  (item) => item.id === "responses",
);
assert.deepEqual(
  responseProgress.map((item) => item.progress.title),
  ["请求API", "返回结果"],
);

await callRpc("invalidate-files", "openai:invalidateLocalEditFiles", {
  maskCacheId: prepared.maskCacheId,
});
assert.equal(deletedFiles.length, 0);

await callRpc("responses-again", "asset:generate", {
  settings: {
    protocol: "openai",
    endpoint: "https://api.openai.com/v1/responses",
    apiKey: "test-key",
  },
  prompt: "masked edit again",
  mode: "inpaint",
  sources: [
    {
      base64: "base-image",
      mimeType: "image/png",
      maskCacheId: prepared.maskCacheId,
    },
  ],
});
assert.equal(sentUploads.length, 4);

await callRpc("flush-files", "openai:flushLocalEditCleanup", {
  maskCacheId: prepared.maskCacheId,
  settings: {
    endpoint: "https://api.openai.com/v1/responses",
    apiKey: "test-key",
  },
});
assert.deepEqual(deletedFiles.slice(0, 2), [
  "image-file-1",
  "mask-file-2",
]);

await callRpc("clear-files", "openai:clearLocalEditFiles", {
  maskCacheId: prepared.maskCacheId,
  settings: {
    endpoint: "https://api.openai.com/v1/responses",
    apiKey: "test-key",
  },
});
assert.deepEqual(deletedFiles.slice(2), [
  "image-file-3",
  "mask-file-4",
]);

const imagesMask = await callRpc("prepare-images", "openai:prepareLocalEdit", {
  targetWidth: 640,
  targetHeight: 480,
});
await callRpc("update-mask", "openai:updateLocalEditMask", {
  maskCacheId: imagesMask.maskCacheId,
  maskBase64: "normalized-mask-base64",
});
const uploadsBeforeImages = sentUploads.length;
await callRpc("images", "asset:generate", {
  settings: {
    protocol: "openai",
    endpoint: "https://api.openai.com/v1/images/generations",
    apiKey: "test-key",
  },
  prompt: "masked image edit",
  mode: "inpaint",
  sources: [
    {
      base64: "base-image",
      mimeType: "image/png",
      maskCacheId: imagesMask.maskCacheId,
    },
  ],
});
assert.equal(sentUploads.length, uploadsBeforeImages);
assert.equal(
  generatedParams.sources[0].maskBase64,
  "normalized-mask-base64",
);

await callRpc("clear-local", "openai:clearLocalEditCache", {
  maskCacheId: imagesMask.maskCacheId,
  deleteFiles: false,
});

console.log("Host bridge mask cache tests passed.");
