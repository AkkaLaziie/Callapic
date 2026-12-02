(function () {
  "use strict";

  const root = window.Laziie;
  const bridge = root.webviewBridge;
  const gemini = root.gemini;
  const openaiResponses = root.openaiResponses;
  const openaiImages = root.openaiImages;
  const utils = root.utils;

  const localAssets = new Map();
  let localSequence = 0;

  function bridgeCall(method, params, timeoutMs, onProgress) {
    return bridge.request(
      method,
      params || {},
      timeoutMs || 60000,
      onProgress,
    );
  }

  function reportProgress(onProgress, update) {
    if (typeof onProgress !== "function") return;
    try {
      onProgress(update);
    } catch (error) {
      console.warn("Unable to report asset progress", error);
    }
  }

  function createLocalAsset(base64, mimeType, options) {
    const settings = options || {};
    localSequence += 1;
    const assetId = `local-${Date.now().toString(36)}-${localSequence}`;
    localAssets.set(assetId, {
      assetId,
      base64,
      mimeType,
      width: settings.width || 0,
      height: settings.height || 0,
    });
    return assetId;
  }

  async function generate(params) {
    if (bridge.isWebView) {
      const options = params || {};
      const onProgress =
        typeof options.onProgress === "function" ? options.onProgress : null;
      const requestParams = Object.assign({}, options);
      delete requestParams.onProgress;
      delete requestParams.onRetry;
      const timeoutMs = Math.max(
        30000,
        Number(options.settings?.timeoutMs) || 120000,
      );
      return bridgeCall(
        "asset:generate",
        requestParams,
        timeoutMs + 120000,
        onProgress,
      );
    }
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
    reportProgress(onProgress, {
      stage: "request-api",
      title: "请求API",
      detail: "模型正在生成图片",
      progress: 24,
    });
    const result = await provider.generate(options);
    reportProgress(onProgress, {
      stage: "return-result",
      title: "返回结果",
      detail: "正在准备生成结果",
      progress: 58,
    });
    const dimensions = await utils.getImageDimensions(
      result.image.base64,
      result.image.mimeType,
    );
    const assetId = createLocalAsset(result.image.base64, result.image.mimeType, {
      width: dimensions.width,
      height: dimensions.height,
    });
    const thoughtAssets = [];
    for (const image of result.thoughtImages || []) {
      const thoughtId = createLocalAsset(image.base64, image.mimeType);
      thoughtAssets.push({
        assetId: thoughtId,
        mimeType: image.mimeType,
        previewDataUrl: `data:${image.mimeType};base64,${image.base64}`,
      });
    }
    return {
      assetId,
      mimeType: result.image.mimeType,
      width: dimensions.width,
      height: dimensions.height,
      previewDataUrl: `data:${result.image.mimeType};base64,${result.image.base64}`,
      interactionId: result.interactionId,
      status: result.status,
      thoughtSummaries: result.thoughtSummaries || [],
      thoughtAssets,
      usage: result.usage || null,
      revisedPrompt: result.revisedPrompt || "",
      responseId: result.responseId || result.interactionId || "",
    };
  }

  async function getAssetDataUrl(assetId) {
    if (bridge.isWebView) {
      return bridgeCall("asset:getDataUrl", { assetId }, 120000);
    }
    const asset = localAssets.get(String(assetId || ""));
    if (!asset) throw new Error("图片资产不存在或已被清理");
    return {
      assetId: asset.assetId,
      mimeType: asset.mimeType,
      width: asset.width,
      height: asset.height,
      dataUrl: `data:${asset.mimeType};base64,${asset.base64}`,
    };
  }

  async function placeAsset(assetId, options) {
    if (bridge.isWebView) {
      return bridgeCall(
        "asset:place",
        { assetId, options: options || {} },
        120000,
      );
    }
    const asset = localAssets.get(String(assetId || ""));
    if (!asset) throw new Error("图片资产不存在或已被清理");
    return root.photoshop.placeImage(
      { base64: asset.base64, mimeType: asset.mimeType },
      options || {},
    );
  }

  async function revealAsset(assetId) {
    if (bridge.isWebView) {
      return bridgeCall("asset:reveal", { assetId }, 120000);
    }
    const asset = localAssets.get(String(assetId || ""));
    if (!asset) throw new Error("图片资产不存在或已被清理");
    return root.photoshop.revealImage(
      asset.base64,
      asset.mimeType,
      `callapic-${assetId}.jpg`,
    );
  }

  async function importDataUrl(dataUrl, options) {
    if (bridge.isWebView) {
      return bridgeCall(
        "asset:importDataUrl",
        { dataUrl, options: options || {} },
        120000,
      );
    }
    const parsed = utils.stripDataUrlPrefix(dataUrl);
    if (!parsed.base64) throw new Error("旧会话图片数据无效");
    const dimensions = await utils.getImageDimensions(
      parsed.base64,
      parsed.mimeType,
    );
    const assetId = createLocalAsset(parsed.base64, parsed.mimeType, dimensions);
    return {
      assetId,
      mimeType: parsed.mimeType || "image/jpeg",
      width: dimensions.width,
      height: dimensions.height,
      previewDataUrl: dataUrl,
    };
  }

  root.assetBridge = {
    generate,
    getAssetDataUrl,
    placeAsset,
    revealAsset,
    importDataUrl,
  };
})();
