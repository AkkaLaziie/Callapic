(function () {
  "use strict";

  const root = (window.Laziie = window.Laziie || {});
  const constants = root.constants;
  const utils = root.utils;
  const logger = root.logger;

  const SIZE_TARGET_PIXELS = {
    "1K": 1024 * 1024,
    "2K": 2048 * 2048,
    "4K": 3840 * 2160,
  };
  const MIN_PIXELS = 655360;
  const MAX_PIXELS = 8294400;
  const MAX_EDGE = 3840;

  function text(value) {
    return String(value == null ? "" : value);
  }

  function getProtocolDefaults(protocolId) {
    return (
      (constants.PROTOCOLS || []).find(
        (protocol) => protocol.id === protocolId,
      ) || constants.PROTOCOLS.find((protocol) => protocol.id === "openai")
    );
  }

  function buildHeaders(settings) {
    const protocol = getProtocolDefaults(settings.protocol || "openai");
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    if (settings.apiKey) {
      headers[protocol.authHeader] =
        `${protocol.authPrefix || ""}${settings.apiKey}`;
    }
    return headers;
  }

  function validateSettings(settings) {
    if (!settings || !/^https?:\/\//i.test(text(settings.endpoint))) {
      throw new Error("请先设置有效的 API 地址");
    }
    if (!text(settings.model).trim()) throw new Error("模型 ID 不能为空");
    if (!text(settings.apiKey).trim()) throw new Error("请先填写 API Key");
    return settings;
  }

  function parseAspectRatio(value) {
    const match = text(value).match(/^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/);
    if (!match) return null;
    const width = Number(match[1]);
    const height = Number(match[2]);
    if (!(width > 0) || !(height > 0)) return null;
    return width / height;
  }

  function roundTo16(value) {
    return Math.max(16, Math.round(value / 16) * 16);
  }

  function validateSize(width, height) {
    if (!Number.isFinite(width) || !Number.isFinite(height)) {
      throw new Error("自定义尺寸格式应为 WIDTHxHEIGHT");
    }
    if (width % 16 !== 0 || height % 16 !== 0) {
      throw new Error("自定义尺寸的宽和高必须是 16 的倍数");
    }
    if (width > MAX_EDGE || height > MAX_EDGE) {
      throw new Error("自定义尺寸单边不能超过 3840 像素");
    }
    const ratio = width / height;
    if (ratio < 1 / 3 || ratio > 3) {
      throw new Error("自定义尺寸宽高比必须在 1:3 到 3:1 之间");
    }
    const pixels = width * height;
    if (pixels < MIN_PIXELS) {
      throw new Error("自定义尺寸总像素不能少于 655360");
    }
    if (pixels > MAX_PIXELS) {
      throw new Error("自定义尺寸总像素不能超过 8294400");
    }
    return `${width}x${height}`;
  }

  function parseCustomSize(value) {
    const normalized = text(value).trim().replace(/×/gi, "x");
    if (!normalized || normalized.toLowerCase() === "auto") return "";
    const match = normalized.match(/^(\d+)\s*x\s*(\d+)$/i);
    if (!match) throw new Error("自定义尺寸格式应为 WIDTHxHEIGHT");
    return validateSize(Number(match[1]), Number(match[2]));
  }

  function derivePresetSize(imageSize, aspectRatio) {
    if (imageSize === "auto") return "auto";
    const target = SIZE_TARGET_PIXELS[imageSize];
    if (!target) throw new Error("GPT 模型不支持该图片尺寸");
    const ratio = parseAspectRatio(aspectRatio) || 1;
    let width = roundTo16(Math.sqrt(target * ratio));
    let height = roundTo16(width / ratio);
    width = Math.min(MAX_EDGE, width);
    height = Math.min(MAX_EDGE, height);
    let scale = 1;
    if (width * height > MAX_PIXELS) {
      scale = Math.sqrt(MAX_PIXELS / (width * height));
      width = Math.max(16, Math.floor((width * scale) / 16) * 16);
      height = Math.max(16, Math.floor((height * scale) / 16) * 16);
    }
    if (width * height < MIN_PIXELS) {
      scale = Math.sqrt(MIN_PIXELS / (width * height));
      width = Math.min(
        MAX_EDGE,
        Math.ceil((width * scale) / 16) * 16,
      );
      height = Math.min(
        MAX_EDGE,
        Math.ceil((height * scale) / 16) * 16,
      );
    }
    return validateSize(width, height);
  }

  function resolveOutputSize(settings) {
    const customSize = parseCustomSize(settings.customOutputSize);
    if (customSize) return customSize;
    return derivePresetSize(
      settings.imageSize || "auto",
      settings.aspectRatio || "auto",
    );
  }

  function resolveApiSelection(settings, sessionMode) {
    const resolved = settings || {};
    if (resolved.protocol !== "openai") {
      return {
        apiUsed: resolved.protocol || "gemini",
        endpoint: resolved.endpoint || "",
      };
    }
    const apiMode = ["auto", "images", "responses"].includes(
      resolved.openaiApiMode,
    )
      ? resolved.openaiApiMode
      : "auto";
    const apiUsed =
      apiMode === "auto"
        ? sessionMode === "multi"
          ? "responses"
          : "images"
        : apiMode;
    return {
      apiUsed,
      endpoint:
        apiUsed === "images"
          ? resolved.imagesEndpoint || constants.OPENAI_IMAGE_URL
          : resolved.responsesEndpoint ||
            constants.OPENAI_RESPONSES_URL,
    };
  }

  function resolveAction(mode, sourceCount) {
    if (mode === "free") return sourceCount ? "auto" : "generate";
    return "edit";
  }

  function resolveTransparent(settings, mode) {
    return (
      mode === "cutout" ||
      mode === "translucent" ||
      settings.background === "transparent"
    );
  }

  function buildPrompt(options) {
    const prompt = text(options.prompt).trim();
    const instruction = text(options.modeInstruction).trim();
    return [
      prompt,
      instruction ? `执行要求：${instruction}` : "",
      options.mode === "cutout" || options.mode === "translucent"
        ? "最终文件必须保留真实的透明通道，并以透明背景 PNG 输出。"
        : "",
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  function sourceToInput(source, index) {
    if (source.fileId) {
      return { type: "input_image", file_id: source.fileId };
    }
    if (!source.base64) {
      throw new Error(`参考图 ${index + 1} 缺少图片数据`);
    }
    return {
      type: "input_image",
      image_url: `data:${source.mimeType || "image/png"};base64,${
        source.base64
      }`,
      detail: "auto",
    };
  }

  function buildRequestBody(options) {
    const resolved = options || {};
    const settings = resolved.settings || {};
    const sources = Array.isArray(resolved.sources) ? resolved.sources : [];
    const mode = resolved.mode || "free";
    const action = resolveAction(mode, sources.length);
    if (action === "edit" && !sources.length) {
      throw new Error("当前编辑模式至少需要一张输入图");
    }
    const finalPrompt = buildPrompt(resolved);
    const content = [{ type: "input_text", text: finalPrompt }];
    sources.forEach((source, index) => {
      content.push({
        type: "input_text",
        text: `${source.slotName || `参考图 ${index + 1}`}：`,
      });
      content.push(sourceToInput(source, index));
    });

    const transparent = resolveTransparent(settings, mode);
    let outputFormat = text(settings.outputFormat || "png").toLowerCase();
    if (!["png", "jpeg", "webp"].includes(outputFormat)) outputFormat = "png";
    if (transparent && outputFormat === "jpeg") outputFormat = "png";
    const tool = {
      type: "image_generation",
      model: text(settings.model || constants.GPT_IMAGE_26),
      action,
      quality: text(settings.quality || "auto"),
      size: resolveOutputSize(settings),
      background: transparent ? "transparent" : text(settings.background || "auto"),
      output_format: outputFormat,
    };
    if (
      settings.complexity &&
      text(settings.model).includes("2.6")
    ) {
      tool.complexity = text(settings.complexity);
    }
    const compression = Number(settings.outputCompression);
    if (
      Number.isFinite(compression) &&
      compression >= 0 &&
      compression <= 100 &&
      (outputFormat === "jpeg" || outputFormat === "webp")
    ) {
      tool.output_compression = Math.round(compression);
    }
    const maskFileId =
      text(resolved.maskFileId) ||
      text(sources.find((source) => source.maskFileId)?.maskFileId);
    if (maskFileId) tool.input_image_mask = { file_id: maskFileId };

    const body = {
      model:
        text(settings.controllerModel) ||
        constants.OPENAI_CONTROLLER_MODEL ||
        "gpt-6-astra",
      input: [{ role: "user", content }],
      tools: [tool],
      store: settings.store !== false,
    };
    const previousResponseId =
      resolved.previousResponseId || resolved.previousInteractionId;
    if (previousResponseId) {
      body.previous_response_id = previousResponseId;
    }
    return {
      body,
      prompt: finalPrompt,
      mode,
      sourceCount: sources.length,
      action,
      maskFileId,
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

  async function request(url, options, timeoutMs) {
    const bridge = root.webviewBridge;
    if (bridge && bridge.isWebView) {
      return bridge.request(
        "network:fetch",
        Object.assign({}, options, { url, timeoutMs }),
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
      const response = await fetch(url, Object.assign({}, options, {
        signal: controller ? controller.signal : undefined,
      }));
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

  async function requestJson(settings, url, options) {
    const timeoutMs = Math.max(10000, Number(settings.timeoutMs) || 180000);
    try {
      const response = await request(
        url,
        Object.assign(
          {
            headers: buildHeaders(settings),
          },
          options || {},
        ),
        timeoutMs,
      );
      const body = text(response.body);
      if (!response.ok) {
        const error = utils.buildApiError(
          response.status,
          response.statusText,
          body,
        );
        error.retryable = shouldRetry(error);
        throw error;
      }
      try {
        return JSON.parse(body);
      } catch (error) {
        const parseError = new Error(
          `Responses API 返回了非 JSON 内容：${utils.truncate(body, 500)}`,
        );
        parseError.retryable = false;
        throw parseError;
      }
    } catch (error) {
      if (error && error.name === "AbortError") {
        const timeoutError = new Error("Responses API 请求超时");
        timeoutError.retryable = true;
        throw timeoutError;
      }
      throw error;
    }
  }

  function responseErrorMessage(response) {
    const error = response && response.error;
    if (!error) return "";
    return text(error.message || error.code || error.type || error);
  }

  function parseResponse(response) {
    const apiMessage = responseErrorMessage(response);
    if (apiMessage) throw new Error(apiMessage);
    const status = text(response?.status || "completed").toLowerCase();
    if (["failed", "cancelled", "incomplete"].includes(status)) {
      throw new Error(
        responseErrorMessage(response) || `生成失败：${status}`,
      );
    }
    const output = Array.isArray(response?.output) ? response.output : [];
    const calls = output.filter(
      (item) => item && item.type === "image_generation_call",
    );
    const images = [];
    let revisedPrompt = "";
    calls.forEach((call) => {
      if (!revisedPrompt && text(call.revised_prompt).trim()) {
        revisedPrompt = text(call.revised_prompt).trim();
      }
      if (!call.result) return;
      images.push({
        base64: text(call.result),
        mimeType: utils.detectImageMime(call.result, "image/png"),
        path: `output.${call.id || "image_generation_call"}`,
      });
    });
    if (!images.length) {
      const textOutput = output
        .filter((item) => item && item.type === "message")
        .flatMap((item) => item.content || [])
        .map((content) => text(content.text))
        .filter(Boolean)
        .join("\n");
      throw new Error(
        textOutput
          ? `API 没有返回图片：${utils.truncate(textOutput, 900)}`
          : "API 没有返回可用的图片数据",
      );
    }
    return {
      interactionId: text(response.id),
      responseId: text(response.id),
      status,
      image: images[0],
      images,
      revisedPrompt,
      thoughtSummaries: [],
      thoughtImages: [],
      usage: response.usage || null,
      raw: response,
    };
  }

  async function generate(options) {
    const settings = Object.assign({}, options.settings || {});
    if (!settings.apiKey) throw new Error("请先填写 API Key");
    if (!settings.endpoint) throw new Error("请先设置有效的 API 地址");
    if (!settings.model) throw new Error("模型 ID 不能为空");
    const requestBody = buildRequestBody(options);
    let attempt = 0;
    const retryCount = Math.max(0, Number(settings.retryCount) || 0);
    const retryDelayMs = Math.max(0, Number(settings.retryDelayMs) || 0);
    while (true) {
      try {
        const response = await requestJson(settings, settings.endpoint, {
          method: "POST",
          body: JSON.stringify(requestBody.body),
        });
        return parseResponse(response);
      } catch (error) {
        if (attempt >= retryCount || !shouldRetry(error)) throw error;
        attempt += 1;
        await logger.warn(
          `Responses API 请求失败，${Math.round(
            retryDelayMs / 1000,
          )} 秒后进行第 ${attempt}/${retryCount} 次重试`,
          {
            status: error.status || null,
            message: error.message || String(error),
          },
        );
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

  function modelsUrl(endpoint) {
    const url = new URL(text(endpoint));
    const suffix = url.pathname
      .replace(/\/+$/, "")
      .replace(/\/responses$/, "")
      .replace(/\/images\/generations$/, "");
    return `${url.origin}${suffix}/models`;
  }

  async function listModels(settings) {
    if (!settings.apiKey) throw new Error("请先填写 API Key");
    const startedAt = Date.now();
    const data = await requestJson(settings, modelsUrl(settings.endpoint), {
      method: "GET",
    });
    const models = Array.isArray(data.data) ? data.data : [];
    return {
      models: models
        .map((model) => ({
          id: text(model.id),
          displayName: text(model.name || model.id),
          ownedBy: text(model.owned_by),
        }))
        .filter((model) => model.id),
      httpStatus: 200,
      status: "available",
      ms: Date.now() - startedAt,
    };
  }

  async function testConnection(settings) {
    const result = await listModels(settings);
    const selected = result.models.find(
      (model) => model.id === settings.model,
    );
    return Object.assign({}, result, {
      model: selected || null,
      selectedModelAvailable: Boolean(selected),
    });
  }

  root.openaiResponses = {
    getProtocolDefaults,
    buildHeaders,
    validateSettings,
    buildRequestBody,
    parseCustomSize,
    derivePresetSize,
    resolveOutputSize,
    resolveApiSelection,
    resolveAction,
    parseResponse,
    generate,
    modelsUrl,
    listModels,
    testConnection,
    MIN_PIXELS,
    MAX_PIXELS,
    MAX_EDGE,
  };
})();
