(function () {
  "use strict";

  const root = (window.Laziie = window.Laziie || {});

  const DEFAULT_SETTINGS = {
    aspectRatio: "auto",
    imageSize: "512",
    thinkingLevel: "minimal",
    paramsVersion: 1,
    thinkingSummaries: "none",
    timeoutMs: 120000,
    assetMaxAgeDays: 30,
    assetMaxTotalMB: 500,
    retryCount: 5,
    retryDelayMs: 15000,
    store: true,
    autoPlace: true,
    autoPlaceVersion: 1,
    googleSearch: false,
    customDomains: "",
    maxOutputTokens: "",
    seed: "",
  };

  const PROTOCOLS = [
    {
      id: "gemini",
      label: "Gemini",
      authHeader: "x-goog-api-key",
      authPrefix: "",
      apiKeyPlaceholder: "AQ.xxxxxxxx",
      defaultEndpoint:
        "https://generativelanguage.googleapis.com/v1beta/interactions",
      description: "自动使用 x-goog-api-key 请求头",
    },
    {
      id: "openai",
      label: "OpenAI",
      authHeader: "Authorization",
      authPrefix: "Bearer ",
      apiKeyPlaceholder: "sk-xxxxxxxx",
      defaultEndpoint: "https://api.openai.com/v1/images/generations",
      description: "OpenAI 协议占位，暂未接入后端",
    },
  ];

  const ASPECT_RATIO_VALUES = [
    "auto",
    "1:1",
    "2:3",
    "3:2",
    "3:4",
    "4:3",
    "4:5",
    "5:4",
    "9:16",
    "16:9",
    "21:9",
    "1:4",
    "4:1",
    "1:8",
    "8:1",
  ];

  // Aspect buttons always render as these two left-aligned rows; the row is
  // scrolled horizontally with the pager buttons when the panel is narrow.
  const ASPECT_RATIO_ROWS = [
    ["auto", "16:9", "4:3", "3:2", "5:4", "4:1", "8:1", "21:9"],
    ["1:1", "9:16", "3:4", "2:3", "4:5", "1:4", "1:8"],
  ];

  const ASPECT_RATIOS = ASPECT_RATIO_VALUES.map((value) => ({
    value,
    label: value,
  }));

  const IMAGE_SIZES = [
    { value: "512", label: "512" },
    { value: "1K", label: "1K" },
    { value: "2K", label: "2K" },
    { value: "4K", label: "4K" },
  ];

  const THINKING_LEVELS = [
    { value: "minimal", label: "minimal" },
    { value: "medium", label: "medium" },
    { value: "high", label: "high" },
  ];

  const DEFAULT_MODELS = [
    {
      id: "banana",
      name: "Nano Banana 2",
      icon: "香蕉 2",
      theme: "#d9d182",
      protocol: "gemini",
      endpoint: "https://generativelanguage.googleapis.com/v1beta/interactions",
      modelId: "gemini-3.1-flash-image",
      defaults: {
        aspectRatio: "auto",
        imageSize: "512",
        thinkingLevel: "minimal",
        thinkingSummaries: "none",
      },
      sizes: ["512", "1K", "2K", "4K"],
      thinkingLevels: ["minimal", "high"],
      builtin: true,
    },
    {
      id: "banana21",
      name: "Nano Banana 2.1",
      icon: "香蕉 2.1",
      theme: "#efc155",
      protocol: "gemini",
      endpoint: "https://generativelanguage.googleapis.com/v1beta/interactions",
      modelId: "gemini-nano-banana-2.1",
      defaults: {
        aspectRatio: "auto",
        imageSize: "1K",
        thinkingLevel: "medium",
        thinkingSummaries: "none",
      },
      sizes: ["1K", "2K", "4K"],
      thinkingLevels: ["minimal", "medium", "high"],
      builtin: true,
    },
    {
      id: "gpt",
      name: "GPT-Image",
      icon: "GPT",
      theme: "#4467ed",
      protocol: "openai",
      endpoint: "https://api.openai.com/v1/images/generations",
      modelId: "gpt-image-2.5-sunburst",
      defaults: {
        aspectRatio: "auto",
        imageSize: "512",
        thinkingLevel: "minimal",
        thinkingSummaries: "none",
      },
      sizes: ["512", "1K", "2K", "4K"],
      thinkingLevels: ["minimal", "high"],
      placeholder: true,
      builtin: true,
    },
  ];

  const THINKING_SUMMARIES = [
    { value: "none", label: "关闭" },
    { value: "auto", label: "展示" },
  ];

  const MODES = [
    {
      id: "free",
      label: "自由生成",
      instruction: "",
    },
    {
      id: "inpaint",
      label: "局部重绘",
      instruction:
        "只修改用户明确指定的区域，保持未指定区域的内容、构图、光线、透视和风格完全一致。",
    },
    {
      id: "outpaint",
      label: "扩图",
      instruction:
        "在保持原有主体、光线、透视和画风一致的前提下自然扩展画面，不改变原有主体的身份与结构。",
    },
    {
      id: "cutout",
      label: "一键抠图",
      instruction:
        "完整提取主体，边缘干净，移除背景，背景必须完全透明。不要添加新的物体或阴影。",
    },
    {
      id: "translucent",
      label: "半透明抠图",
      instruction:
        "提取主体并保留玻璃、烟雾、水、头发、薄纱等半透明材质的真实透明层次。背景必须完全透明，不要用白色或纯色填充透明区域。",
    },
    {
      id: "remove",
      label: "移除物体",
      instruction:
        "彻底移除用户指定的物体，并根据周围背景自然补全缺失区域，不留下残影、模糊块或明显修补痕迹。",
    },
    {
      id: "compose",
      label: "多参考合成",
      instruction:
        "综合使用全部参考图。明确保留各参考图中最关键的主体特征，并生成一张统一光线、透视、比例和风格协调的最终图片。",
    },
  ];

  const PRESET_PROMPTS = {
    inpaint: "修改选中区域：",
    outpaint: "扩展画面的边缘，补全缺失内容：",
    cutout: "抠出图中的主体，输出透明背景 PNG。",
    translucent: "抠出图中的主体，保留半透明材质和透明通道。",
    remove: "移除画面中的：",
    compose: "根据这些参考图合成最终图片：",
    free: "",
  };

  const INITIAL_PRESETS = MODES.filter((mode) => mode.id !== "free").map(
    (mode) => ({
      id: mode.id,
      name: mode.label,
      prompt: PRESET_PROMPTS[mode.id] || "",
      mode: mode.id,
    }),
  );

  const SESSION_MODES = [
    { id: "single", label: "单次指令" },
    { id: "multi", label: "多轮迭代" },
  ];

  const STORAGE_KEYS = {
    settings: "laziie-studio.settings.v1",
    sessions: "laziie-studio.sessions.v1",
    models: "laziie-studio.models.v1",
    sessionState: "laziie-studio.session-state.v1",
    logs: "laziie-studio.logs.v1",
    secureApiKey: "laziie-studio.gemini-api-key",
    apiKeyPrefix: "laziie-studio.api-key.",
    presets: "laziie-studio.presets.v1",
  };

  root.constants = {
    APP_NAME: "Laziie AI",
    VERSION: "0.2.0",
    DEFAULT_SETTINGS,
    PROTOCOLS,
    ASPECT_RATIO_ROWS,
    ASPECT_RATIOS,
    IMAGE_SIZES,
    THINKING_LEVELS,
    DEFAULT_MODELS,
    THINKING_SUMMARIES,
    MODES,
    PRESET_PROMPTS,
    INITIAL_PRESETS,
    SESSION_MODES,
    STORAGE_KEYS,
    DEFAULT_GEMINI_ENDPOINT:
      "https://generativelanguage.googleapis.com/v1beta/interactions",
    GEMINI_API_REVISION: "2026-05-20",
    GEMINI_MODEL: "gemini-3.1-flash-image",
    GPT_IMAGE_PLACEHOLDER: "gpt-image-2.5-sunburst",
    MAX_SOURCES: 5,
    MAX_PROMPT_LENGTH: 1000,
    MAX_SESSIONS: 30,
    MAX_PRESETS: 10,
    RETRY_COUNT: 5,
    RETRY_DELAY_MS: 15000,
    OUTPUT_MIME: "image/jpeg",
  };
})();
