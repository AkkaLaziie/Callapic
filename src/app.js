(function () {
  "use strict";

  const root = window.Banana;
  const constants = root.constants;
  const utils = root.utils;
  const logger = root.logger;
  const sessions = root.sessions;
  const presets = root.presets;
  const gemini = root.gemini;
  const photoshopBridge = root.photoshop;
  const SettingsStore = root.storage.SettingsStore;

  const dom = {};
  let presetEditorState = null;
  let confirmHandler = null;
  let logResizeState = null;
  let sourceGridObserver = null;
  let activeCustomSelect = null;

  const EYE_OPEN_ICON =
    '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2.8 12s3.3-5.5 9.2-5.5 9.2 5.5 9.2 5.5-3.3 5.5-9.2 5.5S2.8 12 2.8 12Z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.8" stroke="currentColor" stroke-width="1.6"/></svg>';
  const EYE_OFF_ICON =
    '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 4l16 16M9.2 6.9A9.8 9.8 0 0 1 12 6.5c5.9 0 9.2 5.5 9.2 5.5a15.7 15.7 0 0 1-3.4 3.9M14.7 18.2A9.8 9.8 0 0 1 12 17.5c-5.9 0-9.2-5.5-9.2-5.5a15.5 15.5 0 0 1 3.3-3.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M9.5 9.5a3.5 3.5 0 0 0 5 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  const state = {
    settings: Object.assign({}, constants.DEFAULT_SETTINGS),
    sources: [],
    mode: "free",
    busy: false,
    sourceLoading: "",
    generating: false,
    currentResult: null,
    documentContext: null,
    targetDocumentId: null,
    selectionBounds: null,
    selectionDocumentId: null,
    progressTimer: null,
    progressValue: 8,
    logExpanded: false,
    logHeight: 190,
    draggedSourceId: "",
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
      "thinkingLevelGroup",
      "thinkingSummariesGroup",
      "seedInput",
      "maxOutputTokensInput",
      "stopSequencesInput",
      "googleSearchToggle",
      "storeToggle",
      "autoPlaceToggle",
      "advancedPanel",
      "resultPanel",
      "resultPreview",
      "resultMeta",
      "copyResultButton",
      "thoughtBox",
      "thoughtContent",
      "progressPanel",
      "progressTitle",
      "progressDetail",
      "progressBar",
      "newSessionButton",
      "continueSessionToggle",
      "generateButton",
      "historyNewSessionButton",
      "historyClearButton",
      "currentSessionLabel",
      "sessionList",
      "settingProtocol",
      "settingEndpoint",
      "settingApiKey",
      "toggleApiKey",
      "settingModel",
      "settingGptModel",
      "settingTimeout",
      "settingDefaultAspect",
      "settingDefaultSize",
      "settingDefaultThinking",
      "settingDefaultSummary",
      "settingCustomHeaders",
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
      "toastRegion",
    ].forEach((id) => {
      dom[id] = $(id);
    });

    dom.tabButtons = Array.from(document.querySelectorAll("[data-view]"));
    dom.sourceButtons = [
      dom.addSelectionSource,
      dom.addLayerSource,
      dom.addDocumentSource,
    ].filter(Boolean);
    dom.modelOptions = Array.from(document.querySelectorAll(".model-option"));
    dom.imageSizeButtons = dom.imageSizeGroup
      ? Array.from(dom.imageSizeGroup.querySelectorAll("[data-value]"))
      : [];
    dom.thinkingLevelButtons = dom.thinkingLevelGroup
      ? Array.from(dom.thinkingLevelGroup.querySelectorAll("[data-value]"))
      : [];
    dom.thinkingSummaryButtons = dom.thinkingSummariesGroup
      ? Array.from(dom.thinkingSummariesGroup.querySelectorAll("[data-value]"))
      : [];
    dom.settingSelects = [
      dom.settingProtocol,
      dom.settingDefaultAspect,
      dom.settingDefaultSize,
      dom.settingDefaultThinking,
      dom.settingDefaultSummary,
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

  function setBusy(busy) {
    state.busy = Boolean(busy);
    if (dom.generateButton) dom.generateButton.disabled = state.busy;
    dom.sourceButtons.forEach((button) => {
      button.disabled = state.busy;
    });
    if (dom.newSessionButton) dom.newSessionButton.disabled = state.busy;
    if (dom.historyNewSessionButton) {
      dom.historyNewSessionButton.disabled = state.busy;
    }
    if (dom.historyClearButton) {
      dom.historyClearButton.disabled = state.busy;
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
    dom.progressPanel.hidden = false;
    dom.progressTitle.textContent = title || "正在生成";
    dom.progressDetail.textContent = detail || "请保持 Photoshop 打开";
    dom.progressBar.style.width = `${state.progressValue}%`;
    state.progressTimer = setInterval(() => {
      const remaining = 91 - state.progressValue;
      if (remaining <= 0) return;
      state.progressValue += Math.max(0.5, Math.min(4.5, remaining * 0.08));
      dom.progressBar.style.width = `${Math.round(state.progressValue)}%`;
    }, 500);
  }

  function updateProgress(title, detail) {
    if (title) dom.progressTitle.textContent = title;
    if (detail) dom.progressDetail.textContent = detail;
  }

  function finishProgress() {
    if (!dom.progressPanel.hidden) {
      dom.progressBar.style.width = "100%";
    }
    setTimeout(stopProgress, 220);
  }

  function stopProgress() {
    if (state.progressTimer) {
      clearInterval(state.progressTimer);
      state.progressTimer = null;
    }
    if (dom.progressPanel) {
      dom.progressPanel.hidden = true;
      dom.progressBar.style.width = "0%";
    }
  }

  function updatePromptCounter() {
    if (dom.promptCounter) {
      dom.promptCounter.textContent = `${dom.promptInput.value.length} / 12000`;
    }
    if (dom.savePresetButton) {
      dom.savePresetButton.disabled = !dom.promptInput.value.trim();
    }
  }

  function getModePresetPrompt(mode) {
    const preset = presets.getByMode(mode);
    return preset ? preset.prompt : constants.PRESET_PROMPTS[mode] || "";
  }

  function renderModeLabels() {
    if (!dom.modeGrid) return;
    Array.from(dom.modeGrid.querySelectorAll("[data-mode]")).forEach((button) => {
      const mode = constants.MODES.find((item) => item.id === button.dataset.mode);
      const preset = presets.getByMode(button.dataset.mode);
      button.textContent =
        (preset && preset.name) || (mode && mode.label) || button.dataset.mode;
    });
  }

  function setMode(mode) {
    const nextMode = constants.MODES.some((item) => item.id === mode)
      ? mode
      : "free";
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
      empty.textContent = "暂无预设";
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
    nameInput.placeholder = "预设名称（必填）";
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
      showToast("请填写预设名称", "error");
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
      showToast(`已更新预设「${name}」`, "success");
    } else {
      const created = presets.add({
        name,
        prompt,
        mode: (presetEditorState && presetEditorState.mode) || state.mode,
      });
      if (!created) {
        showToast("预设数量已达上限", "error");
        return;
      }
      showToast(`已保存预设「${name}」`, "success");
    }
    presetEditorState = null;
    renderPresetModal();
  }

  function applyPresetById(id) {
    const preset = presets.getById(id);
    if (!preset) return;
    if (constants.MODES.some((item) => item.id === preset.mode)) {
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
    showToast(`已应用预设「${preset.name}」`, "success");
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
      title: "删除预设",
      message: `确定删除预设「${preset.name}」吗？此操作不可恢复。`,
      confirmLabel: "删除",
      onConfirm: () => {
        presets.remove(id);
        showToast("预设已删除", "success");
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
        showToast(`已覆盖初始预设「${builtin.name}」`, "success");
      };
      if (presets.isNoticeDismissed()) {
        overwrite();
        return;
      }
      openConfirm({
        title: "覆盖初始预设",
        message: "即将覆盖初始预设，此操作不可恢复。是否继续？",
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
        item.className = "source-slot is-filled";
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
        image.src = `data:${source.mimeType || "image/png"};base64,${source.base64}`;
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

  function renderSettingsForm() {
    const settings = state.settings;
    setSelectValue(dom.settingProtocol, settings.protocol || "gemini");
    dom.settingEndpoint.value = settings.endpoint || "";
    dom.settingApiKey.value = settings.apiKey || "";
    dom.settingModel.value = settings.model || "";
    dom.settingGptModel.value = settings.gptModel || "";
    dom.settingTimeout.value = settings.timeoutMs || 180000;
    dom.settingCustomHeaders.value = settings.customHeaders || "{}";
    setSelectValue(dom.settingDefaultAspect, settings.aspectRatio || "auto");
    setSelectValue(dom.settingDefaultSize, settings.imageSize || "1K");
    setSelectValue(
      dom.settingDefaultThinking,
      settings.thinkingLevel || "high",
    );
    setSelectValue(
      dom.settingDefaultSummary,
      settings.thinkingSummaries || "none",
    );
  }

  function applySettingsToGenerate() {
    const settings = state.settings;
    setAspectRatio(settings.aspectRatio || "auto");
    setSegmentValue(dom.imageSizeGroup, settings.imageSize || "1K");
    setSegmentValue(dom.thinkingLevelGroup, settings.thinkingLevel || "high");
    setSegmentValue(
      dom.thinkingSummariesGroup,
      settings.thinkingSummaries || "none",
    );
    dom.seedInput.value = settings.seed || "";
    dom.maxOutputTokensInput.value = settings.maxOutputTokens || "";
    dom.stopSequencesInput.value = settings.stopSequences || "";
    dom.googleSearchToggle.checked = Boolean(settings.googleSearch);
    dom.storeToggle.checked = settings.store !== false;
    dom.autoPlaceToggle.checked = settings.autoPlace !== false;
    dom.modelOptions.forEach((option) => {
      const input = option.querySelector('input[value="banana"]');
      option.classList.toggle("is-selected", Boolean(input));
    });
  }

  function readGenerationSettings() {
    return Object.assign({}, state.settings, {
      aspectRatio:
        state.settings.aspectRatio ||
        constants.DEFAULT_SETTINGS.aspectRatio,
      imageSize: getSegmentValue(
        dom.imageSizeGroup,
        state.settings.imageSize || "1K",
      ),
      thinkingLevel: getSegmentValue(
        dom.thinkingLevelGroup,
        state.settings.thinkingLevel || "high",
      ),
      thinkingSummaries: getSegmentValue(
        dom.thinkingSummariesGroup,
        state.settings.thinkingSummaries || "none",
      ),
      seed: dom.seedInput.value.trim(),
      maxOutputTokens: dom.maxOutputTokensInput.value.trim(),
      stopSequences: dom.stopSequencesInput.value,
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
    const protocolDefaults = gemini.getProtocolDefaults(protocol);
    return Object.assign({}, state.settings, {
      protocol,
      authHeader: protocolDefaults.authHeader,
      authPrefix: protocolDefaults.authPrefix || "",
      endpoint: dom.settingEndpoint.value.trim(),
      apiKey: dom.settingApiKey.value.trim(),
      model: dom.settingModel.value.trim(),
      gptModel: dom.settingGptModel.value.trim(),
      timeoutMs: Number(dom.settingTimeout.value) || 180000,
      retryCount: constants.RETRY_COUNT,
      retryDelayMs: constants.RETRY_DELAY_MS,
      customHeaders: dom.settingCustomHeaders.value.trim() || "{}",
      aspectRatio: dom.settingDefaultAspect.value,
      imageSize: dom.settingDefaultSize.value,
      thinkingLevel: dom.settingDefaultThinking.value,
      thinkingSummaries: dom.settingDefaultSummary.value,
      outputMime: constants.OUTPUT_MIME,
    });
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
    if (state.logExpanded) {
      renderLogs();
      setTimeout(() => {
        dom.logList.scrollTop = dom.logList.scrollHeight;
      }, 0);
    }
  }

  function createSampleSessionCard() {
    const item = document.createElement("article");
    item.className = "session-item session-sample-item";

    const head = document.createElement("button");
    head.type = "button";
    head.className = "session-item-head session-sample-toggle";
    head.setAttribute("aria-expanded", "false");
    const copy = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = "多轮会话样例";
    const meta = document.createElement("small");
    meta.textContent = "5 个结果 · A / B / B2 / C / C2";
    copy.appendChild(title);
    copy.appendChild(meta);

    const badge = document.createElement("span");
    badge.className = "session-sample-badge";
    badge.textContent = "样例";
    head.appendChild(copy);
    head.appendChild(badge);
    item.appendChild(head);

    const sampleItems = [
      ["A", "doc/a.jpg", "原始轮次"],
      ["B", "doc/b.jpg", "从 A 继续"],
      ["C", "doc/c.jpg", "从 A 分叉"],
      ["B2", "doc/b2.jpg", "从 B 继续"],
      ["C2", "doc/c2.jpg", "从 C 继续"],
    ];

    const preview = document.createElement("div");
    preview.className = "session-turn-list sample-preview";
    const detail = document.createElement("div");
    detail.className = "sample-session-detail";
    detail.hidden = true;

    sampleItems.forEach(([key, src, caption]) => {
      const turn = document.createElement("figure");
      turn.className = "session-turn sample-turn";
      turn.title = `${key} · ${caption}`;
      const image = document.createElement("img");
      image.src = src;
      image.alt = `${key} · ${caption}`;
      const label = document.createElement("figcaption");
      label.textContent = key;
      turn.appendChild(image);
      turn.appendChild(label);
      preview.appendChild(turn);

      const detailRow = document.createElement("div");
      detailRow.className = "sample-detail-row";
      const detailImage = image.cloneNode(true);
      const detailCopy = document.createElement("div");
      const detailKey = document.createElement("strong");
      detailKey.textContent = key;
      const detailCaption = document.createElement("span");
      detailCaption.textContent = caption;
      detailCopy.appendChild(detailKey);
      detailCopy.appendChild(detailCaption);
      detailRow.appendChild(detailImage);
      detailRow.appendChild(detailCopy);
      detail.appendChild(detailRow);
    });

    head.addEventListener("click", () => {
      const expanded = detail.hidden;
      detail.hidden = !expanded;
      head.setAttribute("aria-expanded", expanded ? "true" : "false");
      item.classList.toggle("is-expanded", expanded);
    });
    item.appendChild(preview);
    item.appendChild(detail);
    return item;
  }


  function renderSessions() {
    const all = sessions.getAll();
    const current = sessions.getCurrent();
    dom.currentSessionLabel.textContent = current
      ? `${current.title} · ${current.turns.length} 轮`
      : "没有活动会话";
    dom.sessionList.innerHTML = "";
    dom.sessionList.appendChild(createSampleSessionCard());
    if (!all.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "暂无会话";
      dom.sessionList.appendChild(empty);
      return;
    }

    all.forEach((session) => {
      const item = document.createElement("article");
      item.className = `session-item${
        current && current.id === session.id ? " is-active" : ""
      }`;
      item.dataset.sessionId = session.id;

      const head = document.createElement("div");
      head.className = "session-item-head";
      const copy = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = session.title || "未命名会话";
      const meta = document.createElement("small");
      meta.textContent = `${session.turns.length} 轮 · ${utils.formatTime(
        session.updatedAt,
        true,
      )}`;
      copy.appendChild(title);
      copy.appendChild(meta);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "icon-button danger";
      remove.title = "删除会话";
      remove.dataset.deleteSession = session.id;
      remove.innerHTML =
        '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 7h12M9 7V4h6v3M8 10v8M12 10v8M16 10v8M6.5 7l.8 13h9.4l.8-13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      head.appendChild(copy);
      head.appendChild(remove);
      item.appendChild(head);

      const turnList = document.createElement("div");
      turnList.className = "session-turn-list";
      if (!session.turns.length) {
        const empty = document.createElement("div");
        empty.className = "session-turn-empty";
        empty.textContent = "空";
        turnList.appendChild(empty);
      } else {
        session.turns.slice(-12).forEach((turn) => {
          const turnElement = document.createElement("div");
          turnElement.className = "session-turn";
          turnElement.title = utils.truncate(turn.prompt, 120);
          if (turn.thumbnail) {
            const image = document.createElement("img");
            image.src = turn.thumbnail;
            image.alt = "历史结果";
            turnElement.appendChild(image);
          } else {
            turnElement.className += " session-turn-empty";
            turnElement.textContent = "文本";
          }
          turnList.appendChild(turnElement);
        });
      }
      item.appendChild(turnList);
      dom.sessionList.appendChild(item);
    });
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

    state.sourceLoading = kind;
    setBusy(true);
    renderSources();
    await logger.info(`开始获取参考图：${sourceKindLabel(kind)}`);
    setLogExpanded(true);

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
      showToast(`已添加 ${added.length} 张参考图`, "success");
    } catch (error) {
      await logger.error("获取参考图失败", {
        message: utils.normalizeError(error),
      });
      showToast(utils.normalizeError(error), "error");
    } finally {
      state.sourceLoading = "";
      setBusy(false);
      renderSources();
      setLogExpanded(true);
    }
  }

  function removeSource(sourceId) {
    state.sources = state.sources.filter((source) => source.id !== sourceId);
    normalizeSourceSlots();
    renderSources();
  }

  function clearSources() {
    if (!state.sources.length) return;
    state.sources = [];
    state.selectionBounds = null;
    state.selectionDocumentId = null;
    renderSources();
    logger.info("已清空参考图");
    showToast("已清空参考图", "success");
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
      const image = state.currentResult.image;
      if (navigator.clipboard?.write && window.ClipboardItem) {
        const bytes = utils.base64ToUint8Array(image.base64);
        const blob = new Blob([bytes], { type: image.mimeType });
        await navigator.clipboard.write([
          new ClipboardItem({ [image.mimeType]: blob }),
        ]);
      } else {
        const copied = await utils.copyTextToClipboard(
          `data:${image.mimeType};base64,${image.base64}`,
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
    state.targetDocumentId = null;
    state.selectionBounds = null;
    state.selectionDocumentId = null;
    dom.continueSessionToggle.checked = true;
    renderSessions();
    showToast("已创建新会话", "success");
  }

  function clearSessionHistory() {
    if (!sessions.getAll().length) {
      showToast("暂无历史会话");
      return;
    }
    openConfirm({
      title: "清空历史",
      message: "确定清空全部会话历史吗？此操作不可恢复。",
      confirmLabel: "清空",
      onConfirm: () => {
        sessions.clear();
        state.targetDocumentId = null;
        state.selectionBounds = null;
        state.selectionDocumentId = null;
        dom.continueSessionToggle.checked = true;
        renderSessions();
        logger.info("会话历史已清空");
        showToast("会话历史已清空", "success");
      },
    });
  }

  function getSourcesForTurn(session, previousInteractionId) {
    if (!previousInteractionId) return state.sources.slice();
    const sent = new Set(session?.sentSourceIds || []);
    return state.sources.filter((source) => !sent.has(source.id));
  }

  async function saveGenerationDefaults(settingsForRequest) {
    state.settings = Object.assign({}, state.settings, settingsForRequest);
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
    const mode = constants.MODES.find((item) => item.id === state.mode);
    if (!mode) {
      showToast("功能模式无效", "error");
      return;
    }

    try {
      gemini.validateSettings(settingsForRequest);
    } catch (error) {
      showToast(utils.normalizeError(error), "error");
      return;
    }

    const continueCurrent = dom.continueSessionToggle.checked;
    let activeSession = sessions.getCurrent();
    if (!continueCurrent || !activeSession) {
      activeSession = sessions.create();
    }
    const previousInteractionId = continueCurrent
      ? activeSession.lastInteractionId || ""
      : "";
    const sourcesForTurn = getSourcesForTurn(
      activeSession,
      previousInteractionId,
    );
    const selectionSources = state.sources.filter(
      (source) => source.kind === "selection" && source.selectionBounds,
    );
    const selectionSource = selectionSources[selectionSources.length - 1];
    const documentContext =
      state.documentContext || (await readDocumentContext());
    const targetDocumentId =
      selectionSource?.documentId ||
      state.targetDocumentId ||
      documentContext?.documentId ||
      null;

    state.generating = true;
    setBusy(true);
    setLogExpanded(true);
    startProgress(
      "正在生成",
      previousInteractionId ? "正在继续当前会话" : "正在上传参考图并请求模型",
    );

    try {
      await saveGenerationDefaults(settingsForRequest);
      updateProgress("请求 API", `模型：${settingsForRequest.model}`);
      const result = await gemini.generate({
        settings: settingsForRequest,
        prompt,
        sources: sourcesForTurn,
        mode: mode.id,
        modeInstruction: mode.instruction,
        previousInteractionId,
        onRetry: ({ attempt, total, delayMs }) => {
          const seconds = Math.round(delayMs / 1000);
          updateProgress(
            `等待重试 ${attempt}/${total}`,
            `${seconds} 秒后再次请求 API`,
          );
        },
      });

      updateProgress("处理返回图片", "正在读取图片尺寸");
      const dimensions = await utils.getImageDimensions(
        result.image.base64,
        result.image.mimeType,
      );
      result.image.width = dimensions.width;
      result.image.height = dimensions.height;
      state.currentResult = result;

      dom.resultPanel.hidden = false;
      dom.resultPreview.src = `data:${result.image.mimeType};base64,${result.image.base64}`;
      dom.resultMeta.textContent = `${dimensions.width}×${dimensions.height} · ${
        result.image.mimeType
      } · ${
        result.interactionId
          ? utils.truncate(result.interactionId, 18)
          : "无会话 ID"
      }`;

      if (
        ["cutout", "translucent"].includes(mode.id) &&
        result.image.mimeType !== "image/png"
      ) {
        await logger.warn("透明模式未收到 PNG，透明通道可能不可用", {
          mimeType: result.image.mimeType,
          interactionId: result.interactionId,
        });
        showToast("接口未返回 PNG，透明通道可能不可用", "error");
      }

      if (
        settingsForRequest.thinkingSummaries === "auto" &&
        result.thoughtSummaries.length
      ) {
        dom.thoughtBox.hidden = false;
        dom.thoughtContent.textContent = result.thoughtSummaries.join("\n\n");
      } else {
        dom.thoughtBox.hidden = true;
        dom.thoughtContent.textContent = "";
      }

      let placement = null;
      if (settingsForRequest.autoPlace) {
        if (targetDocumentId || documentContext?.hasDocument) {
          updateProgress("置入 Photoshop", "正在创建智能对象");
          placement = await photoshopBridge.placeImage(result.image, {
            targetDocumentId,
            fromSelection: Boolean(selectionSource),
            selectionBounds: selectionSource?.selectionBounds || null,
            selectionChannelName:
              selectionSource?.selectionChannelName || null,
          });
        } else {
          await logger.warn("未置入生成结果：当前没有可用文档");
          showToast("当前没有文档，结果仅保留在插件中", "error");
        }
      }

      await sessions.addTurn(activeSession.id, {
        prompt,
        mode: mode.id,
        interactionId: result.interactionId,
        image: result.image,
        thoughtSummaries: result.thoughtSummaries,
        usage: result.usage,
        placed: placement?.placed,
        maskApplied: placement?.maskApplied,
        maskReason: placement?.maskReason,
      });
      activeSession.sentSourceIds = Array.from(
        new Set([
          ...(activeSession.sentSourceIds || []),
          ...sourcesForTurn.map((source) => source.id),
        ]),
      );
      sessions.persist();

      finishProgress();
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
    } finally {
      state.generating = false;
      setBusy(false);
      setLogExpanded(true);
    }
  }

  async function handleSaveSettings() {
    let settings;
    try {
      settings = readSettingsForm();
      utils.parseCustomHeaders(settings.customHeaders);
      gemini.validateSettings(settings);
    } catch (error) {
      showToast(utils.normalizeError(error), "error");
      return;
    }
    try {
      state.settings = settings;
      await SettingsStore.save(state.settings);
      applySettingsToGenerate();
      await logger.info("API 设置已保存", {
        protocol: settings.protocol,
        endpoint: settings.endpoint,
        model: settings.model,
        timeoutMs: settings.timeoutMs,
        maxRetries: settings.retryCount,
        retryDelayMs: settings.retryDelayMs,
      });
      showToast("设置已保存", "success");
      setLogExpanded(true);
    } catch (error) {
      showToast(utils.normalizeError(error), "error");
    }
  }

  function handleValidateSettings() {
    try {
      const settings = readSettingsForm();
      utils.parseCustomHeaders(settings.customHeaders);
      gemini.validateSettings(settings);
      showToast("配置字段有效", "success");
    } catch (error) {
      showToast(utils.normalizeError(error), "error");
    }
  }

  function toggleApiKeyVisibility() {
    const hidden = dom.settingApiKey.type === "password";
    dom.settingApiKey.type = hidden ? "text" : "password";
    dom.toggleApiKey.innerHTML = hidden ? EYE_OFF_ICON : EYE_OPEN_ICON;
    const label = hidden ? "隐藏 API Key" : "显示 API Key";
    dom.toggleApiKey.title = label;
    dom.toggleApiKey.setAttribute("aria-label", label);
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
    }
  }

  function handlePointerUp() {
    logResizeState = null;
    dom.logDock.classList.remove("is-resizing");
  }

  function bindEvents() {
    dom.tabButtons.forEach((button) => {
      button.addEventListener("click", () => switchView(button.dataset.view));
    });

    dom.addDocumentSource.addEventListener("click", () => addSource("document"));
    dom.addLayerSource.addEventListener("click", () => addSource("layer"));
    dom.addSelectionSource.addEventListener("click", () => addSource("selection"));
    dom.clearSourcesButton.addEventListener("click", clearSources);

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
    dom.thinkingLevelGroup.addEventListener("click", (event) => {
      const button = event.target.closest("[data-value]");
      if (button) {
        setSegmentValue(dom.thinkingLevelGroup, button.dataset.value);
        state.settings.thinkingLevel = button.dataset.value;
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
      if (event.key !== "Escape") return;
      if (dom.confirmModal && !dom.confirmModal.hidden) resolveConfirm(false);
      else if (dom.presetModal && !dom.presetModal.hidden) closePresetModal();
    });

    dom.generateButton.addEventListener("click", handleGenerate);
    dom.newSessionButton.addEventListener("click", createSession);
    dom.historyNewSessionButton.addEventListener("click", createSession);
    dom.historyClearButton.addEventListener("click", clearSessionHistory);
    dom.copyResultButton.addEventListener("click", copyResultImage);
    dom.saveSettingsButton.addEventListener("click", handleSaveSettings);
    dom.validateSettingsButton.addEventListener("click", handleValidateSettings);
    dom.toggleApiKey.addEventListener("click", toggleApiKeyVisibility);

    dom.modelOptions.forEach((option) => {
      option.addEventListener("click", () => {
        const input = option.querySelector("input");
        if (input?.disabled) return;
        dom.modelOptions.forEach((item) =>
          item.classList.toggle("is-selected", item === option),
        );
      });
    });

    dom.sessionList.addEventListener("click", (event) => {
      const deleteButton = event.target.closest("[data-delete-session]");
      if (deleteButton) {
        sessions.delete(deleteButton.dataset.deleteSession);
        renderSessions();
        showToast("会话已删除");
        return;
      }
      const item = event.target.closest("[data-session-id]");
      if (item) {
        sessions.setCurrent(item.dataset.sessionId);
        renderSessions();
      }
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
    });
    window.addEventListener("resize", () => {
      updateSourceGridLayout();
      requestAnimationFrame(refreshAspectLayout);
    });
  }

  async function initialize() {
    cacheDom();
    renderModeLabels();
    if (dom.appVersion) {
      dom.appVersion.textContent = `v${constants.VERSION}`;
    }
    fillSelect(
      dom.settingProtocol,
      constants.PROTOCOLS,
      constants.DEFAULT_SETTINGS.protocol,
    );
    fillSelect(dom.settingDefaultAspect, constants.ASPECT_RATIOS, "auto");
    fillSelect(dom.settingDefaultSize, constants.IMAGE_SIZES, "1K");
    fillSelect(dom.settingDefaultThinking, constants.THINKING_LEVELS, "high");
    fillSelect(dom.settingDefaultSummary, constants.THINKING_SUMMARIES, "none");
    enhanceCustomSelects();
    renderAspectOptions();
    bindEvents();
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
    state.settings.protocol = state.settings.protocol || "gemini";
    state.settings.retryCount = constants.RETRY_COUNT;
    state.settings.retryDelayMs = constants.RETRY_DELAY_MS;

    renderSettingsForm();
    applySettingsToGenerate();
    renderSources();
    renderSessions();
    setLogExpanded(false);
    renderLogs();
    updatePromptCounter();
    setMode("free");
    await logger.init();
    await readDocumentContext();
    updateAspectPager();
  }

  document.addEventListener("DOMContentLoaded", initialize);
})();
