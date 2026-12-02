(function () {
  "use strict";

  const root = window.Laziie;
  const constants = root.constants;
  const utils = root.utils;
  const logger = root.logger;
  const sessions = root.sessions;
  const presets = root.presets;
  const models = root.models;
  const modelCatalog = root.modelCatalog;
  const gemini = root.gemini;
  const openaiResponses = root.openaiResponses;
  const openaiImages = root.openaiImages;
  const photoshopBridge = root.photoshop;
  const assetBridge = root.assetBridge;
  const SettingsStore = root.storage.SettingsStore;

  const dom = {};
  let presetEditorState = null;
  let confirmHandler = null;
  let logResizeState = null;
  let sourceGridObserver = null;
  let activeCustomSelect = null;
  const thumbnailBackfills = new Set();
  const MAX_THUMBNAIL_DATA_URL_LENGTH = 512 * 1024;
  const DEBUG_DATA_FORMAT = "laziie-debug-storage";
  const DEBUG_DATA_VERSION = 1;
  const DEBUG_STORAGE_PREFIX = "laziie-studio.";

  const EYE_OPEN_ICON =
    '<svg class="icon api-key-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4.2 14.1c1.7-3.6 4.3-5.7 7.8-5.7s6.1 2.1 7.8 5.7" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"/><circle cx="12" cy="13.2" r="3.15" stroke="currentColor" stroke-width="1.65"/></svg>';
  const EYE_OFF_ICON =
    '<svg class="icon api-key-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 10.5c1.8 2.6 4.1 3.9 7 3.9s5.2-1.3 7-3.9" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"/><path d="m7 13.1-1.2 2M12 14.4v2.3M17 13.1l1.2 2" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"/></svg>';

  const state = {
    settings: Object.assign({}, constants.DEFAULT_SETTINGS),
    sources: [],
    mode: "free",
    busy: false,
    sourceLoading: "",
    maskEnabled: false,
    maskLoading: false,
    localMask: null,
    maskServerFileIds: [],
    maskPreviewToken: 0,
    generating: false,
    currentResult: null,
    documentContext: null,
    targetDocumentId: null,
    selectionBounds: null,
    selectionDocumentId: null,
    progressTimer: null,
    progressFrame: null,
    progressStartedAt: 0,
    progressDetailBase: "",
    progressElapsedSecond: -1,
    progressValue: 8,
    thoughtRenderVersion: 0,
    logExpanded: false,
    logHeight: 190,
    draggedSourceId: "",
    generationMode: "single",
    openaiApiOverride: "",
    expandedSessionId: "",
    undoState: null,
    contextPreviewTimer: null,
    previewState: null,
  };

  function $(id) {
    return document.getElementById(id);
  }

  function cacheDom() {
    [
      "mainContent",
      "generateActionBar",
      "appVersion",
      "promptInput",
      "promptCounter",
      "savePresetButton",
      "sourceCounter",
      "sourceList",
      "clearSourcesButton",
      "maskToggle",
      "maskPanel",
      "maskPreviewImage",
      "maskPreviewEmpty",
      "addMaskButton",
      "updateMaskButton",
      "clearLocalMaskButton",
      "clearServerMaskButton",
      "addSelectionSource",
      "addLayerSource",
      "addDocumentSource",
      "modeGrid",
      "managePresetsButton",
      "presetModal",
      "presetPanel",
      "presetList",
      "presetCounter",
      "addPresetButton",
      "closePresetModalButton",
      "confirmModal",
      "confirmTitle",
      "confirmMessage",
      "confirmCheckRow",
      "confirmDontAskInput",
      "confirmNoButton",
      "confirmYesButton",
      "aspectPrev",
      "aspectNext",
      "aspectPages",
      "imageSizeGroup",
      "imageSizeLabel",
      "thinkingLevelGroup",
      "thinkingLevelRow",
      "thinkingLevelLabel",
      "complexityGroup",
      "complexityRow",
      "thinkingSummariesGroup",
      "thinkingSummariesRow",
      "seedInput",
      "maxOutputTokensInput",
      "customOutputSizeInput",
      "backgroundGroup",
      "outputFormatGroup",
      "outputCompressionInput",
      "googleSearchToggle",
      "storeToggle",
      "autoPlaceToggle",
      "advancedPanel",
      "resultPanel",
      "resultRevisedPrompt",
      "resultRevisedPromptText",
      "resultPreview",
      "resultMeta",
      "copyResultButton",
      "thoughtBox",
      "thoughtContent",
      "progressPanel",
      "progressTitle",
      "progressDetail",
      "progressBar",
      "sessionModeButton",
      "sessionModeLabel",
      "apiModeSlider",
      "contextHint",
      "contextHintButton",
      "contextHintTarget",
      "contextPreviewTrigger",
      "contextPreviewPopover",
      "contextPreviewImage",
      "generateButton",
      "historyNewSessionButton",
      "historyClearButton",
      "currentSessionLabel",
      "sessionList",
      "settingProtocol",
      "settingOpenAIMode",
      "settingEndpointLabel",
      "settingEndpointField",
      "settingEndpoint",
      "settingEndpointToggle",
      "settingEndpointMenu",
      "settingResponsesEndpointField",
      "settingResponsesEndpoint",
      "settingResponsesEndpointToggle",
      "settingResponsesEndpointMenu",
      "settingApiKey",
      "toggleApiKey",
      "settingModelId",
      "settingModelToggle",
      "settingModelMenu",
      "settingModelTheme",
      "settingModelThemePreview",
      "settingControllerModel",
      "settingControllerModelField",
      "settingControllerModelToggle",
      "settingControllerModelMenu",
      "settingCustomDomains",
      "settingAssetMaxAgeDays",
      "settingAssetMaxTotalMB",
      "settingTimeout",
      "debugModeToggle",
      "sidebarDebugActions",
      "saveGlobalSettingsButton",
      "settingDefaultAspect",
      "settingDefaultSize",
      "settingDefaultSizeLabel",
      "settingDefaultThinking",
      "settingDefaultThinkingLabel",
      "settingDefaultComplexityField",
      "settingDefaultComplexity",
      "settingDefaultSummary",
      "modelGrid",
      "generateModelEmpty",
      "modelTabs",
      "settingsModelEmpty",
      "settingsEmptyAddModelButton",
      "modelSettingsGrid",
      "modelSettingsFooter",
      "addModelButton",
      "deleteModelButton",
      "debugImportButton",
      "debugExportButton",
      "debugImportModal",
      "debugImportInput",
      "debugImportFileName",
      "debugImportFileInput",
      "pickDebugImportFileButton",
      "submitDebugImportButton",
      "cancelDebugImportButton",
      "closeDebugImportButton",
      "modelModal",
      "newModelName",
      "newModelId",
      "newModelTheme",
      "newModelThemePreview",
      "newModelProtocol",
      "newModelEndpointField",
      "newModelEndpoint",
      "newModelEndpointToggle",
      "newModelEndpointMenu",
      "newModelOpenAIMode",
      "newModelResponsesEndpointField",
      "newModelResponsesEndpoint",
      "newModelResponsesEndpointToggle",
      "newModelResponsesEndpointMenu",
      "newModelApiKey",
      "toggleNewModelApiKey",
      "newModelToggle",
      "newModelMenu",
      "newModelControllerField",
      "newModelController",
      "newModelControllerToggle",
      "newModelControllerMenu",
      "testNewModelButton",
      "createModelButton",
      "cancelModelButton",
      "closeModelModalButton",
      "validateSettingsButton",
      "saveSettingsButton",
      "logDock",
      "logResizeHandle",
      "logStatusDot",
      "logStatusText",
      "logCount",
      "toggleLogButton",
      "copyLogsButton",
      "clearLogsButton",
      "logList",
      "undoRegion",
      "previewModal",
      "previewBody",
      "previewTitle",
      "previewCurrentFigure",
      "previewCurrentImage",
      "previewCurrentCaption",
      "previewThought",
      "previewThoughtContent",
      "previewPrevImage",
      "previewNextImage",
      "previewCloseButton",
      "previewHint",
      "toastRegion",
    ].forEach((id) => {
      dom[id] = $(id);
    });

    dom.tabButtons = Array.from(document.querySelectorAll("[data-view]"));
    dom.sourceButtons = [
      dom.addSelectionSource,
      dom.addLayerSource,
      dom.addDocumentSource,
      dom.addMaskButton,
      dom.updateMaskButton,
      dom.clearLocalMaskButton,
      dom.clearServerMaskButton,
    ].filter(Boolean);
    dom.imageSizeButtons = dom.imageSizeGroup
      ? Array.from(dom.imageSizeGroup.querySelectorAll("[data-value]"))
      : [];
    dom.thinkingLevelButtons = dom.thinkingLevelGroup
      ? Array.from(dom.thinkingLevelGroup.querySelectorAll("[data-value]"))
      : [];
    dom.thinkingSummaryButtons = dom.thinkingSummariesGroup
      ? Array.from(dom.thinkingSummariesGroup.querySelectorAll("[data-value]"))
      : [];
    dom.apiModeButtons = dom.apiModeSlider
      ? Array.from(dom.apiModeSlider.querySelectorAll("[data-api-mode]"))
      : [];
    dom.settingSelects = [
      dom.settingProtocol,
      dom.settingOpenAIMode,
      dom.newModelProtocol,
      dom.newModelOpenAIMode,
      dom.settingDefaultAspect,
      dom.settingDefaultSize,
      dom.settingDefaultThinking,
      dom.settingDefaultComplexity,
      dom.settingDefaultSummary,
      dom.settingAssetMaxAgeDays,
    ].filter(Boolean);
  }

  function fillSelect(select, options, selectedValue) {
    if (!select) return;
    select.innerHTML = "";
    options.forEach((option) => {
      const element = document.createElement("option");
      element.value = option.value;
      element.textContent = option.label;
      if (option.value === selectedValue) element.selected = true;
      select.appendChild(element);
    });
    refreshCustomSelect(select);
  }

  function fillSegmentGroup(group, options, selectedValue) {
    if (!group) return;
    group.innerHTML = "";
    options.forEach((option) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "segment-button";
      button.dataset.value = option.value;
      button.textContent = option.label;
      group.appendChild(button);
    });
    setSegmentValue(group, selectedValue);
  }

  function protocolOptions() {
    return constants.PROTOCOLS.map((protocol) => ({
      value: protocol.id,
      label: protocol.label,
    }));
  }

  function providerForSettings(settings) {
    if (settings?.protocol !== "openai") return gemini;
    return settings.apiUsed === "images" ||
      String(settings.endpoint || "").includes("/images/")
      ? openaiImages
      : openaiResponses;
  }

  function resolveOpenAIApi(settings, sessionMode) {
    const resolved = openaiResponses.resolveApiSelection(
      settings,
      sessionMode,
    );
    const mode = settings?.openaiApiMode || "auto";
    if (
      settings?.protocol === "openai" &&
      mode !== "images" &&
      ["images", "responses"].includes(state.openaiApiOverride)
    ) {
      return {
        apiUsed: state.openaiApiOverride,
        endpoint:
          state.openaiApiOverride === "images"
            ? settings.imagesEndpoint || constants.OPENAI_IMAGE_URL
            : settings.responsesEndpoint ||
              constants.OPENAI_RESPONSES_URL,
      };
    }
    return resolved;
  }

  function getModelUiOptions(model, isOpenAI) {
    const defaults = model?.defaults || {};
    const sizes =
      Array.isArray(model?.sizes) && model.sizes.length
        ? model.sizes
        : isOpenAI
          ? ["auto", "1K", "2K", "4K"]
          : ["512", "1K", "2K", "4K"];
    const thinkingLevels =
      Array.isArray(model?.thinkingLevels) && model.thinkingLevels.length
        ? model.thinkingLevels
        : ["minimal", "medium", "high"];
    const qualityLevels =
      Array.isArray(model?.qualityLevels) && model.qualityLevels.length
        ? model.qualityLevels
        : ["auto", "low", "medium", "high", "xhigh", "max"];
    const complexityLevels = Array.isArray(model?.complexityLevels)
      ? model.complexityLevels
      : [];
    const aspectRatios =
      Array.isArray(model?.capabilities?.aspectRatios) &&
      model.capabilities.aspectRatios.length
        ? model.capabilities.aspectRatios
        : constants.ASPECT_RATIOS.map((item) => item.value);
    return {
      defaults,
      sizes,
      thinkingLevels,
      qualityLevels,
      complexityLevels,
      aspectRatios,
    };
  }

  function modelCatalogKey(protocol, url) {
    try {
      return new URL(url).origin;
    } catch (error) {
      return protocol === "openai" ? "https://api.openai.com" : url;
    }
  }

  function discoveredImageModels(protocol, url) {
    const seen = new Set();
    return modelCatalog
      .getModels(protocol, modelCatalogKey(protocol, url))
      .filter((model) => {
      if (seen.has(model.id)) return false;
      seen.add(model.id);
      if (protocol === "openai") {
        return (
          /^gpt-image-/i.test(model.id) ||
          /^chatgpt-image-/i.test(model.id)
        );
      }
      return (
        /image|banana/i.test(model.id) ||
        /image|banana/i.test(model.displayName || "")
      );
      });
  }

  function protocolUrls(protocol, includeOpenAIDefaults) {
    const urls = [];
    models
      .getAll()
      .filter((model) => model.protocol === protocol)
      .forEach((model) => {
        if (model.endpoint) urls.push(model.endpoint);
        if (protocol === "openai") {
          if (model.imagesEndpoint) urls.push(model.imagesEndpoint);
          if (model.responsesEndpoint) urls.push(model.responsesEndpoint);
        }
      });
    modelCatalog.getUrls(protocol).forEach((url) => urls.push(url));
    if (includeOpenAIDefaults && protocol === "openai") {
      urls.unshift(
        constants.OPENAI_RESPONSES_URL,
        constants.OPENAI_IMAGE_URL,
      );
    } else {
      const defaults = gemini.getProtocolDefaults(protocol);
      if (defaults?.defaultEndpoint) urls.push(defaults.defaultEndpoint);
    }
    return Array.from(new Set(urls.filter(Boolean)));
  }

  function closeCombo(menu, toggle) {
    if (menu) menu.hidden = true;
    if (toggle) toggle.setAttribute("aria-expanded", "false");
  }

  function closeAllCombos(except) {
    [
      [dom.settingEndpointMenu, dom.settingEndpointToggle],
      [
        dom.settingResponsesEndpointMenu,
        dom.settingResponsesEndpointToggle,
      ],
      [dom.settingModelMenu, dom.settingModelToggle],
      [
        dom.settingControllerModelMenu,
        dom.settingControllerModelToggle,
      ],
      [dom.newModelEndpointMenu, dom.newModelEndpointToggle],
      [
        dom.newModelResponsesEndpointMenu,
        dom.newModelResponsesEndpointToggle,
      ],
      [dom.newModelMenu, dom.newModelToggle],
      [dom.newModelControllerMenu, dom.newModelControllerToggle],
    ].forEach(([menu, toggle]) => {
      if (menu !== except) closeCombo(menu, toggle);
    });
  }

  function fillComboMenu(menu, input, options) {
    if (!menu || !input) return;
    menu.innerHTML = "";
    const unique = [];
    const seen = new Set();
    options.forEach((option) => {
      if (!option || !option.value || seen.has(option.value)) return;
      seen.add(option.value);
      unique.push(option);
    });
    if (!unique.length) {
      const empty = document.createElement("span");
      empty.className = "combo-option";
      empty.textContent = "暂无缓存，请先点击“测试”";
      menu.appendChild(empty);
      return;
    }
    unique.forEach((option) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "combo-option";
      button.textContent = option.label || option.value;
      button.title = option.value;
      button.addEventListener("click", () => {
        input.value = option.value;
        closeCombo(menu, menu.__toggle);
        input.dispatchEvent(new Event("change", { bubbles: true }));
        input.focus();
      });
      menu.appendChild(button);
    });
  }

  function openCombo(menu, toggle, input, options) {
    if (!menu || !toggle || !input) return;
    closeAllCombos(menu);
    fillComboMenu(menu, input, options);
    menu.__toggle = toggle;
    menu.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
  }

  function toggleCombo(menu, toggle, input, options) {
    if (!menu) return;
    if (!menu.hidden) closeCombo(menu, toggle);
    else openCombo(menu, toggle, input, options);
  }

  function modelComboOptions(protocol, url) {
    return discoveredImageModels(protocol, url)
      .slice()
      .sort((left, right) =>
        right.id.localeCompare(left.id, undefined, {
          numeric: true,
          sensitivity: "base",
        }),
      )
      .map((model) => ({
        value: model.id,
        label: model.id,
      }));
  }

  function isGpt5OrLaterModel(model) {
    const id = String(model?.id || "").trim().toLowerCase();
    const match = id.match(/(?:^|[/:])(?:chat)?gpt-(\d+)(?:[.-]|$)/i);
    return Boolean(match && Number(match[1]) >= 5);
  }

  function controllerModelComboOptions(url) {
    const seen = new Set();
    return modelCatalog
      .getModels("openai", modelCatalogKey("openai", url))
      .filter((model) => {
        if (!isGpt5OrLaterModel(model) || seen.has(model.id)) return false;
        seen.add(model.id);
        return true;
      })
      .sort((left, right) =>
        right.id.localeCompare(left.id, undefined, {
          numeric: true,
          sensitivity: "base",
        }),
      )
      .map((model) => ({
        value: model.id,
        label: model.id,
      }));
  }

  function urlComboOptions(protocol, includeOpenAIDefaults, apiKind) {
    return protocolUrls(protocol, includeOpenAIDefaults)
      .filter((url) => {
        if (protocol !== "openai" || !apiKind) return true;
        return apiKind === "images"
          ? url.includes("/images/")
          : url.includes("/responses");
      })
      .map((url) => {
      if (protocol === "openai" && url === constants.OPENAI_RESPONSES_URL) {
        return { value: url, label: `Responses API · ${url}` };
      }
      if (protocol === "openai" && url === constants.OPENAI_IMAGE_URL) {
        return { value: url, label: `Images API · ${url}` };
      }
      return { value: url, label: url };
      });
  }

  function setSelectValue(select, value) {
    if (!select) return;
    const option = Array.from(select.options).find(
      (item) => item.value === value,
    );
    if (option) {
      select.value = value;
      refreshCustomSelect(select);
    }
  }

  function closeCustomSelect(select) {
    const custom = select && select.__customSelect;
    if (!custom) return;
    custom.menu.hidden = true;
    custom.trigger.setAttribute("aria-expanded", "false");
    if (activeCustomSelect === select) activeCustomSelect = null;
  }

  function closeAllCustomSelects(except) {
    dom.settingSelects.forEach((select) => {
      if (select !== except) closeCustomSelect(select);
    });
  }

  function openCustomSelect(select) {
    const custom = select && select.__customSelect;
    if (!custom) return;
    closeAllCustomSelects(select);
    custom.menu.hidden = false;
    custom.trigger.setAttribute("aria-expanded", "true");
    activeCustomSelect = select;
    const selected = custom.menu.querySelector(".is-selected");
    (selected || custom.menu.firstElementChild)?.focus();
  }

  function toggleCustomSelect(select) {
    const custom = select && select.__customSelect;
    if (!custom) return;
    if (custom.menu.hidden) openCustomSelect(select);
    else closeCustomSelect(select);
  }

  function refreshCustomSelect(select) {
    const custom = select && select.__customSelect;
    if (!custom) return;
    const selectedOption =
      select.selectedOptions[0] ||
      Array.from(select.options).find((option) => option.selected);
    custom.value.textContent = selectedOption
      ? selectedOption.textContent
      : "";
    custom.menu.innerHTML = "";
    Array.from(select.options).forEach((option) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "custom-select-option";
      item.setAttribute("role", "option");
      item.setAttribute("aria-selected", option.selected ? "true" : "false");
      item.classList.toggle("is-selected", option.selected);
      item.textContent = option.textContent;
      item.addEventListener("click", () => {
        select.value = option.value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
        closeCustomSelect(select);
        refreshCustomSelect(select);
      });
      custom.menu.appendChild(item);
    });
  }

  function enhanceCustomSelect(select) {
    if (!select || select.__customSelect) return;
    const wrapper = document.createElement("span");
    wrapper.className = "custom-select";
    select.parentNode.insertBefore(wrapper, select);
    wrapper.appendChild(select);

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "custom-select-trigger";
    trigger.setAttribute("role", "combobox");
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.innerHTML =
      '<span class="custom-select-value"></span><svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m7 9 5 5 5-5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    const menu = document.createElement("div");
    menu.className = "custom-select-menu";
    menu.setAttribute("role", "listbox");
    menu.hidden = true;
    wrapper.append(trigger, menu);

    select.__customSelect = {
      wrapper,
      trigger,
      menu,
      value: trigger.querySelector(".custom-select-value"),
    };

    trigger.addEventListener("click", () => toggleCustomSelect(select));
    trigger.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeCustomSelect(select);
        return;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        openCustomSelect(select);
      }
    });
    menu.addEventListener("keydown", (event) => {
      const items = Array.from(menu.querySelectorAll(".custom-select-option"));
      const index = items.indexOf(document.activeElement);
      if (event.key === "Escape") {
        closeCustomSelect(select);
        trigger.focus();
      } else if (event.key === "ArrowDown" && items.length) {
        event.preventDefault();
        items[(index + 1) % items.length].focus();
      } else if (event.key === "ArrowUp" && items.length) {
        event.preventDefault();
        items[(index - 1 + items.length) % items.length].focus();
      }
    });
    refreshCustomSelect(select);
  }

  function enhanceCustomSelects() {
    dom.settingSelects.forEach(enhanceCustomSelect);
  }

  function showToast(message, type) {
    if (!dom.toastRegion) return;
    const toast = document.createElement("div");
    toast.className = `toast${type ? ` is-${type}` : ""}`;
    toast.textContent = message;
    dom.toastRegion.appendChild(toast);
    setTimeout(() => toast.remove(), 3600);
  }

  function updateGenerateButtonState() {
    if (!dom.generateButton) return;
    const model = models.getActive();
    dom.generateButton.disabled = state.busy || !model || model.placeholder;
    dom.generateButton.title = !model
      ? "请先在设置页添加模型"
      : model.placeholder
        ? "该模型暂未接入后端"
        : "";
  }

  function setBusy(busy) {
    state.busy = Boolean(busy);
    updateGenerateButtonState();
    dom.sourceButtons.forEach((button) => {
      button.disabled = state.busy;
    });
    if (dom.sessionModeButton) dom.sessionModeButton.disabled = state.busy;
    if (dom.historyNewSessionButton) {
      dom.historyNewSessionButton.disabled = state.busy;
    }
    if (dom.historyClearButton) {
      dom.historyClearButton.disabled = state.busy;
    }
    if (dom.maskToggle) {
      dom.maskToggle.disabled = state.busy || !isMaskModelAvailable();
    }
    if (dom.clearSourcesButton) {
      dom.clearSourcesButton.disabled = state.busy || !state.sources.length;
    }
    const emptySlots = dom.sourceList
      ? Array.from(dom.sourceList.querySelectorAll("[data-empty-source]"))
      : [];
    emptySlots.forEach((slot) => {
      slot.disabled = state.busy;
    });
  }

  function startProgress(title, detail) {
    stopProgress();
    state.progressValue = 8;
    state.progressStartedAt = Date.now();
    state.progressDetailBase = detail || "请保持 Photoshop 打开";
    state.progressElapsedSecond = -1;
    dom.progressPanel.hidden = false;
    updateProgressPosition();
    dom.progressTitle.textContent = title || "正在生成";
    dom.progressDetail.textContent = state.progressDetailBase;
    dom.progressBar.style.width = `${state.progressValue}%`;
    let lastFrame = 0;
    const tick = (timestamp) => {
      if (!lastFrame) lastFrame = timestamp;
      const delta = Math.min(120, Math.max(0, timestamp - lastFrame));
      lastFrame = timestamp;
      const remaining = 92 - state.progressValue;
      if (remaining > 0) {
        state.progressValue += remaining * (1 - Math.exp(-delta / 8000));
        dom.progressBar.style.width = `${state.progressValue.toFixed(2)}%`;
      }
      const elapsedSecond = Math.floor(
        (Date.now() - state.progressStartedAt) / 1000,
      );
      if (elapsedSecond !== state.progressElapsedSecond) {
        state.progressElapsedSecond = elapsedSecond;
        dom.progressDetail.textContent =
          elapsedSecond >= 2
            ? `${state.progressDetailBase} · 已等待 ${elapsedSecond} 秒`
            : state.progressDetailBase;
      }
      state.progressFrame = requestAnimationFrame(tick);
    };
    state.progressFrame = requestAnimationFrame(tick);
  }

  function updateProgress(title, detail, progressValue) {
    if (title) dom.progressTitle.textContent = title;
    if (detail) {
      state.progressDetailBase = detail;
      state.progressElapsedSecond = -1;
      dom.progressDetail.textContent = detail;
    }
    const nextValue = Number(progressValue);
    if (Number.isFinite(nextValue) && nextValue > state.progressValue) {
      state.progressValue = Math.min(92, nextValue);
      dom.progressBar.style.width = `${state.progressValue}%`;
    }
  }

  function finishProgress() {
    if (!dom.progressPanel.hidden) {
      dom.progressBar.style.width = "100%";
    }
    setTimeout(stopProgress, 220);
  }

  function scrollToResultImage() {
    const resultImage = dom.resultPreview?.closest(".result-image-wrap");
    if (!resultImage || typeof resultImage.scrollIntoView !== "function") {
      return;
    }
    requestAnimationFrame(() => {
      resultImage.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
  }

  function stopProgress() {
    if (state.progressFrame) {
      cancelAnimationFrame(state.progressFrame);
      state.progressFrame = null;
    }
    if (dom.progressPanel) {
      dom.progressPanel.hidden = true;
      dom.progressBar.style.width = "0%";
    }
  }

  function updateProgressPosition() {
    if (!dom.progressPanel || !dom.logDock || !dom.generateActionBar) return;
    const bottom =
      dom.logDock.offsetHeight +
      dom.generateActionBar.offsetHeight +
      8;
    dom.progressPanel.style.setProperty(
      "--progress-bottom",
      `${bottom}px`,
    );
  }

  function updatePromptCounter() {
    if (dom.promptCounter) {
      dom.promptCounter.textContent = `${dom.promptInput.value.length} / ${constants.MAX_PROMPT_LENGTH}`;
    }
    if (dom.savePresetButton) {
      dom.savePresetButton.disabled = !dom.promptInput.value.trim();
    }
  }

  function getModePresetPrompt(mode) {
    const preset = presets.getByMode(mode);
    return preset
      ? preset.prompt
      : constants.PRESET_PROMPTS[mode]?.prompt || "";
  }

  function renderModeLabels() {
    if (!dom.modeGrid) return;
    Array.from(dom.modeGrid.querySelectorAll("[data-mode]")).forEach((button) => {
      const mode = constants.PRESET_PROMPTS[button.dataset.mode];
      const preset = presets.getByMode(button.dataset.mode);
      button.textContent =
        (preset && preset.name) || (mode && mode.label) || button.dataset.mode;
    });
  }

  function setMode(mode) {
    const nextMode = constants.PRESET_PROMPTS[mode] ? mode : "free";
    const previousPreset = getModePresetPrompt(state.mode);
    const nextPreset = getModePresetPrompt(nextMode);
    state.mode = nextMode;
    Array.from(dom.modeGrid.querySelectorAll("[data-mode]")).forEach((button) => {
      button.classList.toggle("is-selected", button.dataset.mode === nextMode);
    });
    const currentPrompt = dom.promptInput.value.trim();
    if (!currentPrompt || currentPrompt === previousPreset.trim()) {
      dom.promptInput.value = nextPreset;
      updatePromptCounter();
    }
  }

  function setPromptValue(value) {
    if (!dom.promptInput) return;
    dom.promptInput.value = value;
    updatePromptCounter();
  }

  function openPresetModal() {
    if (!dom.presetModal) return;
    presetEditorState = null;
    renderPresetModal();
    dom.presetModal.hidden = false;
  }

  function openPresetEditor(config) {
    if (!dom.presetModal) return;
    presetEditorState = Object.assign(
      { name: "", prompt: "", mode: state.mode },
      config,
    );
    renderPresetModal();
    dom.presetModal.hidden = false;
    if (dom.presetEditor && typeof dom.presetEditor.scrollIntoView === "function") {
      dom.presetEditor.scrollIntoView({ block: "nearest" });
    }
  }

  function closePresetModal() {
    if (!dom.presetModal) return;
    dom.presetModal.hidden = true;
    presetEditorState = null;
  }

  function renderPresetModal() {
    if (!dom.presetList) return;
    const all = presets.getAll();
    if (dom.presetCounter) {
      dom.presetCounter.textContent = `（${all.length}/${constants.MAX_PRESETS}）`;
    }
    if (dom.addPresetButton) {
      dom.addPresetButton.disabled = presets.isFull();
    }
    renderPresetEditor();
    renderPresetList(all);
  }

  function renderPresetList(all) {
    dom.presetList.innerHTML = "";
    if (!all.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "暂无模板";
      dom.presetList.appendChild(empty);
      return;
    }
    all.forEach((preset) => {
      const item = document.createElement("article");
      item.className = "preset-item";

      const name = document.createElement("strong");
      name.textContent = preset.name;
      item.appendChild(name);

      const body = document.createElement("p");
      body.textContent = preset.prompt
        ? utils.truncate(preset.prompt, 120)
        : "（暂无内容）";
      item.appendChild(body);

      const actions = document.createElement("div");
      actions.className = "preset-item-actions";
      actions.appendChild(
        createPresetAction("应用", "primary-button", "apply", preset.id),
      );
      actions.appendChild(
        createPresetAction("编辑", "secondary-button", "edit", preset.id),
      );
      actions.appendChild(
        createPresetAction("删除", "danger-button", "delete", preset.id),
      );
      item.appendChild(actions);
      dom.presetList.appendChild(item);
    });
  }

  function createPresetAction(label, className, action, id) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.dataset.presetAction = action;
    button.dataset.presetId = id;
    return button;
  }

  function renderPresetEditor() {
    if (dom.presetEditor) {
      dom.presetEditor.remove();
      dom.presetEditor = null;
    }
    if (!presetEditorState || !dom.presetPanel || !dom.presetList) return;

    const block = document.createElement("div");
    block.className = "preset-editor";

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.maxLength = 40;
    nameInput.placeholder = "模板名称（必填）";
    nameInput.value = presetEditorState.name || "";

    const promptField = document.createElement("textarea");
    promptField.rows = 6;
    promptField.placeholder = "提示词内容";
    promptField.value = presetEditorState.prompt || "";

    const actions = document.createElement("div");
    actions.className = "preset-editor-actions";

    const saveButton = document.createElement("button");
    saveButton.type = "button";
    saveButton.className = "primary-button";
    saveButton.textContent = "保存";
    saveButton.addEventListener("click", () => {
      commitPresetEditor(nameInput, promptField);
    });

    const cancelButton = document.createElement("button");
    cancelButton.type = "button";
    cancelButton.className = "secondary-button";
    cancelButton.textContent = "取消";
    cancelButton.addEventListener("click", () => {
      presetEditorState = null;
      renderPresetModal();
    });

    actions.appendChild(saveButton);
    actions.appendChild(cancelButton);
    block.appendChild(nameInput);
    block.appendChild(promptField);
    block.appendChild(actions);
    dom.presetPanel.insertBefore(block, dom.presetList);
    dom.presetEditor = block;
    nameInput.focus();
  }

  function commitPresetEditor(nameInput, promptField) {
    const name = nameInput.value.trim();
    const prompt = promptField.value.trim();
    if (!name) {
      showToast("请填写模板名称", "error");
      nameInput.focus();
      return;
    }
    if (!prompt) {
      showToast("请填写提示词内容", "error");
      promptField.focus();
      return;
    }
    const editingId = presetEditorState && presetEditorState.id;
    if (editingId) {
      presets.update(editingId, { name, prompt });
      showToast(`已更新模板「${name}」`, "success");
    } else {
      const created = presets.add({
        name,
        prompt,
        mode: (presetEditorState && presetEditorState.mode) || state.mode,
      });
      if (!created) {
        showToast("模板数量已达上限", "error");
        return;
      }
      showToast(`已保存模板「${name}」`, "success");
    }
    presetEditorState = null;
    renderPresetModal();
  }

  function applyPresetById(id) {
    const preset = presets.getById(id);
    if (!preset) return;
    if (constants.PRESET_PROMPTS[preset.mode]) {
      state.mode = preset.mode;
      Array.from(dom.modeGrid.querySelectorAll("[data-mode]")).forEach(
        (button) => {
          button.classList.toggle(
            "is-selected",
            button.dataset.mode === preset.mode,
          );
        },
      );
    }
    setPromptValue(preset.prompt);
    closePresetModal();
    showToast(`已应用模板「${preset.name}」`, "success");
  }

  function editPresetById(id) {
    const preset = presets.getById(id);
    if (!preset) return;
    openPresetEditor({
      id: preset.id,
      name: preset.name,
      prompt: preset.prompt,
      mode: preset.mode,
    });
  }

  function deletePresetById(id) {
    const preset = presets.getById(id);
    if (!preset) return;
    openConfirm({
      title: "删除模板",
      message: `确定删除模板「${preset.name}」吗？此操作不可恢复。`,
      confirmLabel: "删除",
      danger: true,
      onConfirm: () => {
        presets.remove(id);
        showToast("模板已删除", "success");
      },
    });
  }

  function handleSavePromptAsPreset() {
    const prompt = dom.promptInput.value;
    if (!prompt.trim()) {
      showToast("请先输入提示词", "error");
      dom.promptInput.focus();
      return;
    }
    const builtin = presets.getByMode(state.mode);
    if (builtin && builtin.prompt !== prompt) {
      const overwrite = () => {
        presets.overwriteBuiltin(state.mode, prompt);
        showToast(`已覆盖初始模板「${builtin.name}」`, "success");
      };
      if (presets.isNoticeDismissed()) {
        overwrite();
        return;
      }
      openConfirm({
        title: "覆盖初始模板",
        message: "即将覆盖初始模板，此操作不可恢复。是否继续？",
        showDontAsk: true,
        confirmLabel: "是",
        cancelLabel: "否",
        onConfirm: overwrite,
      });
      return;
    }
    openPresetEditor({ mode: state.mode, name: "", prompt });
  }

  function openConfirm(options) {
    if (!dom.confirmModal) return;
    dom.confirmTitle.textContent = options.title || "提示";
    dom.confirmMessage.textContent = options.message || "";
    dom.confirmCheckRow.hidden = !options.showDontAsk;
    dom.confirmDontAskInput.checked = false;
    dom.confirmYesButton.textContent = options.confirmLabel || "是";
    dom.confirmYesButton.classList.toggle("is-danger", Boolean(options.danger));
    dom.confirmNoButton.textContent = options.cancelLabel || "否";
    confirmHandler =
      typeof options.onConfirm === "function" ? options.onConfirm : null;
    dom.confirmModal.hidden = false;
  }

  function closeConfirm() {
    if (!dom.confirmModal) return;
    dom.confirmModal.hidden = true;
    confirmHandler = null;
  }

  function resolveConfirm(accepted) {
    const handler = confirmHandler;
    const dontAsk = Boolean(
      dom.confirmDontAskInput &&
        dom.confirmCheckRow &&
        !dom.confirmCheckRow.hidden &&
        dom.confirmDontAskInput.checked,
    );
    closeConfirm();
    if (dontAsk) presets.dismissNotice();
    if (accepted && handler) handler();
  }

  function normalizeSourceSlots() {
    state.sources = state.sources.slice(0, constants.MAX_SOURCES);
    state.sources.forEach((source, index) => {
      source.slotName = `参考图 ${index + 1}`;
    });
    return state.sources;
  }

  function sourceKindLabel(kind) {
    if (kind === "document") return "当前文档";
    if (kind === "layer") return "图层";
    if (kind === "selection") return "选区";
    return "本地文件";
  }

  function isMaskModelAvailable() {
    const model = models.getActive();
    return Boolean(
      model?.protocol === "openai" &&
        /^gpt-image-/i.test(String(model.modelId || "")),
    );
  }

  function loadPreviewImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("无法读取蒙版预览"));
      image.src = src;
    });
  }

  async function normalizeMaskAlpha(dataUrl) {
    if (!dataUrl) throw new Error("蒙版图片为空");
    const image = await loadPreviewImage(dataUrl);
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) throw new Error("蒙版图片尺寸无效");
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0, width, height);
    const imageData = context.getImageData(0, 0, width, height);
    const pixels = imageData.data;
    for (let offset = 0; offset < pixels.length; offset += 4) {
      const luminance =
        (pixels[offset] * 0.2126 +
          pixels[offset + 1] * 0.7152 +
          pixels[offset + 2] * 0.0722) /
        255;
      const alpha = Math.round(
        255 * luminance * (pixels[offset + 3] / 255),
      );
      pixels[offset] = 255;
      pixels[offset + 1] = 255;
      pixels[offset + 2] = 255;
      pixels[offset + 3] = alpha;
    }
    context.putImageData(imageData, 0, 0);
    const normalized = canvas.toDataURL("image/png");
    return {
      dataUrl: normalized,
      base64: normalized.split(",")[1] || "",
      width,
      height,
    };
  }

  async function buildMaskEffectPreview(
    source,
    maskPreviewDataUrl,
  ) {
    if (!source || !maskPreviewDataUrl) return "";
    const sourceUrl =
      source.url ||
      (source.base64
        ? `data:${source.mimeType || "image/png"};base64,${source.base64}`
        : "");
    if (!sourceUrl) return maskPreviewDataUrl;
    try {
      const [baseImage, maskImage] = await Promise.all([
        loadPreviewImage(sourceUrl),
        loadPreviewImage(maskPreviewDataUrl),
      ]);
      const width = baseImage.naturalWidth || baseImage.width;
      const height = baseImage.naturalHeight || baseImage.height;
      if (!width || !height) return maskPreviewDataUrl;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      context.drawImage(baseImage, 0, 0, width, height);

      const tint = document.createElement("canvas");
      tint.width = width;
      tint.height = height;
      const tintContext = tint.getContext("2d");
      const maskWidth = maskImage.naturalWidth || maskImage.width;
      const maskHeight = maskImage.naturalHeight || maskImage.height;
      if (!maskWidth || !maskHeight) return maskPreviewDataUrl;
      const scale = Math.min(width / maskWidth, height / maskHeight);
      const drawWidth = maskWidth * scale;
      const drawHeight = maskHeight * scale;
      tintContext.drawImage(
        maskImage,
        (width - drawWidth) / 2,
        (height - drawHeight) / 2,
        drawWidth,
        drawHeight,
      );
      const maskData = tintContext.getImageData(0, 0, width, height);
      const pixels = maskData.data;
      for (let offset = 0; offset < pixels.length; offset += 4) {
        const luminance =
          (pixels[offset] * 0.2126 +
            pixels[offset + 1] * 0.7152 +
            pixels[offset + 2] * 0.0722) /
          255;
        const sourceAlpha = pixels[offset + 3] / 255;
        pixels[offset] = 106;
        pixels[offset + 1] = 201;
        pixels[offset + 2] = 252;
        pixels[offset + 3] = Math.round(
          255 * 0.58 * luminance * sourceAlpha,
        );
      }
      tintContext.putImageData(maskData, 0, 0);
      context.drawImage(tint, 0, 0);
      return canvas.toDataURL("image/png");
    } catch (error) {
      return maskPreviewDataUrl;
    }
  }

  async function resizeMaskDataUrl(dataUrl, width, height) {
    const image = await loadPreviewImage(dataUrl);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    const context = canvas.getContext("2d");
    const sourceWidth = image.naturalWidth || image.width;
    const sourceHeight = image.naturalHeight || image.height;
    const scale = Math.min(
      canvas.width / sourceWidth,
      canvas.height / sourceHeight,
    );
    const drawWidth = sourceWidth * scale;
    const drawHeight = sourceHeight * scale;
    context.drawImage(
      image,
      (canvas.width - drawWidth) / 2,
      (canvas.height - drawHeight) / 2,
      drawWidth,
      drawHeight,
    );
    return canvas.toDataURL("image/png");
  }

  async function refreshMaskPreviewForCurrentSource() {
    const mask = state.localMask;
    const source = state.sources[0];
    if (!mask?.maskCacheId || !source?.id) return;
    if (mask.previewSourceId === source.id) return;
    const token = ++state.maskPreviewToken;
    const preview = await buildMaskEffectPreview(
      source,
      mask.maskPreviewDataUrl,
    );
    if (state.maskPreviewToken !== token || state.localMask !== mask) return;
    mask.previewDataUrl = preview;
    mask.previewSourceId = source.id;
    state.maskServerFileIds = [];
    renderMaskPanel();
    if (photoshopBridge.invalidateLocalMaskFiles) {
      photoshopBridge
        .invalidateLocalMaskFiles(mask.maskCacheId)
        .catch((error) => {
          logger.warn("参考图变化后标记旧蒙版 fileId 失败", {
            message: error.message || String(error),
          });
        });
    }
  }

  async function ensureMaskMatchesFirstSource() {
    if (!state.maskEnabled || !state.localMask?.maskCacheId) return;
    const source = state.sources[0];
    if (!source) throw new Error("使用蒙版时至少需要一张参考图");
    let width = Math.round(Number(source.width) || 0);
    let height = Math.round(Number(source.height) || 0);
    if ((!width || !height) && source.base64) {
      const dimensions = await utils.getImageDimensions(
        source.base64,
        source.mimeType || "image/png",
      );
      width = dimensions.width;
      height = dimensions.height;
      source.width = width;
      source.height = height;
    }
    if (!width || !height) throw new Error("首张参考图缺少有效尺寸");
    const mask = state.localMask;
    if (mask.serverSourceId && mask.serverSourceId !== source.id) {
      if (photoshopBridge.invalidateLocalMaskFiles) {
        await photoshopBridge.invalidateLocalMaskFiles(mask.maskCacheId);
      }
      mask.serverSourceId = "";
      state.maskServerFileIds = [];
    }
    if (
      mask.appliedWidth === width &&
      mask.appliedHeight === height
    ) {
      return;
    }
    const resized = await resizeMaskDataUrl(
      mask.canonicalMaskDataUrl || mask.maskDataUrl,
      width,
      height,
    );
    const updated = await photoshopBridge.updateLocalMask(
      mask.maskCacheId,
      resized.split(",")[1] || "",
    );
    if (!updated) throw new Error("无法按当前参考图更新蒙版缓存");
    mask.maskDataUrl = resized;
    mask.appliedWidth = width;
    mask.appliedHeight = height;
    mask.previewSourceId = "";
    state.maskServerFileIds = [];
  }

  function renderMaskPanel() {
    if (!dom.maskPanel || !dom.maskToggle) return;
    const available = isMaskModelAvailable();
    if (!available) state.maskEnabled = false;
    dom.maskToggle.disabled = state.busy || !available;
    dom.maskToggle.checked = state.maskEnabled;
    dom.maskPanel.hidden = !available || !state.maskEnabled;
    const hasMask = Boolean(state.localMask?.maskCacheId);
    const preview = state.localMask?.previewDataUrl || "";
    if (dom.maskPreviewImage) {
      dom.maskPreviewImage.hidden = !preview;
      dom.maskPreviewImage.src = preview;
    }
    if (dom.maskPreviewEmpty) {
      dom.maskPreviewEmpty.hidden = Boolean(preview);
      dom.maskPreviewEmpty.textContent = hasMask
        ? "蒙版预览不可用"
        : "添加当前选区作为蒙版";
    }
    const disabled = state.busy || state.maskLoading;
    if (dom.addMaskButton) dom.addMaskButton.disabled = disabled || hasMask;
    if (dom.updateMaskButton) {
      dom.updateMaskButton.disabled = disabled || !hasMask;
    }
    if (dom.clearLocalMaskButton) {
      dom.clearLocalMaskButton.disabled = disabled || !hasMask;
    }
    if (dom.clearServerMaskButton) {
      dom.clearServerMaskButton.disabled =
        disabled || !state.maskServerFileIds.length;
    }
  }

  function discardLocalMask(deleteServerFiles) {
    const mask = state.localMask;
    if (!mask) return;
    const settings = readGenerationSettings();
    if (mask.maskCacheId) {
      photoshopBridge
        .clearLocalMaskCache(
          mask.maskCacheId,
          {
            endpoint: settings.endpoint,
            apiKey: settings.apiKey,
          },
          Boolean(deleteServerFiles),
        )
        .catch((error) => {
          logger.warn("清理本地蒙版缓存失败", {
            message: error.message || String(error),
          });
        });
    }
    state.localMask = null;
    if (deleteServerFiles) state.maskServerFileIds = [];
    renderMaskPanel();
  }

  async function ensureMaskBaseSource() {
    const current = state.sources[0];
    if (current) {
      if ((!current.width || !current.height) && current.base64) {
        const dimensions = await utils.getImageDimensions(
          current.base64,
          current.mimeType || "image/png",
        );
        current.width = dimensions.width;
        current.height = dimensions.height;
      }
      return current;
    }
    const source = await photoshopBridge.captureSource("document");
    state.sources.unshift(source);
    state.targetDocumentId = source.documentId || state.targetDocumentId;
    normalizeSourceSlots();
    renderSources();
    return source;
  }

  async function prepareLocalMask(updateExisting) {
    if (state.busy || state.maskLoading) return;
    if (!isMaskModelAvailable()) {
      showToast("仅 GPT-Image 模型支持蒙版", "error");
      return;
    }
    state.maskLoading = true;
    setBusy(true);
    renderMaskPanel();
    try {
      const source = await ensureMaskBaseSource();
      const width = Math.round(Number(source.width) || 0);
      const height = Math.round(Number(source.height) || 0);
      if (!width || !height) {
        throw new Error("首张参考图缺少有效尺寸");
      }
      await logger.info(
        updateExisting ? "开始更新本地蒙版" : "开始添加本地蒙版",
      );
      const prepared = await photoshopBridge.prepareLocalEdit({
        targetWidth: width,
        targetHeight: height,
      });
      const normalizedSource = await normalizeMaskAlpha(
        prepared.maskSourceDataUrl || prepared.maskPreviewDataUrl,
      );
      const normalizedPreview = await normalizeMaskAlpha(
        prepared.maskPreviewDataUrl || prepared.maskSourceDataUrl,
      );
      const maskUpdated = await photoshopBridge.updateLocalMask(
        prepared.maskCacheId,
        normalizedSource.base64,
      );
      if (!maskUpdated) {
        throw new Error("无法更新本地蒙版缓存");
      }
      const previewDataUrl = await buildMaskEffectPreview(
        source,
        normalizedPreview.dataUrl,
      );
      const previousMask = state.localMask;
      const previousServerFileIds = state.maskServerFileIds.slice();
      state.localMask = {
        maskCacheId: prepared.maskCacheId,
        previewDataUrl,
        maskPreviewDataUrl: normalizedPreview.dataUrl,
        canonicalMaskDataUrl: normalizedSource.dataUrl,
        maskDataUrl: normalizedSource.dataUrl,
        previewSourceId: source.id,
        serverSourceId: "",
        appliedWidth: prepared.width || width,
        appliedHeight: prepared.height || height,
        width: prepared.width || width,
        height: prepared.height || height,
        documentWidth: prepared.documentWidth || width,
        documentHeight: prepared.documentHeight || height,
        documentId: prepared.documentId,
        documentName: prepared.documentName,
        selectionBounds: prepared.selectionBounds,
      };
      state.maskServerFileIds = [];
      state.maskEnabled = true;
      const cleanupSettings = readGenerationSettings();
      try {
        if (previousMask?.maskCacheId) {
          await photoshopBridge.clearLocalMaskCache(
            previousMask.maskCacheId,
            cleanupSettings,
            true,
          );
        } else if (previousServerFileIds.length) {
          await photoshopBridge.deleteOpenAIFiles(
            {
              endpoint: cleanupSettings.endpoint,
              apiKey: cleanupSettings.apiKey,
            },
            previousServerFileIds,
          );
        }
      } catch (cleanupError) {
        await logger.warn("清理旧蒙版缓存失败", {
          message: cleanupError.message || String(cleanupError),
        });
      }
      await logger.info(
        updateExisting ? "已更新本地蒙版" : "已添加本地蒙版",
      );
      showToast(
        updateExisting ? "蒙版已更新" : "蒙版已添加",
        "success",
      );
    } catch (error) {
      await logger.error("准备本地蒙版失败", {
        message: utils.normalizeError(error),
      });
      showToast(utils.normalizeError(error), "error");
    } finally {
      state.maskLoading = false;
      setBusy(false);
      renderSources();
    }
  }

  async function clearLocalMask() {
    if (!state.localMask || state.busy) return;
    discardLocalMask(false);
    await logger.info("已清空本地蒙版缓存");
    showToast("已清空本地蒙版缓存", "success");
  }

  async function clearServerMaskFiles() {
    if (state.busy || !state.maskServerFileIds.length) return;
    const settings = readGenerationSettings();
    try {
      await photoshopBridge.deleteOpenAIFiles(
        {
          endpoint: settings.endpoint,
          apiKey: settings.apiKey,
        },
        state.maskServerFileIds,
      );
      if (state.localMask?.maskCacheId) {
        await photoshopBridge.clearLocalMaskFiles(
          state.localMask.maskCacheId,
          {
            endpoint: settings.endpoint,
            apiKey: settings.apiKey,
          },
        );
      }
      state.maskServerFileIds = [];
      renderMaskPanel();
      await logger.info("已清空蒙版服务端 file_id");
      showToast("已清空服务端 file_id", "success");
    } catch (error) {
      showToast(utils.normalizeError(error), "error");
    }
  }

  function updateSourceGridLayout() {
    if (!dom.sourceList) return;
    const width = dom.sourceList.clientWidth;
    if (!width) return;
    const gap = 7;
    const minSize = 50;
    const maxSize = 72;
    const fiveColumnSize = (width - gap * 4) / 5;
    const columns = fiveColumnSize >= minSize ? 5 : 3;
    const slotSize =
      columns === 5
        ? Math.round(utils.clamp(fiveColumnSize, minSize, maxSize))
        : minSize;
    const plusSize = Math.round(
      utils.clamp(slotSize * 0.25, 13, 18),
    );
    const plusFontSize = Math.round(
      utils.clamp(slotSize * 0.17, 8, 12),
    );
    const labelFontSize = utils.clamp(slotSize * 0.14, 7, 10);
    dom.sourceList.style.gridTemplateColumns = `repeat(${columns}, ${slotSize}px)`;
    dom.sourceList.style.setProperty("--source-slot-size", `${slotSize}px`);
    dom.sourceList.style.setProperty("--source-plus-size", `${plusSize}px`);
    dom.sourceList.style.setProperty(
      "--source-plus-font-size",
      `${plusFontSize}px`,
    );
    dom.sourceList.style.setProperty(
      "--source-label-font-size",
      `${labelFontSize.toFixed(1)}px`,
    );
  }

  function renderSources() {
    if (!dom.sourceList) return;
    if (dom.sourceCounter) {
      dom.sourceCounter.textContent = `${state.sources.length} / ${constants.MAX_SOURCES}`;
    }
    if (dom.clearSourcesButton) {
      dom.clearSourcesButton.disabled = state.busy || !state.sources.length;
    }
    dom.sourceList.innerHTML = "";

    for (let index = 0; index < constants.MAX_SOURCES; index += 1) {
      const source = state.sources[index];
      if (source) {
        const item = document.createElement("article");
        const sourceState =
          source.state === "context" || source.state === "request"
            ? source.state
            : "none";
        const managed = sourceState !== "none";
        item.className = `source-slot is-filled${
          sourceState === "context" ? " is-context" : ""
        }${managed && sourceState !== "none" ? " is-managed" : ""}${
          sourceState === "request" ? " is-request" : ""
        }`;
        item.dataset.sourceId = source.id;
        item.draggable = true;
        item.title = "拖拽可调整顺序";

        const badge = document.createElement("span");
        badge.className = "source-badge";
        badge.textContent = `图${index + 1}`;

        const thumb = document.createElement("div");
        thumb.className = "source-thumb";
        const image = document.createElement("img");
        image.alt = source.slotName || `参考图 ${index + 1}`;
        image.src = source.url
          ? source.url
          : `data:${source.mimeType || "image/png"};base64,${source.base64}`;
        thumb.appendChild(image);

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "source-remove";
        remove.dataset.removeSource = source.id;
        remove.title = "删除参考图";
        remove.setAttribute("aria-label", "删除参考图");
        remove.innerHTML =
          '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';


        item.appendChild(thumb);
        item.appendChild(badge);
        if (sourceState === "context") {
          const veil = document.createElement("span");
          veil.className = "source-context-veil";
          const linkBadge = document.createElement("span");
          linkBadge.className = "source-context-badge";
          linkBadge.title = "沿用上下文";
          linkBadge.innerHTML = LINK_ICON;
          item.appendChild(veil);
          item.appendChild(linkBadge);
        }
        if (managed && sourceState !== "none") {
          const stateButton = document.createElement("button");
          stateButton.type = "button";
          stateButton.className = "source-state-button";
          stateButton.textContent =
            sourceState === "context" ? "重传" : "取消";
          stateButton.title =
            sourceState === "context"
              ? "本轮重新发送该图"
              : "本轮不发送，沿用上下文";
          stateButton.addEventListener("click", (event) => {
            event.stopPropagation();
            toggleSourceState(source.id);
          });
          item.appendChild(stateButton);
        }
        item.appendChild(remove);
        dom.sourceList.appendChild(item);
      } else {
        const loading = state.sourceLoading && index === state.sources.length;
        const empty = document.createElement("button");
        empty.type = "button";
        empty.className = `source-slot is-empty${loading ? " is-loading" : ""}`;
        empty.dataset.emptySource = String(index);
        empty.disabled = state.busy;
        empty.title = "从本地添加图片";
        if (loading) {
          empty.innerHTML =
            '<span class="spinner"></span><small>正在获取</small>';
        } else {
          empty.innerHTML =
            '<span class="source-plus">+</span><small>本地上传</small>';
        }
        dom.sourceList.appendChild(empty);
      }
    }
    updateSourceGridLayout();
    renderMaskPanel();
    refreshMaskPreviewForCurrentSource().catch((error) => {
      logger.warn("刷新蒙版预览失败", {
        message: error.message || String(error),
      });
    });
  }

  function createAspectButton(value) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "segment-button";
    if (value === "1:1") button.classList.add("aspect-button-square");
    button.dataset.ratio = value;
    button.textContent = value;
    return button;
  }

  // The ratios always render as the two fixed rows defined in constants; when
  // the panel is too narrow the row group overflows horizontally and the
  // pager arrows scroll it, so the option list never grows past two rows.
  function buildAspectRows() {
    if (!dom.aspectPages) return;
    dom.aspectPages.innerHTML = "";
    const page = document.createElement("div");
    page.className = "aspect-page";
    constants.ASPECT_RATIO_ROWS.forEach((values) => {
      const row = document.createElement("div");
      row.className = "aspect-row";
      values.forEach((value) => {
        row.appendChild(createAspectButton(value));
      });
      page.appendChild(row);
    });
    dom.aspectPages.appendChild(page);
  }

  function renderAspectOptions() {
    buildAspectRows();
    setAspectRatio(state.settings.aspectRatio || "auto");
    dom.aspectPages.scrollLeft = 0;
    updateAspectPager();
  }

  function setAspectRatio(value) {
    const valid = constants.ASPECT_RATIOS.some((item) => item.value === value);
    const nextValue = valid ? value : "auto";
    state.settings.aspectRatio = nextValue;
    if (!dom.aspectPages) return;
    Array.from(dom.aspectPages.querySelectorAll("[data-ratio]")).forEach(
      (button) => {
        button.classList.toggle("is-selected", button.dataset.ratio === nextValue);
      },
    );
  }

  function setSegmentValue(container, value) {
    if (!container) return;
    Array.from(container.querySelectorAll("[data-value]")).forEach((button) => {
      button.classList.toggle("is-selected", button.dataset.value === value);
    });
  }

  function getSegmentValue(container, fallback) {
    if (!container) return fallback;
    const selected = container.querySelector("[data-value].is-selected");
    return selected ? selected.dataset.value : fallback;
  }

  function updateBackgroundAvailability() {
    if (!dom.backgroundGroup || !dom.outputFormatGroup) return;
    const disabled =
      getSegmentValue(dom.outputFormatGroup, "png") === "jpeg";
    Array.from(
      dom.backgroundGroup.querySelectorAll("[data-value]"),
    ).forEach((button) => {
      button.disabled = disabled;
    });
  }

  function updateAspectPager() {
    if (!dom.aspectPages || !dom.aspectPrev || !dom.aspectNext) return;
    const maxScroll = Math.max(
      0,
      dom.aspectPages.scrollWidth - dom.aspectPages.clientWidth,
    );
    const atStart = dom.aspectPages.scrollLeft <= 2;
    const atEnd = dom.aspectPages.scrollLeft >= maxScroll - 2;
    dom.aspectPrev.hidden = maxScroll <= 2 || atStart;
    dom.aspectNext.hidden = maxScroll <= 2 || atEnd;
  }

  function scrollAspectOptions(direction, animate) {
    if (!dom.aspectPages) return;
    const step = dom.aspectPages.clientWidth;
    const maxScroll = Math.max(0, dom.aspectPages.scrollWidth - step);
    const target = Math.min(
      maxScroll,
      Math.max(0, dom.aspectPages.scrollLeft + direction * step),
    );
    dom.aspectPages.scrollTo({
      left: target,
      behavior: animate ? "smooth" : "auto",
    });
    updateAspectPager();
  }

  function refreshAspectLayout() {
    if (!dom.aspectPages || !dom.aspectPages.clientWidth) return;
    updateAspectPager();
    const maxScroll = Math.max(
      0,
      dom.aspectPages.scrollWidth - dom.aspectPages.clientWidth,
    );
    if (dom.aspectPages.scrollLeft > maxScroll) {
      dom.aspectPages.scrollLeft = maxScroll;
    }
  }

  function hexToRgb(hex) {
    const value = String(hex || "#9bb6ff").replace("#", "");
    return {
      r: parseInt(value.slice(0, 2), 16) || 155,
      g: parseInt(value.slice(2, 4), 16) || 182,
      b: parseInt(value.slice(4, 6), 16) || 255,
    };
  }

  function darkenHex(hex, amount) {
    const rgb = hexToRgb(hex);
    const factor = 1 - Math.abs(amount);
    return `#${[rgb.r, rgb.g, rgb.b]
      .map((channel) =>
        Math.max(0, Math.min(255, Math.round(channel * factor)))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`;
  }

  function modelThemeVars(model) {
    const accent = model.theme || "#9bb6ff";
    const rgb = hexToRgb(accent);
    const light = rgb.r * 0.299 + rgb.g * 0.587 + rgb.b * 0.114 > 165;
    return {
      "--model-accent": accent,
      "--model-soft": `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.14)`,
      "--model-line": `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.55)`,
      "--model-glow": `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.2)`,
      "--model-icon-off": darkenHex(accent, 0.1),
      "--model-icon-ink": light ? "#1a1c14" : "#ffffff",
    };
  }

  function displayModels() {
    return models.getAll();
  }

  function renderModelCards() {
    if (!dom.modelGrid) return;
    dom.modelGrid.innerHTML = "";
    const active = models.getActive();
    const allModels = displayModels();
    const hasModels = allModels.length > 0;
    dom.modelGrid.hidden = !hasModels;
    if (dom.generateModelEmpty) dom.generateModelEmpty.hidden = hasModels;
    allModels.forEach((model) => {
      const selected = Boolean(active && active.id === model.id);
      const option = document.createElement("label");
      option.className = `model-option${selected ? " is-selected" : ""}${
        model.placeholder ? " is-disabled" : ""
      }`;
      option.dataset.model = model.id;
      if (model.placeholder) {
        option.setAttribute("aria-disabled", "true");
        option.title = "暂未接入后端";
      }
      const vars = modelThemeVars(model);
      Object.keys(vars).forEach((name) => {
        option.style.setProperty(name, vars[name]);
      });

      const input = document.createElement("input");
      input.type = "radio";
      input.name = "modelChoice";
      input.value = model.id;
      input.checked = selected;
      input.disabled = model.placeholder;

      const icon = document.createElement("span");
      icon.className = "model-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = model.icon;

      const copy = document.createElement("span");
      copy.className = "model-copy";
      const name = document.createElement("strong");
      name.textContent = model.name;
      const modelId = document.createElement("small");
      modelId.textContent = model.modelId;
      copy.appendChild(name);
      copy.appendChild(modelId);

      option.appendChild(input);
      option.appendChild(icon);
      option.appendChild(copy);
      option.addEventListener("click", (event) => {
        if (input.disabled) return;
        event.preventDefault();
        selectModel(model.id, { resetDefaults: true });
      });
      dom.modelGrid.appendChild(option);
    });
    updateGenerateButtonState();
  }

  function renderModelTabs() {
    if (!dom.modelTabs) return;
    const active = models.getSettingsActive();
    dom.modelTabs.innerHTML = "";
    displayModels().forEach((model) => {
      const selected = Boolean(active && active.id === model.id);
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = `model-tab${selected ? " is-active" : ""}`;
      tab.dataset.modelTab = model.id;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", selected ? "true" : "false");
      tab.style.setProperty("--tab-accent", model.theme);
      tab.textContent = model.name;
      tab.draggable = true;
      tab.addEventListener("dragstart", (event) => {
        tab.classList.add("is-dragging");
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", model.id);
        }
      });
      tab.addEventListener("dragover", (event) => {
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      });
      tab.addEventListener("drop", (event) => {
        event.preventDefault();
        const sourceId =
          event.dataTransfer?.getData("text/plain") || "";
        if (sourceId && sourceId !== model.id) {
          models.reorder(sourceId, model.id);
          renderModelTabs();
          renderModelCards();
        }
      });
      tab.addEventListener("dragend", () => {
        tab.classList.remove("is-dragging");
      });
      tab.addEventListener("click", () => {
        models.setSettingsActive(model.id);
        renderSettingsForm();
      });
      dom.modelTabs.appendChild(tab);
    });
  }

  function isDebugStorageKey(key) {
    const normalized = String(key || "");
    return (
      normalized.startsWith(DEBUG_STORAGE_PREFIX) &&
      !/api[-_.]?key|secure/i.test(normalized)
    );
  }

  function collectDebugStorage() {
    const store = root.storage.local;
    const keys = typeof store.keys === "function" ? store.keys() : [];
    const data = {};
    keys.forEach((key) => {
      if (!isDebugStorageKey(key)) return;
      const value = store.getItem(key);
      if (value != null) data[key] = String(value);
    });
    return data;
  }

  function debugExportFileName() {
    const now = new Date();
    const pad = (value) => String(value).padStart(2, "0");
    return (
      [
        "callapic-debug-",
        now.getFullYear(),
        pad(now.getMonth() + 1),
        pad(now.getDate()),
        "-",
        pad(now.getHours()),
        pad(now.getMinutes()),
        pad(now.getSeconds()),
      ].join("") + ".json"
    );
  }

  function downloadDebugFile(text, fileName) {
    const blob = new Blob([text], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleDebugExport() {
    const button = dom.debugExportButton;
    const label = button.textContent;
    button.disabled = true;
    button.textContent = "导出中…";
    try {
      const fileName = debugExportFileName();
      const text = JSON.stringify(
        {
          format: DEBUG_DATA_FORMAT,
          version: DEBUG_DATA_VERSION,
          exportedAt: new Date().toISOString(),
          pluginVersion: constants.VERSION,
          data: collectDebugStorage(),
        },
        null,
        2,
      );
      let result = null;
      if (root.webviewBridge?.isWebView) {
        result = await root.webviewBridge.request(
          "debug:exportFile",
          { fileName, text },
          300000,
        );
      } else {
        downloadDebugFile(text, fileName);
      }
      if (!result?.canceled) {
        showToast("调试数据已导出", "success");
      }
    } catch (error) {
      showToast(utils.normalizeError(error), "error");
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  }

  function normalizeDebugImport(raw) {
    let parsed = null;
    let text = String(raw || "").replace(/^\uFEFF/, "").trim();
    if (!text) throw new Error("请粘贴或选择调试数据");
    try {
      parsed = JSON.parse(text);
    } catch (jsonError) {
      try {
        text = decodeURIComponent(text);
        parsed = JSON.parse(text);
      } catch (decodedError) {
        throw new Error("调试数据格式无效");
      }
    }
    const source =
      parsed?.format === DEBUG_DATA_FORMAT && parsed?.data
        ? parsed.data
        : parsed;
    if (!source || typeof source !== "object" || Array.isArray(source)) {
      throw new Error("调试数据格式无效");
    }
    const snapshot = {};
    Object.entries(source).forEach(([key, value]) => {
      if (!isDebugStorageKey(key) || value == null) return;
      snapshot[key] =
        typeof value === "string" ? value : JSON.stringify(value);
    });
    if (!Object.keys(snapshot).length) {
      throw new Error("没有可导入的插件数据");
    }
    return snapshot;
  }

  async function applyDebugImport(snapshot) {
    const entries = Object.entries(snapshot);
    if (root.webviewBridge?.isWebView) {
      for (const [key, value] of entries) {
        await root.webviewBridge.request(
          "storage:set",
          { key, value },
          120000,
        );
      }
    } else {
      entries.forEach(([key, value]) => {
        localStorage.setItem(key, value);
      });
    }
    return entries.length;
  }

  function updateDebugImportReady() {
    if (!dom.submitDebugImportButton || !dom.debugImportInput) return;
    dom.submitDebugImportButton.disabled = !dom.debugImportInput.value.trim();
  }

  function resetDebugImport() {
    if (!dom.debugImportInput) return;
    dom.debugImportInput.value = "";
    dom.debugImportFileName.textContent = "未选择文件";
    dom.debugImportFileName.title = "";
    if (dom.debugImportFileInput) dom.debugImportFileInput.value = "";
    updateDebugImportReady();
  }

  function openDebugImport() {
    if (!dom.debugImportModal) return;
    resetDebugImport();
    dom.debugImportModal.hidden = false;
    dom.debugImportInput.focus();
  }

  function closeDebugImport() {
    if (dom.debugImportModal) dom.debugImportModal.hidden = true;
  }

  function readDebugTextFile(file) {
    if (file && typeof file.text === "function") return file.text();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener(
        "load",
        () => resolve(String(reader.result || "")),
      );
      reader.addEventListener("error", () => reject(reader.error));
      reader.readAsText(file);
    });
  }

  async function loadDebugImportFile(file) {
    const text = await readDebugTextFile(file);
    dom.debugImportInput.value = text;
    dom.debugImportFileName.textContent = file.name || "调试数据";
    dom.debugImportFileName.title = file.name || "";
    updateDebugImportReady();
  }

  async function pickDebugImportFile() {
    const button = dom.pickDebugImportFileButton;
    const label = button.textContent;
    if (root.webviewBridge?.isWebView) {
      button.disabled = true;
      button.textContent = "读取中…";
      try {
        const result = await root.webviewBridge.request(
          "debug:pickImportFile",
          {},
          120000,
        );
        if (!result?.canceled) {
          dom.debugImportInput.value = result?.text || "";
          dom.debugImportFileName.textContent =
            result?.name || "调试数据";
          dom.debugImportFileName.title = result?.name || "";
          updateDebugImportReady();
        }
      } catch (error) {
        showToast(utils.normalizeError(error), "error");
      } finally {
        button.disabled = false;
        button.textContent = label;
      }
      return;
    }
    dom.debugImportFileInput.click();
  }

  async function handleDebugImportFileChange() {
    const file = dom.debugImportFileInput.files?.[0];
    if (!file) return;
    try {
      await loadDebugImportFile(file);
    } catch (error) {
      showToast(utils.normalizeError(error), "error");
    } finally {
      dom.debugImportFileInput.value = "";
    }
  }

  async function handleDebugImport() {
    const button = dom.submitDebugImportButton;
    const label = button.textContent;
    button.disabled = true;
    button.textContent = "导入中…";
    try {
      const snapshot = normalizeDebugImport(dom.debugImportInput.value);
      const count = await applyDebugImport(snapshot);
      showToast(`已导入 ${count} 项数据，正在重载`, "success");
      setTimeout(() => window.location.reload(), 160);
    } catch (error) {
      showToast(utils.normalizeError(error), "error");
      button.disabled = false;
      button.textContent = label;
      updateDebugImportReady();
    }
  }

  function renderSettingsForm() {
    const model = models.getSettingsActive();
    const hasModel = Boolean(model);
    if (dom.modelTabs) dom.modelTabs.hidden = !hasModel;
    if (dom.modelSettingsGrid) dom.modelSettingsGrid.hidden = !hasModel;
    if (dom.modelSettingsFooter) dom.modelSettingsFooter.hidden = !hasModel;
    if (dom.settingsModelEmpty) dom.settingsModelEmpty.hidden = hasModel;
    if (!model) {
      renderModelTabs();
      updateGenerateButtonState();
      return;
    }
    const protocolId = model.protocol || "gemini";
    const uiOptions = getModelUiOptions(model, protocolId === "openai");
    setSelectValue(dom.settingProtocol, protocolId);
    const apiMode = model.openaiApiMode || "auto";
    setSelectValue(dom.settingOpenAIMode, apiMode);
    dom.settingEndpoint.value =
      protocolId === "openai"
        ? model.imagesEndpoint || constants.OPENAI_IMAGE_URL
        : model.endpoint || "";
    dom.settingResponsesEndpoint.value =
      model.responsesEndpoint || constants.OPENAI_RESPONSES_URL;
    dom.settingEndpointLabel.textContent =
      protocolId === "openai" ? "Images URL" : "URL";
    dom.settingEndpoint.closest(".field").hidden =
      protocolId === "openai" && apiMode === "responses";
    dom.settingResponsesEndpointField.hidden =
      protocolId !== "openai" || apiMode === "images";
    document.querySelectorAll("#view-settings .openai-only-setting").forEach(
      (element) => {
        element.hidden = protocolId !== "openai";
      },
    );
    dom.settingResponsesEndpointField.hidden =
      protocolId !== "openai" || apiMode === "images";
    dom.settingApiKey.value = model.apiKey || "";
    const protocol = gemini.getProtocolDefaults(protocolId);
    dom.settingApiKey.placeholder =
      protocol.apiKeyPlaceholder || "填写 API Key";
    dom.settingModelId.value = model.modelId || "";
    dom.settingControllerModel.value =
      model.controllerModel || constants.OPENAI_CONTROLLER_MODEL;
    dom.settingModelTheme.value = model.theme || "#9bb6ff";
    dom.settingModelThemePreview.style.background =
      model.theme || "#9bb6ff";
    dom.settingDefaultSizeLabel.textContent = "默认尺寸";
    dom.settingDefaultThinkingLabel.textContent =
      protocolId === "openai"
        ? "默认质量/精细度"
        : "默认思考等级/复杂度";
    const controllerRow = dom.settingControllerModel?.closest(".field");
    if (controllerRow) {
      controllerRow.hidden =
        protocolId !== "openai" ||
        apiMode === "images";
    }

    const sizeOptions = constants.IMAGE_SIZES.filter((option) =>
      uiOptions.sizes.includes(option.value),
    );
    fillSelect(
      dom.settingDefaultSize,
      sizeOptions,
      uiOptions.defaults.imageSize,
    );
    const defaultLevel =
      protocolId === "openai"
        ? uiOptions.defaults.quality
        : uiOptions.defaults.thinkingLevel;
    const levelOptions =
      protocolId === "openai"
        ? constants.QUALITY_LEVELS.filter((option) =>
            uiOptions.qualityLevels.includes(option.value),
          )
        : constants.THINKING_LEVELS.filter((option) =>
            uiOptions.thinkingLevels.includes(option.value),
          );
    fillSelect(
      dom.settingDefaultThinking,
      levelOptions,
      defaultLevel,
    );
    const complexityOptions = constants.COMPLEXITY_LEVELS.filter((option) =>
      uiOptions.complexityLevels.includes(option.value),
    );
    dom.settingDefaultComplexityField.hidden =
      protocolId !== "openai" || !complexityOptions.length;
    fillSelect(
      dom.settingDefaultComplexity,
      complexityOptions,
      uiOptions.defaults.complexity,
    );
    const aspectOptions = constants.ASPECT_RATIOS.filter((option) =>
      uiOptions.aspectRatios.includes(option.value),
    );
    fillSelect(
      dom.settingDefaultAspect,
      aspectOptions,
      uiOptions.defaults.aspectRatio,
    );
    const summaryField = dom.settingDefaultSummary.closest(".field");
    if (summaryField) {
      summaryField.hidden = !model.capabilities?.supportsThinkingSummaries;
    }
    if (dom.deleteModelButton) {
      dom.deleteModelButton.disabled = false;
    }
    renderMaskPanel();
    renderModelTabs();
    updateApiKeyToggle(dom.settingApiKey, dom.toggleApiKey);
  }

  function renderGlobalSettings() {
    setSelectValue(
      dom.settingAssetMaxAgeDays,
      String(
        state.settings.assetMaxAgeDays ??
          constants.DEFAULT_SETTINGS.assetMaxAgeDays,
      ),
    );
    dom.settingAssetMaxTotalMB.value =
      state.settings.assetMaxTotalMB ||
      constants.DEFAULT_SETTINGS.assetMaxTotalMB;
    dom.settingTimeout.value =
      state.settings.timeoutMs || constants.DEFAULT_SETTINGS.timeoutMs;
    dom.settingCustomDomains.value = state.settings.customDomains || "";
    if (dom.debugModeToggle) {
      dom.debugModeToggle.checked = Boolean(state.settings.debugMode);
    }
    syncDebugModeVisibility();
  }

  function syncDebugModeVisibility() {
    const enabled = Boolean(state.settings.debugMode);
    if (dom.sidebarDebugActions) {
      dom.sidebarDebugActions.hidden = !enabled;
    }
    if (!enabled) closeDebugImport();
  }

  function applyModelConstraints(model, options) {
    const resetDefaults = Boolean(options && options.resetDefaults);
    const protocolId = model.protocol || "gemini";
    const isOpenAI = protocolId === "openai";
    const uiOptions = getModelUiOptions(model, isOpenAI);
    const sizes = uiOptions.sizes;
    const levels = isOpenAI
      ? uiOptions.qualityLevels
      : uiOptions.thinkingLevels;
    const complexityLevels = isOpenAI ? uiOptions.complexityLevels : [];
    if (dom.imageSizeLabel) {
      dom.imageSizeLabel.textContent = "尺寸";
    }
    if (dom.thinkingLevelLabel) {
      dom.thinkingLevelLabel.textContent = isOpenAI
        ? "质量/精细度"
        : "思考等级/复杂度";
    }
    if (dom.thinkingSummariesRow) dom.thinkingSummariesRow.hidden = isOpenAI;
    if (dom.complexityRow) dom.complexityRow.hidden = !complexityLevels.length;
    if (dom.complexityGroup) {
      dom.complexityGroup.hidden = !complexityLevels.length;
      Array.from(
        dom.complexityGroup.querySelectorAll("[data-value]"),
      ).forEach((button) => {
        button.hidden = !complexityLevels.includes(button.dataset.value);
      });
    }
    document.querySelectorAll(".gpt-only-setting").forEach((element) => {
      element.hidden = !isOpenAI;
    });
    document.querySelectorAll(".gemini-only-setting").forEach((element) => {
      element.hidden = isOpenAI;
    });
    Array.from(dom.imageSizeGroup.querySelectorAll("[data-value]")).forEach(
      (button) => {
        button.hidden = !sizes.includes(button.dataset.value);
      },
    );
    Array.from(dom.thinkingLevelGroup.querySelectorAll("[data-value]")).forEach(
      (button) => {
        button.hidden = !levels.includes(button.dataset.value);
      },
    );
    let size = getSegmentValue(
      dom.imageSizeGroup,
      state.settings.imageSize || uiOptions.defaults.imageSize,
    );
    if (resetDefaults || !sizes.includes(size)) {
      size = sizes.includes(uiOptions.defaults.imageSize)
        ? uiOptions.defaults.imageSize
        : sizes.includes("1K")
          ? "1K"
          : sizes[0];
      setSegmentValue(dom.imageSizeGroup, size);
    }
    state.settings.imageSize = size;
    let level = getSegmentValue(
      dom.thinkingLevelGroup,
      isOpenAI
        ? state.settings.quality || uiOptions.defaults.quality
        : state.settings.thinkingLevel || uiOptions.defaults.thinkingLevel,
    );
    if (resetDefaults || !levels.includes(level)) {
      const defaultLevel = isOpenAI
        ? uiOptions.defaults.quality
        : uiOptions.defaults.thinkingLevel;
      level = levels.includes(defaultLevel)
        ? defaultLevel
        : levels[0];
      setSegmentValue(dom.thinkingLevelGroup, level);
    }
    if (isOpenAI) {
      state.settings.quality = level;
      state.settings.thinkingLevel = "minimal";
    } else {
      state.settings.thinkingLevel = level;
      state.settings.quality = "auto";
    }
    const allowedRatios = uiOptions.aspectRatios;
    Array.from(dom.aspectPages.querySelectorAll("[data-ratio]")).forEach(
      (button) => {
        button.hidden = !allowedRatios.includes(button.dataset.ratio);
      },
    );
    if (!allowedRatios.includes(state.settings.aspectRatio)) {
      setAspectRatio("auto");
    }
    const complexity = getSegmentValue(
      dom.complexityGroup,
      state.settings.complexity || uiOptions.defaults.complexity || "high",
    );
    state.settings.complexity = complexityLevels.includes(complexity)
      ? complexity
      : complexityLevels[0] || "high";
    setSegmentValue(dom.complexityGroup, state.settings.complexity);
    updateApiModeSlider();
    updateBackgroundAvailability();
    renderMaskPanel();
  }

  function selectModel(modelId, options) {
    const model = models.getById(modelId);
    if (!model) return;
    models.setActive(model.id);
    state.openaiApiOverride = "";
    renderModelCards();
    applyModelConstraints(model, options);
    if (
      model.protocol === "openai" &&
      model.openaiApiMode === "images" &&
      currentSessionMode() === "multi"
    ) {
      state.generationMode = "single";
      sessions.setMode("single");
      updateModeButton();
    }
  }

  function applySettingsToGenerate() {
    const settings = state.settings;
    setAspectRatio(settings.aspectRatio || "auto");
    setSegmentValue(dom.imageSizeGroup, settings.imageSize || "512");
    setSegmentValue(dom.thinkingLevelGroup, settings.thinkingLevel || "minimal");
    setSegmentValue(
      dom.thinkingSummariesGroup,
      settings.thinkingSummaries || "none",
    );
    setSegmentValue(
      dom.complexityGroup,
      settings.complexity || "high",
    );
    dom.seedInput.value = settings.seed || "";
    dom.maxOutputTokensInput.value = settings.maxOutputTokens || "";
    dom.customOutputSizeInput.value = settings.customOutputSize || "";
    setSegmentValue(
      dom.backgroundGroup,
      settings.background || "auto",
    );
    setSegmentValue(
      dom.outputFormatGroup,
      settings.outputFormat || "png",
    );
    updateBackgroundAvailability();
    dom.outputCompressionInput.value = settings.outputCompression || "";
    dom.googleSearchToggle.checked = Boolean(settings.googleSearch);
    dom.storeToggle.checked = settings.store !== false;
    dom.autoPlaceToggle.checked = settings.autoPlace !== false;
    renderModelCards();
    const active = models.getActive();
    if (active) applyModelConstraints(active, { resetDefaults: false });
    updateApiModeSlider();
  }

  function readGenerationSettings() {
    const model = models.getActive();
    const protocolId = model?.protocol || "gemini";
    const resolvedApi = resolveOpenAIApi(
      model || {},
      currentSessionMode(),
    );
    return Object.assign({}, state.settings, {
      model: model ? model.modelId : "",
      modelRecordId: model ? model.id : "",
      controllerModel: model ? model.controllerModel : "",
      endpoint: resolvedApi.endpoint,
      apiUsed: resolvedApi.apiUsed,
      openaiApiMode: model?.openaiApiMode || "auto",
      imagesEndpoint: model?.imagesEndpoint || "",
      responsesEndpoint: model?.responsesEndpoint || "",
      protocol: protocolId,
      apiKey: model?.apiKey || "",
      aspectRatio:
        state.settings.aspectRatio ||
        constants.DEFAULT_SETTINGS.aspectRatio,
      imageSize: getSegmentValue(
        dom.imageSizeGroup,
        state.settings.imageSize || "512",
      ),
      thinkingLevel: getSegmentValue(
        dom.thinkingLevelGroup,
        protocolId === "openai"
          ? state.settings.quality || "auto"
          : state.settings.thinkingLevel || "minimal",
      ),
      quality:
        protocolId === "openai"
          ? getSegmentValue(
              dom.thinkingLevelGroup,
              state.settings.quality || "auto",
            )
          : "auto",
      complexity: getSegmentValue(
        dom.complexityGroup,
        state.settings.complexity || "high",
      ),
      thinkingSummaries: getSegmentValue(
        dom.thinkingSummariesGroup,
        state.settings.thinkingSummaries || "none",
      ),
      seed: dom.seedInput.value.trim(),
      maxOutputTokens: dom.maxOutputTokensInput.value.trim(),
      customOutputSize: dom.customOutputSizeInput.value.trim(),
      background: getSegmentValue(
        dom.backgroundGroup,
        state.settings.background || "auto",
      ),
      outputFormat: getSegmentValue(
        dom.outputFormatGroup,
        state.settings.outputFormat || "png",
      ),
      outputCompression: dom.outputCompressionInput.value.trim(),
      googleSearch: dom.googleSearchToggle.checked,
      store: dom.storeToggle.checked,
      autoPlace: dom.autoPlaceToggle.checked,
      outputMime: constants.OUTPUT_MIME,
      retryCount: constants.RETRY_COUNT,
      retryDelayMs: constants.RETRY_DELAY_MS,
    });
  }

  function readSettingsForm() {
    const protocol = dom.settingProtocol.value || "gemini";
    const settingsModel = models.getSettingsActive();
    const openaiApiMode =
      protocol === "openai"
        ? dom.settingOpenAIMode.value || "auto"
        : "";
    const imagesEndpoint =
      protocol === "openai"
        ? dom.settingEndpoint.value.trim()
        : "";
    const responsesEndpoint =
      protocol === "openai"
        ? dom.settingResponsesEndpoint.value.trim()
        : "";
    return {
      protocol,
      endpoint:
        protocol === "openai"
          ? openaiApiMode === "images"
            ? imagesEndpoint
            : responsesEndpoint
          : dom.settingEndpoint.value.trim(),
      openaiApiMode,
      imagesEndpoint,
      responsesEndpoint,
      apiKey: dom.settingApiKey.value.trim(),
      theme: dom.settingModelTheme.value,
      modelId: dom.settingModelId.value.trim(),
      controllerModel:
          protocol === "openai" && openaiApiMode !== "images"
          ? dom.settingControllerModel.value.trim() ||
            constants.OPENAI_CONTROLLER_MODEL
          : "",
      defaults: {
        aspectRatio: dom.settingDefaultAspect.value,
        imageSize: dom.settingDefaultSize.value,
        thinkingLevel:
          protocol === "openai"
            ? "minimal"
            : dom.settingDefaultThinking.value,
        quality:
          protocol === "openai"
            ? dom.settingDefaultThinking.value
            : "auto",
        complexity: dom.settingDefaultComplexityField.hidden
          ? settingsModel?.defaults?.complexity || ""
          : dom.settingDefaultComplexity.value,
        customOutputSize: state.settings.customOutputSize || "",
        background: state.settings.background || "auto",
        outputFormat: state.settings.outputFormat || "png",
        outputCompression: state.settings.outputCompression || "",
        thinkingSummaries: dom.settingDefaultSummary.value,
      },
    };
  }

  function normalizeCustomDomains(value) {
    return utils
      .splitLines(value)
      .map((line) => {
        const domain = line.trim();
        if (!domain) return "";
        return /^https?:\/\//i.test(domain) ? domain : `https://${domain}`;
      })
      .filter(Boolean)
      .join("\n");
  }

  function renderLogs(entries) {
    if (!dom.logList) return;
    const logs = (entries || logger.getAll())
      .slice()
      .sort((left, right) => left.time - right.time)
      .slice(-300);
    dom.logCount.textContent = `${logs.length} 条`;
    dom.logList.innerHTML = "";

    if (!logs.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "暂无日志";
      dom.logList.appendChild(empty);
    } else {
      logs.forEach((entry) => {
        const item = document.createElement("article");
        item.className = `log-item level-${entry.level}`;
        const time = document.createElement("span");
        time.className = "log-time";
        time.textContent = utils.formatTime(entry.time);

        const content = document.createElement("div");
        content.className = "log-message";
        content.textContent = entry.message;
        if (entry.details) {
          const details = document.createElement("div");
          details.className = "log-details";
          details.textContent =
            typeof entry.details === "string"
              ? entry.details
              : JSON.stringify(entry.details, null, 2);
          content.appendChild(details);
        }
        item.appendChild(time);
        item.appendChild(content);
        dom.logList.appendChild(item);
      });
    }

    const latest = logs[logs.length - 1];
    dom.logStatusDot.className = `status-dot level-${
      latest ? latest.level : "idle"
    }`;
    dom.logStatusText.textContent = latest
      ? `${utils.formatTime(latest.time)}  ${latest.message}`
      : "日志已就绪";

    if (state.logExpanded) {
      setTimeout(() => {
        dom.logList.scrollTop = dom.logList.scrollHeight;
      }, 0);
    }
  }

  function setLogExpanded(expanded) {
    state.logExpanded = Boolean(expanded);
    dom.logDock.classList.toggle("is-expanded", state.logExpanded);
    dom.logList.hidden = false;
    dom.toggleLogButton.setAttribute(
      "aria-expanded",
      state.logExpanded ? "true" : "false",
    );
    dom.toggleLogButton.title = state.logExpanded ? "折叠日志" : "展开日志";
    updateProgressPosition();
    setTimeout(updateProgressPosition, 200);
    if (state.logExpanded) {
      renderLogs();
      setTimeout(() => {
        dom.logList.scrollTop = dom.logList.scrollHeight;
      }, 0);
    }
  }

  const TRASH_ICON =
    '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 7h12M9 7V4h6v3M8 10v8M12 10v8M16 10v8M6.5 7l.8 13h9.4l.8-13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const PIN_ICON =
    '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8 4.5h8l-1.2 7.4 2.2 2.1H7l2.2-2.1L8 4.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 14v5.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
  const BRANCH_ICON =
    '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 12h5.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M8.5 12 16 4.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M11.5 4.5H16V9" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M10.5 14 15.5 19" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M15.5 15v4h-4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const PENCIL_ICON =
    '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m4 20 1-4 11-11a2.1 2.1 0 0 1 3 3L8 19l-4 1Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  const CONTINUE_ICON =
    '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h13M13 6.5 18.5 12 13 17.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const LINK_ICON =
    '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M10 13.5a3.5 3.5 0 0 0 5 0l2.5-2.5a3.54 3.54 0 0 0-5-5l-1 1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M14 10.5a3.5 3.5 0 0 0-5 0L6.5 13a3.54 3.54 0 0 0 5 5l1-1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  const SESSION_MODE_LABELS = { single: "单次指令", multi: "多轮迭代" };

  function currentSessionMode() {
    return state.generationMode === "multi" ? "multi" : "single";
  }

  function modeLabel(modeId) {
    const mode = constants.PRESET_PROMPTS[modeId];
    return (mode && mode.label) || modeId || "自由生成";
  }

  function settingsSummary(snapshot) {
    const settings = snapshot || {};
    const parts = [];
    const isGpt = String(settings.model || "").startsWith("gpt-image-");
    parts.push(settings.aspectRatio || "auto");
    parts.push(
      isGpt
        ? settings.customOutputSize || settings.imageSize || "auto"
        : settings.imageSize || "512",
    );
    if (isGpt) {
      parts.push(`质量 ${settings.quality || "auto"}`);
      if (
        String(settings.model).includes("2.6") &&
        settings.complexity
      ) {
        parts.push(`复杂度 ${settings.complexity}`);
      }
      parts.push(String(settings.outputFormat || "png").toUpperCase());
    } else {
      parts.push(settings.thinkingLevel || "minimal");
      parts.push(
        (settings.thinkingSummaries || "none") === "auto"
          ? "思考展示"
          : "思考关闭",
      );
    }
    if (settings.seed) parts.push(`种子 ${settings.seed}`);
    if (settings.googleSearch) parts.push("联网");
    if (settings.store === false) parts.push("不保存");
    return parts.join(" · ");
  }

  function renderRevisedPrompt(value) {
    if (!dom.resultRevisedPrompt || !dom.resultRevisedPromptText) return;
    const prompt = String(value || "").trim();
    dom.resultRevisedPrompt.hidden = !prompt;
    dom.resultRevisedPromptText.textContent = prompt;
  }

  function renderThoughtSummaryText(value) {
    const block = document.createElement("p");
    block.className = "thought-summary-text";
    block.innerHTML = utils
      .escapeHtml(value)
      .replace(/\*\*(.*)\*\*/g, "<strong>$1</strong>")
      .replace(/\n/g, "<br>");
    return block;
  }

  async function resolveThoughtImageSource(image) {
    if (image?.previewDataUrl) return image.previewDataUrl;
    if (image?.base64) {
      return `data:${image.mimeType || "image/jpeg"};base64,${image.base64}`;
    }
    if (!image?.assetId) return "";
    const asset = await assetBridge.getAssetDataUrl(image.assetId);
    const thumbnail = await createThumbnailFromDataUrl(asset.dataUrl);
    return thumbnail || asset.dataUrl;
  }

  async function renderThoughtSummary(result, settings) {
    const version = ++state.thoughtRenderVersion;
    dom.thoughtContent.replaceChildren();
    const details = dom.thoughtBox.querySelector("details");
    if (settings.thinkingSummaries !== "auto") {
      dom.thoughtBox.hidden = true;
      if (details) details.open = false;
      return;
    }

    dom.thoughtBox.hidden = false;
    if (details) details.open = true;
    const summaries = result.thoughtSummaries || [];
    const images = result.thoughtAssets || result.thoughtImages || [];
    summaries.forEach((summary) => {
      dom.thoughtContent.appendChild(renderThoughtSummaryText(summary));
    });
    if (!summaries.length && !images.length) {
      const empty = document.createElement("p");
      empty.className = "thought-empty";
      empty.textContent = "服务端本次未返回可展示的思考摘要。";
      dom.thoughtContent.appendChild(empty);
      return;
    }

    const loadedImages = await Promise.all(
      images.map(async (image) => {
        try {
          return { image, source: await resolveThoughtImageSource(image) };
        } catch (error) {
          console.warn("Unable to load thought image", error);
          return { image, source: "" };
        }
      }),
    );
    if (version !== state.thoughtRenderVersion) return;

    let loadedCount = 0;
    loadedImages.forEach(({ image, source }) => {
      if (!source) return;
      const preview = document.createElement("img");
      preview.className = "thought-image";
      preview.src = source;
      preview.alt = "模型思考过程图片";
      dom.thoughtContent.appendChild(preview);
      loadedCount += 1;
    });
    if (!summaries.length && !loadedCount) {
      const failed = document.createElement("p");
      failed.className = "thought-empty";
      failed.textContent = "思考图片暂时无法加载。";
      dom.thoughtContent.appendChild(failed);
    }
  }

  async function buildSourceRefs(ids) {
    const wanted = Array.isArray(ids) ? ids : [];
    const refs = [];
    for (const source of state.sources) {
      if (!wanted.includes(source.id)) continue;
      let thumbnail = source.thumbnail || "";
      if (!thumbnail && source.base64) {
        thumbnail = await utils.createThumbnail(
          source.base64,
          source.mimeType,
          140,
          0.7,
        );
      }
      refs.push({
        id: source.id,
        slotName: source.slotName || "",
        kind: source.kind || "file",
        label: source.label || "",
        documentName: source.documentName || "",
        width: source.width || 0,
        height: source.height || 0,
        thumbnail,
        providerFileIds: Array.isArray(source.providerFileIds)
          ? source.providerFileIds.slice()
          : [],
      });
    }
    return refs;
  }

  function markLocalContext(contextIds) {
    const ids = Array.isArray(contextIds) ? contextIds : [];
    const markContext = currentSessionMode() === "multi";
    state.sources.forEach((source) => {
      source.state =
        markContext && ids.includes(source.id) ? "context" : "none";
    });
  }

  function toggleSourceState(sourceId) {
    const source = state.sources.find((item) => item.id === sourceId);
    if (!source) return;
    source.state = source.state === "context" ? "request" : "context";
    renderSources();
  }

  function updateModeButton() {
    if (!dom.sessionModeButton) return;
    const mode = currentSessionMode();
    const label = SESSION_MODE_LABELS[mode] || SESSION_MODE_LABELS.single;
    if (dom.sessionModeLabel) {
      dom.sessionModeLabel.textContent = `${label}模式`;
    }
    dom.sessionModeButton.setAttribute("aria-label", `会话模式：${label}`);
    dom.sessionModeButton.classList.toggle("is-multi", mode === "multi");
  }

  function updateApiModeSlider() {
    if (!dom.apiModeSlider) return;
    const model = models.getActive();
    const available =
      model?.protocol === "openai" &&
      ["auto", "responses"].includes(model.openaiApiMode || "auto") &&
      currentSessionMode() === "single";
    dom.apiModeSlider.hidden = !available;
    if (!available) {
      state.openaiApiOverride = "";
      return;
    }
    const selected = resolveOpenAIApi(
      model,
      currentSessionMode(),
    ).apiUsed;
    dom.apiModeButtons.forEach((button) => {
      const active = button.dataset.apiMode === selected;
      button.classList.toggle("is-selected", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function selectDockApiMode(apiMode) {
    const model = models.getActive();
    if (
      model?.protocol !== "openai" ||
      !["auto", "responses"].includes(model.openaiApiMode || "auto")
    ) {
      return;
    }
    if (apiMode === "images" && currentSessionMode() === "multi") {
      state.generationMode = "single";
      sessions.setMode("single");
      updateModeButton();
    }
    state.openaiApiOverride = apiMode;
    updateApiModeSlider();
    syncActiveSessionContext();
  }

  function updateContextHint() {
    if (!dom.contextHint) return;
    const mode = currentSessionMode();
    const session = sessions.getActive();
    const showHint = mode === "multi" && Boolean(session);
    dom.contextHint.hidden = !showHint;
    if (!showHint) {
      hideContextPreview();
      return;
    }
    const turnLabel = session.turns.length
      ? `第 ${session.turns.length} 轮`
      : "尚未生成";
    if (dom.contextHintTarget) {
      dom.contextHintTarget.textContent = `${session.title} · ${turnLabel}`;
    }
    if (dom.contextPreviewTrigger) {
      const thumbnail = sessions.getLastThumbnail(session);
      dom.contextPreviewTrigger.disabled = !thumbnail;
    }
  }

  function showContextPreview() {
    if (!dom.contextPreviewPopover || !dom.contextPreviewImage) return;
    const session = sessions.getActive();
    const thumbnail = sessions.getLastThumbnail(session);
    if (!thumbnail) return;
    dom.contextPreviewImage.src = thumbnail;
    dom.contextPreviewPopover.hidden = false;
    const anchor = dom.contextPreviewTrigger.getBoundingClientRect();
    const openDown = anchor.top < 160;
    dom.contextPreviewPopover.classList.toggle("is-below", openDown);
    positionContextPreview();
  }

  function positionContextPreview() {
    const popover = dom.contextPreviewPopover;
    const trigger = dom.contextPreviewTrigger;
    if (!popover || !trigger || popover.hidden) return;
    const hintRect = dom.contextHint.getBoundingClientRect();
    const iconRect = trigger.getBoundingClientRect();
    const popWidth = popover.getBoundingClientRect().width || 128;
    const margin = 8;
    const narrow = window.innerWidth <= 420;
    let left = narrow
      ? window.innerWidth - margin - popWidth
      : iconRect.left + iconRect.width / 2 - popWidth / 2;
    const maxLeft = window.innerWidth - margin - popWidth;
    left = Math.min(Math.max(left, margin), Math.max(margin, maxLeft));
    popover.style.left = `${Math.round(left - hintRect.left)}px`;
    popover.style.right = "auto";
  }

  function hideContextPreview() {
    if (state.contextPreviewTimer) {
      clearTimeout(state.contextPreviewTimer);
      state.contextPreviewTimer = null;
    }
    if (dom.contextPreviewPopover) dom.contextPreviewPopover.hidden = true;
  }

  function applySettingsSnapshot(snapshot) {
    const settings = snapshot || {};
    const matchedModel =
      (settings.modelRecordId &&
        models.getById(settings.modelRecordId)) ||
      (settings.model &&
        models.getAll().find((model) => model.modelId === settings.model)) ||
      null;
    if (matchedModel) {
      models.setActive(matchedModel.id);
      renderModelCards();
    }
    if (settings.aspectRatio) setAspectRatio(settings.aspectRatio);
    if (settings.imageSize) {
      state.settings.imageSize = settings.imageSize;
      setSegmentValue(dom.imageSizeGroup, settings.imageSize);
    }
    if (settings.thinkingLevel) {
      state.settings.thinkingLevel = settings.thinkingLevel;
      setSegmentValue(dom.thinkingLevelGroup, settings.thinkingLevel);
    }
    if (settings.quality) {
      state.settings.quality = settings.quality;
      setSegmentValue(dom.thinkingLevelGroup, settings.quality);
    }
    if (settings.complexity) {
      state.settings.complexity = settings.complexity;
      setSegmentValue(dom.complexityGroup, settings.complexity);
    }
    if (settings.thinkingSummaries) {
      state.settings.thinkingSummaries = settings.thinkingSummaries;
      setSegmentValue(
        dom.thinkingSummariesGroup,
        settings.thinkingSummaries,
      );
    }
    if (typeof settings.seed !== "undefined") {
      dom.seedInput.value = settings.seed;
    }
    if (typeof settings.maxOutputTokens !== "undefined") {
      dom.maxOutputTokensInput.value = settings.maxOutputTokens;
    }
    if (typeof settings.customOutputSize !== "undefined") {
      dom.customOutputSizeInput.value = settings.customOutputSize;
    }
    if (settings.background) {
      state.settings.background = settings.background;
      setSegmentValue(dom.backgroundGroup, settings.background);
    }
    if (settings.outputFormat) {
      state.settings.outputFormat = settings.outputFormat;
      setSegmentValue(dom.outputFormatGroup, settings.outputFormat);
      updateBackgroundAvailability();
    }
    if (typeof settings.googleSearch === "boolean") {
      dom.googleSearchToggle.checked = settings.googleSearch;
    }
    if (typeof settings.store === "boolean") {
      dom.storeToggle.checked = settings.store;
    }
    if (typeof settings.autoPlace === "boolean") {
      dom.autoPlaceToggle.checked = settings.autoPlace;
    }
    if (matchedModel) {
      applyModelConstraints(matchedModel, { resetDefaults: false });
    }
  }

  function syncActiveSessionContext() {
    const session = sessions.getActive();
    const contextIds =
      currentSessionMode() === "multi" && session
        ? sessions.getEffectiveContextSourceIds(session)
        : [];
    markLocalContext(contextIds);
    updateModeButton();
    updateApiModeSlider();
    updateContextHint();
    renderSources();
  }

  function loadSessionIntoGenerate(session) {
    if (!session) return;
    sessions.setActive(session.id);
    applySettingsSnapshot(sessions.getLastSettingsSnapshot(session));
    syncActiveSessionContext();
  }

  function cleanupSessionProviderFiles(session) {
    const fileIds = Array.from(
      new Set(
        (session?.turns || []).flatMap((turn) =>
          (turn.sourceRefs || []).flatMap((source) =>
            Array.isArray(source.providerFileIds)
              ? source.providerFileIds
              : [],
          ),
        ),
      ),
    ).filter(Boolean);
    if (!fileIds.length || !session?.turns?.length) return;
    const lastSnapshot =
      session.turns[session.turns.length - 1].settingsSnapshot || {};
    const sourceModel = models.getById(lastSnapshot.modelRecordId);
    const apiKey = sourceModel?.apiKey || "";
    if (
      lastSnapshot.protocol !== "openai" ||
      !apiKey ||
      !lastSnapshot.endpoint
    ) {
      return;
    }
    photoshopBridge
      .deleteOpenAIFiles(
        {
          endpoint: lastSnapshot.endpoint,
          apiKey,
        },
        fileIds,
      )
      .catch((error) => {
        logger.warn("清理会话 Provider 文件失败", {
          message: error.message || String(error),
        });
      });
  }

  function cancelUndo() {
    if (state.undoState && state.undoState.timer) {
      clearTimeout(state.undoState.timer);
    }
    state.undoState = null;
    if (dom.undoRegion) dom.undoRegion.innerHTML = "";
  }

  function showUndoToast(session, index) {
    cancelUndo();
    if (!dom.undoRegion) return;
    const toast = document.createElement("div");
    toast.className = "undo-toast";
    const message = document.createElement("span");
    message.className = "undo-message";
    message.textContent = `已删除「${session.title}」`;
    const action = document.createElement("button");
    action.type = "button";
    action.className = "undo-action";
    action.textContent = "撤销";
    action.addEventListener("click", () => {
      const pending = state.undoState;
      cancelUndo();
      if (!pending) return;
      sessions.restore(pending.session, pending.index);
      renderSessions();
      logger.info(`已撤销删除：${pending.session.title}`);
      showToast("已恢复会话", "success");
    });
    const track = document.createElement("span");
    track.className = "undo-track";
    const bar = document.createElement("span");
    bar.className = "undo-bar";
    track.appendChild(bar);
    toast.appendChild(message);
    toast.appendChild(action);
    toast.appendChild(track);
    dom.undoRegion.appendChild(toast);
    const timer = setTimeout(() => {
      const pending = state.undoState;
      cancelUndo();
      if (pending?.session) cleanupSessionProviderFiles(pending.session);
    }, 8000);
    state.undoState = { session, index, timer };
  }

  function sessionMetaLine(session) {
    const parts = [`${session.turns.length} 轮`];
    if (session.parentSessionId) parts.push("分支");
    parts.push(utils.formatTime(session.updatedAt, true));
    return parts.join(" · ");
  }

  function buildTurnThumb(turn, extraClass) {
    const wrap = document.createElement("button");
    wrap.type = "button";
    wrap.className = `session-turn-thumb${extraClass ? ` ${extraClass}` : ""}`;
    wrap.dataset.previewTurn = turn.id;
    const source = turn.thumbnail || turn.image || "";
    if (source) {
      const image = document.createElement("img");
      image.src = source;
      image.alt = utils.truncate(turn.prompt, 40) || "历史结果";
      wrap.appendChild(image);
    } else {
      wrap.classList.add("is-empty");
      wrap.textContent = "无图";
      if (turn.assetId) ensureTurnThumbnail(turn);
    }
    return wrap;
  }

  async function createThumbnailFromDataUrl(dataUrl) {
    const parsed = utils.stripDataUrlPrefix(dataUrl);
    if (!parsed.base64) return "";
    const thumbnail = await utils.createThumbnail(
      parsed.base64,
      parsed.mimeType || "image/jpeg",
      360,
      0.76,
    );
    if (
      !thumbnail ||
      thumbnail.length > MAX_THUMBNAIL_DATA_URL_LENGTH
    ) {
      return "";
    }
    return thumbnail;
  }

  async function ensureTurnThumbnail(turn) {
    if (!turn?.assetId || turn.thumbnail || thumbnailBackfills.has(turn.id)) {
      return "";
    }
    thumbnailBackfills.add(turn.id);
    try {
      const asset = await assetBridge.getAssetDataUrl(turn.assetId);
      const thumbnail = await createThumbnailFromDataUrl(asset.dataUrl);
      if (thumbnail) {
        turn.thumbnail = thumbnail;
        sessions.updateTurnThumbnail(turn.id, thumbnail);
      }
      return thumbnail;
    } catch (error) {
      console.warn("Unable to backfill session thumbnail", error);
      return "";
    } finally {
      thumbnailBackfills.delete(turn.id);
    }
  }

  function buildTimeline(session) {
    const timeline = document.createElement("div");
    timeline.className = "session-timeline";
    const displayTurns = sessions.getDisplayTurns(session);
    if (!displayTurns.length) {
      const empty = document.createElement("div");
      empty.className = "session-turn-empty";
      empty.textContent = "暂无轮次";
      timeline.appendChild(empty);
      return timeline;
    }
    const ownTurns = session.turns;
    const lastOwnId = ownTurns.length ? ownTurns[ownTurns.length - 1].id : "";
    displayTurns.forEach((entry) => {
      const turn = entry.turn;
      const row = document.createElement("div");
      row.className = "session-turn-row";
      row.classList.toggle("is-inherited", entry.inherited);
      row.dataset.turnId = turn.id;

      const thumb = buildTurnThumb(turn, entry.inherited ? "is-inherited" : "");
      thumb.dataset.previewSession = session.id;
      row.appendChild(thumb);

      const content = document.createElement("div");
      content.className = "session-turn-content";
      const prompt = document.createElement("p");
      prompt.className = "session-turn-prompt";
      prompt.textContent = turn.prompt || "（无提示词）";
      const metaRow = document.createElement("div");
      metaRow.className = "session-turn-meta";
      const modeMeta = document.createElement("span");
      modeMeta.textContent = modeLabel(turn.mode);
      const summary = document.createElement("span");
      summary.textContent = settingsSummary(turn.settingsSnapshot);
      const refs = document.createElement("span");
      const refCount = (turn.sourceRefs || []).length;
      refs.textContent = refCount ? `参考图 ${refCount}` : "无参考图";
      metaRow.appendChild(modeMeta);
      metaRow.appendChild(summary);
      metaRow.appendChild(refs);
      content.appendChild(prompt);
      content.appendChild(metaRow);
      if (entry.inherited) {
        const tag = document.createElement("span");
        tag.className = "session-turn-inherited-tag";
        tag.textContent = `继承自「${entry.sessionTitle}」`;
        content.appendChild(tag);
      }
      row.appendChild(content);

      if (!entry.inherited && turn.id === lastOwnId) {
        const continueButton = document.createElement("button");
        continueButton.type = "button";
        continueButton.className = "session-turn-action is-continue";
        continueButton.dataset.continueSession = session.id;
        continueButton.title = "继续当前会话";
        continueButton.innerHTML = CONTINUE_ICON;
        row.appendChild(continueButton);
      } else if (!entry.inherited) {
        const branchButton = document.createElement("button");
        branchButton.type = "button";
        branchButton.className = "session-turn-action is-branch";
        branchButton.dataset.branchSession = session.id;
        branchButton.dataset.branchTurn = turn.id;
        const canBranch = Boolean(turn.interactionId);
        branchButton.disabled = !canBranch;
        branchButton.innerHTML = BRANCH_ICON;
        branchButton.title = canBranch
          ? "从此处创建分支"
          : "该轮没有 interactionId，无法创建服务端分支";
        row.appendChild(branchButton);
      }
      timeline.appendChild(row);
    });
    return timeline;
  }

  function renderSessionCard(session, activeSession) {
    const expanded = state.expandedSessionId === session.id;
    const item = document.createElement("article");
    item.className = "session-item";
    item.dataset.sessionId = session.id;
    item.classList.toggle(
      "is-active",
      Boolean(activeSession && activeSession.id === session.id),
    );
    item.classList.toggle("is-expanded", expanded);
    item.classList.toggle("is-branch", Boolean(session.parentSessionId));

    const head = document.createElement("div");
    head.className = "session-item-head";
    head.dataset.toggleSession = session.id;
    head.setAttribute("role", "button");
    head.tabIndex = 0;
    const copy = document.createElement("div");
    const title = document.createElement("button");
    title.type = "button";
    title.className = "session-title";
    title.dataset.renameSession = session.id;
    const titleText = document.createElement("span");
    titleText.className = "session-title-text";
    titleText.textContent = session.title || "未命名会话";
    const titlePencil = document.createElement("span");
    titlePencil.className = "session-title-pencil";
    titlePencil.setAttribute("aria-hidden", "true");
    titlePencil.innerHTML = PENCIL_ICON;
    title.appendChild(titleText);
    title.appendChild(titlePencil);
    const meta = document.createElement("small");
    meta.textContent = sessionMetaLine(session);
    copy.appendChild(title);
    copy.appendChild(meta);
    const actions = document.createElement("div");
    actions.className = "session-item-head-actions";
    if (session.parentSessionId) {
      const tag = document.createElement("span");
      tag.className = "session-branch-tag";
      tag.textContent = "分支";
      actions.appendChild(tag);
    }
    const pin = document.createElement("button");
    pin.type = "button";
    pin.className = `icon-button pin-button${
      session.pinned ? " is-pinned" : ""
    }`;
    pin.title = session.pinned ? "取消固定" : "固定会话";
    pin.dataset.pinSession = session.id;
    pin.innerHTML = PIN_ICON;
    actions.appendChild(pin);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "icon-button danger";
    remove.title = "删除会话";
    remove.dataset.deleteSession = session.id;
    remove.innerHTML = TRASH_ICON;
    actions.appendChild(remove);
    head.appendChild(copy);
    head.appendChild(actions);
    item.appendChild(head);

    const outerThumb = document.createElement("div");
    outerThumb.className = "session-thumb-outer";
    const outerTurns = sessions.getDisplayTurns(session).slice(-8);
    if (outerTurns.length) {
      outerTurns.forEach((entry) => {
        const cell = document.createElement("span");
        cell.className = "session-outer-thumb";
        const source = entry.turn.thumbnail || entry.turn.image || "";
        if (source) {
          const image = document.createElement("img");
          image.src = source;
          image.alt = "会话结果缩略图";
          cell.appendChild(image);
        } else {
          cell.classList.add("is-empty");
          cell.textContent = "文";
          if (entry.turn.assetId) ensureTurnThumbnail(entry.turn);
        }
        outerThumb.appendChild(cell);
      });
    } else {
      outerThumb.classList.add("is-empty");
      outerThumb.textContent = "暂无结果";
    }
    item.appendChild(outerThumb);

    if (expanded) {
      item.appendChild(buildTimeline(session));
    }

    const continueButton = document.createElement("button");
    continueButton.type = "button";
    continueButton.className = "session-continue-button";
    continueButton.dataset.continueSession = session.id;
    continueButton.title = "继续当前会话";
    continueButton.innerHTML = `${CONTINUE_ICON}<span>继续</span>`;
    item.appendChild(continueButton);

    return item;
  }

  function renderSessions() {
    if (!dom.sessionList) return;
    const all = sessions.getAll();
    const active = sessions.getActive();
    if (dom.currentSessionLabel) {
      dom.currentSessionLabel.textContent = active
        ? `${active.title} · ${active.turns.length} 轮`
        : "没有活动会话";
    }
    if (
      state.expandedSessionId &&
      !all.some((session) => session.id === state.expandedSessionId)
    ) {
      state.expandedSessionId = "";
    }
    dom.sessionList.innerHTML = "";
    if (!all.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "暂无会话";
      dom.sessionList.appendChild(empty);
    } else {
      all.forEach((session) => {
        dom.sessionList.appendChild(renderSessionCard(session, active));
      });
    }
    updateContextHint();
  }

  function continueSession(sessionId) {
    const session = sessions.getById(sessionId);
    if (!session) return;
      loadSessionIntoGenerate(session);
      renderSessions();
      switchView("generate");
    logger.info(`继续会话：${session.title}`);
    showToast(`已切换到「${session.title}」`, "success");
  }

  function branchFromTurn(sessionId, turnId) {
    const session = sessions.getById(sessionId);
    if (!session) return;
    const turn = session.turns.find((item) => item.id === turnId);
    if (!turn) return;
    if (!turn.interactionId) {
      showToast("该轮次没有 interactionId，无法创建分支", "error");
      return;
    }
    const branch = sessions.create({
      parentSessionId: session.id,
      branchFromTurnId: turn.id,
      branchFromInteractionId: turn.interactionId,
      lastInteractionId: turn.interactionId,
    });
      loadSessionIntoGenerate(branch);
      renderSessions();
      switchView("generate");
    logger.info(`已创建分支：${branch.title}`, {
      parentSessionId: session.id,
      branchFromTurnId: turn.id,
      branchFromInteractionId: turn.interactionId,
    });
    showToast(`已从该轮创建分支「${branch.title}」`, "success");
  }

  function offerBranchFallback(branchSession) {
    const point = sessions.getBranchPoint(branchSession);
    openConfirm({
      title: "无法创建服务端分支",
      message:
        "分支点的上下文可能已失效、接口未保存上下文，或服务端保存已关闭。是否以该轮的参数新建一个普通会话，重新开始生成？",
      confirmLabel: "新建会话",
      cancelLabel: "取消",
      onConfirm: () => {
        const fallback = sessions.create({
          title: point ? `${point.parent.title} - 重开` : "",
        });
        applySettingsSnapshot(
          point && point.turn ? point.turn.settingsSnapshot : null,
        );
        markLocalContext([]);
        syncActiveSessionContext();
        renderSessions();
        logger.info("已回退为新建会话（非服务端分支）", {
          branchSessionId: branchSession.id,
          fallbackSessionId: fallback.id,
        });
        showToast("已新建会话，请重新上传需要保留的参考图", "success");
      },
    });
  }

  function toggleGenerationMode() {
    const next = currentSessionMode() === "multi" ? "single" : "multi";
    const model = models.getActive();
    const selectedModelId = model?.id || "";
    if (
      next === "multi" &&
      model?.protocol === "openai" &&
      model.openaiApiMode === "images"
    ) {
      showToast("Images API 仅支持单次指令模式", "error");
      return;
    }
    if (next === "multi" && model?.protocol === "openai") {
      const session = sessions.getActive();
      const lastTurn = session?.turns?.[session.turns.length - 1];
      if (lastTurn?.settingsSnapshot?.apiUsed === "images") {
        sessions.create();
        state.expandedSessionId = "";
        showToast("已创建新的 Responses 多轮会话", "success");
      }
    }
    state.generationMode = next;
    state.openaiApiOverride = "";
    sessions.setMode(next);
    if (next === "multi") {
      const session = sessions.getActive();
      if (session) {
        applySettingsSnapshot(sessions.getLastSettingsSnapshot(session));
      }
    }
    const selectedModel = models.getById(selectedModelId);
    if (selectedModel) {
      models.setActive(selectedModel.id);
      renderModelCards();
      applyModelConstraints(selectedModel, { resetDefaults: false });
    }
    syncActiveSessionContext();
    renderSessions();
    logger.info(`会话模式切换为：${SESSION_MODE_LABELS[next]}`);
  }

  function selectSession(sessionId) {
    const session = sessions.setActive(sessionId);
    if (session) renderSessions();
  }

  function startRenameSession(sessionId, trigger) {
    const session = sessions.getById(sessionId);
    if (!session) return;
    const input = document.createElement("input");
    input.type = "text";
    input.className = "session-title-input";
    input.value = session.title;
    input.maxLength = 40;
    let settled = false;
    const commit = (save) => {
      if (settled) return;
      settled = true;
      if (save) {
        const next = input.value.trim();
        if (next && next !== session.title) {
          sessions.rename(session.id, next);
          logger.info(`会话已重命名：${next}`);
          return;
        }
      }
      renderSessions();
    };
    input.addEventListener("click", (event) => event.stopPropagation());
    input.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Enter") commit(true);
      else if (event.key === "Escape") commit(false);
    });
    input.addEventListener("blur", () => commit(true));
    trigger.replaceWith(input);
    input.focus();
    input.select();
  }

  function toggleSessionCard(sessionId) {
    sessions.setActive(sessionId);
    if (state.expandedSessionId === sessionId) {
      state.expandedSessionId = "";
      renderSessions();
      return;
    }
    state.expandedSessionId = sessionId;
    renderSessions();
    requestAnimationFrame(() => {
      const card = dom.sessionList.querySelector(`[data-session-id="${sessionId}"]`);
      if (card && typeof card.scrollIntoView === "function") {
        card.scrollIntoView({ block: "nearest" });
      }
    });
  }

  function deleteSessionWithUndo(sessionId) {
    const result = sessions.delete(sessionId);
    if (!result) return;
    if (state.expandedSessionId === sessionId) state.expandedSessionId = "";
    renderSessions();
    showUndoToast(result.session, result.index);
    logger.info(`会话已删除：${result.session.title}`);
    showToast("会话已删除", "success");
  }

  function previewTurnThumbnail(turn) {
    return turn.thumbnail || "";
  }

  async function resolveTurnImage(turn) {
    if (turn.assetId) {
      const asset = await assetBridge.getAssetDataUrl(turn.assetId);
      return asset.dataUrl;
    }
    return turn.image || turn.thumbnail || "";
  }

  async function renderPreviewTurn(index) {
    const preview = state.previewState;
    if (!preview) return;
    const session = sessions.getById(preview.sessionId);
    if (!session) return;
    const display = sessions.getDisplayTurns(session);
    if (index < 0 || index >= display.length) return;
    const entry = display[index];
    const turn = entry.turn;
    preview.turnId = turn.id;
    preview.index = index;
    if (dom.previewBody) dom.previewBody.scrollTop = 0;
    if (dom.previewTitle) {
      dom.previewTitle.textContent = `${session.title} · 第 ${index + 1} / ${
        display.length
      } 轮`;
    }
    if (dom.previewCurrentImage) {
      dom.previewCurrentImage.src =
        previewTurnThumbnail(turn) || turn.image || "";
    }
    if (dom.previewCurrentCaption) {
      dom.previewCurrentCaption.textContent = `${turn.width || "-"}×${
        turn.height || "-"
      } · ${modeLabel(turn.mode)}`;
    }
    renderPreviewThoughts(turn);
    if (dom.previewPrevImage) dom.previewPrevImage.disabled = index <= 0;
    if (dom.previewNextImage) {
      dom.previewNextImage.disabled = index >= display.length - 1;
    }
    if (dom.previewModal) dom.previewModal.hidden = false;
    try {
      const dataUrl = await resolveTurnImage(turn);
      if (
        dataUrl &&
        state.previewState?.sessionId === preview.sessionId &&
        state.previewState?.turnId === turn.id &&
        dom.previewCurrentImage
      ) {
        dom.previewCurrentImage.src = dataUrl;
      }
    } catch (error) {
      showToast(utils.normalizeError(error), "error");
    }
  }

  function renderPreviewThoughts(turn) {
    if (!dom.previewThought || !dom.previewThoughtContent) return;
    const summaries = (turn.thoughtSummaries || [])
      .map((summary) => String(summary || "").trim())
      .filter(Boolean);
    dom.previewThoughtContent.replaceChildren();
    summaries.forEach((summary) => {
      dom.previewThoughtContent.appendChild(renderThoughtSummaryText(summary));
    });
    dom.previewThought.hidden = summaries.length === 0;
  }

  async function openTurnPreview(sessionId, turnId) {
    const session = sessions.getById(sessionId);
    if (!session) return;
    const display = sessions.getDisplayTurns(session);
    const index = display.findIndex((entry) => entry.turn.id === turnId);
    if (index < 0) return;
    state.previewState = { sessionId, turnId, index };
    await renderPreviewTurn(index);
  }

  async function navigatePreview(offset) {
    const preview = state.previewState;
    if (!preview) return;
    await renderPreviewTurn(preview.index + offset);
  }

  function closePreview() {
    if (dom.previewModal) dom.previewModal.hidden = true;
    state.previewState = null;
  }

  async function revealPreviewImage() {
    const preview = state.previewState;
    if (!preview) return;
    const session = sessions.getById(preview.sessionId);
    if (!session) return;
    const entry = sessions
      .getDisplayTurns(session)
      .find((item) => item.turn.id === preview.turnId);
    if (!entry) return;
    if (entry.turn.assetId) {
      const revealed = await assetBridge.revealAsset(entry.turn.assetId);
      if (revealed) showToast("已在文件资源管理器中打开", "success");
      return;
    }
    const dataUrl = entry.turn.image || entry.turn.thumbnail || "";
    if (!dataUrl) {
      showToast("该轮次没有可打开的图片", "error");
      return;
    }
    if (!dataUrl.startsWith("data:")) {
      showToast("样例图片是插件内置文件，无法在资源管理器里打开", "error");
      return;
    }
    const parsed = utils.stripDataUrlPrefix(dataUrl);
    const mimeType = parsed.mimeType || entry.turn.mimeType || "image/png";
    const extension = mimeType === "image/jpeg" ? "jpg" : "png";
    const revealed = await photoshopBridge.revealImage(
      parsed.base64,
      mimeType,
      `laziie-${entry.turn.id}.${extension}`,
    );
    if (revealed) showToast("已在文件资源管理器中打开", "success");
  }

  function switchView(viewName) {
    dom.tabButtons.forEach((button) => {
      const active = button.dataset.view === viewName;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", active ? "true" : "false");
    });
    Array.from(document.querySelectorAll("[data-view-panel]")).forEach(
      (panel) => {
        panel.classList.toggle("is-active", panel.dataset.viewPanel === viewName);
      },
    );
    dom.generateActionBar.hidden = viewName !== "generate";
    if (viewName !== "generate") hideContextPreview();
    dom.mainContent.scrollTop = 0;
    if (viewName === "sessions") renderSessions();
    if (viewName === "settings") renderSettingsForm();
    if (viewName === "generate") refreshAspectLayout();
  }

  async function readDocumentContext() {
    try {
      const context = await photoshopBridge.getDocumentContext();
      state.documentContext = context;
      return context;
    } catch (error) {
      state.documentContext = null;
      return null;
    }
  }

  async function addSource(kind) {
    if (state.busy) return;
    if (state.sources.length >= constants.MAX_SOURCES) {
      showToast(`最多添加 ${constants.MAX_SOURCES} 张参考图`, "error");
      return;
    }

    state.sourceLoading = kind === "file" ? "" : kind;
    setBusy(true);
    renderSources();
    if (kind !== "file") {
      await logger.info(`开始获取参考图：${sourceKindLabel(kind)}`);
    }

    try {
      let added = [];
      if (kind === "file") {
        added = await photoshopBridge.pickLocalImages();
      } else {
        added = [await photoshopBridge.captureSource(kind)];
      }
      const remaining = constants.MAX_SOURCES - state.sources.length;
      if (added.length > remaining) {
        added = added.slice(0, remaining);
        showToast(
          `已达到 ${constants.MAX_SOURCES} 张上限，仅添加前 ${remaining} 张`,
        );
      }
      if (!added.length) {
        showToast("未选择图片");
        return;
      }
      state.sources.push(...added);
      normalizeSourceSlots();
      const maskedSource = added.find(
        (source) => source.maskBase64 || source.maskFileId,
      );
      if (maskedSource) {
        state.sources = [
          maskedSource,
          ...state.sources.filter((source) => source.id !== maskedSource.id),
        ];
        normalizeSourceSlots();
        showToast("蒙版只能应用于第一张参考图");
      }
      added.forEach((source) => {
        if (source.kind === "selection" && source.selectionBounds) {
          state.selectionBounds = source.selectionBounds;
          state.selectionDocumentId = source.documentId;
        }
        if (source.documentId && !state.targetDocumentId) {
          state.targetDocumentId = source.documentId;
        }
      });
      await logger.info(`已获取 ${added.length} 张参考图`, {
        names: added.map((source) => source.slotName),
      });
      if (!maskedSource) {
        showToast(`已添加 ${added.length} 张参考图`, "success");
      }
    } catch (error) {
      await logger.error("获取参考图失败", {
        message: utils.normalizeError(error),
      });
      showToast(utils.normalizeError(error), "error");
    } finally {
        state.sourceLoading = "";
        setBusy(false);
        renderSources();
    }
  }

  function cleanupProviderFiles(sources) {
    const fileIds = Array.from(
      new Set(
        (sources || []).flatMap((source) =>
          Array.isArray(source.providerFileIds)
            ? source.providerFileIds
            : [],
        ),
      ),
    ).filter(Boolean);
    if (
      !fileIds.length ||
      typeof photoshopBridge.deleteOpenAIFiles !== "function"
    ) {
      return;
    }
    const settings = readGenerationSettings();
    if (settings.protocol !== "openai") return;
    photoshopBridge
      .deleteOpenAIFiles(
        {
          endpoint: settings.endpoint,
          apiKey: settings.apiKey,
        },
        fileIds,
      )
      .catch((error) => {
        logger.warn("清理临时 Provider 文件失败", {
          message: error.message || String(error),
        });
      });
  }

  function removeSource(sourceId) {
    const removed = state.sources.filter(
      (source) => source.id === sourceId,
    );
    cleanupProviderFiles(removed);
    state.sources = state.sources.filter((source) => source.id !== sourceId);
    normalizeSourceSlots();
    renderSources();
  }

  function performClearSources() {
    if (!state.sources.length) return;
    cleanupProviderFiles(state.sources);
    state.sources = [];
    state.selectionBounds = null;
    state.selectionDocumentId = null;
    renderSources();
    logger.info("已清空参考图");
    showToast("已清空参考图", "success");
  }

  function clearSources() {
    if (!state.sources.length) return;
    const contextCount = state.sources.filter(
      (source) => source.state === "context",
    ).length;
    if (!contextCount) {
      performClearSources();
      return;
    }
    openConfirm({
      title: "清空参考图",
      message: `当前有${contextCount}张参考图正在沿用会话上下文。清空后无法恢复这些图片的本地上下文状态（服务端会话历史不受影响）。确定清空吗？`,
      confirmLabel: "清空",
      cancelLabel: "取消",
      danger: true,
      onConfirm: performClearSources,
    });
  }

  function reorderSource(sourceId, targetId) {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const fromIndex = state.sources.findIndex((item) => item.id === sourceId);
    const toIndex = state.sources.findIndex((item) => item.id === targetId);
    if (fromIndex < 0 || toIndex < 0) return;
    const [moved] = state.sources.splice(fromIndex, 1);
    state.sources.splice(toIndex, 0, moved);
    normalizeSourceSlots();
    renderSources();
  }

  async function copyResultImage() {
    if (!state.currentResult) return;
    try {
      const asset = state.currentResult.assetId
        ? await assetBridge.getAssetDataUrl(state.currentResult.assetId)
        : state.currentResult.image;
      if (!asset) throw new Error("生成结果已不可用");
      const parsed = asset.dataUrl
        ? utils.stripDataUrlPrefix(asset.dataUrl)
        : asset;
      const mimeType = asset.mimeType || parsed.mimeType || "image/png";
      if (navigator.clipboard?.write && window.ClipboardItem) {
        const bytes = utils.base64ToUint8Array(parsed.base64);
        const blob = new Blob([bytes], { type: mimeType });
        await navigator.clipboard.write([
          new ClipboardItem({ [mimeType]: blob }),
        ]);
      } else {
        const copied = await utils.copyTextToClipboard(
          asset.dataUrl ||
            `data:${mimeType};base64,${parsed.base64}`,
        );
        if (!copied) throw new Error("剪贴板不可用");
      }
      showToast("已复制生成结果", "success");
    } catch (error) {
      showToast(utils.normalizeError(error), "error");
    }
  }

  function createSession() {
    sessions.create();
    state.expandedSessionId = "";
    state.targetDocumentId = null;
    state.selectionBounds = null;
    state.selectionDocumentId = null;
    markLocalContext([]);
    syncActiveSessionContext();
    renderSessions();
    showToast("已创建新会话", "success");
  }

  function clearSessionHistory() {
    const unpinned = sessions.getAll().filter((session) => !session.pinned);
    if (!unpinned.length) {
      showToast("没有可清空的会话", "error");
      return;
    }
    openConfirm({
      title: "清空历史",
      message:
        "确定清空未固定的会话历史吗？已固定的会话会保留。\n此操作不可恢复。",
      confirmLabel: "清空",
      danger: true,
      onConfirm: () => {
        unpinned.forEach(cleanupSessionProviderFiles);
        const result = sessions.clearUnpinned();
        cancelUndo();
        state.expandedSessionId = "";
        state.targetDocumentId = null;
        state.selectionBounds = null;
        state.selectionDocumentId = null;
        markLocalContext([]);
        syncActiveSessionContext();
        renderSessions();
        logger.info("已清空未固定的会话", result);
        showToast(
          result.kept
            ? `已清空 ${result.removed} 个会话，保留 ${result.kept} 个固定会话`
            : "会话历史已清空",
          "success",
        );
      },
    });
  }

  function getRequestSources() {
    const usable = state.sources.filter(
      (source) => source.base64 || source.fileId,
    );
    let requested =
      currentSessionMode() === "single"
        ? usable
        : usable.filter((source) => source.state !== "context");
    if (state.maskEnabled && state.localMask?.maskCacheId) {
      if (requested[0]) {
        requested = [
          Object.assign({}, requested[0], {
            maskCacheId: state.localMask.maskCacheId,
          }),
          ...requested.slice(1),
        ];
      }
    }
    const masked = requested.find(
      (source) =>
        source.maskBase64 || source.maskFileId || source.maskCacheId,
    );
    if (!masked || requested[0]?.id === masked.id) return requested;
    return [
      masked,
      ...requested.filter((source) => source.id !== masked.id),
    ];
  }

  async function saveGenerationDefaults(settingsForRequest) {
    const persisted = Object.assign({}, settingsForRequest);
    [
      "model",
      "modelRecordId",
      "controllerModel",
      "endpoint",
      "protocol",
      "apiKey",
      "apiUsed",
      "openaiApiMode",
      "imagesEndpoint",
      "responsesEndpoint",
    ].forEach((key) => delete persisted[key]);
    state.settings = Object.assign({}, state.settings, persisted);
    await SettingsStore.save(state.settings);
  }

  async function handleGenerate() {
    if (state.busy || state.generating) return;
    const prompt = dom.promptInput.value.trim();
    if (!prompt) {
      showToast("请输入提示词", "error");
      dom.promptInput.focus();
      return;
    }

    const settingsForRequest = readGenerationSettings();
    const activeModel = models.getActive();
    if (!activeModel) {
      showToast("请先在设置页添加模型", "error");
      return;
    }
    if (activeModel.placeholder) {
      showToast("该模型暂未接入后端", "error");
      return;
    }
    const mode = constants.PRESET_PROMPTS[state.mode];
    if (!mode) {
      showToast("功能模式无效", "error");
      return;
    }
    if (state.maskEnabled && !state.localMask?.maskCacheId) {
      showToast("请先添加蒙版", "error");
      return;
    }
    if (
      settingsForRequest.protocol === "openai" &&
      mode.id !== "free" &&
      !getRequestSources().length
    ) {
      showToast("当前编辑模式至少需要一张输入图", "error");
      return;
    }
    try {
      const adapter = providerForSettings(settingsForRequest);
      adapter.validateSettings?.(settingsForRequest);
      if (settingsForRequest.protocol === "openai") {
        const outputSize = adapter.resolveOutputSize(settingsForRequest);
        if (
          settingsForRequest.model.includes("2.5") &&
          /^\d+x\d+$/.test(outputSize)
        ) {
          const [width, height] = outputSize.split("x").map(Number);
          if (width > 2560 || height > 1440) {
            await logger.warn("GPT-Image-2.5 使用实验性高分辨率", {
              outputSize,
            });
            showToast("GPT-Image-2.5 该尺寸属于实验性功能");
          }
        }
      }
    } catch (error) {
      const message = utils.normalizeError(error);
      showToast(message, "error");
      if (message.includes("尺寸")) {
        dom.advancedPanel.open = true;
        dom.customOutputSizeInput.focus();
      }
      return;
    }
    try {
      await ensureMaskMatchesFirstSource();
    } catch (error) {
      showToast(utils.normalizeError(error), "error");
      return;
    }

    const baseMode = currentSessionMode();
    let activeSession = baseMode === "multi" ? sessions.getActive() : null;
    if (!activeSession) {
      activeSession = sessions.create();
    }
    const previousInteractionId =
      baseMode === "multi" ? activeSession.lastInteractionId || "" : "";
    const lastTurn =
      activeSession.turns[activeSession.turns.length - 1] || null;
    const lastSnapshot = lastTurn?.settingsSnapshot || {};
    const previousCompatible =
      !previousInteractionId ||
      (lastSnapshot.modelRecordId === settingsForRequest.modelRecordId &&
        lastSnapshot.protocol === settingsForRequest.protocol &&
        lastSnapshot.endpoint === settingsForRequest.endpoint);
    const previousResponseId = previousCompatible
      ? previousInteractionId
      : "";
    if (previousInteractionId && !previousResponseId) {
      await logger.info("模型或连接已变化，本轮从新上下文开始");
    }
    const sourcesForTurn = getRequestSources();
    const selectionSources = state.sources.filter(
      (source) => source.kind === "selection" && source.selectionBounds,
    );
    const selectionSource = selectionSources[selectionSources.length - 1];
    const documentContext =
      state.documentContext || (await readDocumentContext());
    let placementSelection = selectionSource
      ? {
          documentId: selectionSource.documentId,
          selectionBounds: selectionSource.selectionBounds,
          selectionChannelName: selectionSource.selectionChannelName || "",
        }
      : null;
    let preparedPlacementSelection = null;
    let placementSelectionConsumed = false;
    if (
      settingsForRequest.autoPlace &&
      typeof photoshopBridge.preparePlacementSelection === "function"
    ) {
      try {
        const currentSelection =
          await photoshopBridge.preparePlacementSelection();
        if (currentSelection) {
          preparedPlacementSelection = currentSelection;
          placementSelection = currentSelection;
        }
      } catch (error) {
        await logger.warn("读取当前选区失败", {
          message: error.message || String(error),
        });
      }
    }
    const targetDocumentId =
      placementSelection?.documentId ||
      state.targetDocumentId ||
      documentContext?.documentId ||
      null;

      state.generating = true;
      setBusy(true);
    startProgress(
      "请求API",
      previousResponseId ? "正在继续当前会话" : "正在上传参考图并请求模型",
    );

    try {
      await saveGenerationDefaults(settingsForRequest);
      updateProgress("请求API", `模型：${settingsForRequest.model}`, 16);
      const result = await assetBridge.generate({
        settings: settingsForRequest,
        prompt,
        sources: sourcesForTurn,
        mode: mode.id,
        previousInteractionId: previousResponseId,
        onProgress: (progress) => {
          updateProgress(
            progress?.title || "",
            progress?.detail || "",
            progress?.progress,
          );
        },
        onRetry: ({ attempt, total, delayMs }) => {
          const seconds = Math.round(delayMs / 1000);
          updateProgress(
            `等待重试 ${attempt}/${total}`,
            `${seconds} 秒后再次请求 API`,
            30,
          );
        },
      });

      state.currentResult = result;
      updateProgress(
        "准备预览",
        result.previewDataUrl ? "正在加载结果预览" : "正在生成轻量缩略图",
        78,
      );
      if (state.maskEnabled && state.localMask) {
        state.maskServerFileIds = Array.isArray(result.maskFileIds)
          ? result.maskFileIds.slice()
          : [];
        const maskSource = state.sources[0];
        if (maskSource) {
          maskSource.providerFileIds = state.maskServerFileIds.slice();
        }
        state.localMask.serverSourceId = state.sources[0]?.id || "";
        renderMaskPanel();
        if (photoshopBridge.flushLocalMaskCleanup) {
          photoshopBridge
            .flushLocalMaskCleanup(
              state.localMask.maskCacheId,
              {
                endpoint: settingsForRequest.endpoint,
                apiKey: settingsForRequest.apiKey,
              },
            )
            .catch((error) => {
              logger.warn("清理旧蒙版服务端文件失败", {
                message: error.message || String(error),
              });
            });
        }
      }

      dom.resultPanel.hidden = false;
      let resultDisplayUrl = result.previewDataUrl;
      if (!resultDisplayUrl && result.assetId) {
        const asset = await assetBridge.getAssetDataUrl(result.assetId);
        resultDisplayUrl = asset.dataUrl;
        result.previewDataUrl = await createThumbnailFromDataUrl(
          asset.dataUrl,
        );
      }
      dom.resultPreview.src = resultDisplayUrl || "";
      dom.resultMeta.textContent = `${result.width}×${result.height} · ${
        result.mimeType
      } · ${
        result.interactionId
          ? utils.truncate(result.interactionId, 18)
          : "无会话 ID"
      }`;
      renderRevisedPrompt(result.revisedPrompt);

      if (result.revisedPrompt) {
        await logger.info("图像提示词已由 Responses 主模型改写", {
          revisedPrompt: result.revisedPrompt,
        });
      }

      renderThoughtSummary(result, settingsForRequest).catch((error) => {
        console.warn("Unable to render thought summary", error);
      });

      let placement = null;
      if (settingsForRequest.autoPlace) {
        if (targetDocumentId || documentContext?.hasDocument) {
          updateProgress("置入 Photoshop", "正在创建智能对象", 88);
          placement = await assetBridge.placeAsset(result.assetId, {
            targetDocumentId,
            fromSelection: Boolean(placementSelection),
            selectionBounds: placementSelection?.selectionBounds || null,
            selectionChannelName:
              placementSelection?.selectionChannelName || null,
          });
          if (preparedPlacementSelection) {
            placementSelectionConsumed = true;
          }
        } else {
          await logger.warn("未置入生成结果：当前没有可用文档");
          showToast("当前没有文档，结果仅保留在插件中", "error");
        }
      }

      const requestIds = sourcesForTurn.map((source) => source.id);
      const previousContextIds =
        sessions.getEffectiveContextSourceIds(activeSession);
      const contextIds = Array.from(
        new Set([...previousContextIds, ...requestIds]),
      );
      const sourceRefs = await buildSourceRefs(
        Array.from(new Set([...contextIds, ...requestIds])),
      );
      const settingsSnapshot = {
        model: settingsForRequest.model,
        modelRecordId: settingsForRequest.modelRecordId,
        controllerModel: settingsForRequest.controllerModel,
        protocol: settingsForRequest.protocol,
        endpoint: settingsForRequest.endpoint,
        apiUsed: settingsForRequest.apiUsed,
        aspectRatio: settingsForRequest.aspectRatio,
        imageSize: settingsForRequest.imageSize,
        customOutputSize: settingsForRequest.customOutputSize,
        quality: settingsForRequest.quality,
        complexity: settingsForRequest.complexity,
        background: settingsForRequest.background,
        outputFormat: settingsForRequest.outputFormat,
        thinkingLevel: settingsForRequest.thinkingLevel,
        thinkingSummaries: settingsForRequest.thinkingSummaries,
        seed: settingsForRequest.seed,
        maxOutputTokens: settingsForRequest.maxOutputTokens,
        googleSearch: settingsForRequest.googleSearch,
        store: settingsForRequest.store,
        autoPlace: settingsForRequest.autoPlace,
      };
      await sessions.addTurn(activeSession.id, {
        prompt,
        mode: mode.id,
        interactionId: result.interactionId,
        parentInteractionId: previousResponseId,
        settingsSnapshot,
        sourceRefs,
        requestSourceIds: requestIds,
        contextSourceIds: contextIds,
        assetId: result.assetId,
        thumbnail: result.previewDataUrl,
        mimeType: result.mimeType,
        width: result.width,
        height: result.height,
        thoughtSummaries: result.thoughtSummaries,
        thoughtAssets: result.thoughtAssets,
        revisedPrompt: result.revisedPrompt,
        usage: result.usage,
        placement: {
          placed: Boolean(placement?.placed),
          layerId: placement?.layerId || null,
          maskApplied: Boolean(placement?.maskApplied),
          maskReason: placement?.maskReason || "",
        },
      });
      if (currentSessionMode() === "multi") {
        markLocalContext(contextIds);
      }
      renderSources();

      finishProgress();
      scrollToResultImage();
      dom.promptInput.value = "";
      updatePromptCounter();
      renderSessions();
      renderLogs();

      if (placement?.maskApplied) {
        showToast("生成完成，并已自动添加蒙版", "success");
      } else if (placement?.placed) {
        showToast("生成完成，已置入智能对象", "success");
      } else {
        showToast("生成完成", "success");
      }
    } catch (error) {
      stopProgress();
      await logger.error("生成失败", {
        message: utils.normalizeError(error),
      });
      showToast(utils.normalizeError(error), "error");
      if (
        baseMode === "multi" &&
        sessions.isBranch(activeSession) &&
        !activeSession.turns.length &&
        previousInteractionId
      ) {
        offerBranchFallback(activeSession);
      }
    } finally {
      if (
        preparedPlacementSelection?.selectionChannelName &&
        !placementSelectionConsumed &&
        typeof photoshopBridge.discardPlacementSelection === "function"
      ) {
        try {
          await photoshopBridge.discardPlacementSelection(
            preparedPlacementSelection,
          );
        } catch (error) {
          await logger.warn("清理自动蒙版临时选区失败", {
            message: error.message || String(error),
          });
        }
      }
        state.generating = false;
        setBusy(false);
    }
  }

  async function handleSaveSettings() {
    let settings;
    try {
      settings = readSettingsForm();
      if (!settings.modelId) {
        throw new Error("模型 ID 不能为空");
      }
      const adapter = providerForSettings(settings);
      adapter.validateSettings(
        Object.assign({}, settings, { model: settings.modelId }),
      );
    } catch (error) {
      showToast(utils.normalizeError(error), "error");
      return;
    }
    try {
      const model = models.getSettingsActive();
      if (!model) throw new Error("未找到当前设置模型");
      models.update(model.id, {
        protocol: settings.protocol,
        endpoint: settings.endpoint,
        openaiApiMode: settings.openaiApiMode,
        imagesEndpoint: settings.imagesEndpoint,
        responsesEndpoint: settings.responsesEndpoint,
        modelId: settings.modelId,
        controllerModel: settings.controllerModel,
        theme: settings.theme,
        defaults: settings.defaults,
      });
      await models.saveApiKey(model.id, settings.apiKey);
      renderSettingsForm();
      if (models.getActive()?.id === model.id) {
        applySettingsToGenerate();
        if (
          model.protocol === "openai" &&
          model.openaiApiMode === "images" &&
          currentSessionMode() === "multi"
        ) {
          state.generationMode = "single";
          sessions.setMode("single");
          updateModeButton();
        }
      } else {
        renderModelCards();
      }
      await logger.info("API 设置已保存", {
        protocol: settings.protocol,
        endpoint: settings.endpoint,
        model: settings.modelId,
        modelName: model.name,
      });
      showToast("设置已保存", "success");
    } catch (error) {
      console.error("保存模型设置失败", error);
      await logger.error("保存模型设置失败", {
        message: utils.normalizeError(error),
        stack: error?.stack || "",
      });
      showToast(utils.normalizeError(error), "error");
    }
  }

  async function handleSaveGlobalSettings() {
    const assetMaxAgeDays = Number(dom.settingAssetMaxAgeDays.value);
    const assetMaxTotalMB = Number(dom.settingAssetMaxTotalMB.value);
    if (!Number.isFinite(assetMaxAgeDays) || assetMaxAgeDays < 0) {
      showToast("生成图片保留天数无效", "error");
      dom.settingAssetMaxAgeDays.focus();
      return;
    }
    if (!Number.isFinite(assetMaxTotalMB) || assetMaxTotalMB < 1) {
      showToast("资产缓存上限不能小于 1 MB", "error");
      dom.settingAssetMaxTotalMB.focus();
      return;
    }
    const timeoutMs = Number(dom.settingTimeout.value);
    if (!Number.isFinite(timeoutMs) || timeoutMs < 10000) {
      showToast("单次请求超时不能小于 10000 毫秒", "error");
      dom.settingTimeout.focus();
      return;
    }
    const customDomains = normalizeCustomDomains(
      dom.settingCustomDomains.value,
    );
    state.settings.assetMaxAgeDays = Math.round(assetMaxAgeDays);
    state.settings.assetMaxTotalMB = Math.round(assetMaxTotalMB);
    state.settings.timeoutMs = Math.round(timeoutMs);
    state.settings.customDomains = customDomains;
    state.settings.debugMode = Boolean(dom.debugModeToggle?.checked);
    try {
      await SettingsStore.save(state.settings);
      renderGlobalSettings();
      await logger.info("全局高级设置已保存", {
        assetMaxAgeDays: state.settings.assetMaxAgeDays,
        assetMaxTotalMB: state.settings.assetMaxTotalMB,
        timeoutMs: state.settings.timeoutMs,
        customDomains: state.settings.customDomains,
        debugMode: state.settings.debugMode,
      });
      showToast("全局设置已保存", "success");
    } catch (error) {
      showToast(utils.normalizeError(error), "error");
    }
  }

  async function runConnectionTest(settings, button) {
    if (!settings.endpoint) throw new Error("请先填写 URL");
    if (!settings.apiKey) throw new Error("请先填写 API Key");
    const adapter = providerForSettings(settings);
    const result = await adapter.listModels(
      Object.assign({}, state.settings, settings, {
        model: settings.modelId || "",
        controllerModel: settings.controllerModel || "",
      }),
    );
    const discovered = result.models || [];
    modelCatalog.remember({
      protocol: settings.protocol,
      url: settings.endpoint,
      cacheKey: modelCatalogKey(settings.protocol, settings.endpoint),
      models: discovered,
      testedAt: Date.now(),
    });
    return Object.assign({}, result, { models: discovered });
  }

  async function handleValidateSettings() {
    const settings = Object.assign({}, state.settings, readSettingsForm());
    const button = dom.validateSettingsButton;
    const label = button.textContent;
    button.disabled = true;
    button.textContent = "测试中…";
    try {
      const result = await runConnectionTest(settings, button);
      await logger.info("模型配置验证成功", {
        api: settings.protocol === "openai" ? "responses.models" : "models.get",
        url: settings.endpoint,
        modelCount: result.models.length,
        status: result.status,
        httpStatus: result.httpStatus,
        ms: result.ms,
      });
      showToast(
        `测试成功，返回 ${result.models.length} 个模型`,
        "success",
      );
    } catch (error) {
      await logger.error("配置测试请求失败", {
        message: utils.normalizeError(error),
      });
      showToast(utils.normalizeError(error), "error");
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  }

  function openModelModal() {
    if (!dom.modelModal) return;
    const current = models.getSettingsActive();
    const theme = current?.theme || "#9bb6ff";
    dom.newModelName.value = "";
    dom.newModelId.value = "";
    dom.newModelTheme.value = theme;
    dom.newModelThemePreview.style.background = theme;
    fillSelect(
      dom.newModelProtocol,
      protocolOptions(),
      current?.protocol || "gemini",
    );
    dom.newModelEndpoint.value =
      current?.protocol === "openai"
        ? current.imagesEndpoint || constants.OPENAI_IMAGE_URL
        : current?.endpoint || "";
    dom.newModelResponsesEndpoint.value =
      current?.responsesEndpoint || "";
    setSelectValue(
      dom.newModelOpenAIMode,
      current?.openaiApiMode || "auto",
    );
    dom.newModelApiKey.value = current?.apiKey || "";
    dom.newModelApiKey.classList.add("is-masked");
    updateApiKeyToggle(dom.newModelApiKey, dom.toggleNewModelApiKey);
    dom.newModelController.value =
      current?.controllerModel || constants.OPENAI_CONTROLLER_MODEL;
    applyNewModelProtocolDefaults();
    dom.modelModal.hidden = false;
    dom.newModelName.focus();
  }

  function syncControllerVisibility(protocol, endpoint, field) {
    if (!field) return;
    field.hidden =
      protocol !== "openai" ||
      !(
        String(endpoint || "").includes("/responses") ||
        endpoint === "responses"
      );
  }

  function applyNewModelProtocolDefaults(resetEndpoints) {
    const protocolId = dom.newModelProtocol.value || "gemini";
    const protocol = gemini.getProtocolDefaults(protocolId);
    const current = models.getSettingsActive();
    const isOpenAI = protocolId === "openai";
    if (isOpenAI) {
      const currentMode =
        current?.protocol === "openai"
          ? current.openaiApiMode || "auto"
          : "auto";
      setSelectValue(dom.newModelOpenAIMode, currentMode);
      if (
        resetEndpoints ||
        !dom.newModelEndpoint.value.trim() ||
        !dom.newModelEndpoint.value.includes("api.openai.com")
      ) {
        dom.newModelEndpoint.value =
          current?.imagesEndpoint || constants.OPENAI_IMAGE_URL;
      }
      if (
        resetEndpoints ||
        !dom.newModelResponsesEndpoint.value.trim() ||
        !dom.newModelResponsesEndpoint.value.includes("api.openai.com")
      ) {
        dom.newModelResponsesEndpoint.value =
          current?.responsesEndpoint ||
          constants.OPENAI_RESPONSES_URL;
      }
    } else if (
      resetEndpoints ||
      !dom.newModelEndpoint.value.trim() ||
      dom.newModelEndpoint.value.includes("api.openai.com")
    ) {
      dom.newModelEndpoint.value = protocol.defaultEndpoint || "";
    }
    dom.newModelApiKey.placeholder =
      protocol.apiKeyPlaceholder || "填写 API Key";
    if (isOpenAI && !dom.newModelController.value) {
      dom.newModelController.value =
        current?.controllerModel || constants.OPENAI_CONTROLLER_MODEL;
    }
    handleNewModelOpenAIModeChange();
  }

  function handleNewModelEndpointChange() {
    handleNewModelOpenAIModeChange();
  }

  function handleNewModelOpenAIModeChange() {
    const protocolId = dom.newModelProtocol.value || "gemini";
    const apiMode = dom.newModelOpenAIMode.value || "auto";
    const isOpenAI = protocolId === "openai";
    document.querySelectorAll(".model-modal-body .openai-only-setting").forEach(
      (element) => {
        element.hidden = !isOpenAI;
      },
    );
    dom.newModelEndpointField.querySelector(
      "span",
    ).textContent = isOpenAI ? "Images URL" : "URL";
    dom.newModelEndpointField.hidden =
      isOpenAI && apiMode === "responses";
    dom.newModelResponsesEndpointField.hidden =
      !isOpenAI || apiMode === "images";
    syncControllerVisibility(
      protocolId,
      apiMode === "images" ? "images" : "responses",
      dom.newModelControllerField,
    );
  }

  async function handleNewModelTest() {
    const protocol = dom.newModelProtocol.value || "gemini";
    const apiMode =
      protocol === "openai"
        ? dom.newModelOpenAIMode.value || "auto"
        : "";
    const button = dom.testNewModelButton;
    const label = button.textContent;
    button.disabled = true;
    button.textContent = "测试中…";
    try {
      const result = await runConnectionTest(
        {
          protocol,
          endpoint:
            protocol === "openai" && apiMode !== "images"
              ? dom.newModelResponsesEndpoint.value.trim()
              : dom.newModelEndpoint.value.trim(),
          openaiApiMode: apiMode,
          imagesEndpoint: dom.newModelEndpoint.value.trim(),
          responsesEndpoint:
            dom.newModelResponsesEndpoint.value.trim(),
          apiKey: dom.newModelApiKey.value,
          modelId: dom.newModelId.value.trim(),
          controllerModel: dom.newModelController.value.trim(),
        },
        button,
      );
      showToast(
        `测试成功，返回 ${result.models.length} 个模型`,
        "success",
      );
    } catch (error) {
      showToast(utils.normalizeError(error), "error");
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  }

  function closeModelModal() {
    if (dom.modelModal) dom.modelModal.hidden = true;
  }

  async function createModelFromModal() {
    const name = dom.newModelName.value.trim();
    const modelId = dom.newModelId.value.trim();
    const protocol = dom.newModelProtocol.value || "gemini";
    const imagesEndpoint = dom.newModelEndpoint.value.trim();
    const responsesEndpoint =
      dom.newModelResponsesEndpoint.value.trim();
    const openaiApiMode =
      protocol === "openai"
        ? dom.newModelOpenAIMode.value || "auto"
        : "";
    const endpoint =
      protocol === "openai" && openaiApiMode !== "images"
        ? responsesEndpoint
        : imagesEndpoint;
    const apiKey = dom.newModelApiKey.value;
    if (!name) {
      showToast("请填写模型名称", "error");
      dom.newModelName.focus();
      return;
    }
    if (!modelId) {
      showToast("请填写模型 ID", "error");
      dom.newModelId.focus();
      return;
    }
    if (!endpoint) {
      showToast("请填写 URL", "error");
      dom.newModelEndpoint.focus();
      return;
    }
    const model = models.add({
      name,
      modelId,
      theme: dom.newModelTheme.value,
      protocol,
      endpoint,
      openaiApiMode,
      imagesEndpoint,
      responsesEndpoint,
      apiKey,
      controllerModel:
        protocol === "openai" && openaiApiMode !== "images"
          ? dom.newModelController.value.trim() ||
            constants.OPENAI_CONTROLLER_MODEL
          : "",
    });
    if (!model) {
      showToast("新增模型失败", "error");
      return;
    }
    await models.saveApiKey(model.id, apiKey);
    closeModelModal();
    renderSettingsForm();
    renderModelCards();
    applySettingsToGenerate();
    await logger.info(`已新增模型：${model.name}`, {
      modelId: model.modelId,
      protocol: model.protocol,
      endpoint: model.endpoint,
      openaiApiMode: model.openaiApiMode,
    });
    showToast(`已新增模型「${model.name}」`, "success");
  }

  function deleteActiveModel() {
    const model = models.getSettingsActive();
    if (!model) return;
    openConfirm({
      title: "删除模型",
      message: `确定删除模型「${model.name}」吗？此操作不可恢复。`,
      confirmLabel: "删除",
      danger: true,
      onConfirm: async () => {
        const removedGenerationModel =
          models.getActive()?.id === model.id;
        models.remove(model.id);
        renderSettingsForm();
        if (removedGenerationModel) {
          applySettingsToGenerate();
        } else {
          renderModelCards();
        }
        logger.info(`模型已删除：${model.name}`, {
          modelId: model.modelId,
        });
        showToast("模型已删除", "success");
      },
    });
  }

  function updateApiKeyToggle(input, button) {
    const hidden = input.classList.contains("is-masked");
    button.innerHTML = hidden ? EYE_OFF_ICON : EYE_OPEN_ICON;
    button.setAttribute("aria-pressed", hidden ? "false" : "true");
    const label = hidden ? "显示 API Key" : "隐藏 API Key";
    button.title = label;
    button.setAttribute("aria-label", label);
  }

  function toggleApiKeyVisibility(input, button) {
    input.classList.toggle("is-masked");
    updateApiKeyToggle(input, button);
  }

  function bindApiKeyToggle(input, button) {
    const keepApiKeyFocus = (event) => {
      event.preventDefault();
    };
    button.addEventListener("pointerdown", keepApiKeyFocus);
    button.addEventListener("mousedown", keepApiKeyFocus);
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      toggleApiKeyVisibility(input, button);
    });
    updateApiKeyToggle(input, button);
  }

  async function copyLogs() {
    try {
      const copied = await utils.copyTextToClipboard(logger.serialize());
      if (!copied) throw new Error("剪贴板不可用");
      showToast("日志已复制", "success");
    } catch (error) {
      showToast(utils.normalizeError(error), "error");
    }
  }

  async function clearLogs() {
    try {
      await logger.clear();
      await logger.info("日志已清空");
      renderLogs();
      showToast("日志已清空", "success");
    } catch (error) {
      showToast(utils.normalizeError(error), "error");
    }
  }

  function handleSettingProtocolChange(resetEndpoints) {
    const protocolId = dom.settingProtocol.value || "gemini";
    const protocol = gemini.getProtocolDefaults(protocolId);
    if (protocolId === "openai") {
      if (
        resetEndpoints ||
        !dom.settingEndpoint.value.trim() ||
        !dom.settingEndpoint.value.includes("api.openai.com")
      ) {
        dom.settingEndpoint.value = constants.OPENAI_IMAGE_URL;
      }
      if (
        resetEndpoints ||
        !dom.settingResponsesEndpoint.value.trim() ||
        !dom.settingResponsesEndpoint.value.includes("api.openai.com")
      ) {
        dom.settingResponsesEndpoint.value =
          constants.OPENAI_RESPONSES_URL;
      }
    } else if (
      resetEndpoints ||
      !dom.settingEndpoint.value.trim() ||
      dom.settingEndpoint.value.includes("api.openai.com")
    ) {
      dom.settingEndpoint.value = protocol.defaultEndpoint || "";
    }
    dom.settingApiKey.placeholder =
      protocol.apiKeyPlaceholder || "填写 API Key";
    handleSettingOpenAIModeChange();
  }

  function handleSettingOpenAIModeChange() {
    const protocolId = dom.settingProtocol.value || "gemini";
    const apiMode = dom.settingOpenAIMode.value || "auto";
    const isOpenAI = protocolId === "openai";
    document.querySelectorAll("#view-settings .openai-only-setting").forEach(
      (element) => {
        element.hidden = !isOpenAI;
      },
    );
    dom.settingEndpointLabel.textContent = isOpenAI
      ? "Images URL"
      : "URL";
    dom.settingEndpoint.closest(".field").hidden =
      isOpenAI && apiMode === "responses";
    dom.settingResponsesEndpointField.hidden =
      !isOpenAI || apiMode === "images";
    syncControllerVisibility(
      protocolId,
      apiMode === "auto" || apiMode === "responses"
        ? "responses"
        : "images",
      dom.settingControllerModel.closest(".field"),
    );
  }

  function handleSettingEndpointChange() {
    syncControllerVisibility(
      dom.settingProtocol.value,
      dom.settingEndpoint.value,
      dom.settingControllerModel.closest(".field"),
    );
  }

  function handleNewModelIdChange() {
    const id = dom.newModelId.value.trim();
    if (!id) return;
    if (!dom.newModelName.value.trim()) {
      const candidate = discoveredImageModels(
        dom.newModelProtocol.value,
        dom.newModelEndpoint.value.trim(),
      ).find((model) => model.id === id);
      dom.newModelName.value = candidate?.id || id;
    }
  }

  function handlePointerMove(event) {
    if (logResizeState && state.logExpanded) {
      const delta = logResizeState.startY - event.clientY;
      const maxHeight = Math.max(150, window.innerHeight - 190);
      const height = utils.clamp(
        logResizeState.startHeight + delta,
        120,
        Math.min(460, maxHeight),
      );
      state.logHeight = Math.round(height);
      dom.logDock.style.setProperty("--log-height", `${state.logHeight}px`);
      updateProgressPosition();
    }
  }

  function handlePointerUp() {
    logResizeState = null;
    dom.logDock.classList.remove("is-resizing");
  }

  function bindEvents() {
    document.addEventListener("contextmenu", (event) => {
      event.preventDefault();
    });
    document.querySelectorAll(".field-help").forEach((help) => {
      help.addEventListener("mouseenter", () => {
        help.classList.add("is-tooltip-open");
      });
      help.addEventListener("mouseleave", () => {
        help.classList.remove("is-tooltip-open");
      });
    });

    dom.tabButtons.forEach((button) => {
      button.addEventListener("click", () => switchView(button.dataset.view));
    });

    dom.addDocumentSource.addEventListener("click", () => addSource("document"));
    dom.addLayerSource.addEventListener("click", () => addSource("layer"));
    dom.addSelectionSource.addEventListener("click", () => addSource("selection"));
    dom.clearSourcesButton.addEventListener("click", clearSources);
    dom.maskToggle.addEventListener("change", () => {
      state.maskEnabled = dom.maskToggle.checked && isMaskModelAvailable();
      renderMaskPanel();
    });
    dom.addMaskButton.addEventListener("click", () =>
      prepareLocalMask(false),
    );
    dom.updateMaskButton.addEventListener("click", () =>
      prepareLocalMask(true),
    );
    dom.clearLocalMaskButton.addEventListener("click", clearLocalMask);
    dom.clearServerMaskButton.addEventListener(
      "click",
      clearServerMaskFiles,
    );

    dom.sourceList.addEventListener("click", (event) => {
      const remove = event.target.closest("[data-remove-source]");
      if (remove) {
        removeSource(remove.dataset.removeSource);
        return;
      }
      const empty = event.target.closest("[data-empty-source]");
      if (empty && !state.busy) addSource("file");
    });

    dom.sourceList.addEventListener("dragstart", (event) => {
      const item = event.target.closest("[data-source-id]");
      if (!item) return;
      state.draggedSourceId = item.dataset.sourceId;
      item.classList.add("is-dragging");
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", state.draggedSourceId);
      }
    });

    dom.sourceList.addEventListener("dragover", (event) => {
      const item = event.target.closest("[data-source-id]");
      if (!item || !state.draggedSourceId) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    });

    dom.sourceList.addEventListener("drop", (event) => {
      const item = event.target.closest("[data-source-id]");
      if (!item) return;
      event.preventDefault();
      reorderSource(state.draggedSourceId, item.dataset.sourceId);
      state.draggedSourceId = "";
    });

    dom.sourceList.addEventListener("dragend", () => {
      state.draggedSourceId = "";
      Array.from(dom.sourceList.querySelectorAll(".is-dragging")).forEach(
        (item) => item.classList.remove("is-dragging"),
      );
    });

    dom.modeGrid.addEventListener("click", (event) => {
      const button = event.target.closest("[data-mode]");
      if (button) setMode(button.dataset.mode);
    });

    dom.managePresetsButton.addEventListener("click", openPresetModal);

    dom.aspectPages.addEventListener("click", (event) => {
      const button = event.target.closest("[data-ratio]");
      if (button) setAspectRatio(button.dataset.ratio);
    });
    dom.aspectPrev.addEventListener("click", () => {
      scrollAspectOptions(-1, true);
    });
    dom.aspectNext.addEventListener("click", () => {
      scrollAspectOptions(1, true);
    });
    dom.aspectPages.addEventListener("scroll", updateAspectPager);

    dom.imageSizeGroup.addEventListener("click", (event) => {
      const button = event.target.closest("[data-value]");
      if (button) {
        setSegmentValue(dom.imageSizeGroup, button.dataset.value);
        state.settings.imageSize = button.dataset.value;
      }
    });
    dom.outputFormatGroup.addEventListener("click", (event) => {
      const button = event.target.closest("[data-value]");
      if (!button) return;
      setSegmentValue(dom.outputFormatGroup, button.dataset.value);
      state.settings.outputFormat = button.dataset.value;
      updateBackgroundAvailability();
    });
    dom.backgroundGroup.addEventListener("click", (event) => {
      const button = event.target.closest("[data-value]");
      if (!button) return;
      setSegmentValue(dom.backgroundGroup, button.dataset.value);
      state.settings.background = button.dataset.value;
    });
    dom.thinkingLevelGroup.addEventListener("click", (event) => {
      const button = event.target.closest("[data-value]");
      if (button) {
        setSegmentValue(dom.thinkingLevelGroup, button.dataset.value);
        if (models.getActive()?.protocol === "openai") {
          state.settings.quality = button.dataset.value;
        } else {
          state.settings.thinkingLevel = button.dataset.value;
        }
      }
    });
    dom.complexityGroup.addEventListener("click", (event) => {
      const button = event.target.closest("[data-value]");
      if (button) {
        setSegmentValue(dom.complexityGroup, button.dataset.value);
        state.settings.complexity = button.dataset.value;
      }
    });
    dom.thinkingSummariesGroup.addEventListener("click", (event) => {
      const button = event.target.closest("[data-value]");
      if (button) {
        setSegmentValue(dom.thinkingSummariesGroup, button.dataset.value);
        state.settings.thinkingSummaries = button.dataset.value;
      }
    });

    dom.promptInput.addEventListener("input", updatePromptCounter);
    dom.savePresetButton.addEventListener("click", handleSavePromptAsPreset);
    dom.closePresetModalButton.addEventListener("click", closePresetModal);
    dom.presetModal.addEventListener("click", (event) => {
      if (event.target === dom.presetModal) closePresetModal();
    });
    dom.addPresetButton.addEventListener("click", () => {
      openPresetEditor({ mode: state.mode, name: "", prompt: "" });
    });
    dom.presetList.addEventListener("click", (event) => {
      const button = event.target.closest("[data-preset-action]");
      if (!button) return;
      const id = button.dataset.presetId;
      if (button.dataset.presetAction === "apply") applyPresetById(id);
      else if (button.dataset.presetAction === "edit") editPresetById(id);
      else if (button.dataset.presetAction === "delete") deletePresetById(id);
    });
    dom.confirmYesButton.addEventListener("click", () => resolveConfirm(true));
    dom.confirmNoButton.addEventListener("click", () => resolveConfirm(false));
    dom.confirmModal.addEventListener("click", (event) => {
      if (event.target === dom.confirmModal) resolveConfirm(false);
    });
    document.addEventListener("keydown", (event) => {
      if (
        dom.previewModal &&
        !dom.previewModal.hidden &&
        (event.key === "ArrowLeft" || event.key === "ArrowRight")
      ) {
        event.preventDefault();
        navigatePreview(event.key === "ArrowLeft" ? -1 : 1).catch((error) => {
          showToast(utils.normalizeError(error), "error");
        });
        return;
      }
      if (event.key !== "Escape") return;
      if (dom.confirmModal && !dom.confirmModal.hidden) resolveConfirm(false);
      else if (dom.debugImportModal && !dom.debugImportModal.hidden) {
        closeDebugImport();
      }
      else if (dom.modelModal && !dom.modelModal.hidden) closeModelModal();
      else if (dom.previewModal && !dom.previewModal.hidden) closePreview();
      else if (dom.presetModal && !dom.presetModal.hidden) closePresetModal();
    });

    dom.generateButton.addEventListener("click", handleGenerate);
    dom.historyNewSessionButton.addEventListener("click", createSession);
    dom.historyClearButton.addEventListener("click", clearSessionHistory);
    dom.sessionModeButton.addEventListener("click", toggleGenerationMode);
    dom.apiModeButtons.forEach((button) => {
      button.addEventListener("click", () => {
        selectDockApiMode(button.dataset.apiMode);
      });
    });
    dom.contextHintButton.addEventListener("click", () => {
      const session = sessions.getActive();
      switchView("sessions");
      if (session) {
        state.expandedSessionId = session.id;
        renderSessions();
      }
    });
    dom.contextPreviewTrigger.addEventListener("mouseenter", () => {
      hideContextPreview();
      state.contextPreviewTimer = setTimeout(showContextPreview, 1000);
    });
    dom.contextPreviewTrigger.addEventListener("mouseleave", hideContextPreview);
    dom.contextPreviewImage.addEventListener("load", positionContextPreview);
    dom.previewCloseButton.addEventListener("click", closePreview);
    dom.previewModal.addEventListener("click", (event) => {
      if (event.target === dom.previewModal) closePreview();
    });
    dom.previewPrevImage.addEventListener("click", () => {
      navigatePreview(-1).catch((error) => {
        showToast(utils.normalizeError(error), "error");
      });
    });
    dom.previewNextImage.addEventListener("click", () => {
      navigatePreview(1).catch((error) => {
        showToast(utils.normalizeError(error), "error");
      });
    });
    dom.previewModal.addEventListener("contextmenu", (event) => {
      const image = event.target.closest("#previewCurrentImage");
      if (!image || image.hidden) return;
      event.preventDefault();
      revealPreviewImage().catch((error) => {
        logger.error("打开预览原图失败", {
          message: error?.message || String(error),
        });
        showToast(utils.normalizeError(error), "error");
      });
    });
    dom.copyResultButton.addEventListener("click", copyResultImage);
    dom.saveSettingsButton.addEventListener("click", handleSaveSettings);
    dom.debugImportButton.addEventListener("click", openDebugImport);
    dom.debugExportButton.addEventListener("click", handleDebugExport);
    dom.debugImportInput.addEventListener("input", updateDebugImportReady);
    dom.pickDebugImportFileButton.addEventListener(
      "click",
      pickDebugImportFile,
    );
    dom.debugImportFileInput.addEventListener(
      "change",
      handleDebugImportFileChange,
    );
    dom.submitDebugImportButton.addEventListener(
      "click",
      handleDebugImport,
    );
    dom.cancelDebugImportButton.addEventListener(
      "click",
      closeDebugImport,
    );
    dom.closeDebugImportButton.addEventListener(
      "click",
      closeDebugImport,
    );
    dom.debugImportModal.addEventListener("click", (event) => {
      if (event.target === dom.debugImportModal) closeDebugImport();
    });
    dom.saveGlobalSettingsButton.addEventListener(
      "click",
      handleSaveGlobalSettings,
    );
    dom.debugModeToggle.addEventListener("change", async () => {
      state.settings.debugMode = dom.debugModeToggle.checked;
      syncDebugModeVisibility();
      try {
        await SettingsStore.save(state.settings);
      } catch (error) {
        console.error("保存调试模式失败", error);
        showToast("调试模式保存失败", "error");
      }
    });
    dom.validateSettingsButton.addEventListener("click", handleValidateSettings);
    bindApiKeyToggle(dom.settingApiKey, dom.toggleApiKey);
    bindApiKeyToggle(dom.newModelApiKey, dom.toggleNewModelApiKey);
    dom.settingProtocol.addEventListener(
      "change",
      () => handleSettingProtocolChange(true),
    );
    dom.settingOpenAIMode.addEventListener(
      "change",
      handleSettingOpenAIModeChange,
    );
    dom.settingEndpoint.addEventListener(
      "change",
      handleSettingEndpointChange,
    );
    dom.settingResponsesEndpoint.addEventListener(
      "change",
      handleSettingOpenAIModeChange,
    );
    dom.settingEndpointToggle.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleCombo(
        dom.settingEndpointMenu,
        dom.settingEndpointToggle,
        dom.settingEndpoint,
        urlComboOptions(
          dom.settingProtocol.value,
          true,
          "images",
        ),
      );
    });
    dom.settingResponsesEndpointToggle.addEventListener(
      "click",
      (event) => {
        event.stopPropagation();
        toggleCombo(
          dom.settingResponsesEndpointMenu,
          dom.settingResponsesEndpointToggle,
          dom.settingResponsesEndpoint,
          urlComboOptions(
            dom.settingProtocol.value,
            true,
            "responses",
          ),
        );
      },
    );
    dom.settingModelToggle.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleCombo(
        dom.settingModelMenu,
        dom.settingModelToggle,
        dom.settingModelId,
        modelComboOptions(
          dom.settingProtocol.value,
          dom.settingEndpoint.value.trim(),
        ),
      );
    });
    dom.settingControllerModelToggle.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleCombo(
        dom.settingControllerModelMenu,
        dom.settingControllerModelToggle,
        dom.settingControllerModel,
        controllerModelComboOptions(
          dom.settingResponsesEndpoint.value.trim(),
        ),
      );
    });
    dom.settingModelTheme.addEventListener("input", () => {
      dom.settingModelThemePreview.style.background =
        dom.settingModelTheme.value;
    });
    dom.addModelButton.addEventListener("click", openModelModal);
    dom.settingsEmptyAddModelButton.addEventListener("click", openModelModal);
    dom.generateModelEmpty.addEventListener("click", () =>
      switchView("settings"),
    );
    dom.deleteModelButton.addEventListener("click", deleteActiveModel);
    dom.newModelProtocol.addEventListener(
      "change",
      () => applyNewModelProtocolDefaults(true),
    );
    dom.newModelOpenAIMode.addEventListener(
      "change",
      handleNewModelOpenAIModeChange,
    );
    dom.newModelEndpoint.addEventListener(
      "change",
      handleNewModelEndpointChange,
    );
    dom.newModelResponsesEndpoint.addEventListener(
      "change",
      handleNewModelEndpointChange,
    );
    dom.newModelEndpointToggle.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleCombo(
        dom.newModelEndpointMenu,
        dom.newModelEndpointToggle,
        dom.newModelEndpoint,
        urlComboOptions(
          dom.newModelProtocol.value,
          true,
          "images",
        ),
      );
    });
    dom.newModelResponsesEndpointToggle.addEventListener(
      "click",
      (event) => {
        event.stopPropagation();
        toggleCombo(
          dom.newModelResponsesEndpointMenu,
          dom.newModelResponsesEndpointToggle,
          dom.newModelResponsesEndpoint,
          urlComboOptions(
            dom.newModelProtocol.value,
            true,
            "responses",
          ),
        );
      },
    );
    dom.newModelToggle.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleCombo(
        dom.newModelMenu,
        dom.newModelToggle,
        dom.newModelId,
        modelComboOptions(
          dom.newModelProtocol.value,
          dom.newModelEndpoint.value.trim(),
        ),
      );
    });
    dom.newModelControllerToggle.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleCombo(
        dom.newModelControllerMenu,
        dom.newModelControllerToggle,
        dom.newModelController,
        controllerModelComboOptions(
          dom.newModelResponsesEndpoint.value.trim(),
        ),
      );
    });
    dom.newModelId.addEventListener("change", handleNewModelIdChange);
    dom.testNewModelButton.addEventListener("click", handleNewModelTest);
    dom.newModelTheme.addEventListener("input", () => {
      dom.newModelThemePreview.style.background = dom.newModelTheme.value;
    });
    dom.closeModelModalButton.addEventListener("click", closeModelModal);
    dom.cancelModelButton.addEventListener("click", closeModelModal);
    dom.createModelButton.addEventListener("click", createModelFromModal);
    dom.modelModal.addEventListener("click", (event) => {
      if (event.target === dom.modelModal) closeModelModal();
    });
    dom.settingCustomDomains.addEventListener("blur", () => {
      dom.settingCustomDomains.value = normalizeCustomDomains(
        dom.settingCustomDomains.value,
      );
    });

    dom.sessionList.addEventListener("click", (event) => {
      const pinButton = event.target.closest("[data-pin-session]");
      if (pinButton) {
        event.stopPropagation();
        const session = sessions.togglePinned(pinButton.dataset.pinSession);
        renderSessions();
        if (session) {
          logger.info(
            session.pinned
              ? `已固定会话：${session.title}`
              : `已取消固定：${session.title}`,
          );
          showToast(session.pinned ? "已固定会话" : "已取消固定", "success");
        }
        return;
      }
      const deleteButton = event.target.closest("[data-delete-session]");
      if (deleteButton) {
        event.stopPropagation();
        deleteSessionWithUndo(deleteButton.dataset.deleteSession);
        return;
      }
      const renameTrigger = event.target.closest("[data-rename-session]");
      if (renameTrigger) {
        event.stopPropagation();
        startRenameSession(
          renameTrigger.dataset.renameSession,
          renameTrigger,
        );
        return;
      }
      const continueButton = event.target.closest("[data-continue-session]");
      if (continueButton) {
        event.stopPropagation();
        continueSession(continueButton.dataset.continueSession);
        return;
      }
      const branchButton = event.target.closest("[data-branch-turn]");
      if (branchButton) {
        event.stopPropagation();
        if (branchButton.disabled) return;
        branchFromTurn(
          branchButton.dataset.branchSession,
          branchButton.dataset.branchTurn,
        );
        return;
      }
      const previewThumb = event.target.closest("[data-preview-turn]");
      if (previewThumb) {
        event.stopPropagation();
        const card = previewThumb.closest("[data-session-id]");
        openTurnPreview(
          previewThumb.dataset.previewSession ||
            (card ? card.dataset.sessionId : ""),
          previewThumb.dataset.previewTurn,
        ).catch((error) => {
          showToast(utils.normalizeError(error), "error");
        });
        return;
      }
      const head = event.target.closest("[data-toggle-session]");
      if (head) {
        toggleSessionCard(head.dataset.toggleSession);
        return;
      }
      const card = event.target.closest("[data-session-id]");
      if (card) selectSession(card.dataset.sessionId);
    });

    dom.sessionList.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const head = event.target.closest("[data-toggle-session]");
      if (!head) return;
      event.preventDefault();
      toggleSessionCard(head.dataset.toggleSession);
    });

    dom.toggleLogButton.addEventListener("click", () => {
      setLogExpanded(!state.logExpanded);
    });
    dom.copyLogsButton.addEventListener("click", copyLogs);
    dom.clearLogsButton.addEventListener("click", clearLogs);
    dom.logResizeHandle.addEventListener("pointerdown", (event) => {
      if (!state.logExpanded) return;
      event.preventDefault();
      logResizeState = {
        startY: event.clientY,
        startHeight: state.logHeight,
      };
      dom.logDock.classList.add("is-resizing");
    });

    document.addEventListener("pointermove", handlePointerMove);
    document.addEventListener("pointerup", handlePointerUp);
    document.addEventListener("pointerdown", (event) => {
      if (!event.target.closest(".custom-select")) closeAllCustomSelects();
      if (!event.target.closest(".combo-field")) closeAllCombos();
    });
    window.addEventListener("resize", () => {
      updateSourceGridLayout();
      requestAnimationFrame(refreshAspectLayout);
      positionContextPreview();
      updateProgressPosition();
    });
  }

  async function initialize() {
    cacheDom();
    models.subscribe(() => {
      renderModelCards();
      renderSettingsForm();
      const activeModel = models.getActive();
      if (activeModel) {
        applyModelConstraints(activeModel, { resetDefaults: false });
      }
    });
    renderModeLabels();
    if (dom.appVersion) {
      dom.appVersion.textContent = `v${constants.VERSION}`;
    }
    fillSelect(dom.settingProtocol, protocolOptions(), "gemini");
    fillSelect(dom.newModelProtocol, protocolOptions(), "gemini");
    fillSelect(dom.settingOpenAIMode, constants.OPENAI_API_MODES, "auto");
    fillSelect(dom.newModelOpenAIMode, constants.OPENAI_API_MODES, "auto");
    fillSelect(dom.settingDefaultAspect, constants.ASPECT_RATIOS, "auto");
    fillSelect(dom.settingDefaultSummary, constants.THINKING_SUMMARIES, "none");
    fillSegmentGroup(dom.backgroundGroup, constants.BACKGROUNDS, "auto");
    fillSegmentGroup(dom.outputFormatGroup, constants.OUTPUT_FORMATS, "png");
    updateBackgroundAvailability();
    enhanceCustomSelects();
    renderAspectOptions();
    bindEvents();
    state.generationMode = sessions.getMode();
    updateModeButton();
    renderSources();
    requestAnimationFrame(() => {
      renderSources();
      updateModeButton();
    });
    if (typeof ResizeObserver === "function" && dom.sourceList) {
      sourceGridObserver = new ResizeObserver(updateSourceGridLayout);
      sourceGridObserver.observe(dom.sourceList);
    }

    logger.subscribe(renderLogs);
    sessions.subscribe(renderSessions);
    presets.subscribe(() => {
      renderModeLabels();
      if (dom.presetModal && !dom.presetModal.hidden) renderPresetModal();
    });

    try {
      state.settings = await SettingsStore.load();
    } catch (error) {
      console.error(error);
    }
    state.settings.outputMime = constants.OUTPUT_MIME;
    state.settings.retryCount = constants.RETRY_COUNT;
    state.settings.retryDelayMs = constants.RETRY_DELAY_MS;
    state.settings.customDomains = state.settings.customDomains || "";
    const legacyApiKey = state.settings.apiKey || "";
    if (models.fresh) {
      const applyLegacy = (id, modelId, protocol, endpoint) => {
        const model = models.getById(id);
        if (!model) return;
        if (modelId) model.modelId = modelId;
        if (protocol) model.protocol = protocol;
        if (endpoint) model.endpoint = endpoint;
      };
      applyLegacy(
        "banana",
        state.settings.model,
        state.settings.protocol,
        state.settings.endpoint,
      );
      applyLegacy("banana21", state.settings.model21);
      applyLegacy("gpt", state.settings.gptModel);
      models.persist();
    }
    await models.loadApiKeys(legacyApiKey);
    const migration = await sessions.migrateImages((dataUrl, options) =>
      assetBridge.importDataUrl(dataUrl, options),
    );
    if (migration.migrated) {
      await logger.info("旧会话图片已迁移到资产缓存", migration);
    }
    [
      "model",
      "model21",
      "gptModel",
      "endpoint",
      "protocol",
      "apiKey",
      "customHeaders",
      "modelChoice",
    ].forEach((key) => delete state.settings[key]);
    await SettingsStore.save(state.settings);
    if (state.settings.paramsVersion !== 3) {
      const initialModel = models.getActive();
      state.settings.paramsVersion = 3;
      if (initialModel) {
        state.settings.imageSize = initialModel.defaults.imageSize;
        state.settings.thinkingLevel =
          initialModel.defaults.thinkingLevel;
        state.settings.quality = initialModel.defaults.quality;
        state.settings.complexity = initialModel.defaults.complexity;
        state.settings.background = initialModel.defaults.background;
        state.settings.outputFormat = initialModel.defaults.outputFormat;
        state.settings.customOutputSize =
          initialModel.defaults.customOutputSize;
      }
      try {
        await SettingsStore.save(state.settings);
      } catch (error) {
        console.error(error);
      }
    }
    if (state.settings.autoPlaceVersion !== 2) {
      state.settings.autoPlaceVersion = 2;
      state.settings.autoPlace = true;
      try {
        await SettingsStore.save(state.settings);
      } catch (error) {
        console.error(error);
      }
    }

    renderSettingsForm();
    renderGlobalSettings();
    applySettingsToGenerate();
    state.generationMode = sessions.getMode();
    if (state.generationMode === "multi") {
      const activeSession = sessions.getActive();
      if (activeSession) {
        applySettingsSnapshot(
          sessions.getLastSettingsSnapshot(activeSession),
        );
      }
    }
    updateModeButton();
    renderSessions();
    syncActiveSessionContext();
    setLogExpanded(false);
    renderLogs();
    updatePromptCounter();
    setMode("free");
    await logger.init();
    await readDocumentContext();
    updateAspectPager();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})();
