(function () {
  "use strict";

  const root = window.Laziie;
  const storage = root.storage;
  const photoshop = root.photoshop;
  const assetManager = root.assetManager;
  const openaiFiles = root.openaiFiles;
  const view = document.getElementById("pluginWebview");
  const incomingRequests = new Map();
  const BRIDGE_PROTOCOL = 2;
  const CHUNK_SIZE = 64 * 1024;
  const MAX_CHUNKS = 1024;
  const REQUEST_TTL_MS = 30000;

  function isAllowedNetworkUrl(rawUrl) {
    let url;
    try {
      url = new URL(String(rawUrl));
    } catch (error) {
      return false;
    }
    if (url.protocol !== "https:") return false;
    const hostname = url.hostname.toLowerCase();
    return (
      hostname === "generativelanguage.googleapis.com" ||
      hostname === "googleapis.com" ||
      hostname.endsWith(".googleapis.com") ||
      hostname === "api.openai.com"
    );
  }

  async function requestNetwork(params) {
    const url = String(params.url || "");
    if (!isAllowedNetworkUrl(url)) {
      throw new Error("网络地址不在插件权限范围内");
    }
    const timeoutMs = Math.max(
      10000,
      Number(params.timeoutMs) || 180000,
    );
    let timer = null;
    let abort = null;
    const controller =
      typeof AbortController === "function" ? new AbortController() : null;
    if (controller) abort = () => controller.abort();
    const timeout = new Promise((resolve, reject) => {
      timer = setTimeout(() => {
        if (abort) abort();
        const error = new Error("API 请求超时");
        error.code = "NETWORK_TIMEOUT";
        reject(error);
      }, timeoutMs);
    });
    const request = (async () => {
      const response = await fetch(url, {
        method: String(params.method || "POST"),
        headers:
          params.headers && typeof params.headers === "object"
            ? params.headers
            : {},
        body: typeof params.body === "string" ? params.body : undefined,
        signal: controller ? controller.signal : undefined,
      });
      return {
        ok: Boolean(response.ok),
        status: Number(response.status) || 0,
        statusText: String(response.statusText || ""),
        body: await response.text(),
      };
    })();
    try {
      return await Promise.race([request, timeout]);
    } finally {
      if (timer != null) clearTimeout(timer);
    }
  }

  function snapshotStorage() {
    const result = {};
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key) result[key] = localStorage.getItem(key);
    }
    return result;
  }

  async function prepareLocalEdit(params) {
    const settings = params?.settings || {};
    const uploadFiles = params?.uploadFiles !== false;
    if (uploadFiles && !openaiFiles) {
      throw new Error("Files API 适配器不可用");
    }
    const maxBase64Length = Math.ceil((50 * 1024 * 1024 * 4) / 3);
    let pair = null;
    let maxPixels = 16777216;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      pair = await photoshop.captureLocalEditPair({ maxPixels });
      const fits =
        pair.image.base64.length <= maxBase64Length &&
        pair.mask.base64.length <= maxBase64Length;
      if (fits) break;
      await photoshop.deleteLocalEditChannel(pair.selectionChannelName);
      maxPixels = Math.max(
        655360,
        Math.floor(pair.width * pair.height * 0.65),
      );
      pair = null;
    }
    if (!pair) {
      throw new Error("局部编辑图片或蒙版无法压缩到 50 MB 以内");
    }
    if (!uploadFiles) {
      let previewDataUrl = "";
      try {
        previewDataUrl = await root.utils.createThumbnail(
          pair.image.base64,
          "image/png",
          180,
          0.72,
        );
      } catch (error) {
        await root.logger.warn("局部编辑预览生成失败", {
          message: error.message || String(error),
        });
      }
      return {
        base64: pair.image.base64,
        maskBase64: pair.mask.base64,
        providerFileIds: [],
        width: pair.width,
        height: pair.height,
        mimeType: "image/png",
        previewDataUrl,
        resized: pair.resized,
        documentId: pair.documentId,
        documentName: pair.documentName,
        selectionBounds: pair.selectionBounds,
        selectionChannelName: pair.selectionChannelName,
      };
    }
    let imageFile = null;
    let maskFile = null;
    try {
      imageFile = await openaiFiles.uploadFile({
        endpoint: settings.endpoint,
        apiKey: settings.apiKey,
        base64: pair.image.base64,
        mimeType: "image/png",
        filename: `laziie-local-${Date.now()}.png`,
      });
      maskFile = await openaiFiles.uploadFile({
        endpoint: settings.endpoint,
        apiKey: settings.apiKey,
        base64: pair.mask.base64,
        mimeType: "image/png",
        filename: `laziie-mask-${Date.now()}.png`,
      });
      let previewDataUrl = "";
      try {
        previewDataUrl = await root.utils.createThumbnail(
          pair.image.base64,
          "image/png",
          180,
          0.72,
        );
      } catch (error) {
        await root.logger.warn("局部编辑预览生成失败", {
          message: error.message || String(error),
        });
      }
      return {
        fileId: imageFile.id,
        maskFileId: maskFile.id,
        providerFileIds: [imageFile.id, maskFile.id],
        width: pair.width,
        height: pair.height,
        mimeType: "image/png",
        previewDataUrl,
        resized: pair.resized,
        documentId: pair.documentId,
        documentName: pair.documentName,
        selectionBounds: pair.selectionBounds,
        selectionChannelName: pair.selectionChannelName,
      };
    } catch (error) {
      if (imageFile?.id) {
        await openaiFiles
          .deleteFile({
            endpoint: settings.endpoint,
            apiKey: settings.apiKey,
            fileId: imageFile.id,
          })
          .catch(() => {});
      }
      if (maskFile?.id) {
        await openaiFiles
          .deleteFile({
            endpoint: settings.endpoint,
            apiKey: settings.apiKey,
            fileId: maskFile.id,
          })
          .catch(() => {});
      }
      throw error;
    }
  }

  async function deleteOpenAIFiles(params) {
    const settings = params?.settings || {};
    const ids = Array.isArray(params?.fileIds) ? params.fileIds : [];
    if (!openaiFiles) return false;
    const results = await Promise.all(
      ids.map((fileId) =>
        openaiFiles
          .deleteFile({
            endpoint: settings.endpoint,
            apiKey: settings.apiKey,
            fileId,
          })
          .catch(() => false),
      ),
    );
    return results.every(Boolean);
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
          logs: root.logger.getAll(),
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
      case "network:fetch":
        return requestNetwork(params);
      case "asset:generate":
        return assetManager.generate(params);
      case "asset:getDataUrl":
        return assetManager.getAssetDataUrl(String(params.assetId));
      case "asset:place":
        return assetManager.placeAsset(
          String(params.assetId),
          params.options || {},
        );
      case "asset:reveal":
        return assetManager.revealAsset(String(params.assetId));
      case "asset:importDataUrl":
        return assetManager.importDataUrl(
          String(params.dataUrl || ""),
          params.options || {},
        );
      case "openai:prepareLocalEdit":
        return prepareLocalEdit(params);
      case "openai:deleteFiles":
        return deleteOpenAIFiles(params);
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
    const logs = root.logger.getAll();
    view.postMessage({
      type: "laziie:logs",
      protocol: BRIDGE_PROTOCOL,
      entries: logs,
    });
  });

  root.logger.subscribe((entries) => {
    if (!view || !entries.length) return;
    view.postMessage({
      type: "laziie:log",
      protocol: BRIDGE_PROTOCOL,
      entry: entries[entries.length - 1],
    });
  });

  setTimeout(() => {
    assetManager
      .compactAssets?.()
      .then((result) => {
        if (result && result.removed) {
          root.logger.info("已清理重复图片资产", result);
        }
      })
      .catch((error) => {
        root.logger.warn("压缩图片资产缓存失败", {
          message: error?.message || String(error),
        });
      });
  }, 1200);
})();
