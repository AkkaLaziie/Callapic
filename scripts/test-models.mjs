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
  Math,
  JSON,
  Promise,
  URL,
  localStorage: {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, String(value)),
  },
  window: {
    Laziie: {
      utils: {
        uid: (() => {
          let sequence = 0;
          return (prefix) => `${prefix}-${++sequence}`;
        })(),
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
        secureGet: async () => "",
        secureSet: async () => {},
        secureRemove: async () => {},
      },
    },
  },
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

const oldModels = {
  activeId: "banana",
  settingsActiveId: "gpt",
  models: [
    {
      id: "banana",
      name: "Nano Banana 2",
      protocol: "gemini",
      endpoint:
        "https://generativelanguage.googleapis.com/v1beta/interactions",
      modelId: "gemini-3.1-flash-image",
    },
    {
      id: "gpt",
      name: "GPT-Image",
      protocol: "openai",
      endpoint: "https://api.openai.com/v1/images/generations",
      modelId: "gpt-image-2.5-sunburst",
      placeholder: true,
    },
  ],
};
values.set("laziie-studio.models.v1", JSON.stringify(oldModels));

function loadModels() {
  vm.runInContext(
    fs.readFileSync(path.join(root, "src/models.js"), "utf8"),
    sandbox,
  );
  return sandbox.window.Laziie.models;
}

const migrated = loadModels();
assert.equal(migrated.getActive().id, "gpt26");
assert.equal(migrated.getById("gpt").name, "GPT-Image-2.5");
assert.equal(migrated.getById("gpt").placeholder, false);
assert.equal(
  migrated.getById("gpt").endpoint,
  "https://api.openai.com/v1/responses",
);
assert.equal(migrated.getById("gpt26").modelId, "gpt-image-2.6-sunburst");
assert.equal(migrated.getById("gpt26").defaults.imageSize, "auto");

migrated.setActive("gpt");
const reloaded = loadModels();
assert.equal(reloaded.getActive().id, "gpt");

values.clear();
const empty = loadModels();
assert.equal(empty.getAll().length, 0);
assert.equal(empty.getActive(), null);
assert.equal(empty.getSettingsActive(), null);
const firstModel = empty.add({
  id: "first-model",
  name: "First Model",
  protocol: "gemini",
  modelId: "gemini-test-image",
});
assert.equal(firstModel.id, "first-model");
assert.equal(empty.getActive().id, "first-model");
assert.equal(empty.getSettingsActive().id, "first-model");
assert.equal(empty.remove("first-model").id, "first-model");
assert.equal(empty.getAll().length, 0);
assert.equal(empty.getActive(), null);

console.log("Model migration tests passed.");
