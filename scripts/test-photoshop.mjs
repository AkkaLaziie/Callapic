import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let pickerOptions = null;
let nextSelection = null;

const sandbox = {
  console,
  ArrayBuffer,
  Uint8Array,
  Date,
  Math,
  Promise,
  window: {
    Laziie: {
      utils: {
        arrayBufferToBase64: () => "AA==",
        detectImageMime: (_base64, fallback) => fallback || "image/png",
        getImageDimensions: async () => ({ width: 1, height: 1 }),
        uid: () => "source-test",
      },
      logger: {
        info: async () => {},
        warn: async () => {},
        error: async () => {},
      },
    },
  },
  require(name) {
    if (name !== "uxp") throw new Error(`Unexpected module: ${name}`);
    return {
      storage: {
        formats: { binary: "binary" },
        localFileSystem: {
          getFileForOpening: async (options) => {
            pickerOptions = options;
            return nextSelection;
          },
        },
      },
    };
  },
};
vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(root, "src/photoshop.js"), "utf8"),
  sandbox,
);
const photoshop = sandbox.window.Laziie.photoshop;
assert.equal(typeof photoshop.captureLocalEditPair, "function");
assert.equal(typeof photoshop.deleteLocalEditChannel, "function");
const scaledLocalEdit = photoshop.localEditTargetSize(6000, 5000);
assert.equal(scaledLocalEdit.resized, true);
assert.equal(
  scaledLocalEdit.width * scaledLocalEdit.height <= 16777216,
  true,
);
assert.equal(
  Math.abs(
    scaledLocalEdit.width / scaledLocalEdit.height - 6000 / 5000,
  ) < 0.001,
  true,
);

nextSelection = {
  name: "reference.png",
  read: async () => new ArrayBuffer(1),
};
const sources = await photoshop.pickLocalImages();
assert.equal(pickerOptions.allowMultiple, true);
assert.equal("types" in pickerOptions, false);
assert.equal(sources.length, 1);
assert.equal(sources[0].label, "reference.png");

nextSelection = {
  name: "unsupported.gif",
  read: async () => new ArrayBuffer(1),
};
await assert.rejects(
  photoshop.pickLocalImages(),
  /仅支持 PNG、JPG、JPEG、WEBP 图片/,
);

console.log("Photoshop file picker tests passed.");
