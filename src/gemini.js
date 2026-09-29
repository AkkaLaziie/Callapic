(function () {
  "use strict";

  const root = (window.Banana = window.Banana || {});
  const utils = root.utils;
  const logger = root.logger;

  function validateSettings(settings) {
    if (!settings.endpoint || !/^https?:\/\//i.test(settings.endpoint)) {
      throw new Error("请先设置有效的 API 地址");
    }
    if (!settings.model) {
      throw new Error("模型 ID 不能为空");
    }
    if (!settings.apiKey && !settings.authHeader) {
      throw new Error("请先填写 API Key");
    }
  }

  function buildHeaders(settings) {
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    const custom = utils.parseCustomHeaders(settings.customHeaders || "{}");
    Object.assign(headers, custom);

    if (settings.apiKey) {
      const headerName = String(settings.authHeader || "").trim();
      if (headerName) {
        const prefix = String(settings.authPrefix || "");
        headers[headerName] = prefix ? `${prefix}${settings.apiKey}` : settings.apiKey;
      }
    }
    return headers;
  }

  function buildRequestBody(options) {
    const settings = options.settings;
    const mode = options.mode || "free";
    const modeInstruction = options.modeInstruction || "";
    const prompt = String(options.prompt || "").trim();
    const finalPrompt = [
      prompt,
      modeInstruction ? `执行要求：${modeInstruction}` : "",
      "只返回最终图片，不要返回解释、Markdown、代码块或多余文字。",
    ]
      .filter(Boolean)
      .join("\n\n");

    const input = [{ type: "text", text: finalPrompt }];
    (options.sources || []).forEach((source) => {
      input.push({
        type: "image",
        mime_type: source.mimeType || "image/png",
        data: source.base64,
      });
    });

    const responseFormat = {
      type: "image",
      mime_type: settings.outputMime || "image/png",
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
    const stopSequences = utils.splitLines(settings.stopSequences);
    if (stopSequences.length) {
      generationConfig.stop_sequences = stopSequences;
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

  async function fetchInteraction(settings, body, timeoutMs) {
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      Math.max(10000, Number(timeoutMs) || 180000),
    );
    try {
      const response = await fetch(settings.endpoint.replace(/\/+$/, ""), {
        method: "POST",
        headers: buildHeaders(settings),
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const text = await response.text();
      if (!response.ok) {
        throw utils.buildApiError(response.status, response.statusText, text);
      }
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch (error) {
        throw new Error(`API 返回了非 JSON 内容：${utils.truncate(text, 500)}`);
      }
      return parsed;
    } catch (error) {
      if (error && error.name === "AbortError") {
        throw new Error("API 请求超时，请提高超时时间或稍后重试");
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  function collectImageCandidates(value, path, output, seen) {
    if (!value || typeof value !== "object") return;
    if (seen.has(value)) return;
    seen.add(value);

    const objectPath = path || "$";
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
      });
    }

    if (Array.isArray(value)) {
      value.forEach((item, index) =>
        collectImageCandidates(item, `${objectPath}[${index}]`, output, seen),
      );
      return;
    }

    Object.keys(value).forEach((key) => {
      collectImageCandidates(
        value[key],
        `${objectPath}.${key}`,
        output,
        seen,
      );
    });
  }

  function collectThoughtText(value, path, output, seen) {
    if (!value || typeof value !== "object") return;
    if (seen.has(value)) return;
    seen.add(value);
    const objectPath = path || "$";
    const type = String(value.type || value.kind || "").toLowerCase();
    if (
      type.includes("thought") ||
      /thought|reasoning/i.test(objectPath)
    ) {
      const text =
        value.text ||
        value.summary ||
        value.content ||
        value.thought ||
        value.message ||
        "";
      if (typeof text === "string" && text.trim()) {
        output.push(text.trim());
      }
    }
    if (Array.isArray(value)) {
      value.forEach((item, index) =>
        collectThoughtText(item, `${objectPath}[${index}]`, output, seen),
      );
      return;
    }
    Object.keys(value).forEach((key) => {
      collectThoughtText(value[key], `${objectPath}.${key}`, output, seen);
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
    collectThoughtText(response, "$", thoughtTexts, new Set());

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
      usage: response.usage || null,
      raw: response,
    };
  }

  async function generate(options) {
    const settings = options.settings;
    validateSettings(settings);
    const request = buildRequestBody(options);

    await logger.info("准备调用 Gemini Interactions API", {
      model: settings.model,
      mode: request.mode,
      sourceCount: request.sourceCount,
      previousInteractionId: options.previousInteractionId || null,
      endpoint: settings.endpoint,
    });

    let response;
    try {
      response = await fetchInteraction(
        settings,
        request.body,
        settings.timeoutMs,
      );
    } catch (error) {
      const supportsPngFallback =
        error.status === 400 &&
        !["cutout", "translucent"].includes(request.mode) &&
        /mime[\s_-]?type|image\/png|image format|supported.*format/i.test(
          String(error.message || ""),
        ) &&
        settings.outputMime === "image/png";
      if (!supportsPngFallback) throw error;
      await logger.warn("PNG 输出被接口拒绝，自动以 JPEG 兼容模式重试", {
        message: error.message,
      });
      const fallbackSettings = Object.assign({}, settings, {
        outputMime: "image/jpeg",
      });
      const fallbackRequest = buildRequestBody(
        Object.assign({}, options, { settings: fallbackSettings }),
      );
      response = await fetchInteraction(
        fallbackSettings,
        fallbackRequest.body,
        settings.timeoutMs,
      );
    }

    const result = parseInteractionResponse(response);
    await logger.info("Gemini API 返回图片", {
      interactionId: result.interactionId,
      mimeType: result.image.mimeType,
      status: result.status,
      usage: result.usage,
    });
    return result;
  }

  root.gemini = {
    generate,
    buildRequestBody,
    buildHeaders,
    parseInteractionResponse,
    validateSettings,
  };
})();
