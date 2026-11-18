import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const values = new Map();
const sandbox = {
  console,
  Date,
  JSON,
  window: {
    Laziie: {
      constants: {},
      utils: {
        parseJson: (value, fallback) => {
          try {
            return JSON.parse(value);
          } catch (error) {
            return fallback;
          }
        },
      },
      storage: {
        local: {
          getItem: (key) => values.get(key) || null,
          setItem: (key, value) => values.set(key, String(value)),
        },
      },
    },
  },
};
vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(root, "src/model-catalog.js"), "utf8"),
  sandbox,
);
const catalog = sandbox.window.Laziie.modelCatalog;

catalog.remember({
  protocol: "openai",
  url: "https://api.openai.com/v1/responses",
  models: [
    { id: "gpt-image-2.5-sunburst", displayName: "Image 2.5" },
    { id: "gpt-image-2.6-sunburst", displayName: "Image 2.6" },
  ],
  testedAt: 1,
});
catalog.remember({
  protocol: "openai",
  url: "https://api.openai.com/v1/images/generations",
  models: [{ id: "gpt-image-2.6-sunburst" }],
  testedAt: 2,
});

assert.equal(
  catalog.getModels(
    "openai",
    "https://api.openai.com/v1/responses",
  ).length,
  2,
);
assert.equal(catalog.getUrls("openai").length, 2);

catalog.remember({
  protocol: "openai",
  url: "https://api.openai.com/v1/responses",
  models: [{ id: "gpt-image-2.6-sunburst", displayName: "Refresh" }],
  testedAt: 3,
});
const refreshed = catalog.getModels(
  "openai",
  "https://api.openai.com/v1/responses",
);
assert.equal(refreshed.length, 1);
assert.equal(refreshed[0].displayName, "Refresh");

console.log("Model catalog cache tests passed.");
