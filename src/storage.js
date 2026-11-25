(function () {
  "use strict";

  const root = (window.Laziie = window.Laziie || {});
  const constants = root.constants;
  const utils = root.utils;

  function getWebviewBridge() {
    const bridge = root.webviewBridge;
    return bridge && bridge.isWebView ? bridge : null;
  }

  function getUxpStorage() {
    try {
      return require("uxp").storage;
    } catch (error) {
      return null;
    }
  }

  function normalizeSecureValue(value) {
    if (value == null) return "";
    if (typeof value === "string") return value;
    if (typeof value === "number" || typeof value === "boolean") {
      return String(value);
    }
    if (value instanceof ArrayBuffer) {
      value = new Uint8Array(value);
    } else if (ArrayBuffer.isView(value)) {
      value = new Uint8Array(
        value.buffer,
        value.byteOffset,
        value.byteLength,
      );
    } else if (Array.isArray(value)) {
      value = Uint8Array.from(value);
    } else if (typeof value === "object") {
      if ("value" in value) return normalizeSecureValue(value.value);
      if ("data" in value) return normalizeSecureValue(value.data);
      const keys = Object.keys(value);
      if (
        keys.length &&
        keys.every((key) => /^\d+$/.test(key))
      ) {
        const bytes = new Uint8Array(keys.length);
        keys
          .sort((left, right) => Number(left) - Number(right))
          .forEach((key, index) => {
            bytes[index] = Number(value[key]) & 0xff;
          });
        value = bytes;
      } else {
        return "";
      }
    }
    if (typeof TextDecoder === "function") {
      try {
        return new TextDecoder("utf-8", { fatal: true }).decode(value);
      } catch (error) {
        // Older UXP runtimes may store one character code per byte.
      }
    }
    let result = "";
    const chunkSize = 0x8000;
    for (let index = 0; index < value.length; index += chunkSize) {
      result += String.fromCharCode.apply(
        null,
        value.subarray(index, index + chunkSize),
      );
    }
    return result;
  }

  async function secureGet(key) {
    const bridge = getWebviewBridge();
    if (bridge) {
      return normalizeSecureValue(
        await bridge.request("secure:get", { key }),
      );
    }
    const storage = getUxpStorage();
    if (storage && storage.secureStorage) {
      try {
        return normalizeSecureValue(
          await storage.secureStorage.getItem(key),
        );
      } catch (error) {
        // Fall back to local storage below.
      }
    }
    return normalizeSecureValue(localStorage.getItem(key));
  }

  async function secureSet(key, value) {
    const text = normalizeSecureValue(value);
    const bridge = getWebviewBridge();
    if (bridge) {
      await bridge.request("secure:set", { key, value: text });
      return;
    }
    const storage = getUxpStorage();
    if (storage && storage.secureStorage) {
      try {
        await storage.secureStorage.setItem(key, text);
        localStorage.removeItem(key);
        return;
      } catch (error) {
        // Fall back to local storage below.
      }
    }
    localStorage.setItem(key, text);
  }

  async function secureRemove(key) {
    const bridge = getWebviewBridge();
    if (bridge) {
      await bridge.request("secure:remove", { key });
      return;
    }
    const storage = getUxpStorage();
    if (storage && storage.secureStorage) {
      try {
        await storage.secureStorage.removeItem(key);
      } catch (error) {
        // Continue with local cleanup.
      }
    }
    localStorage.removeItem(key);
  }

  const local = {
    getItem(key) {
      const bridge = getWebviewBridge();
      return bridge
        ? bridge.localStore.getItem(key)
        : localStorage.getItem(String(key));
    },

    setItem(key, value) {
      const bridge = getWebviewBridge();
      if (bridge) {
        bridge.localStore.setItem(key, value);
      } else {
        localStorage.setItem(String(key), String(value));
      }
    },

    removeItem(key) {
      const bridge = getWebviewBridge();
      if (bridge) {
        bridge.localStore.removeItem(key);
      } else {
        localStorage.removeItem(String(key));
      }
    },

    clear() {
      const bridge = getWebviewBridge();
      if (bridge) {
        bridge.localStore.clear();
      } else {
        localStorage.clear();
      }
    },

    keys() {
      const bridge = getWebviewBridge();
      if (bridge) return bridge.localStore.keys();
      return Array.from(
        { length: localStorage.length },
        (_, index) => localStorage.key(index),
      ).filter(Boolean);
    },
  };

  const SettingsStore = {
    async load() {
      const saved = utils.parseJson(
        local.getItem(constants.STORAGE_KEYS.settings) || "{}",
        {},
      );
      const apiKey =
        (await secureGet(constants.STORAGE_KEYS.secureApiKey)) || "";
      return Object.assign({}, constants.DEFAULT_SETTINGS, saved, { apiKey });
    },

    async save(settings) {
      const serializable = Object.assign({}, settings);
      delete serializable.apiKey;
      local.setItem(
        constants.STORAGE_KEYS.settings,
        JSON.stringify(serializable),
      );
      if (settings.apiKey) {
        await secureSet(constants.STORAGE_KEYS.secureApiKey, settings.apiKey);
      } else {
        await secureRemove(constants.STORAGE_KEYS.secureApiKey);
      }
    },
  };

  root.storage = {
    local,
    getUxpStorage,
    secureGet,
    secureSet,
    secureRemove,
    normalizeSecureValue,
    SettingsStore,
  };
})();
