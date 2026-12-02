(function () {
  "use strict";

  const root = (window.Laziie = window.Laziie || {});
  const constants = root.constants;
  const utils = root.utils;
  const storage = root.storage;
  const modelCapabilities = root.modelCapabilities;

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
      customOutputSize: text(defaults.customOutputSize),
      quality: text(defaults.quality) || "auto",
      complexity: text(defaults.complexity),
      background: text(defaults.background) || "auto",
      outputFormat: text(defaults.outputFormat) || "png",
      outputCompression: text(defaults.outputCompression),
    };
  }

  function normalizeModel(raw) {
    const model = raw && typeof raw === "object" ? raw : {};
    const protocol = ["gemini", "openai"].includes(model.protocol)
      ? model.protocol
      : "gemini";
    const legacyEndpoint = text(model.endpoint);
    const imagesEndpoint =
      text(model.imagesEndpoint) ||
      (legacyEndpoint.includes("/images/")
        ? legacyEndpoint
        : constants.OPENAI_IMAGE_URL);
    const responsesEndpoint =
      text(model.responsesEndpoint) ||
      (legacyEndpoint.includes("/responses")
        ? legacyEndpoint
        : constants.OPENAI_RESPONSES_URL);
    const inferred = modelCapabilities.inferCapabilities({
      protocol,
      modelId: text(model.modelId),
    });
    const capabilities = Object.assign(
      {},
      inferred,
      model.capabilities && typeof model.capabilities === "object"
        ? model.capabilities
        : {},
    );
    const defaults = modelCapabilities.applyCapabilitiesToDefaults(
      normalizeDefaults(model.defaults),
      capabilities,
    );
    return {
      id: text(model.id) || utils.uid("model"),
      name: text(model.name) || "未命名模型",
      icon: text(model.icon) || text(model.name).slice(0, 6) || "模型",
      theme: /^#[0-9a-f]{6}$/i.test(text(model.theme))
        ? text(model.theme)
        : "#9bb6ff",
      protocol,
      endpoint: text(model.endpoint) || protocolDefaultEndpoint(protocol),
      openaiApiMode: ["auto", "images", "responses"].includes(
        model.openaiApiMode,
      )
        ? model.openaiApiMode
        : "auto",
      imagesEndpoint,
      responsesEndpoint,
      modelId: text(model.modelId),
      controllerModel:
        text(model.controllerModel) ||
        (protocol === "openai" ? constants.OPENAI_CONTROLLER_MODEL : ""),
      defaults,
      sizes:
        Array.isArray(model.sizes) && model.sizes.length
          ? model.sizes.slice()
          : inferred.sizes.slice(),
      thinkingLevels:
        Array.isArray(model.thinkingLevels) && model.thinkingLevels.length
          ? model.thinkingLevels.slice()
          : inferred.thinkingLevels.slice(),
      qualityLevels:
        Array.isArray(model.qualityLevels) && model.qualityLevels.length
          ? model.qualityLevels.slice()
          : inferred.qualityLevels.slice(),
      complexityLevels: Array.isArray(model.complexityLevels)
        ? model.complexityLevels.slice()
        : inferred.complexityLevels.slice(),
      capabilities,
      placeholder: Boolean(model.placeholder),
      builtin: Boolean(model.builtin),
      apiKey: text(model.apiKey),
      legacyConnectionId: text(model.connectionId),
    };
  }

  function upgradeBuiltInModels(models) {
    const list = models.slice();
    const gpt = list.find((model) => model.id === "gpt");
    if (gpt) {
      gpt.name = "GPT-Image-2.5";
      gpt.icon = "GPT 2.5";
      gpt.protocol = "openai";
      gpt.endpoint = "https://api.openai.com/v1/responses";
      gpt.modelId = "gpt-image-2.5-sunburst";
      gpt.controllerModel =
        gpt.controllerModel || constants.OPENAI_CONTROLLER_MODEL;
      gpt.defaults.imageSize = "auto";
      gpt.defaults.quality = gpt.defaults.quality || "auto";
      gpt.defaults.outputFormat = gpt.defaults.outputFormat || "png";
      gpt.placeholder = false;
    }
    if (!list.some((model) => model.id === "gpt26")) {
      const definition = constants.DEFAULT_MODELS.find(
        (model) => model.id === "gpt26",
      );
      if (definition) {
        list.push(
          normalizeModel(JSON.parse(JSON.stringify(definition))),
        );
      }
    }
    return list;
  }

  class ModelStore {
    constructor() {
      let parsed = null;
      let requiresUpgrade = false;
      try {
        parsed = utils.parseJson(
          root.storage.local.getItem(constants.STORAGE_KEYS.models) || "null",
          null,
        );
      } catch (error) {
        parsed = null;
      }
      if (parsed && Array.isArray(parsed.models)) {
        const storedModels = parsed.models.map(normalizeModel);
        const oldGpt = storedModels.find((model) => model.id === "gpt");
        requiresUpgrade =
          storedModels.length > 0 &&
          (Number(parsed.version) < 2 ||
            !storedModels.some((model) => model.id === "gpt26") ||
            oldGpt?.name !== "GPT-Image-2.5" ||
            Boolean(oldGpt?.placeholder));
        this.models = storedModels.length
          ? upgradeBuiltInModels(storedModels)
          : [];
        this.activeId = text(parsed.activeId);
        this.settingsActiveId = text(parsed.settingsActiveId);
        this.fresh = false;
      } else {
        this.models = [];
        this.activeId = "";
        this.settingsActiveId = "";
        this.fresh = true;
      }
      if (requiresUpgrade) {
        this.activeId = "gpt26";
        this.settingsActiveId = "gpt26";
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
            version: 2,
            activeId: this.activeId,
            settingsActiveId: this.settingsActiveId,
            models: this.models.map((model) => {
              const copy = Object.assign({}, model);
              delete copy.apiKey;
              delete copy.legacyConnectionId;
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

    reorder(sourceId, targetId) {
      const fromIndex = this.models.findIndex(
        (model) => model.id === sourceId,
      );
      const toIndex = this.models.findIndex(
        (model) => model.id === targetId,
      );
      if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) {
        return this.models.slice();
      }
      const [moved] = this.models.splice(fromIndex, 1);
      this.models.splice(toIndex, 0, moved);
      this.persist();
      return this.models.slice();
    }

    update(modelId, patch) {
      const model = this.getById(modelId);
      if (!model) return null;
      const next = Object.assign({}, patch);
      const nextProtocol = next.protocol || model.protocol;
      const nextModelId = next.modelId || model.modelId;
      const inferred = modelCapabilities.inferCapabilities({
        protocol: nextProtocol,
        modelId: nextModelId,
      });
      model.sizes = inferred.sizes;
      model.thinkingLevels = inferred.thinkingLevels;
      model.qualityLevels = inferred.qualityLevels;
      model.complexityLevels = inferred.complexityLevels;
      model.capabilities = Object.assign({}, inferred);
      model.defaults = normalizeDefaults(
        modelCapabilities.applyCapabilitiesToDefaults(
          Object.assign({}, model.defaults, next.defaults || {}),
          inferred,
        ),
      );
      delete next.defaults;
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
      const legacyEndpoint = text(config.endpoint);
      const imagesEndpoint =
        text(config.imagesEndpoint) ||
        (legacyEndpoint.includes("/images/")
          ? legacyEndpoint
          : constants.OPENAI_IMAGE_URL);
      const responsesEndpoint =
        text(config.responsesEndpoint) ||
        (legacyEndpoint.includes("/responses")
          ? legacyEndpoint
          : constants.OPENAI_RESPONSES_URL);
      const inferred = modelCapabilities.inferCapabilities({
        protocol,
        modelId,
      });
      const initialDefaults = modelCapabilities.applyCapabilitiesToDefaults(
        {
          aspectRatio: "auto",
          imageSize: protocol === "gemini" ? "1K" : "auto",
          thinkingLevel: "minimal",
          thinkingSummaries: "none",
          customOutputSize: "",
          quality: "auto",
          complexity: "high",
          background: "auto",
          outputFormat: "png",
          outputCompression: "",
        },
        inferred,
      );
      const model = normalizeModel({
        id: text(config.id) || utils.uid("model"),
        name,
        icon: text(config.icon) || name.slice(0, 6),
        theme,
        protocol,
        endpoint:
          text(config.endpoint) || protocolDefaultEndpoint(protocol),
        openaiApiMode:
          protocol === "openai"
            ? text(config.openaiApiMode) || "auto"
            : "",
        imagesEndpoint: protocol === "openai" ? imagesEndpoint : "",
        responsesEndpoint:
          protocol === "openai" ? responsesEndpoint : "",
        modelId,
        controllerModel:
          protocol === "openai"
            ? text(config.controllerModel) ||
              constants.OPENAI_CONTROLLER_MODEL
            : "",
        defaults: Object.assign({}, initialDefaults, config.defaults || {}),
        sizes: inferred.sizes,
        thinkingLevels: inferred.thinkingLevels,
        qualityLevels: inferred.qualityLevels,
        complexityLevels: inferred.complexityLevels,
        capabilities: inferred,
        builtin: Boolean(config.builtin),
        apiKey: text(config.apiKey),
      });
      this.models.push(model);
      if (!this.getById(this.activeId)) {
        this.activeId = model.id;
      }
      this.settingsActiveId = model.id;
      this.persist();
      return model;
    }

    remove(modelId) {
      const index = this.models.findIndex((model) => model.id === modelId);
      if (index < 0) return null;
      const [removed] = this.models.splice(index, 1);
      if (this.activeId === modelId) {
        this.activeId = this.models[0]?.id || "";
      }
      if (this.settingsActiveId === modelId) {
        this.settingsActiveId = this.models[0]?.id || "";
      }
      this.persist();
      return removed;
    }

    async loadApiKeys(legacyKey) {
      let migrated = false;
      let legacyConnections = [];
      const usedLegacyConnections = new Set();
      try {
        legacyConnections = utils.parseJson(
          root.storage.local.getItem(constants.STORAGE_KEYS.connections) ||
            "[]",
          [],
        );
        if (!Array.isArray(legacyConnections)) {
          legacyConnections =
            legacyConnections && Array.isArray(legacyConnections.connections)
              ? legacyConnections.connections
              : [];
        }
      } catch (error) {
        legacyConnections = [];
      }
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
        if (model.legacyConnectionId) {
          usedLegacyConnections.add(model.legacyConnectionId);
        }
        if (!key && model.legacyConnectionId) {
          const legacyConnection = legacyConnections.find(
            (connection) => connection.id === model.legacyConnectionId,
          );
          if (legacyConnection) {
            model.protocol =
              legacyConnection.protocol === "openai" ? "openai" : "gemini";
            model.endpoint =
              text(legacyConnection.endpoint) || model.endpoint;
            try {
              key =
                (await storage.secureGet(
                  constants.STORAGE_KEYS.connectionApiKeyPrefix +
                    model.legacyConnectionId,
                )) || "";
            } catch (error) {
              key = "";
            }
            if (key) await this.saveApiKey(model.id, key);
          }
          delete model.legacyConnectionId;
          migrated = true;
        }
        model.apiKey = key || "";
      }
      if (migrated) {
        for (const connectionId of usedLegacyConnections) {
          await storage.secureRemove(
            constants.STORAGE_KEYS.connectionApiKeyPrefix + connectionId,
          );
        }
        storage.local.removeItem(constants.STORAGE_KEYS.connections);
        this.persist();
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
