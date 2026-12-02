import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const INDEX_KEY = "laziie-studio.asset-index.v1";
const storageValues = new Map();
const files = new Map();
const calls = {
  placedImage: null,
  revealedFile: null,
};
let thumbnailCalls = 0;

function createFakeFile(name) {
  const file = {
    name,
    nativePath: `C:\\plugin-data\\assets\\${name}`,
    deleted: false,
    bytes: null,
    async write(buffer) {
      this.bytes = buffer;
    },
    async read() {
      return this.bytes || new ArrayBuffer(3);
    },
    async delete() {
      this.deleted = true;
      files.delete(name);
    },
  };
  files.set(name, file);
  return file;
}

const assetsFolder = {
  async getEntry(name) {
    const file = files.get(name);
    if (!file || file.deleted) throw new Error("Missing entry");
    return file;
  },
  async createFile(name) {
    return createFakeFile(name);
  },
};

const sandbox = {
  console,
  ArrayBuffer,
  Uint8Array,
  Date,
  Math,
  Promise,
  JSON,
  localStorage: {
    getItem: (key) => storageValues.get(key) || null,
    setItem: (key, value) => storageValues.set(key, String(value)),
  },
  require(name) {
    if (name !== "uxp") throw new Error(`Unexpected module: ${name}`);
    return {
      storage: {
        formats: { binary: "binary" },
        localFileSystem: {
          getDataFolder: async () => ({
            async getEntry() {
              return assetsFolder;
            },
          }),
        },
      },
    };
  },
  window: {
    Laziie: {
      constants: {
        STORAGE_KEYS: { settings: "settings" },
        DEFAULT_SETTINGS: {
          assetMaxAgeDays: 30,
          assetMaxTotalMB: 500,
        },
      },
      utils: {
        base64ToUint8Array: () => new Uint8Array([1, 2, 3]),
        arrayBufferToBase64: () => "AQID",
        createThumbnail: async () => {
          thumbnailCalls += 1;
          return "data:image/jpeg;base64,PREVIEW";
        },
        getImageDimensions: async () => ({ width: 1024, height: 768 }),
        stripDataUrlPrefix: (value) => {
          const match = String(value).match(/^data:([^;,]+);base64,(.*)$/);
          return match
            ? { mimeType: match[1], base64: match[2] }
            : { mimeType: "", base64: String(value) };
        },
      },
      logger: {
        info: async () => {},
        warn: async () => {},
        error: async () => {},
      },
      gemini: {
        generate: async () => ({
          interactionId: "interaction-asset-test",
          status: "completed",
          image: {
            base64: "RklOQUw=",
            mimeType: "image/jpeg",
          },
          thoughtImages: [
            {
              base64: "VEhPVUdIVA==",
              mimeType: "image/png",
            },
          ],
          thoughtSummaries: ["测试思考摘要"],
          usage: { total_tokens: 10 },
        }),
      },
      photoshop: {
        placeImage: async (image, options) => {
          calls.placedImage = { image, options };
          return { placed: true };
        },
        revealFile: async (file) => {
          calls.revealedFile = file;
          return true;
        },
      },
    },
  },
};

storageValues.set(
  INDEX_KEY,
  JSON.stringify([
    {
      assetId: "old-asset",
      fileName: "old-asset.jpg",
      kind: "result",
      mimeType: "image/jpeg",
      createdAt: 1,
      lastAccessAt: 1,
      sizeBytes: 10,
    },
  ]),
);
const oldFile = createFakeFile("old-asset.jpg");

vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(root, "src/host-assets.js"), "utf8"),
  sandbox,
);
const assets = sandbox.window.Laziie.assetManager;

const progress = [];
const result = await assets.generate({
  settings: { model: "gemini-test" },
  prompt: "测试",
  onProgress: (update) => progress.push(update),
});
assert.equal(result.interactionId, "interaction-asset-test");
assert.equal(result.width, 1024);
assert.equal(result.height, 768);
assert.equal(result.previewDataUrl, "");
assert.equal(result.thoughtAssets.length, 1);
assert.equal(result.thoughtAssets[0].previewDataUrl, "");
assert.equal(thumbnailCalls, 0);
assert.deepEqual(
  progress.map((item) => item.stage),
  ["request-api", "return-result", "save-image", "prepare-preview"],
);
assert.equal(JSON.stringify(result).includes("RklOQUw="), false);
assert.equal(JSON.stringify(result).includes("VEhPVUdIVA=="), false);
assert.equal(oldFile.deleted, true);
const persistedIndex = storageValues.get(INDEX_KEY);
assert.equal(persistedIndex.includes("RklOQUw="), false);
assert.equal(persistedIndex.includes("PREVIEW"), false);

const filesBeforeDuplicate = files.size;
const duplicate = await assets.saveImageAsset("RklOQUw=", "image/jpeg", {
  kind: "result",
  interactionId: "duplicate-interaction",
});
assert.equal(duplicate.entry.assetId, result.assetId);
assert.equal(files.size, filesBeforeDuplicate);

const data = await assets.getAssetDataUrl(result.assetId);
assert.equal(data.dataUrl, "data:image/jpeg;base64,AQID");

await assets.placeAsset(result.assetId, { targetDocumentId: 42 });
assert.equal(calls.placedImage.image.file.name.endsWith(".jpg"), true);
assert.equal("base64" in calls.placedImage.image, false);

await assets.revealAsset(result.assetId);
assert.equal(calls.revealedFile.nativePath.includes("assets"), true);

const imported = await assets.importDataUrl(
  "data:image/jpeg;base64,QUJD",
  { interactionId: "legacy-interaction" },
);
assert.equal(imported.mimeType, "image/jpeg");
assert.equal(imported.width, 1024);
assert.equal(imported.previewDataUrl, "data:image/jpeg;base64,PREVIEW");

sandbox.window.Laziie.utils.createThumbnail = async () => {
  throw new Error("thumbnail failed");
};
const importedWithoutPreview = await assets.importDataUrl(
  "data:image/jpeg;base64,QUJD",
  { interactionId: "legacy-no-preview" },
);
assert.equal(importedWithoutPreview.previewDataUrl, "");

const compactResult = await assets.compactAssets();
assert.equal(compactResult.removed > 0, true);
const compactedAsset = await assets.getAssetDataUrl(result.assetId);
assert.equal(compactedAsset.dataUrl, "data:image/jpeg;base64,AQID");

console.log("Host asset cache tests passed.");
