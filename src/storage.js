(function () {
  "use strict";

  const root = (window.Banana = window.Banana || {});
  const constants = root.constants;
  const utils = root.utils;

  function getUxpStorage() {
    try {
      return require("uxp").storage;
    } catch (error) {
      return null;
    }
  }

  async function secureGet(key) {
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

  const SettingsStore = {
    async load() {
      const saved = utils.parseJson(
        localStorage.getItem(constants.STORAGE_KEYS.settings) || "{}",
        {},
      );
      const apiKey =
        (await secureGet(constants.STORAGE_KEYS.secureApiKey)) || "";
      return Object.assign({}, constants.DEFAULT_SETTINGS, saved, { apiKey });
    },

    async save(settings) {
      const serializable = Object.assign({}, settings);
      delete serializable.apiKey;
      localStorage.setItem(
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
    getUxpStorage,
    secureGet,
    secureSet,
    secureRemove,
    SettingsStore,
  };
})();
