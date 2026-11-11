import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let writes = 0;
let sequence = 0;
const sandbox = {
  console,
  Date,
  JSON,
  navigator: { userAgent: "test" },
  window: {
    Laziie: {
      constants: {
        VERSION: "test",
        STORAGE_KEYS: { logs: "logs" },
      },
      utils: {
        parseJson: (value, fallback) => {
          try {
            return JSON.parse(value);
          } catch (error) {
            return fallback;
          }
        },
        uid: (prefix) => `${prefix}-${++sequence}`,
      },
      storage: {
        local: {
          getItem: () => null,
          setItem: () => {
            writes += 1;
          },
          removeItem: () => {},
        },
        getUxpStorage: () => null,
      },
    },
  },
};
vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(root, "src/logger.js"), "utf8"),
  sandbox,
);
const logger = sandbox.window.Laziie.logger;
let notifications = 0;
logger.subscribe(() => {
  notifications += 1;
});

assert.equal(
  logger.ingest({
    id: "host-log-1",
    time: 2,
    level: "info",
    message: "host message",
    details: { ok: true },
  }),
  true,
);
assert.equal(
  logger.ingest({
    id: "host-log-1",
    time: 2,
    level: "info",
    message: "duplicate",
  }),
  false,
);
assert.equal(logger.getAll().length, 1);
assert.equal(logger.getAll()[0].message, "host message");
assert.equal(writes, 0);
assert.equal(notifications, 1);

logger.ingestMany([
  { id: "host-log-3", time: 3, level: "warn", message: "later" },
  { id: "host-log-2", time: 1, level: "info", message: "earlier" },
]);
assert.deepEqual(
  Array.from(logger.getAll(), (entry) => entry.id),
  ["host-log-3", "host-log-1", "host-log-2"],
);

console.log("Logger ingestion tests passed.");
