(function () {
  "use strict";

  const root = (window.Laziie = window.Laziie || {});
  const host = window.uxpHost;
  const isWebView = Boolean(host && typeof host.postMessage === "function");
  const pending = new Map();
  const localValues = new Map();
  const BRIDGE_PROTOCOL = 2;
  const CHUNK_SIZE = 64 * 1024;
  const MAX_CHUNKS = 1024;
  let requestId = 0;

  function parseMessageData(data) {
    if (typeof data !== "string") return data;
    try {
      return JSON.parse(data);
    } catch (error) {
      return null;
    }
  }

  function bridgeError(message, method) {
    const error = new Error(message);
    if (method) error.method = method;
    return error;
  }

  function rejectPending(id, entry, message) {
    pending.delete(id);
    clearTimeout(entry.timer);
    entry.reject(bridgeError(message, entry.method));
  }

  function validateChunk(data, entry) {
    if (!Number.isInteger(data.total) || data.total < 1) {
      return "Invalid bridge chunk total";
    }
    if (data.total > MAX_CHUNKS) {
      return "Bridge payload is too large";
    }
    if (entry.total != null && entry.total !== data.total) {
      return "Bridge chunk total changed during transfer";
    }
    if (
      !Number.isInteger(data.index) ||
      data.index < 0 ||
      data.index >= data.total
    ) {
      return "Invalid bridge chunk index";
    }
    if (typeof data.chunk !== "string") {
      return "Invalid bridge chunk payload";
    }
    return "";
  }

  function request(method, params, timeoutMs, onProgress) {
    if (!isWebView) {
      return Promise.reject(new Error("UXP WebView bridge is unavailable"));
    }
    const id = `laziie-${Date.now()}-${++requestId}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const entry = pending.get(id);
        pending.delete(id);
        const progress =
          entry?.total != null
            ? ` (${entry.received || 0}/${entry.total} chunks)`
            : "";
        reject(bridgeError(`WebView bridge timeout: ${method}${progress}`, method));
      }, timeoutMs || 60000);
      pending.set(id, {
        resolve,
        reject,
        timer,
        method,
        total: null,
        chunks: null,
        received: 0,
        onProgress:
          typeof onProgress === "function" ? onProgress : null,
      });
      try {
        const payload = JSON.stringify(params || {});
        const total = Math.max(1, Math.ceil(payload.length / CHUNK_SIZE));
        if (total > MAX_CHUNKS) {
          throw bridgeError("Bridge request payload is too large", method);
        }
        for (let index = 0; index < total; index += 1) {
          host.postMessage({
            type: "laziie:request-chunk",
            protocol: BRIDGE_PROTOCOL,
            id,
            method,
            index,
            total,
            chunk: payload.slice(
              index * CHUNK_SIZE,
              (index + 1) * CHUNK_SIZE,
            ),
          });
        }
      } catch (error) {
        clearTimeout(timer);
        pending.delete(id);
        reject(error);
      }
    });
  }

  window.addEventListener("message", (event) => {
    const data = parseMessageData(event.data);
    if (!data) return;
    if (data.type === "laziie:log") {
      root.logger?.ingest?.(data.entry);
      return;
    }
    if (data.type === "laziie:logs") {
      root.logger?.ingestMany?.(data.entries);
      return;
    }
    if (!data.id) return;
    const entry = pending.get(data.id);
    if (!entry) return;
    if (data.protocol != null && data.protocol !== BRIDGE_PROTOCOL) {
      rejectPending(
        data.id,
        entry,
        `Incompatible bridge protocol: ${data.protocol}`,
      );
      return;
    }
    if (data.type === "laziie:progress") {
      if (entry.onProgress && data.progress) {
        try {
          entry.onProgress(data.progress);
        } catch (error) {
          console.error("[Laziie AI] Progress handler failed", error);
        }
      }
      return;
    }
    if (data.type === "laziie:rpc-chunk") {
      const validationError = validateChunk(data, entry);
      if (validationError) {
        rejectPending(data.id, entry, validationError);
        return;
      }
      if (data.total !== entry.total) entry.total = data.total;
      if (!entry.chunks) entry.chunks = new Array(data.total);
      if (typeof entry.chunks[data.index] !== "string") entry.received += 1;
      entry.chunks[data.index] = data.chunk;
      if (entry.received < data.total) return;
      pending.delete(data.id);
      clearTimeout(entry.timer);
      let result = null;
      try {
        result = JSON.parse(entry.chunks.join(""));
      } catch (error) {
        entry.reject(error);
        return;
      }
      if (data.ok) entry.resolve(result);
      else {
        entry.reject(
          bridgeError(
            data.error || "WebView bridge request failed",
            entry.method,
          ),
        );
      }
      return;
    }
    if (data.type !== "laziie:rpc-result") return;
    pending.delete(data.id);
    clearTimeout(entry.timer);
    if (data.ok) entry.resolve(data.result);
    else {
      entry.reject(
        bridgeError(
          data.error || "WebView bridge request failed",
          entry.method,
        ),
      );
    }
  });

  const localStore = {
    getItem(key) {
      const normalized = String(key);
      if (!isWebView) return window.localStorage.getItem(normalized);
      return localValues.has(normalized) ? localValues.get(normalized) : null;
    },

    setItem(key, value) {
      const normalized = String(key);
      const text = String(value);
      if (!isWebView) {
        window.localStorage.setItem(normalized, text);
        return;
      }
      localValues.set(normalized, text);
      request("storage:set", { key: normalized, value: text }).catch((error) =>
        console.error("Unable to persist WebView storage", error),
      );
    },

    removeItem(key) {
      const normalized = String(key);
      if (!isWebView) {
        window.localStorage.removeItem(normalized);
        return;
      }
      localValues.delete(normalized);
      request("storage:remove", { key: normalized }).catch((error) =>
        console.error("Unable to remove WebView storage", error),
      );
    },

    clear() {
      if (!isWebView) {
        window.localStorage.clear();
        return;
      }
      localValues.clear();
      request("storage:clear").catch((error) =>
        console.error("Unable to clear WebView storage", error),
      );
    },

    key(index) {
      if (!isWebView) return window.localStorage.key(index);
      return Array.from(localValues.keys())[index] || null;
    },

    get length() {
      if (!isWebView) return window.localStorage.length;
      return localValues.size;
    },

    keys() {
      if (!isWebView) {
        return Array.from(
          { length: window.localStorage.length },
          (_, index) => window.localStorage.key(index),
        ).filter(Boolean);
      }
      return Array.from(localValues.keys());
    },
  };

  function replaceLocalValues(values) {
    localValues.clear();
    Object.keys(values || {}).forEach((key) => {
      localValues.set(key, String(values[key]));
    });
  }

  async function connect() {
    if (!isWebView) {
      return { storage: {}, webview: false };
    }
    let lastError = null;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      try {
        const state = await request("bootstrap", {}, 1500);
        replaceLocalValues(state.storage);
        return Object.assign({ storage: {}, webview: true }, state);
      } catch (error) {
        lastError = error;
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
    throw lastError || new Error("Unable to connect to Laziie AI host");
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.addEventListener("load", resolve, { once: true });
      script.addEventListener(
        "error",
        () => reject(new Error(`Unable to load script: ${src}`)),
        { once: true },
      );
      document.body.appendChild(script);
    });
  }

  const bridge = {
    isWebView,
    localStore,
    request,
  };

  root.webviewBridge = bridge;

  async function boot() {
    const hostState = await connect();
    const scripts = [
      "src/constants.js",
      "src/utils.js",
      "src/storage.js",
      "src/model-capabilities.js",
      "src/models.js",
      "src/model-catalog.js",
      "src/logger.js",
      "src/gemini.js",
      "src/openai-files.js",
      "src/openai-responses.js",
      "src/openai-images.js",
      isWebView ? "src/webview-photoshop.js" : "src/photoshop.js",
      "src/webview-assets.js",
      "src/sessions.js",
      "src/presets.js",
      "src/app.js",
    ];
    for (const script of scripts) {
      await loadScript(script);
    }
    if (hostState.logs?.length) root.logger.ingestMany(hostState.logs);
  }

  boot().catch((error) => {
    console.error("[Laziie AI] WebView bootstrap failed", error);
    const message = document.createElement("pre");
    message.className = "bootstrap-error";
    message.textContent = `Laziie AI 无法启动：${error.message || error}`;
    document.body.replaceChildren(message);
  });
})();
