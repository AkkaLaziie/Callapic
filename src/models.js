(function () {
  "use strict";

  const root = (window.Laziie = window.Laziie || {});
  const constants = root.constants;
  const utils = root.utils;
  const storage = root.storage;

  function text(value) {
    return String(value == null ? "" : value);
  }

  function protocolDefaultEndpoint(protocolId) {
    const protocol = (constants.PROTOCOLS || []).find(
      (item) => item.id === protocolId,
    );
    return (
      (protocol && protocol.defaultEndpoint) ||
      constants.DEFAULT_GEMINI_ENDPOINT
    );
  }

  function normalizeDefaults(raw) {
    const defaults = raw && typeof raw === "object" ? raw : {};
    return {
      aspectRatio: text(defaults.aspectRatio) || "auto",
      imageSize: text(defaults.imageSize) || "1K",
      thinkingLevel: text(defaults.thinkingLevel) || "minimal",
      thinkingSummaries: text(defaults.thinkingSummaries) || "none",
    };
  }

  function normalizeModel(raw) {
    const model = raw && typeof raw === "object" ? raw : {};
    const protocol = ["gemini", "openai"].includes(model.protocol)
      ? model.protocol
      : "gemini";
    return {
      id: text(model.id) || utils.uid("model"),
      name: text(model.name) || "未命名模型",
      icon: text(model.icon) || text(model.name).slice(0, 6) || "模型",
      theme: /^#[0-9a-f]{6}$/i.test(text(model.theme))
        ? text(model.theme)
        : "#9bb6ff",
      protocol,
      endpoint: text(model.endpoint) || protocolDefaultEndpoint(protocol),
      modelId: text(model.modelId),
      defaults: normalizeDefaults(model.defaults),
      sizes:
        Array.isArray(model.sizes) && model.sizes.length
          ? model.sizes.slice()
          : ["512", "1K", "2K", "4K"],
      thinkingLevels:
        Array.isArray(model.thinkingLevels) && model.thinkingLevels.length
          ? model.thinkingLevels.slice()
          : ["minimal", "medium", "high"],
      placeholder: Boolean(model.placeholder),
      builtin: Boolean(model.builtin),
      apiKey: text(model.apiKey),
    };
  }

  class ModelStore {
    constructor() {
      let parsed = null;
      try {
        parsed = utils.parseJson(
          root.storage.local.getItem(constants.STORAGE_KEYS.models) || "null",
          null,
        );
      } catch (error) {
        parsed = null;
      }
      if (parsed && Array.isArray(parsed.models) && parsed.models.length) {
        this.models = parsed.models.map(normalizeModel);
        this.activeId = text(parsed.activeId);
        this.settingsActiveId = text(parsed.settingsActiveId);
        this.fresh = false;
      } else {
        this.models = constants.DEFAULT_MODELS.map((model) =>
          normalizeModel(JSON.parse(JSON.stringify(model))),
        );
        this.activeId = this.models[0].id;
        this.settingsActiveId = this.models[0].id;
        this.fresh = true;
      }
      if (!this.getById(this.activeId)) {
        this.activeId = this.models[0]?.id || "";
      }
      if (!this.getById(this.settingsActiveId)) {
        this.settingsActiveId = this.activeId || this.models[0]?.id || "";
      }
      this.listeners = new Set();
    }

    subscribe(listener) {
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    }

    notify() {
      this.listeners.forEach((listener) => {
        try {
          listener(this.getAll());
        } catch (error) {
          console.error(error);
        }
      });
    }

    persist() {
      try {
        root.storage.local.setItem(
          constants.STORAGE_KEYS.models,
          JSON.stringify({
            activeId: this.activeId,
            settingsActiveId: this.settingsActiveId,
            models: this.models.map((model) => {
              const copy = Object.assign({}, model);
              delete copy.apiKey;
              return copy;
            }),
          }),
        );
      } catch (error) {
        console.warn("Unable to persist models", error);
      }
      this.notify();
    }

    getAll() {
      return this.models.slice();
    }

    getById(modelId) {
      return this.models.find((model) => model.id === modelId) || null;
    }

    getActive() {
      return this.getById(this.activeId) || this.models[0] || null;
    }

    getSettingsActive() {
      return (
        this.getById(this.settingsActiveId) || this.getActive() || null
      );
    }

    setActive(modelId) {
      const model = this.getById(modelId);
      if (!model) return null;
      this.activeId = model.id;
      this.persist();
      return model;
    }

    setSettingsActive(modelId) {
      const model = this.getById(modelId);
      if (!model) return null;
      this.settingsActiveId = model.id;
      this.persist();
      return model;
    }

    update(modelId, patch) {
      const model = this.getById(modelId);
      if (!model) return null;
      const next = Object.assign({}, patch);
      if (next.defaults) {
        model.defaults = normalizeDefaults(
          Object.assign({}, model.defaults, next.defaults),
        );
        delete next.defaults;
      }
      Object.assign(model, next);
      this.persist();
      return model;
    }

    add(options) {
      const config = options || {};
      const name = text(config.name).trim();
      const modelId = text(config.modelId).trim();
      if (!name || !modelId) return null;
      const protocol = ["gemini", "openai"].includes(config.protocol)
        ? config.protocol
        : "gemini";
      const theme = /^#[0-9a-f]{6}$/i.test(text(config.theme))
        ? text(config.theme)
        : "#9bb6ff";
      const model = normalizeModel({
        id: utils.uid("model"),
        name,
        icon: name.slice(0, 6),
        theme,
        protocol,
        endpoint:
          text(config.endpoint) || protocolDefaultEndpoint(protocol),
        modelId,
        defaults: {
          aspectRatio: "auto",
          imageSize: protocol === "gemini" ? "1K" : "512",
          thinkingLevel: "minimal",
          thinkingSummaries: "none",
        },
        sizes: ["512", "1K", "2K", "4K"],
        thinkingLevels: ["minimal", "medium", "high"],
        apiKey: text(config.apiKey),
      });
      this.models.push(model);
      this.settingsActiveId = model.id;
      this.persist();
      return model;
    }

    remove(modelId) {
      if (this.models.length <= 1) return null;
      const index = this.models.findIndex((model) => model.id === modelId);
      if (index < 0) return null;
      const [removed] = this.models.splice(index, 1);
      if (this.activeId === modelId) {
        this.activeId = this.models[0].id;
      }
      if (this.settingsActiveId === modelId) {
        this.settingsActiveId = this.models[0].id;
      }
      this.persist();
      return removed;
    }

    async loadApiKeys(legacyKey) {
      for (const model of this.models) {
        let key = "";
        try {
          key = await storage.secureGet(
            constants.STORAGE_KEYS.apiKeyPrefix + model.id,
          );
        } catch (error) {
          key = "";
        }
        if (!key && model.id === "banana" && legacyKey) {
          key = legacyKey;
          await this.saveApiKey(model.id, key);
        }
        model.apiKey = key || "";
      }
    }

    async saveApiKey(modelId, key) {
      const model = this.getById(modelId);
      if (!model) return false;
      model.apiKey = text(key);
      if (model.apiKey) {
        await storage.secureSet(
          constants.STORAGE_KEYS.apiKeyPrefix + model.id,
          model.apiKey,
        );
      } else {
        await storage.secureRemove(
          constants.STORAGE_KEYS.apiKeyPrefix + model.id,
        );
      }
      return true;
    }
  }

  root.models = new ModelStore();
})();
