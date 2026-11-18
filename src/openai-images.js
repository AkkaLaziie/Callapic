(function () {
  "use strict";

  const root = (window.Laziie = window.Laziie || {});
  const constants = root.constants;
  const utils = root.utils;
  const logger = root.logger;
  const responses = root.openaiResponses;

  function text(value) {
    return String(value == null ? "" : value);
  }

  function validateSettings(settings) {
    const resolved = settings || {};
    if (!/^https?:\/\//i.test(text(resolved.endpoint))) {
      throw new Error("请先设置有效的 URL");
    }
    if (!text(resolved.model).trim()) throw new Error("模型 ID 不能为空");
    if (!text(resolved.apiKey).trim()) throw new Error("请先填写 API Key");
    return resolved;
  }

  function buildHeaders(settings) {
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    if (settings.apiKey) headers.Authorization = `Bearer ${settings.apiKey}`;
    return headers;
  }

  function buildPrompt(options) {
    return [
      text(options.prompt).trim(),
      text(options.modeInstruction).trim()
        ? `执行要求：${text(options.modeInstruction).trim()}`
        : "",
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  function buildRequestBody(options) {
    const settings = options.settings || {};
    if ((options.sources || []).length) {
      throw new Error(
        "Images API 暂不支持带参考图的编辑，请把 URL 切换为 Responses API",
      );
    }
    const transparent =
      options.mode === "cutout" ||
      options.mode === "translucent" ||
      settings.background === "transparent";
    let outputFormat = text(settings.outputFormat || "png").toLowerCase();
    if (!["png", "jpeg", "webp"].includes(outputFormat)) outputFormat = "png";
    if (transparent && outputFormat === "jpeg") outputFormat = "png";
    const body = {
      model: settings.model,
      prompt: buildPrompt(options),
      n: 1,
      quality: settings.quality || "auto",
      size: responses.resolveOutputSize(settings),
      background: transparent
        ? "transparent"
        : settings.background || "auto",
      output_format: outputFormat,
    };
    const compression = Number(settings.outputCompression);
    if (
      Number.isFinite(compression) &&
      compression >= 0 &&
      compression <= 100 &&
      (outputFormat === "jpeg" || outputFormat === "webp")
    ) {
      body.output_compression = Math.round(compression);
    }
    return body;
  }

  async function request(settings, body) {
    const timeoutMs = Math.max(10000, Number(settings.timeoutMs) || 180000);
    const bridge = root.webviewBridge;
    if (bridge && bridge.isWebView) {
      return bridge.request(
        "network:fetch",
        {
          url: settings.endpoint,
          method: "POST",
          headers: buildHeaders(settings),
          body: JSON.stringify(body),
          timeoutMs,
        },
        timeoutMs + 5000,
      );
    }
    const controller =
      typeof AbortController === "function" ? new AbortController() : null;
    let timer = null;
    if (controller) {
      timer = setTimeout(() => controller.abort(), timeoutMs);
    }
    try {
      const response = await fetch(settings.endpoint, {
        method: "POST",
        headers: buildHeaders(settings),
        body: JSON.stringify(body),
        signal: controller ? controller.signal : undefined,
      });
      return {
        ok: Boolean(response.ok),
        status: Number(response.status) || 0,
        statusText: String(response.statusText || ""),
        body: await response.text(),
      };
    } finally {
      if (timer != null) clearTimeout(timer);
    }
  }

  function parseResponse(data) {
    const item = Array.isArray(data.data) ? data.data[0] : null;
    if (!item?.b64_json) {
      const message = text(data.error?.message);
      throw new Error(message || "Images API 没有返回图片数据");
    }
    const image = {
      base64: item.b64_json,
      mimeType: utils.detectImageMime(item.b64_json, "image/png"),
      path: "data[0].b64_json",
    };
    return {
      interactionId: "",
      responseId: "",
      status: "completed",
      image,
      images: [image],
      revisedPrompt: text(item.revised_prompt),
      thoughtSummaries: [],
      thoughtImages: [],
      usage: data.usage || null,
      raw: data,
    };
  }

  async function generate(options) {
    const settings = validateSettings(options.settings || {});
    const body = buildRequestBody(options);
    let attempt = 0;
    const retryCount = Math.max(0, Number(settings.retryCount) || 0);
    const retryDelayMs = Math.max(0, Number(settings.retryDelayMs) || 0);
    while (true) {
      try {
        const response = await request(settings, body);
        const textBody = text(response.body);
        if (!response.ok) {
          const error = utils.buildApiError(
            response.status,
            response.statusText,
            textBody,
          );
          error.retryable =
            response.status === 408 ||
            response.status === 429 ||
            response.status >= 500;
          throw error;
        }
        return parseResponse(JSON.parse(textBody));
      } catch (error) {
        if (attempt >= retryCount || error.retryable === false) throw error;
        attempt += 1;
        await logger.warn("Images API 请求失败，准备重试", {
          attempt,
          message: error.message || String(error),
        });
        if (options.onRetry) {
          await options.onRetry({
            attempt,
            total: retryCount,
            delayMs: retryDelayMs,
            error,
          });
        }
        await utils.sleep(retryDelayMs);
      }
    }
  }

  root.openaiImages = {
    validateSettings,
    buildHeaders,
    buildRequestBody,
    parseResponse,
    generate,
    listModels: responses.listModels,
    testConnection: responses.testConnection,
    resolveOutputSize: responses.resolveOutputSize,
  };
})();
