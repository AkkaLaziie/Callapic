import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sandbox = {
  console,
  URL,
  window: { Laziie: {} },
};
vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(root, "src/constants.js"), "utf8"),
  sandbox,
);
vm.runInContext(
  fs.readFileSync(path.join(root, "src/model-capabilities.js"), "utf8"),
  sandbox,
);
const capabilities = sandbox.window.Laziie.modelCapabilities;

const gpt26 = capabilities.inferCapabilities({
  protocol: "openai",
  modelId: "gpt-image-2.6-sunburst",
});
assert.equal(gpt26.sizes[0], "auto");
assert.deepEqual(
  Array.from(gpt26.complexityLevels),
  ["low", "medium", "high"],
);
assert.equal(gpt26.qualityLevels.includes("max"), true);

const gpt25 = capabilities.inferCapabilities({
  protocol: "openai",
  modelId: "gpt-image-2.5-sunburst",
});
assert.equal(gpt25.complexityLevels.length, 0);

const banana21 = capabilities.inferCapabilities({
  protocol: "gemini",
  modelId: "gemini-nano-banana-2.1",
});
assert.deepEqual(
  Array.from(banana21.sizes),
  ["1K", "2K", "4K"],
);

const defaults = capabilities.applyCapabilitiesToDefaults(
  {
    imageSize: "4K",
    aspectRatio: "8:1",
    quality: "max",
    complexity: "high",
  },
  gpt25,
);
assert.equal(defaults.imageSize, "4K");
assert.equal(defaults.aspectRatio, "auto");
assert.equal(defaults.quality, "max");
assert.equal(defaults.complexity, "");

console.log("Model capability inference tests passed.");
