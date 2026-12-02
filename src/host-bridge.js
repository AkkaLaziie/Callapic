(function () {
  "use strict";

  const root = window.Laziie;
  const storage = root.storage;
  const photoshop = root.photoshop;
  const assetManager = root.assetManager;
  const openaiFiles = root.openaiFiles;
  const view = document.getElementById("pluginWebview");
  const incomingRequests = new Map();
  const localEditCache = new Map();
  const BRIDGE_PROTOCOL = 2;
  const CHUNK_SIZE = 64 * 1024;
  const MAX_CHUNKS = 1024;
  const REQUEST_TTL_MS = 30000;
  const LOCAL_EDIT_CACHE_LIMIT = 2;
  const PANEL_ENTRYPOINT_ID = "laziieStudioPanelV2";
  let localEditCacheSequence = 0;

  function suppressPanelResizeGripper() {
    if (typeof require !== "function") return;
    try {
      const core = require("photoshop").core;
      if (typeof core?.suppressResizeGripper !== "function") return;
      core.suppressResizeGripper({
        type: "panel",
        target: PANEL_ENTRYPOINT_ID,
        value: true,
      });
    } catch (error) {
      console.warn(
        "[Callapic] Unable to suppress the panel resize gripper",
        error,
      );
    }
  }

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
      Number(params.timeoutMs) || 120000,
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

  function requireLocalFileSystem() {
    const uxpStorage = storage.getUxpStorage();
    if (!uxpStorage?.localFileSystem) {
      throw new Error("当前 Photoshop 环境不支持本地文件操作");
    }
    return {
      uxpStorage,
      localFileSystem: uxpStorage.localFileSystem,
    };
  }

  async function importDebugFile() {
    const { uxpStorage, localFileSystem } = requireLocalFileSystem();
    const file = await localFileSystem.getFileForOpening({
      types: ["json", "txt"],
    });
    if (!file) return { canceled: true };
    const text = await file.read({ format: uxpStorage.formats.utf8 });
    return {
      canceled: false,
      name: String(file.name || ""),
      text: String(text == null ? "" : text),
    };
  }

  async function exportDebugFile(params) {
    const { uxpStorage, localFileSystem } = requireLocalFileSystem();
    const fileName = String(params?.fileName || "callapic-debug.json");
    const text = String(params?.text || "");
    const file = await localFileSystem.getFileForSaving(fileName, {
      types: ["json"],
    });
    if (!file) return { canceled: true };
    await file.write(text, { format: uxpStorage.formats.utf8 });
    return {
      canceled: false,
      name: String(file.name || fileName),
    };
  }

  async function releaseLocalEditEntry(entry, settings, deleteFiles) {
    if (!entry) return;
    if (deleteFiles && entry.providerFileIds?.length && openaiFiles) {
      await Promise.all(
        entry.providerFileIds.map((fileId) =>
          openaiFiles
            .deleteFile({
              endpoint: settings?.endpoint,
              apiKey: settings?.apiKey,
              fileId,
            })
            .catch(() => false),
        ),
      );
    }
    if (entry.selectionChannelName) {
      await photoshop
        .deleteLocalEditChannel(entry.selectionChannelName)
        .catch(() => false);
    }
  }

  async function pruneLocalEditCache() {
    while (localEditCache.size > LOCAL_EDIT_CACHE_LIMIT) {
      const oldest = localEditCache.entries().next().value;
      if (!oldest) break;
      localEditCache.delete(oldest[0]);
      await releaseLocalEditEntry(oldest[1], null, false);
    }
  }

  async function prepareLocalEdit(params) {
    const targetWidth = Math.round(Number(params?.targetWidth) || 0);
    const targetHeight = Math.round(Number(params?.targetHeight) || 0);
    const maxBase64Length = Math.ceil((50 * 1024 * 1024 * 4) / 3);
    let pair = null;
    let maxPixels = 16777216;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      pair = await photoshop.captureLocalEditPair({
        maxPixels,
        targetWidth,
        targetHeight,
        captureImage: false,
      });
      const fits = pair.mask.base64.length <= maxBase64Length;
      if (fits) break;
      await photoshop.deleteLocalEditChannel(pair.selectionChannelName);
      if (targetWidth > 0 && targetHeight > 0) {
        throw new Error("当前选区的蒙版超过 50 MB，无法提交");
      }
      maxPixels = Math.max(
        655360,
        Math.floor(pair.width * pair.height * 0.65),
      );
      pair = null;
    }
    if (!pair) {
      throw new Error("局部编辑蒙版无法压缩到 50 MB 以内");
    }
    const maskPreviewDataUrl = pair.maskPreview?.base64
      ? `data:image/png;base64,${pair.maskPreview.base64}`
      : `data:image/png;base64,${pair.mask.base64}`;
    const maskSourceDataUrl = `data:image/png;base64,${pair.mask.base64}`;
    const maskCacheId = `mask-${Date.now()}-${++localEditCacheSequence}`;
    localEditCache.set(maskCacheId, {
      maskBase64: pair.mask.base64,
      width: pair.width,
      height: pair.height,
      resized: pair.resized,
      documentId: pair.documentId,
      documentName: pair.documentName,
      documentWidth: pair.documentWidth,
      documentHeight: pair.documentHeight,
      selectionBounds: pair.selectionBounds,
      selectionChannelName: pair.selectionChannelName,
      fileId: "",
      maskFileId: "",
      providerFileIds: [],
      pendingDeleteFileIds: [],
      createdAt: Date.now(),
    });
    pruneLocalEditCache().catch((error) => {
      root.logger.warn("清理旧本地蒙版缓存失败", {
        message: error.message || String(error),
      });
    });
    await root.logger.info("本地蒙版缓存已建立", {
      maskCacheId,
      width: pair.width,
      height: pair.height,
    });
    return {
      maskCacheId,
      maskPreviewDataUrl,
      maskSourceDataUrl,
      width: pair.width,
      height: pair.height,
      resized: pair.resized,
      documentId: pair.documentId,
      documentName: pair.documentName,
      documentWidth: pair.documentWidth,
      documentHeight: pair.documentHeight,
      selectionBounds: pair.selectionBounds,
      selectionChannelName: pair.selectionChannelName,
    };
  }

  async function clearLocalEditCache(params) {
    const maskCacheId = String(params?.maskCacheId || "");
    const entry = localEditCache.get(maskCacheId);
    const removed = localEditCache.delete(maskCacheId);
    if (removed) {
      await releaseLocalEditEntry(
        entry,
        params?.settings || {},
        Boolean(params?.deleteFiles),
      );
    }
    return removed;
  }

  async function clearLocalEditFiles(params) {
    const maskCacheId = String(params?.maskCacheId || "");
    const entry = localEditCache.get(maskCacheId);
    if (!entry) return true;
    const ids = Array.from(
      new Set([
        ...(entry.providerFileIds || []),
        ...(entry.pendingDeleteFileIds || []),
      ]),
    ).filter(Boolean);
    if (!ids.length) return true;
    const settings = params?.settings || {};
    await Promise.all(
      ids.map((fileId) =>
        openaiFiles
          ?.deleteFile({
            endpoint: settings.endpoint,
            apiKey: settings.apiKey,
            fileId,
          })
          .catch(() => false),
      ),
    );
    entry.fileId = "";
    entry.maskFileId = "";
    entry.providerFileIds = [];
    entry.pendingDeleteFileIds = [];
    return true;
  }

  function invalidateLocalEditFiles(params) {
    const entry = localEditCache.get(String(params?.maskCacheId || ""));
    if (!entry) return false;
    entry.pendingDeleteFileIds = Array.from(
      new Set([
        ...(entry.pendingDeleteFileIds || []),
        ...(entry.providerFileIds || []),
      ]),
    ).filter(Boolean);
    entry.fileId = "";
    entry.maskFileId = "";
    entry.providerFileIds = [];
    return true;
  }

  async function flushLocalEditCleanup(params) {
    const entry = localEditCache.get(String(params?.maskCacheId || ""));
    if (!entry || !entry.pendingDeleteFileIds?.length) return true;
    const settings = params?.settings || {};
    const ids = entry.pendingDeleteFileIds.slice();
    await Promise.all(
      ids.map((fileId) =>
        openaiFiles
          ?.deleteFile({
            endpoint: settings.endpoint,
            apiKey: settings.apiKey,
            fileId,
          })
          .catch(() => false),
      ),
    );
    entry.pendingDeleteFileIds = [];
    return true;
  }

  async function updateLocalEditMask(params) {
    const entry = localEditCache.get(String(params?.maskCacheId || ""));
    const maskBase64 = String(params?.maskBase64 || "");
    if (!entry || !maskBase64) return false;
    entry.maskBase64 = maskBase64;
    entry.pendingDeleteFileIds = Array.from(
      new Set([
        ...(entry.pendingDeleteFileIds || []),
        ...(entry.providerFileIds || []),
      ]),
    ).filter(Boolean);
    entry.fileId = "";
    entry.maskFileId = "";
    entry.providerFileIds = [];
    return true;
  }

  async function prepareGenerateParams(params) {
    const options = Object.assign({}, params || {});
    const sources = Array.isArray(options.sources)
      ? options.sources.slice()
      : [];
    const maskIndex = sources.findIndex((source) => source.maskCacheId);
    if (maskIndex < 0) {
      return { params: options, maskFileIds: [] };
    }
    const source = sources[maskIndex];
    const entry = localEditCache.get(source.maskCacheId);
    if (!entry) {
      throw new Error("本地蒙版缓存已失效，请重新添加或更新蒙版");
    }
    const settings = options.settings || {};
    const usesImages = String(settings.endpoint || "").includes("/images/");
    const enriched = Object.assign({}, source, {
      maskBase64: entry.maskBase64,
      width: entry.width,
      height: entry.height,
      maskCacheId: source.maskCacheId,
    });
    if (!usesImages) {
      if (!openaiFiles) throw new Error("Files API 适配器不可用");
      if (!enriched.base64) {
        throw new Error("首张参考图缺少本地图片数据");
      }
      if (!entry.fileId) {
        const imageFile = await openaiFiles.uploadFile({
          endpoint: settings.endpoint,
          apiKey: settings.apiKey,
          base64: enriched.base64,
          mimeType: enriched.mimeType || "image/png",
          filename: `callapic-local-${Date.now()}.png`,
        });
        entry.fileId = imageFile.id;
      }
      if (!entry.maskFileId) {
        const maskFile = await openaiFiles.uploadFile({
          endpoint: settings.endpoint,
          apiKey: settings.apiKey,
          base64: entry.maskBase64,
          mimeType: "image/png",
          filename: `callapic-mask-${Date.now()}.png`,
        });
        entry.maskFileId = maskFile.id;
      }
      entry.providerFileIds = [entry.fileId, entry.maskFileId];
      enriched.fileId = entry.fileId;
      enriched.maskFileId = entry.maskFileId;
      enriched.providerFileIds = entry.providerFileIds.slice();
    }
    sources[maskIndex] = enriched;
    return {
      params: Object.assign({}, options, { sources }),
      maskFileIds: entry.providerFileIds.slice(),
    };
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

  function sendProgress(id, progress) {
    if (!view || !id || !progress || typeof progress !== "object") return;
    try {
      view.postMessage({
        type: "laziie:progress",
        protocol: BRIDGE_PROTOCOL,
        id,
        progress,
      });
    } catch (error) {
      console.warn("[Callapic] Unable to send request progress", error);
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

  async function handleRequest(method, params, onProgress) {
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
      case "debug:pickImportFile":
        return importDebugFile();
      case "debug:exportFile":
        return exportDebugFile(params);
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
      case "asset:generate": {
        const requestApi = (detail) =>
          onProgress?.({
            stage: "request-api",
            title: "请求API",
            detail,
            progress: 18,
          });
        requestApi(
          params.sources?.length
            ? "正在准备参考图"
            : "正在发送生成请求",
        );
        const prepared = await prepareGenerateParams(params);
        const result = await assetManager.generate(
          Object.assign({}, prepared.params, { onProgress }),
        );
        return Object.assign({}, result, {
          maskFileIds: prepared.maskFileIds,
        });
      }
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
      case "openai:clearLocalEditCache":
        return clearLocalEditCache(params);
      case "openai:clearLocalEditFiles":
        return clearLocalEditFiles(params);
      case "openai:invalidateLocalEditFiles":
        return invalidateLocalEditFiles(params);
      case "openai:flushLocalEditCleanup":
        return flushLocalEditCleanup(params);
      case "openai:updateLocalEditMask":
        return updateLocalEditMask(params);
      case "openai:deleteFiles":
        return deleteOpenAIFiles(params);
      case "photoshop:captureSource":
        return photoshop.captureSource(String(params.kind));
      case "photoshop:preparePlacementSelection":
        return photoshop.preparePlacementSelection();
      case "photoshop:discardPlacementSelection":
        return photoshop.discardPlacementSelection(params.selection || {});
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
    const onProgress = (progress) => sendProgress(data.id, progress);
    Promise.resolve(handleRequest(data.method, params, onProgress))
      .then((result) => reply(data.id, true, result))
      .catch((error) => {
        console.error("[Callapic] Host bridge error", data.method, error);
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
    console.error("[Callapic] WebView failed to load", event);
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

  suppressPanelResizeGripper();
})();
