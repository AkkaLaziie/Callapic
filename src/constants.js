(function () {
  "use strict";

  const root = (window.Banana = window.Banana || {});

  const DEFAULT_SETTINGS = {
    endpoint: "https://generativelanguage.googleapis.com/v1beta/interactions",
    apiKey: "",
    authHeader: "x-goog-api-key",
    authPrefix: "",
    model: "gemini-3.1-flash-image",
    gptModel: "gpt-image-2.5-sunburst",
    aspectRatio: "auto",
    imageSize: "1K",
    thinkingLevel: "high",
    thinkingSummaries: "none",
    outputMime: "image/png",
    timeoutMs: 180000,
    store: true,
    autoPlace: true,
    googleSearch: false,
    customHeaders: "{}",
    maxOutputTokens: "",
    seed: "",
    stopSequences: "",
  };

  const ASPECT_RATIOS = [
    { value: "auto", label: "auto" },
    { value: "1:1", label: "1:1" },
    { value: "2:3", label: "2:3" },
    { value: "3:2", label: "3:2" },
    { value: "3:4", label: "3:4" },
    { value: "4:3", label: "4:3" },
    { value: "4:5", label: "4:5" },
    { value: "5:4", label: "5:4" },
    { value: "9:16", label: "9:16" },
    { value: "16:9", label: "16:9" },
    { value: "21:9", label: "21:9" },
    { value: "1:4", label: "1:4" },
    { value: "4:1", label: "4:1" },
    { value: "1:8", label: "1:8" },
    { value: "8:1", label: "8:1" },
  ];

  const IMAGE_SIZES = [
    { value: "512", label: "512px" },
    { value: "1K", label: "1K" },
    { value: "2K", label: "2K" },
    { value: "4K", label: "4K" },
  ];

  const THINKING_LEVELS = [
    { value: "minimal", label: "minimal" },
    { value: "high", label: "high" },
  ];

  const THINKING_SUMMARIES = [
    { value: "none", label: "关闭" },
    { value: "auto", label: "自动" },
  ];

  const MODES = [
    {
      id: "free",
      label: "自由生成",
      instruction: "",
      outputMime: "image/png",
    },
    {
      id: "inpaint",
      label: "局部重绘",
      instruction:
        "只修改用户明确指定的区域，保持未指定区域的内容、构图、光线、透视和风格完全一致。",
      outputMime: "image/png",
    },
    {
      id: "outpaint",
      label: "扩图",
      instruction:
        "在保持原始主体、光线、透视和画风一致的前提下自然扩展画面，不改变原有主体的身份与结构。",
      outputMime: "image/png",
    },
    {
      id: "cutout",
      label: "一键抠图",
      instruction:
        "完整提取主体，边缘干净，移除背景，背景必须完全透明。不要添加新的物体或阴影。",
      outputMime: "image/png",
    },
    {
      id: "translucent",
      label: "半透明抠图",
      instruction:
        "提取主体并保留玻璃、烟雾、水、头发、薄纱等半透明材质的真实透明层次。背景必须完全透明，不要用白色或纯色填充透明区域。",
      outputMime: "image/png",
    },
    {
      id: "remove",
      label: "移除物体",
      instruction:
        "彻底移除用户指定的物体，并根据周围背景自然补全缺失区域，不留下残影、模糊块或明显修补痕迹。",
      outputMime: "image/png",
    },
    {
      id: "compose",
      label: "多参考合成",
      instruction:
        "综合使用全部参考图。明确保留各参考图中最关键的主体特征，并生成一张统一光线、透视、比例和风格协调的最终图片。",
      outputMime: "image/png",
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

  const STORAGE_KEYS = {
    settings: "banana-studio.settings.v1",
    sessions: "banana-studio.sessions.v1",
    logs: "banana-studio.logs.v1",
    secureApiKey: "banana-studio.gemini-api-key",
  };

  root.constants = {
    APP_NAME: "Banana Studio",
    VERSION: "0.1.0",
    DEFAULT_SETTINGS,
    ASPECT_RATIOS,
    IMAGE_SIZES,
    THINKING_LEVELS,
    THINKING_SUMMARIES,
    MODES,
    PRESET_PROMPTS,
    STORAGE_KEYS,
    DEFAULT_GEMINI_ENDPOINT:
      "https://generativelanguage.googleapis.com/v1beta/interactions",
    GEMINI_MODEL: "gemini-3.1-flash-image",
    GPT_IMAGE_PLACEHOLDER: "gpt-image-2.5-sunburst",
    MAX_SOURCES: 5,
  };
})();
