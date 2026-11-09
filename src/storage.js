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

  async function secureGet(key) {
    const bridge = getWebviewBridge();
    if (bridge) return bridge.request("secure:get", { key });
    const storage = getUxpStorage();
    if (storage && storage.secureStorage) {
      try {
        return await storage.secureStorage.getItem(key);
      } catch (error) {
        // Fall back to local storage below.
      }
    }
    return localStorage.getItem(key);
  }

  async function secureSet(key, value) {
    const bridge = getWebviewBridge();
    if (bridge) {
      await bridge.request("secure:set", { key, value });
      return;
    }
    const storage = getUxpStorage();
    if (storage && storage.secureStorage) {
      try {
        await storage.secureStorage.setItem(key, value);
        localStorage.removeItem(key);
        return;
      } catch (error) {
        // Fall back to local storage below.
      }
    }
    localStorage.setItem(key, value);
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
    SettingsStore,
  };
})();
