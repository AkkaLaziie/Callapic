(function () {
  "use strict";

  const root = (window.Laziie = window.Laziie || {});
  const constants = root.constants;
  const utils = root.utils;
  const storage = root.storage;

  function text(value) {
    return String(value == null ? "" : value);
  }

  function protocolDefaults(protocolId) {
    return (
      (constants.PROTOCOLS || []).find((item) => item.id === protocolId) ||
      constants.PROTOCOLS[0]
    );
  }

  function normalizeDiscoveredModel(raw) {
    const model = raw && typeof raw === "object" ? raw : {};
    return {
      id: text(model.id).trim(),
      displayName: text(model.displayName || model.name).trim(),
      ownedBy: text(model.ownedBy || model.owned_by).trim(),
      discoveredAt: Number(model.discoveredAt) || Date.now(),
    };
  }

  function normalizeConnection(raw, index) {
    const connection = raw && typeof raw === "object" ? raw : {};
    const protocol = ["gemini", "openai"].includes(connection.protocol)
      ? connection.protocol
      : "gemini";
    const defaults = protocolDefaults(protocol);
    return {
      id:
        text(connection.id).trim() ||
        utils.uid(`connection${index == null ? "" : index}`),
      name:
        text(connection.name).trim() ||
        `${defaults.label} ${index == null ? "" : index + 1}`.trim(),
      protocol,
      endpoint: text(connection.endpoint).trim() || defaults.defaultEndpoint,
      discoveredModels: Array.isArray(connection.discoveredModels)
        ? connection.discoveredModels.map(normalizeDiscoveredModel)
        : [],
      testedAt: Number(connection.testedAt) || 0,
      apiKey: text(connection.apiKey),
    };
  }

  const DEFAULT_CONNECTIONS = [
    normalizeConnection(
      {
        id: "gemini-default",
        name: "Gemini",
        protocol: "gemini",
        endpoint:
          "https://generativelanguage.googleapis.com/v1beta/interactions",
      },
      0,
    ),
    normalizeConnection(
      {
        id: "openai-default",
        name: "OpenAI",
        protocol: "openai",
        endpoint: "https://api.openai.com/v1/responses",
      },
      1,
    ),
  ];

  class ConnectionStore {
    constructor() {
      let parsed = null;
      try {
        parsed = utils.parseJson(
          storage.local.getItem(constants.STORAGE_KEYS.connections) ||
            "null",
          null,
        );
      } catch (error) {
        parsed = null;
      }
      if (
        parsed &&
        Array.isArray(parsed.connections) &&
        parsed.connections.length
      ) {
        this.connections = parsed.connections.map(normalizeConnection);
        this.fresh = false;
      } else {
        this.connections = DEFAULT_CONNECTIONS.map((connection) =>
          normalizeConnection(
            JSON.parse(JSON.stringify(connection)),
            this.connections?.length || 0,
          ),
        );
        this.fresh = true;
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
        storage.local.setItem(
          constants.STORAGE_KEYS.connections,
          JSON.stringify({
            version: 1,
            connections: this.connections.map((connection) => {
              const copy = Object.assign({}, connection);
              delete copy.apiKey;
              return copy;
            }),
          }),
        );
      } catch (error) {
        console.warn("Unable to persist connections", error);
      }
      this.notify();
    }

    getAll() {
      return this.connections.slice();
    }

    getById(connectionId) {
      return (
        this.connections.find(
          (connection) => connection.id === connectionId,
        ) || null
      );
    }

    getDefaultForProtocol(protocolId) {
      return (
        this.connections.find(
          (connection) => connection.protocol === protocolId,
        ) || this.connections[0] || null
      );
    }

    add(options) {
      const config = options || {};
      const protocolDefaultsForId = protocolDefaults(
        config.protocol || "gemini",
      );
      const connection = normalizeConnection({
        id: utils.uid("connection"),
        name: text(config.name).trim() || protocolDefaultsForId.label,
        protocol: config.protocol || "gemini",
        endpoint:
          text(config.endpoint).trim() ||
          protocolDefaultsForId.defaultEndpoint,
        discoveredModels: [],
        testedAt: 0,
        apiKey: text(config.apiKey),
      });
      this.connections.push(connection);
      this.persist();
      return connection;
    }

    update(connectionId, patch) {
      const connection = this.getById(connectionId);
      if (!connection) return null;
      const next = Object.assign({}, patch);
      if (next.defaults) delete next.defaults;
      Object.assign(connection, next);
      this.persist();
      return connection;
    }

    remove(connectionId) {
      if (this.connections.length <= 1) return null;
      const index = this.connections.findIndex(
        (connection) => connection.id === connectionId,
      );
      if (index < 0) return null;
      const [removed] = this.connections.splice(index, 1);
      this.persist();
      return removed;
    }

    setDiscoveredModels(connectionId, models) {
      const connection = this.getById(connectionId);
      if (!connection) return null;
      connection.discoveredModels = (models || [])
        .map(normalizeDiscoveredModel)
        .filter((model) => model.id);
      connection.testedAt = Date.now();
      this.persist();
      return connection;
    }

    async loadApiKeys() {
      for (const connection of this.connections) {
        try {
          connection.apiKey =
            (await storage.secureGet(
              constants.STORAGE_KEYS.connectionApiKeyPrefix +
                connection.id,
            )) || "";
        } catch (error) {
          connection.apiKey = "";
        }
      }
    }

    async saveApiKey(connectionId, key) {
      const connection = this.getById(connectionId);
      if (!connection) return false;
      connection.apiKey = text(key);
      const secureKey =
        constants.STORAGE_KEYS.connectionApiKeyPrefix + connection.id;
      if (connection.apiKey) {
        await storage.secureSet(secureKey, connection.apiKey);
      } else {
        await storage.secureRemove(secureKey);
      }
      return true;
    }

    findCompatible(protocol, endpoint, apiKey) {
      const normalizedEndpoint = text(endpoint).replace(/\/+$/, "");
      return (
        this.connections.find(
          (connection) =>
            connection.protocol === protocol &&
            text(connection.endpoint).replace(/\/+$/, "") ===
              normalizedEndpoint &&
            (!connection.apiKey || connection.apiKey === text(apiKey)),
        ) || null
      );
    }

    async migrateFromModels(models) {
      const list = Array.isArray(models) ? models : [];
      let changed = false;
      for (const model of list) {
        let connection =
          (model.connectionId && this.getById(model.connectionId)) || null;
        const key = text(model.apiKey);
        if (connection?.apiKey && key && connection.apiKey !== key) {
          connection = null;
        }
        if (!connection) {
          connection = this.findCompatible(
            model.protocol,
            model.endpoint,
            key,
          );
        }
        if (!connection) {
          const defaults = protocolDefaults(model.protocol);
          connection = this.add({
            name:
              model.protocol === "openai"
                ? "OpenAI"
                : `${defaults.label} · ${model.name}`,
            protocol: model.protocol,
            endpoint: model.endpoint || defaults.defaultEndpoint,
            apiKey: "",
          });
          changed = true;
        }
        if (model.connectionId !== connection.id) {
          model.connectionId = connection.id;
          changed = true;
        }
        if (key && !connection.apiKey) {
          connection.apiKey = key;
          await this.saveApiKey(connection.id, key);
          changed = true;
        }
        if (key && connection.apiKey === key) {
          await storage.secureRemove(
            constants.STORAGE_KEYS.apiKeyPrefix + model.id,
          );
        }
      }
      if (changed && root.models) root.models.persist();
      else this.persist();
      if (root.models) await root.models.loadConnectionApiKeys(this);
      return changed;
    }
  }

  root.connections = new ConnectionStore();
})();
