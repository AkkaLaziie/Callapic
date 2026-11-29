import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let pickerOptions = null;
let nextSelection = null;
let batchCommands = [];

const selectionBounds = { left: 100, top: 100, right: 220, bottom: 180 };
const placedLayer = {
  id: 201,
  name: "Generated",
  bounds: { left: 300, top: 50, right: 812, bottom: 562 },
  translate: async (horizontal, vertical) => {
    placedLayer.bounds = {
      left: placedLayer.bounds.left + horizontal,
      top: placedLayer.bounds.top + vertical,
      right: placedLayer.bounds.right + horizontal,
      bottom: placedLayer.bounds.bottom + vertical,
    };
  },
};
const activeDocument = {
  id: 101,
  name: "mask-test.psd",
  width: 1200,
  height: 900,
  resolution: 72,
  layers: [],
  activeLayers: [],
  channels: [{ name: "Callapic Temp Selection test" }],
  selection: {
    bounds: { ...selectionBounds },
    save: async (name) => {
      activeDocument.channels.push({ name });
    },
    load: async () => {
      activeDocument.selection.bounds = { ...selectionBounds };
    },
    selectRectangle: async (bounds) => {
      activeDocument.selection.bounds = { ...bounds };
    },
  },
};

const photoshopModule = {
  app: {
    activeDocument,
    documents: [activeDocument],
  },
  core: {
    executeAsModal: async (callback) => callback(),
  },
  action: {
    batchPlay: async (commands) => {
      const command = commands[0];
      batchCommands.push(command);
      if (command._obj === "placeEvent") {
        activeDocument.layers = [placedLayer];
        activeDocument.activeLayers = [placedLayer];
      }
      return [{}];
    },
  },
  constants: {
    SelectionType: {
      REPLACE: "replace",
    },
  },
};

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
        base64ToUint8Array: () => new Uint8Array([0]),
        clampSelectionBounds: (bounds) =>
          bounds
            ? {
                left: bounds.left ?? bounds._left,
                top: bounds.top ?? bounds._top,
                right: bounds.right ?? bounds._right,
                bottom: bounds.bottom ?? bounds._bottom,
              }
            : null,
        detectImageMime: (_base64, fallback) => fallback || "image/png",
        formatTime: () => "12:00:00",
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
    if (name === "photoshop") return photoshopModule;
    if (name !== "uxp") throw new Error(`Unexpected module: ${name}`);
    return {
      storage: {
        formats: { binary: "binary" },
        localFileSystem: {
          getFileForOpening: async (options) => {
            pickerOptions = options;
            return nextSelection;
          },
          getTemporaryFolder: async () => ({
            createFile: async () => ({
              write: async () => {},
            }),
          }),
          createSessionToken: async () => "session-token",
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

const placement = await photoshop.placeImage(
  { base64: "AA==", mimeType: "image/png" },
  {
    targetDocumentId: activeDocument.id,
    fromSelection: true,
    selectionBounds,
    selectionChannelName: "Callapic Temp Selection test",
  },
);

assert.equal(placement.maskApplied, true);
assert.equal(placement.maskReason, "");
assert.equal(
  batchCommands.some(
    (command) =>
      command._obj === "make" &&
      command.new?._class === "channel" &&
      command.at?._ref === "channel" &&
      command.at?._enum === "channel" &&
      command.at?._value === "mask" &&
      command.using?._value === "revealSelection",
  ),
  true,
);

activeDocument.layers = [];
activeDocument.activeLayers = [];
placedLayer.bounds = { left: 300, top: 50, right: 400, bottom: 120 };
batchCommands = [];
const smallPlacement = await photoshop.placeImage(
  { base64: "AA==", mimeType: "image/png" },
  {
    targetDocumentId: activeDocument.id,
    fromSelection: true,
    selectionBounds,
    selectionChannelName: "Callapic Temp Selection test",
  },
);

assert.equal(smallPlacement.maskApplied, true);
assert.equal(
  batchCommands.some(
    (command) =>
      command._obj === "make" &&
      command.new?._class === "channel" &&
      command.at?._ref === "channel" &&
      command.at?._enum === "channel" &&
      command.at?._value === "mask" &&
      command.using?._value === "revealSelection",
  ),
  true,
);

const preparedSelection = await photoshop.preparePlacementSelection();
assert.equal(preparedSelection.documentId, activeDocument.id);
assert.match(
  preparedSelection.selectionChannelName,
  /^Callapic Placement Selection /,
);
assert.deepEqual(
  JSON.parse(JSON.stringify(preparedSelection.selectionBounds)),
  selectionBounds,
);
assert.equal(
  await photoshop.discardPlacementSelection(preparedSelection),
  true,
);

console.log("Photoshop file picker and selection mask tests passed.");
