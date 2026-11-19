(function () {
  "use strict";

  const root = (window.Laziie = window.Laziie || {});
  const constants = root.constants;

  const GEMINI_ASPECTS = constants.ASPECT_RATIOS.map((item) => item.value);
  const OPENAI_ASPECTS = [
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
  ];

  function geminiCapabilities(modelId) {
    if (/gemini-nano-banana-2\.1/i.test(modelId)) {
      return {
        sizes: ["1K", "2K", "4K"],
        thinkingLevels: ["minimal", "medium", "high"],
        qualityLevels: [],
        complexityLevels: [],
        aspectRatios: GEMINI_ASPECTS,
        supportsThinkingSummaries: true,
        defaults: {
          imageSize: "1K",
          thinkingLevel: "medium",
        },
      };
    }
    if (/gemini-3\.1-flash-image|nano-banana-2/i.test(modelId)) {
      return {
        sizes: ["512", "1K", "2K", "4K"],
        thinkingLevels: ["minimal", "high"],
        qualityLevels: [],
        complexityLevels: [],
        aspectRatios: GEMINI_ASPECTS,
        supportsThinkingSummaries: true,
        defaults: {
          imageSize: "512",
          thinkingLevel: "minimal",
        },
      };
    }
    return {
      sizes: ["512", "1K", "2K", "4K"],
      thinkingLevels: ["minimal", "medium", "high"],
      qualityLevels: [],
      complexityLevels: [],
      aspectRatios: GEMINI_ASPECTS,
      supportsThinkingSummaries: true,
      defaults: {
        imageSize: "1K",
        thinkingLevel: "minimal",
      },
    };
  }

  function openaiCapabilities(modelId) {
    const knownImageModel = /^gpt-image-/i.test(modelId);
    if (!knownImageModel) {
      return {
        sizes: ["auto"],
        thinkingLevels: [],
        qualityLevels: ["auto", "low", "medium", "high"],
        complexityLevels: [],
        aspectRatios: OPENAI_ASPECTS,
        supportsThinkingSummaries: false,
        defaults: {
          imageSize: "auto",
          quality: "auto",
        },
      };
    }
    const supportsComplexity = /2\.6/.test(modelId);
    return {
      sizes: ["auto", "1K", "2K", "4K"],
      thinkingLevels: [],
      qualityLevels: ["auto", "low", "medium", "high", "xhigh", "max"],
      complexityLevels: supportsComplexity
        ? ["low", "medium", "high"]
        : [],
      aspectRatios: OPENAI_ASPECTS,
      supportsThinkingSummaries: false,
      defaults: {
        imageSize: "auto",
        quality: "auto",
        complexity: supportsComplexity ? "high" : "",
      },
    };
  }

  function inferCapabilities(options) {
    const config = options || {};
    const protocol = config.protocol === "openai" ? "openai" : "gemini";
    const modelId = String(config.modelId || "");
    const result =
      protocol === "openai"
        ? openaiCapabilities(modelId)
        : geminiCapabilities(modelId);
    return Object.assign(
      {
        kind: protocol === "openai" ? "openai-image" : "gemini-image",
        imageSizeMode: protocol === "openai" ? "openai" : "preset",
        supportsMask: protocol === "openai",
        supportsTransparent: protocol === "openai",
      },
      result,
    );
  }

  function applyCapabilitiesToDefaults(existingDefaults, capabilities) {
    const defaults = Object.assign({}, existingDefaults || {});
    const inferred = capabilities?.defaults || {};
    const sizes = capabilities?.sizes || [];
    const thinkingLevels = capabilities?.thinkingLevels || [];
    const qualityLevels = capabilities?.qualityLevels || [];
    const complexityLevels = capabilities?.complexityLevels || [];
    const aspectRatios = capabilities?.aspectRatios || [];
    if (!sizes.includes(defaults.imageSize)) {
      defaults.imageSize = inferred.imageSize || sizes[0] || "auto";
    }
    if (!aspectRatios.includes(defaults.aspectRatio || "auto")) {
      defaults.aspectRatio = "auto";
    }
    if (!thinkingLevels.includes(defaults.thinkingLevel)) {
      defaults.thinkingLevel =
        inferred.thinkingLevel || thinkingLevels[0] || "minimal";
    }
    if (!qualityLevels.includes(defaults.quality)) {
      defaults.quality = inferred.quality || qualityLevels[0] || "auto";
    }
    if (!complexityLevels.includes(defaults.complexity)) {
      defaults.complexity =
        inferred.complexity || complexityLevels[0] || "";
    }
    if (!capabilities?.supportsThinkingSummaries) {
      defaults.thinkingSummaries = "none";
    }
    return defaults;
  }

  root.modelCapabilities = {
    inferCapabilities,
    applyCapabilitiesToDefaults,
    GEMINI_ASPECTS,
    OPENAI_ASPECTS,
  };
})();
