(function () {
  "use strict";

  const root = window.Laziie;
  const constants = root.constants;
  const utils = root.utils;
  const logger = root.logger;
  const gemini = root.gemini;
  const openaiResponses = root.openaiResponses;
  const openaiImages = root.openaiImages;
  const photoshop = root.photoshop;

  const ASSET_INDEX_KEY = "laziie-studio.asset-index.v1";
  const ASSET_DEDUPE_VERSION_KEY = "laziie-studio.asset-dedupe.v1";
  const PREVIEW_SIZE = 360;
  const PREVIEW_TIMEOUT_MS = 6000;

  let folderPromise = null;
  let indexCache = null;
  let assetSequence = 0;

  function getFileSystem() {
    return require("uxp").storage.localFileSystem;
  }

  function extensionForMime(mimeType) {
    if (mimeType === "image/png") return "png";
    if (mimeType === "image/webp") return "webp";
    return "jpg";
  }

  function mimeTypeForExtension(extension) {
    if (extension === "png") return "image/png";
    if (extension === "webp") return "image/webp";
    return "image/jpeg";
  }

  function hashText(value) {
    let hash = 2166136261;
    const text = String(value || "");
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
  }

  function createAssetId(kind, interactionId) {
    const timestamp = Date.now();
    assetSequence += 1;
    return `${kind || "result"}-${timestamp.toString(36)}-${hashText(
      `${interactionId || ""}:${timestamp}:${assetSequence}`,
    )}`;
  }

  async function createPreviewDataUrl(base64, mimeType, size) {
    let timer = null;
    try {
      return await Promise.race([
        utils.createThumbnail(base64, mimeType, size, 0.76),
        new Promise((resolve, reject) => {
          timer = setTimeout(
            () => reject(new Error("缩略图生成超时")),
            PREVIEW_TIMEOUT_MS,
          );
        }),
      ]);
    } catch (error) {
      await logger.warn("图片预览生成失败，继续保存原图", {
        message: error?.message || String(error),
      });
      return "";
    } finally {
      if (timer != null) clearTimeout(timer);
    }
  }

  async function createAssetPreview(base64, mimeType, settings) {
    if (settings.preview === false) return "";
    return createPreviewDataUrl(
      base64,
      mimeType,
      settings.previewSize || PREVIEW_SIZE,
    );
  }

  async function notifyProgress(onProgress, update) {
    if (typeof onProgress !== "function") return;
    try {
      await onProgress(update);
    } catch (error) {
      console.warn("Unable to report asset progress", error);
    }
  }

  async function getAssetsFolder() {
    if (!folderPromise) {
      folderPromise = (async () => {
        const fileSystem = getFileSystem();
        const dataFolder = await fileSystem.getDataFolder();
        try {
          return await dataFolder.getEntry("assets");
        } catch (error) {
          return dataFolder.createFolder("assets");
        }
      })();
    }
    return folderPromise;
  }

  function readIndex() {
    if (indexCache) return indexCache;
    try {
      const parsed = JSON.parse(localStorage.getItem(ASSET_INDEX_KEY) || "[]");
      indexCache = Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      indexCache = [];
    }
    return indexCache;
  }

  function saveIndex() {
    localStorage.setItem(ASSET_INDEX_KEY, JSON.stringify(readIndex()));
  }

  function getRetentionLimits() {
    let settings = {};
    try {
      settings =
        JSON.parse(
          localStorage.getItem(constants.STORAGE_KEYS.settings) || "{}",
        ) || {};
    } catch (error) {
      settings = {};
    }
    const configuredDays = Number(settings.assetMaxAgeDays);
    const days = Number.isFinite(configuredDays)
      ? Math.max(0, Math.round(configuredDays))
      : constants.DEFAULT_SETTINGS.assetMaxAgeDays;
    const megabytes = Math.max(
      1,
      Math.round(
        Number(settings.assetMaxTotalMB) ||
          constants.DEFAULT_SETTINGS.assetMaxTotalMB,
      ),
    );
    return {
      maxAgeMs:
        days === 0 ? Number.POSITIVE_INFINITY : days * 24 * 60 * 60 * 1000,
      maxTotalBytes: megabytes * 1024 * 1024,
    };
  }

  async function writeBase64File(file, base64) {
    const storage = require("uxp").storage;
    const bytes = utils.base64ToUint8Array(base64);
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    );
    await file.write(buffer, { format: storage.formats.binary });
  }

  async function readBase64File(file) {
    const storage = require("uxp").storage;
    const buffer = await file.read({ format: storage.formats.binary });
    return utils.arrayBufferToBase64(buffer);
  }

  async function deleteAssetEntry(entry) {
    if (!entry?.fileName) return;
    const shared = readIndex().some(
      (item) => item !== entry && item.fileName === entry.fileName,
    );
    if (shared) return;
    try {
      const folder = await getAssetsFolder();
      const file = await folder.getEntry(entry.fileName);
      await file.delete();
    } catch (error) {
      await logger.warn("清理图片资产失败", {
        assetId: entry.assetId,
        message: error?.message || String(error),
      });
    }
  }

  async function pruneAssets() {
    const now = Date.now();
    const limits = getRetentionLimits();
    const expired = [];
    const kept = [];
    readIndex().forEach((entry) => {
      if (!entry?.assetId) return;
      const lastAccess = Number(entry.lastAccessAt || entry.createdAt || 0);
      if (!lastAccess || now - lastAccess > limits.maxAgeMs) expired.push(entry);
      else kept.push(entry);
    });
    for (const entry of expired) await deleteAssetEntry(entry);

    kept.sort(
      (left, right) =>
        Number(right.lastAccessAt || right.createdAt || 0) -
        Number(left.lastAccessAt || left.createdAt || 0),
    );
    let totalBytes = 0;
    const retained = [];
    for (const entry of kept) {
      const size = Math.max(0, Number(entry.sizeBytes) || 0);
      if (totalBytes + size > limits.maxTotalBytes) {
        await deleteAssetEntry(entry);
        continue;
      }
      totalBytes += size;
      retained.push(entry);
    }
    indexCache = retained;
    saveIndex();
    return { count: retained.length, totalBytes };
  }

  async function saveImageAsset(base64, mimeType, options) {
    const settings = options || {};
    const resolvedMime = mimeType || "image/jpeg";
    const contentHash = hashText(`${resolvedMime}:${base64}`);
    const existing = readIndex().find(
      (entry) => entry.contentHash === contentHash && entry.fileName,
    );
    if (existing) {
      const folder = await getAssetsFolder();
      let file = null;
      try {
        file = await folder.getEntry(existing.fileName);
      } catch (error) {
        file = null;
      }
      if (file) {
        const previewDataUrl = await createAssetPreview(
          base64,
          resolvedMime,
          settings,
        );
        existing.lastAccessAt = Date.now();
        saveIndex();
        return { entry: existing, file, previewDataUrl };
      }
    }
    const extension = extensionForMime(resolvedMime);
    const assetId = createAssetId(settings.kind || "result", settings.interactionId);
    const fileName = `${assetId}.${extension}`;
    const folder = await getAssetsFolder();
    const file = await folder.createFile(fileName, { overwrite: true });
    await writeBase64File(file, base64);
    const previewDataUrl = await createAssetPreview(
      base64,
      resolvedMime,
      settings,
    );
    const now = Date.now();
    const entry = {
      assetId,
      fileName,
      kind: settings.kind || "result",
      mimeType: resolvedMime,
      width: Number(settings.width) || 0,
      height: Number(settings.height) || 0,
      interactionId: String(settings.interactionId || ""),
      createdAt: now,
      lastAccessAt: now,
      sizeBytes: Math.floor((String(base64 || "").length * 3) / 4),
      contentHash,
    };
    readIndex().push(entry);
    saveIndex();
    await pruneAssets();
    return { entry, file, previewDataUrl };
  }

  async function compactAssets() {
    if (localStorage.getItem(ASSET_DEDUPE_VERSION_KEY) === "1") {
      return { skipped: true, removed: 0 };
    }
    const folder = await getAssetsFolder();
    const hashed = [];
    for (const entry of readIndex()) {
      if (!entry?.fileName) continue;
      try {
        const file = await folder.getEntry(entry.fileName);
        const base64 = await readBase64File(file);
        hashed.push({
          entry,
          hash: hashText(`${entry.mimeType || "image/png"}:${base64}`),
        });
      } catch (error) {
        // Missing files remain untouched so their session can still report the issue.
      }
    }
    const groups = new Map();
    hashed.forEach((item) => {
      const group = groups.get(item.hash) || [];
      group.push(item.entry);
      groups.set(item.hash, group);
    });
    let removed = 0;
    for (const [hash, group] of groups) {
      if (group.length < 2) {
        group[0].contentHash = hash;
        continue;
      }
      group.sort(
        (left, right) =>
          Number(right.lastAccessAt || right.createdAt || 0) -
          Number(left.lastAccessAt || left.createdAt || 0),
      );
      const canonical = group[0];
      canonical.contentHash = hash;
      canonical.aliasOf = "";
      canonical.sizeBytes = Math.max(0, Number(canonical.sizeBytes) || 0);
      for (const duplicate of group.slice(1)) {
        const duplicateFile = duplicate.fileName;
        duplicate.fileName = canonical.fileName;
        duplicate.contentHash = hash;
        duplicate.aliasOf = canonical.assetId;
        duplicate.sizeBytes = 0;
        if (
          duplicateFile &&
          duplicateFile !== canonical.fileName &&
          !group.some(
            (item) =>
              item !== duplicate &&
              item.fileName === duplicateFile &&
              item.aliasOf !== canonical.assetId,
          )
        ) {
          try {
            const file = await folder.getEntry(duplicateFile);
            await file.delete();
            removed += 1;
          } catch (error) {
            await logger.warn("清理重复图片资产失败", {
              fileName: duplicateFile,
              message: error?.message || String(error),
            });
          }
        }
      }
    }
    saveIndex();
    localStorage.setItem(ASSET_DEDUPE_VERSION_KEY, "1");
    return { skipped: false, removed };
  }

  function findEntry(assetId) {
    const id = String(assetId || "");
    return readIndex().find((entry) => entry.assetId === id) || null;
  }

  async function getEntryFile(entry) {
    if (!entry) throw new Error("图片资产不存在或已被清理");
    const folder = await getAssetsFolder();
    try {
      return await folder.getEntry(entry.fileName);
    } catch (error) {
      throw new Error("图片资产文件不存在或已被清理");
    }
  }

  function touchEntry(entry) {
    entry.lastAccessAt = Date.now();
    saveIndex();
  }

  async function readAsset(assetId) {
    const entry = findEntry(assetId);
    const file = await getEntryFile(entry);
    const base64 = await readBase64File(file);
    touchEntry(entry);
    return { entry, file, base64 };
  }

  async function getAssetDataUrl(assetId) {
    const asset = await readAsset(assetId);
    return {
      assetId: asset.entry.assetId,
      mimeType: asset.entry.mimeType,
      width: asset.entry.width,
      height: asset.entry.height,
      dataUrl: `data:${asset.entry.mimeType};base64,${asset.base64}`,
    };
  }

  async function placeAsset(assetId, options) {
    const asset = await readAsset(assetId);
    return photoshop.placeImage(
      { file: asset.file, mimeType: asset.entry.mimeType },
      options || {},
    );
  }

  async function revealAsset(assetId) {
    const asset = await readAsset(assetId);
    return photoshop.revealFile(asset.file);
  }

  async function importDataUrl(dataUrl, options) {
    const parsed = utils.stripDataUrlPrefix(dataUrl);
    if (!parsed.base64) throw new Error("旧会话图片数据无效");
    const mimeType =
      parsed.mimeType || options?.mimeType || "image/jpeg";
    const dimensions = await utils.getImageDimensions(
      parsed.base64,
      mimeType,
    );
    const saved = await saveImageAsset(parsed.base64, mimeType, {
      kind: "imported",
      interactionId: options?.interactionId || "",
      width: dimensions.width,
      height: dimensions.height,
    });
    return {
      assetId: saved.entry.assetId,
      mimeType: saved.entry.mimeType,
      width: saved.entry.width,
      height: saved.entry.height,
      previewDataUrl: saved.previewDataUrl,
    };
  }

  async function generate(params) {
    const options = params || {};
    const onProgress =
      typeof options.onProgress === "function" ? options.onProgress : null;
    const isImages =
      options.settings?.protocol === "openai" &&
      String(options.settings?.endpoint || "").includes("/images/");
    const provider =
      options.settings?.protocol === "openai"
        ? isImages
          ? openaiImages
          : openaiResponses
        : gemini;
    if (!provider) throw new Error("模型供应商适配器不可用");
    await notifyProgress(onProgress, {
      stage: "request-api",
      title: "请求API",
      detail:
        options.sources?.length > 0
          ? "正在准备参考图并请求模型"
          : "模型正在生成图片",
      progress: 24,
    });
    const result = await provider.generate({
      settings: options.settings || {},
      prompt: options.prompt || "",
      sources: options.sources || [],
      mode: options.mode || "free",
      previousInteractionId: options.previousInteractionId || "",
      maskFileId: options.maskFileId || "",
      onRetry: async (retry) => {
        const seconds = Math.round(Number(retry.delayMs || 0) / 1000);
        await notifyProgress(onProgress, {
          stage: "retry",
          title: `等待重试 ${retry.attempt}/${retry.total}`,
          detail: `${seconds} 秒后再次请求 API`,
          progress: 30,
        });
        if (typeof options.onRetry === "function") {
          await options.onRetry(retry);
        }
      },
    });
    await notifyProgress(onProgress, {
      stage: "return-result",
      title: "返回结果",
      detail: "图片已返回，正在读取尺寸",
      progress: 58,
    });
    const dimensions = await utils.getImageDimensions(
      result.image.base64,
      result.image.mimeType,
    );
    await notifyProgress(onProgress, {
      stage: "save-image",
      title: "保存原图",
      detail: "正在写入资产缓存",
      progress: 68,
    });
    const saved = await saveImageAsset(
      result.image.base64,
      result.image.mimeType,
      {
        kind: "result",
        interactionId: result.interactionId,
        width: dimensions.width,
        height: dimensions.height,
        // The WebView rebuilds the result thumbnail from the saved asset.
        preview: false,
      },
    );
    const thoughtAssets = [];
    for (const image of result.thoughtImages || []) {
      const thought = await saveImageAsset(image.base64, image.mimeType, {
        kind: "thought",
        interactionId: result.interactionId,
        // Thought images are previewed from their saved asset in the WebView.
        preview: false,
      });
      thoughtAssets.push({
        assetId: thought.entry.assetId,
        mimeType: thought.entry.mimeType,
        previewDataUrl: thought.previewDataUrl,
      });
    }
    await notifyProgress(onProgress, {
      stage: "prepare-preview",
      title: "准备预览",
      detail: "正在生成轻量缩略图",
      progress: 78,
    });
    return {
      assetId: saved.entry.assetId,
      mimeType: saved.entry.mimeType,
      width: saved.entry.width,
      height: saved.entry.height,
      previewDataUrl: saved.previewDataUrl,
      interactionId: result.interactionId,
      status: result.status,
      thoughtSummaries: result.thoughtSummaries || [],
      thoughtAssets,
      usage: result.usage || null,
      revisedPrompt: result.revisedPrompt || "",
      responseId: result.responseId || result.interactionId || "",
    };
  }

  root.assetManager = {
    generate,
    getAssetDataUrl,
    placeAsset,
    revealAsset,
    importDataUrl,
    compactAssets,
    pruneAssets,
    saveImageAsset,
  };
})();
