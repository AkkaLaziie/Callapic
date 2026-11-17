import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const localValues = new Map();
const secureValues = new Map();
let sequence = 0;
const sandbox = {
  console,
  Date,
  Math,
  JSON,
  Promise,
  URL,
  localStorage: {
    getItem: (key) => localValues.get(key) || null,
    setItem: (key, value) => localValues.set(key, String(value)),
  },
  window: {
    Laziie: {
      constants: {
        PROTOCOLS: [
          {
            id: "gemini",
            label: "Gemini",
            defaultEndpoint:
              "https://generativelanguage.googleapis.com/v1beta/interactions",
          },
          {
            id: "openai",
            label: "OpenAI",
            defaultEndpoint: "https://api.openai.com/v1/responses",
          },
        ],
        STORAGE_KEYS: {
          connections: "connections",
          connectionApiKeyPrefix: "connection-key.",
        },
      },
      utils: {
        uid: (prefix) => {
          sequence += 1;
          return `${prefix}-${sequence}`;
        },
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
          getItem: (key) => localValues.get(key) || null,
          setItem: (key, value) => localValues.set(key, String(value)),
        },
        secureGet: async (key) => secureValues.get(key) || "",
        secureSet: async (key, value) => secureValues.set(key, value),
        secureRemove: async (key) => secureValues.delete(key),
      },
    },
  },
};
vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(root, "src/connections.js"), "utf8"),
  sandbox,
);
const connections = sandbox.window.Laziie.connections;

const models = [
  {
    id: "banana",
    name: "Banana",
    protocol: "gemini",
    endpoint:
      "https://generativelanguage.googleapis.com/v1beta/interactions",
    apiKey: "same-key",
  },
  {
    id: "banana21",
    name: "Banana 2.1",
    protocol: "gemini",
    endpoint:
      "https://generativelanguage.googleapis.com/v1beta/interactions",
    apiKey: "same-key",
  },
  {
    id: "gpt",
    name: "GPT",
    protocol: "openai",
    endpoint: "https://api.openai.com/v1/responses",
    apiKey: "key-a",
  },
  {
    id: "gpt26",
    name: "GPT 2.6",
    protocol: "openai",
    endpoint: "https://api.openai.com/v1/responses",
    apiKey: "key-b",
  },
];

await connections.migrateFromModels(models);
assert.equal(models[0].connectionId, models[1].connectionId);
assert.notEqual(models[2].connectionId, models[3].connectionId);
assert.equal(
  await connections.getById(models[2].connectionId).apiKey,
  "key-a",
);
assert.equal(
  secureValues.get(`connection-key.${models[3].connectionId}`),
  "key-b",
);

const initialCount = connections.getAll().length;
const added = connections.add({
  name: "OpenAI Work",
  protocol: "openai",
  endpoint: "https://api.openai.com/v1/responses",
});
assert.equal(connections.getAll().length, initialCount + 1);
connections.setDiscoveredModels(added.id, [
  { id: "gpt-image-2.6-sunburst", displayName: "Image 2.6" },
]);
assert.equal(
  connections.getById(added.id).discoveredModels[0].id,
  "gpt-image-2.6-sunburst",
);

console.log("Connection migration and discovery tests passed.");
