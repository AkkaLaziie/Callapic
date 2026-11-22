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

  function editEndpoint(endpoint) {
    return text(endpoint).replace(
      /\/images\/generations\/?$/,
      "/images/edits",
    );
  }

  function buildEditForm(options) {
    if (typeof FormData !== "function" || typeof Blob !== "function") {
      throw new Error("当前环境不支持 Images API 图片编辑上传");
    }
    const sources = Array.isArray(options.sources) ? options.sources : [];
    if (!sources.length) throw new Error("Images 编辑至少需要一张输入图");
    const body = buildRequestBody(options);
    const form = new FormData();
    form.append("model", body.model);
    form.append("prompt", body.prompt);
    form.append("n", String(body.n));
    form.append("quality", body.quality);
    form.append("size", body.size);
    form.append("background", body.background);
    form.append("output_format", body.output_format);
    if (body.output_compression != null) {
      form.append("output_compression", String(body.output_compression));
    }
    const fieldName = sources.length > 1 ? "image[]" : "image";
    sources.forEach((source, index) => {
      if (!source.base64) {
        throw new Error(`参考图 ${index + 1} 缺少 Base64 图片数据`);
      }
      const mimeType = source.mimeType || "image/png";
      const extension = mimeType.includes("jpeg")
        ? "jpg"
        : mimeType.includes("webp")
          ? "webp"
          : "png";
      form.append(
        fieldName,
        new Blob([utils.base64ToUint8Array(source.base64)], {
          type: mimeType,
        }),
        `reference-${index + 1}.${extension}`,
      );
    });
    const maskSource = sources.find((source) => source.maskBase64);
    if (maskSource) {
      form.append(
        "mask",
        new Blob(
          [utils.base64ToUint8Array(maskSource.maskBase64)],
          { type: "image/png" },
        ),
        "mask.png",
      );
    }
    return form;
  }

  async function request(settings, endpoint, body, multipart) {
    const timeoutMs = Math.max(10000, Number(settings.timeoutMs) || 180000);
    const headers = multipart
      ? {
          Accept: "application/json",
          Authorization: `Bearer ${settings.apiKey}`,
        }
      : buildHeaders(settings);
    const bridge = root.webviewBridge;
    if (bridge && bridge.isWebView) {
      if (multipart) {
        throw new Error("Images 编辑请求需要通过宿主网络执行");
      }
      return bridge.request(
        "network:fetch",
        {
          url: endpoint,
          method: "POST",
          headers,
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
      const response = await fetch(endpoint, {
        method: "POST",
        headers,
        body: multipart ? body : JSON.stringify(body),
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
    const hasSources = Array.isArray(options.sources) && options.sources.length;
    const body = hasSources
      ? buildEditForm(options)
      : buildRequestBody(options);
    const endpoint = hasSources
      ? editEndpoint(settings.endpoint)
      : settings.endpoint;
    let attempt = 0;
    const retryCount = Math.max(0, Number(settings.retryCount) || 0);
    const retryDelayMs = Math.max(0, Number(settings.retryDelayMs) || 0);
    while (true) {
      try {
        const response = await request(
          settings,
          endpoint,
          body,
          hasSources,
        );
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
    buildEditForm,
    editEndpoint,
    parseResponse,
    generate,
    listModels: responses.listModels,
    testConnection: responses.testConnection,
    resolveOutputSize: responses.resolveOutputSize,
  };
})();
