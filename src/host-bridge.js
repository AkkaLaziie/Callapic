(function () {
  "use strict";

  const root = window.Laziie;
  const storage = root.storage;
  const photoshop = root.photoshop;
  const view = document.getElementById("pluginWebview");
  const incomingRequests = new Map();
  const BRIDGE_PROTOCOL = 2;
  const CHUNK_SIZE = 64 * 1024;
  const MAX_CHUNKS = 1024;
  const REQUEST_TTL_MS = 30000;

  function snapshotStorage() {
    const result = {};
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key) result[key] = localStorage.getItem(key);
    }
    return result;
  }

  function parseMessageData(data) {
    if (typeof data !== "string") return data;
    try {
      return JSON.parse(data);
    } catch (error) {
      return null;
    }
  }

  function reply(id, ok, result, error) {
    if (!view || !id) return;
    let payload = "null";
    try {
      payload = JSON.stringify(result === undefined ? null : result);
    } catch (serializationError) {
      ok = false;
      error = serializationError;
    }
    const total = Math.max(1, Math.ceil(payload.length / CHUNK_SIZE));
    for (let index = 0; index < total; index += 1) {
      view.postMessage({
        type: "laziie:rpc-chunk",
        protocol: BRIDGE_PROTOCOL,
        id,
        ok,
        index,
        total,
        chunk: payload.slice(
          index * CHUNK_SIZE,
          (index + 1) * CHUNK_SIZE,
        ),
        error: ok ? "" : String(error || "Unknown bridge error"),
      });
    }
  }

  function cleanupExpiredRequests() {
    const cutoff = Date.now() - REQUEST_TTL_MS;
    incomingRequests.forEach((entry, id) => {
      if (entry.createdAt < cutoff) incomingRequests.delete(id);
    });
  }

  function validateChunk(data, entry) {
    if (!Number.isInteger(data.total) || data.total < 1) {
      return "Invalid bridge chunk total";
    }
    if (data.total > MAX_CHUNKS) return "Bridge payload is too large";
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

  async function handleRequest(method, params) {
    switch (method) {
      case "bootstrap":
        return {
          storage: snapshotStorage(),
          version: root.constants.VERSION,
        };
      case "storage:set":
        localStorage.setItem(String(params.key), String(params.value));
        return true;
      case "storage:remove":
        localStorage.removeItem(String(params.key));
        return true;
      case "storage:clear":
        localStorage.clear();
        return true;
      case "secure:get":
        return storage.secureGet(String(params.key));
      case "secure:set":
        await storage.secureSet(String(params.key), String(params.value));
        return true;
      case "secure:remove":
        await storage.secureRemove(String(params.key));
        return true;
      case "photoshop:captureSource":
        return photoshop.captureSource(String(params.kind));
      case "photoshop:pickLocalImages":
        return photoshop.pickLocalImages();
      case "photoshop:placeImage":
        return photoshop.placeImage(params.image, params.options || {});
      case "photoshop:revealImage":
        return photoshop.revealImage(
          params.base64,
          params.mimeType,
          params.name,
        );
      case "photoshop:getDocumentContext":
        return photoshop.getDocumentContext();
      default:
        throw new Error(`Unknown host bridge method: ${method}`);
    }
  }

  function processRequest(data) {
    let params = {};
    try {
      params = JSON.parse(data.payload || "{}");
    } catch (error) {
      reply(data.id, false, null, error);
      return;
    }
    Promise.resolve(handleRequest(data.method, params))
      .then((result) => reply(data.id, true, result))
      .catch((error) => {
        console.error("[Laziie AI] Host bridge error", data.method, error);
        reply(data.id, false, null, error.message || String(error));
      });
  }

  window.addEventListener("message", (event) => {
    if (event.source !== view) return;
    const data = parseMessageData(event.data);
    if (!data) return;
    if (data.type === "laziie:rpc" && data.id) {
      processRequest({
        id: data.id,
        method: data.method,
        payload: JSON.stringify(data.params || {}),
      });
      return;
    }
    if (data.type !== "laziie:request-chunk" || !data.id) return;
    if (data.protocol != null && data.protocol !== BRIDGE_PROTOCOL) {
      reply(
        data.id,
        false,
        null,
        `Incompatible bridge protocol: ${data.protocol}`,
      );
      return;
    }
    cleanupExpiredRequests();
    let entry = incomingRequests.get(data.id);
    if (!entry) {
      entry = {
        method: data.method,
        total: data.total,
        chunks: new Array(data.total),
        received: 0,
        createdAt: Date.now(),
      };
      incomingRequests.set(data.id, entry);
    }
    const validationError = validateChunk(data, entry);
    if (validationError) {
      incomingRequests.delete(data.id);
      reply(data.id, false, null, validationError);
      return;
    }
    if (data.total !== entry.total) entry.total = data.total;
    if (!entry.chunks) entry.chunks = new Array(data.total);
    if (typeof entry.chunks[data.index] !== "string") entry.received += 1;
    entry.chunks[data.index] = data.chunk;
    if (entry.received < entry.total) return;
    incomingRequests.delete(data.id);
    processRequest({
      id: data.id,
      method: entry.method,
      payload: entry.chunks.join(""),
    });
  });

  view.addEventListener("loaderror", (event) => {
    console.error("[Laziie AI] WebView failed to load", event);
  });

  view.addEventListener("load", () => {
    incomingRequests.clear();
  });
})();
