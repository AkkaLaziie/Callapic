(function () {
  "use strict";

  const root = (window.Laziie = window.Laziie || {});
  const constants = root.constants;
  const utils = root.utils;
  const logger = root.logger;

  function getProtocolDefaults(protocolId) {
    const protocol = (constants.PROTOCOLS || []).find(
      (item) => item.id === protocolId,
    );
    return protocol || constants.PROTOCOLS[0];
  }

  function applyProtocolDefaults(settings) {
    const resolved = Object.assign({}, settings);
    const protocol = getProtocolDefaults(
      resolved.protocol || constants.DEFAULT_SETTINGS.protocol,
    );
    resolved.protocol = protocol.id;
    resolved.authHeader = protocol.authHeader;
    resolved.authPrefix = protocol.authPrefix || "";
    resolved.retryCount = Number.isFinite(Number(resolved.retryCount))
      ? Math.max(0, Math.round(Number(resolved.retryCount)))
      : constants.RETRY_COUNT;
    resolved.retryDelayMs = Number.isFinite(Number(resolved.retryDelayMs))
      ? Math.max(0, Math.round(Number(resolved.retryDelayMs)))
      : constants.RETRY_DELAY_MS;
    return resolved;
  }

  function validateSettings(settings) {
    const resolved = applyProtocolDefaults(settings || {});
    if (!resolved.endpoint || !/^https?:\/\//i.test(resolved.endpoint)) {
      throw new Error("请先设置有效的 API 地址");
    }
    if (!resolved.model) {
      throw new Error("模型 ID 不能为空");
    }
    if (!resolved.apiKey) {
      throw new Error("请先填写 API Key");
    }
    return resolved;
  }

  function buildHeaders(settings) {
    const resolved = applyProtocolDefaults(settings || {});
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    if (resolved.apiKey) {
      const headerName = String(resolved.authHeader || "").trim();
      if (headerName) {
        const prefix = String(resolved.authPrefix || "");
        headers[headerName] = prefix
          ? `${prefix}${resolved.apiKey}`
          : resolved.apiKey;
      }
    }
    if (resolved.protocol === "gemini") {
      headers["Api-Revision"] =
        constants.GEMINI_API_REVISION || "2026-05-20";
    }
    return headers;
  }

  function resolveOutputMime(settings) {
    const modelId = String(settings.model || "")
      .trim()
      .toLowerCase()
      .replace(/^models\//, "");
    // The Interactions schema currently advertises JPEG only. Nano Banana
    // 2.1 is the documented exception whose REST example accepts PNG.
    return modelId === "gemini-nano-banana-2.1"
      ? "image/png"
      : "image/jpeg";
  }

  function buildRequestBody(options) {
    const settings = applyProtocolDefaults(options.settings || {});
    const mode = options.mode || "free";
    const modeInstruction = options.modeInstruction || "";
    const prompt = String(options.prompt || "").trim();
    const finalPrompt = [
      prompt,
      modeInstruction ? `执行要求：${modeInstruction}` : "",
      mode === "translucent"
        ? "最终文件必须保留真实的透明通道，并以透明背景 PNG 输出。"
        : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const input = [{ type: "text", text: finalPrompt }];
    (options.sources || []).forEach((source, index) => {
      input.push({
        type: "text",
        text: source.slotName || `参考图 ${index + 1}`,
      });
      input.push({
        type: "image",
        mime_type: source.mimeType || "image/png",
        data: source.base64,
      });
    });

    const outputMime = resolveOutputMime(settings);
    const responseFormat = {
      type: "image",
      mime_type: outputMime,
      image_size: settings.imageSize || "1K",
    };
    if (settings.aspectRatio && settings.aspectRatio !== "auto") {
      responseFormat.aspect_ratio = settings.aspectRatio;
    }

    const generationConfig = {
      thinking_level: settings.thinkingLevel || "high",
      thinking_summaries: settings.thinkingSummaries || "none",
    };

    const maxOutputTokens = utils.parseNumericInput(settings.maxOutputTokens);
    if (Number.isFinite(maxOutputTokens) && maxOutputTokens > 0) {
      generationConfig.max_output_tokens = Math.round(maxOutputTokens);
    }
    const seed = utils.parseNumericInput(settings.seed);
    if (Number.isFinite(seed)) {
      generationConfig.seed = Math.round(seed);
    }
    const body = {
      model: settings.model,
      input,
      response_format: responseFormat,
      generation_config: generationConfig,
      store: settings.store !== false,
    };

    if (options.previousInteractionId) {
      body.previous_interaction_id = options.previousInteractionId;
    }
    if (settings.googleSearch) {
      body.tools = [{ type: "google_search" }];
    }

    return {
      body,
      finalPrompt,
      mode,
      sourceCount: (options.sources || []).length,
    };
  }

  function shouldRetry(error) {
    if (!error) return false;
    if (error.retryable === false) return false;
    if (error.retryable === true) return true;
    const status = Number(error.status);
    if (!Number.isFinite(status)) return true;
    return status === 408 || status === 429 || status >= 500;
  }

  async function requestInteraction(settings, body, timeoutMs) {
    const bridge = root.webviewBridge;
    if (bridge && bridge.isWebView) {
      return bridge.request(
        "network:fetch",
        {
          url: settings.endpoint.replace(/\/+$/, ""),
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
      const response = await fetch(settings.endpoint.replace(/\/+$/, ""), {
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

  async function fetchInteractionOnceWithStatus(settings, body) {
    const timeoutMs = Math.max(10000, Number(settings.timeoutMs) || 180000);
    try {
      const response = await requestInteraction(settings, body, timeoutMs);
      const text = String(response.body || "");
      if (!response.ok) {
        const apiError = utils.buildApiError(
          response.status,
          response.statusText,
          text,
        );
        apiError.retryable = shouldRetry(apiError);
        throw apiError;
      }
      try {
        return { data: JSON.parse(text), httpStatus: response.status };
      } catch (error) {
        const parseError = new Error(
          `API 返回了非 JSON 内容：${utils.truncate(text, 500)}`,
        );
        parseError.retryable = false;
        parseError.body = text;
        throw parseError;
      }
    } catch (error) {
      if (error && error.name === "AbortError") {
        const timeoutError = new Error("API 请求超时");
        timeoutError.retryable = true;
        throw timeoutError;
      }
      throw error;
    }
  }

  function buildModelsUrl(settings) {
    const endpoint = new URL(String(settings.endpoint || ""));
    const modelId = String(settings.model || "")
      .trim()
      .replace(/^models\//, "");
    if (!modelId) throw new Error("模型 ID 不能为空");
    const basePath = endpoint.pathname
      .replace(/\/+$/, "")
      .replace(/\/interactions$/, "");
    return `${endpoint.origin}${basePath}/models/${encodeURIComponent(modelId)}`;
  }

  function buildModelsListUrl(settings) {
    const endpoint = new URL(String(settings.endpoint || ""));
    const basePath = endpoint.pathname
      .replace(/\/+$/, "")
      .replace(/\/interactions$/, "");
    return `${endpoint.origin}${basePath}/models`;
  }

  async function requestModelsList(settings, timeoutMs) {
    const bridge = root.webviewBridge;
    const url = buildModelsListUrl(settings);
    if (bridge && bridge.isWebView) {
      return bridge.request(
        "network:fetch",
        {
          url,
          method: "GET",
          headers: buildHeaders(settings),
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
      const response = await fetch(url, {
        method: "GET",
        headers: buildHeaders(settings),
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

  async function listModels(settings) {
    const resolved = applyProtocolDefaults(settings || {});
    if (!resolved.endpoint) throw new Error("请先设置有效的 API 地址");
    if (!resolved.apiKey && resolved.protocol === "gemini") {
      throw new Error("请先填写 API Key");
    }
    const started = Date.now();
    const timeoutMs = Math.max(10000, Number(resolved.timeoutMs) || 30000);
    const response = await requestModelsList(resolved, timeoutMs);
    const text = String(response.body || "");
    if (!response.ok) {
      throw utils.buildApiError(
        response.status,
        response.statusText,
        text,
      );
    }
    let data;
    try {
      data = JSON.parse(text);
    } catch (error) {
      throw new Error("Models API 返回了无效 JSON");
    }
    const models = (Array.isArray(data.models) ? data.models : [])
      .map((model) => {
        const id = String(model.name || "")
          .replace(/^models\//, "")
          .trim();
        return {
          id,
          displayName: model.displayName || id,
        };
      })
      .filter((model) => model.id);
    return {
      models,
      httpStatus: response.status,
      status: "available",
      ms: Date.now() - started,
    };
  }

  async function requestModel(settings, timeoutMs) {
    const bridge = root.webviewBridge;
    const url = buildModelsUrl(settings);
    if (bridge && bridge.isWebView) {
      return bridge.request(
        "network:fetch",
        {
          url,
          method: "GET",
          headers: buildHeaders(settings),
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
      const response = await fetch(url, {
        method: "GET",
        headers: buildHeaders(settings),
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

  async function fetchModelOnceWithStatus(settings) {
    const timeoutMs = Math.max(10000, Number(settings.timeoutMs) || 30000);
    try {
      const response = await requestModel(settings, timeoutMs);
      const text = String(response.body || "");
      if (!response.ok) {
        const apiError = utils.buildApiError(
          response.status,
          response.statusText,
          text,
        );
        apiError.retryable = shouldRetry(apiError);
        throw apiError;
      }
      try {
        return {
          data: JSON.parse(text),
          httpStatus: response.status,
        };
      } catch (error) {
        const parseError = new Error(
          `Models API 返回了非 JSON 内容：${utils.truncate(text, 500)}`,
        );
        parseError.retryable = false;
        parseError.body = text;
        throw parseError;
      }
    } catch (error) {
      if (error && error.name === "AbortError") {
        const timeoutError = new Error("Models API 请求超时");
        timeoutError.retryable = true;
        throw timeoutError;
      }
      throw error;
    }
  }

  async function fetchInteractionOnce(settings, body) {
    const result = await fetchInteractionOnceWithStatus(settings, body);
    return result.data;
  }

  async function fetchWithRetries(settings, body, options) {
    const resolved = applyProtocolDefaults(settings || {});
    const retryCount = Math.max(
      0,
      Number.isFinite(Number(resolved.retryCount))
        ? Math.round(Number(resolved.retryCount))
        : constants.RETRY_COUNT,
    );
    const retryDelayMs = Math.max(
      0,
      Number.isFinite(Number(resolved.retryDelayMs))
        ? Math.round(Number(resolved.retryDelayMs))
        : constants.RETRY_DELAY_MS,
    );
    let attempt = 0;

    while (true) {
      try {
        return await fetchInteractionOnce(resolved, body);
      } catch (error) {
        if (attempt >= retryCount || !shouldRetry(error)) {
          throw error;
        }
        attempt += 1;
        const delaySeconds = Math.round(retryDelayMs / 1000);
        await logger.warn(
          `API 请求失败，${delaySeconds} 秒后进行第 ${attempt}/${retryCount} 次重试`,
          {
            status: error.status || null,
            message: error.message || String(error),
          },
        );
        if (options && typeof options.onRetry === "function") {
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

  async function fetchInteraction(settings, body, options) {
    return fetchWithRetries(settings, body, options);
  }

  function collectImageCandidates(value, path, output, seen, sourceRole) {
    if (!value || typeof value !== "object") return;
    if (seen.has(value)) return;
    seen.add(value);

    const objectPath = path || "$";
    const type = String(value.type || value.kind || "").toLowerCase();
    const currentRole =
      type === "thought"
        ? "thought"
        : type === "model_output"
          ? "model_output"
          : sourceRole || "";
    const mimeType =
      value.mime_type || value.mimeType || value.inline_data?.mime_type || "";
    const data =
      value.data ||
      value.base64 ||
      value.inline_data?.data ||
      value.inlineData?.data ||
      "";

    if (
      typeof data === "string" &&
      data.length > 128 &&
      (String(value.type || "").toLowerCase() === "image" ||
        String(mimeType).startsWith("image/") ||
        /output_image|generated_image|inline_data|inlineData/i.test(objectPath))
    ) {
      output.push({
        base64: data,
        mimeType: mimeType || utils.detectImageMime(data, "image/png"),
        path: objectPath,
        sourceRole: currentRole,
      });
    }

    if (Array.isArray(value)) {
      value.forEach((item, index) =>
        collectImageCandidates(
          item,
          `${objectPath}[${index}]`,
          output,
          seen,
          currentRole,
        ),
      );
      return;
    }

    Object.keys(value).forEach((key) => {
      collectImageCandidates(
        value[key],
        `${objectPath}.${key}`,
        output,
        seen,
        currentRole,
      );
    });
  }

  function collectThoughtSummary(value, path, textOutput, imageOutput, seen) {
    if (!value || typeof value !== "object") return;
    if (seen.has(value)) return;
    seen.add(value);
    const objectPath = path || "$";
    if (Array.isArray(value)) {
      value.forEach((item, index) =>
        collectThoughtSummary(
          item,
          `${objectPath}[${index}]`,
          textOutput,
          imageOutput,
          seen,
        ),
      );
      return;
    }
    const type = String(value.type || value.kind || "").toLowerCase();
    const mimeType =
      value.mime_type || value.mimeType || value.inline_data?.mime_type || "";
    const data =
      value.data ||
      value.base64 ||
      value.inline_data?.data ||
      value.inlineData?.data ||
      "";
    if (
      typeof data === "string" &&
      data.length > 128 &&
      (type === "image" || String(mimeType).startsWith("image/"))
    ) {
      imageOutput.push({
        base64: data,
        mimeType: utils.detectImageMime(data, mimeType || "image/png"),
        path: objectPath,
      });
    }
    const text =
      typeof value.text === "string"
        ? value.text
        : typeof value.summary === "string"
          ? value.summary
          : typeof value.thought === "string"
            ? value.thought
            : "";
    if (text.trim()) {
      textOutput.push(text.trim());
    }
    Object.keys(value).forEach((key) => {
      if (["data", "base64", "inline_data", "inlineData"].includes(key)) return;
      collectThoughtSummary(
        value[key],
        `${objectPath}.${key}`,
        textOutput,
        imageOutput,
        seen,
      );
    });
  }

  function collectThoughtContent(value, path, textOutput, imageOutput, seen) {
    if (!value || typeof value !== "object") return;
    if (seen.has(value)) return;
    seen.add(value);
    const objectPath = path || "$";
    if (Array.isArray(value)) {
      value.forEach((item, index) =>
        collectThoughtContent(
          item,
          `${objectPath}[${index}]`,
          textOutput,
          imageOutput,
          seen,
        ),
      );
      return;
    }
    const type = String(value.type || value.kind || "").toLowerCase();
    if (type === "thought") {
      collectThoughtSummary(
        value.summary || value.content,
        `${objectPath}.summary`,
        textOutput,
        imageOutput,
        new Set(),
      );
    }
    Object.keys(value).forEach((key) => {
      collectThoughtContent(
        value[key],
        `${objectPath}.${key}`,
        textOutput,
        imageOutput,
        seen,
      );
    });
  }

  function extractTextFromResponse(value, output, seen) {
    if (!value || typeof value !== "object") return;
    if (seen.has(value)) return;
    seen.add(value);
    if (Array.isArray(value)) {
      value.forEach((item) => extractTextFromResponse(item, output, seen));
      return;
    }
    if (
      typeof value.text === "string" &&
      value.text.trim() &&
      String(value.type || "").toLowerCase() !== "image"
    ) {
      output.push(value.text.trim());
    }
    Object.keys(value).forEach((key) =>
      extractTextFromResponse(value[key], output, seen),
    );
  }

  function parseInteractionResponse(response) {
    const status = String(response.status || "").toLowerCase();
    if (["failed", "cancelled", "incomplete"].includes(status)) {
      const textParts = [];
      extractTextFromResponse(response, textParts, new Set());
      const message =
        response.error?.message ||
        response.error ||
        textParts.join("\n") ||
        `交互状态为 ${status}`;
      throw new Error(`生成失败：${utils.truncate(message, 900)}`);
    }

    const imageCandidates = [];
    collectImageCandidates(response, "$", imageCandidates, new Set());
    const uniqueImages = [];
    const seenData = new Set();
    imageCandidates.forEach((candidate) => {
      if (!seenData.has(candidate.base64)) {
        seenData.add(candidate.base64);
        uniqueImages.push(candidate);
      }
    });
    uniqueImages.sort((left, right) => {
      const score = (candidate) => {
        let value = 0;
        if (candidate.sourceRole === "model_output") value += 200;
        if (candidate.sourceRole === "thought") value -= 100;
        if (/output_image/i.test(candidate.path)) value += 100;
        if (/model_output/i.test(candidate.path)) value += 50;
        if (/steps/i.test(candidate.path)) value += 20;
        return value;
      };
      return score(right) - score(left);
    });

    const images = uniqueImages.map((candidate) => ({
      base64: candidate.base64,
      mimeType: utils.detectImageMime(
        candidate.base64,
        candidate.mimeType || "image/png",
      ),
      path: candidate.path,
    }));

    const thoughtTexts = [];
    const thoughtImageCandidates = [];
    collectThoughtContent(
      response,
      "$",
      thoughtTexts,
      thoughtImageCandidates,
      new Set(),
    );
    const thoughtImages = [];
    const seenThoughtImages = new Set();
    thoughtImageCandidates.forEach((candidate) => {
      if (seenThoughtImages.has(candidate.base64)) return;
      seenThoughtImages.add(candidate.base64);
      thoughtImages.push(candidate);
    });

    if (!images.length) {
      const textParts = [];
      extractTextFromResponse(response, textParts, new Set());
      const message = textParts.join("\n");
      throw new Error(
        message
          ? `API 没有返回图片：${utils.truncate(message, 900)}`
          : "API 没有返回可用的图片数据",
      );
    }

    return {
      interactionId: response.id || response.interaction_id || "",
      status: response.status || "completed",
      image: images[0],
      images,
      thoughtSummaries: Array.from(new Set(thoughtTexts)),
      thoughtImages,
      usage: response.usage || null,
      raw: response,
    };
  }

  async function generate(options) {
    const settings = validateSettings(options.settings || {});
    const request = buildRequestBody(Object.assign({}, options, { settings }));

    await logger.info("准备调用 Gemini Interactions API", {
      protocol: settings.protocol,
      model: settings.model,
      mode: request.mode,
      sourceCount: request.sourceCount,
      previousInteractionId: options.previousInteractionId || null,
      endpoint: settings.endpoint,
    });

    const response = await fetchWithRetries(settings, request.body, {
      onRetry: options.onRetry,
    });

    const result = parseInteractionResponse(response);
    await logger.info("Gemini API 返回图片", {
      interactionId: result.interactionId,
      mimeType: result.image.mimeType,
      status: result.status,
      thinkingLevel: settings.thinkingLevel,
      thinkingSummaries: settings.thinkingSummaries,
      thoughtSummaryCount: result.thoughtSummaries.length,
      thoughtImageCount: result.thoughtImages.length,
      usage: result.usage,
    });
    return result;
  }

  async function testConnection(settings) {
    const resolved = validateSettings(settings || {});
    const started = Date.now();
    const result = await fetchModelOnceWithStatus(
      Object.assign({}, resolved, {
        timeoutMs: Math.min(Number(resolved.timeoutMs) || 30000, 30000),
      }),
    );
    return {
      httpStatus: result.httpStatus,
      status: "available",
      ms: Date.now() - started,
      model: result.data.name || resolved.model,
      displayName: result.data.displayName || "",
    };
  }

  root.gemini = {
    applyProtocolDefaults,
    getProtocolDefaults,
    generate,
    testConnection,
    buildRequestBody,
    buildHeaders,
    buildModelsUrl,
    buildModelsListUrl,
    listModels,
    resolveOutputMime,
    fetchInteraction,
    fetchWithRetries,
    requestInteraction,
    parseInteractionResponse,
    shouldRetry,
    validateSettings,
  };
})();
