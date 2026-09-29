(function () {
  "use strict";

  const root = window.Banana;
  const constants = root.constants;
  const utils = root.utils;
  const logger = root.logger;
  const sessions = root.sessions;
  const gemini = root.gemini;
  const photoshopBridge = root.photoshop;
  const SettingsStore = root.storage.SettingsStore;

  const dom = {};
  const state = {
    settings: Object.assign({}, constants.DEFAULT_SETTINGS),
    sources: [],
    mode: "free",
    busy: false,
    generating: false,
    currentResult: null,
    documentContext: null,
    progressTimer: null,
    progressValue: 8,
  };

  const SOURCE_BUTTON_IDS = [
    "addDocumentSource",
    "addLayerSource",
    "addSelectionSource",
    "addLocalSource",
  ];

  function $(id) {
    return document.getElementById(id);
  }

  function cacheDom() {
    [
      "configStatus",
      "configStatusText",
      "promptInput",
      "promptCounter",
      "sourceCounter",
      "sourceList",
      "modeGrid",
      "aspectRatio",
      "imageSize",
      "thinkingLevel",
      "thinkingSummaries",
      "seedInput",
      "maxOutputTokensInput",
      "stopSequencesInput",
      "googleSearchToggle",
      "storeToggle",
      "autoPlaceToggle",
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
      "currentSessionLabel",
      "sessionList",
      "settingEndpoint",
      "settingApiKey",
      "settingAuthHeader",
      "settingAuthPrefix",
      "settingModel",
      "settingGptModel",
      "settingOutputMime",
      "settingTimeout",
      "settingDefaultAspect",
      "settingDefaultSize",
      "settingDefaultThinking",
      "settingDefaultSummary",
      "settingCustomHeaders",
      "validateSettingsButton",
      "saveSettingsButton",
      "logCount",
      "logList",
      "copyLogsButton",
      "clearLogsButton",
      "toastRegion",
    ].forEach((id) => {
      dom[id] = $(id);
    });
    dom.tabButtons = Array.from(document.querySelectorAll("[data-view]"));
    dom.sourceButtons = SOURCE_BUTTON_IDS.map((id) => $(id)).filter(Boolean);
    dom.modelOptions = Array.from(document.querySelectorAll(".model-option"));
  }

  function fillSelect(select, options, selectedValue) {
    select.innerHTML = "";
    options.forEach((option) => {
      const element = document.createElement("option");
      element.value = option.value;
      element.textContent = option.label;
      if (option.value === selectedValue) element.selected = true;
      select.appendChild(element);
    });
  }

  function setSelectValue(select, value) {
    const option = Array.from(select.options).find(
      (item) => item.value === value,
    );
    if (option) select.value = value;
  }

  function updateStatus() {
    const ready = Boolean(
      state.settings.apiKey &&
        state.settings.endpoint &&
        state.settings.model,
    );
    dom.configStatus.classList.toggle("is-ready", ready);
    dom.configStatus.classList.toggle("is-error", false);
    dom.configStatusText.textContent = ready ? "已配置" : "未配置";
  }

  function showToast(message, type) {
    const toast = document.createElement("div");
    toast.className = `toast${type ? ` is-${type}` : ""}`;
    toast.textContent = message;
    dom.toastRegion.appendChild(toast);
    setTimeout(() => toast.remove(), 3600);
  }

  function setBusy(busy) {
    state.busy = busy;
    dom.generateButton.disabled = busy;
    dom.sourceButtons.forEach((button) => {
      button.disabled = busy;
    });
    dom.newSessionButton.disabled = busy;
    dom.historyNewSessionButton.disabled = busy;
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
    dom.progressPanel.hidden = true;
    dom.progressBar.style.width = "0%";
  }

  function updatePromptCounter() {
    dom.promptCounter.textContent = `${dom.promptInput.value.length} / 12000`;
  }

  function setMode(mode) {
    const nextMode = constants.MODES.some((item) => item.id === mode)
      ? mode
      : "free";
    const previousPreset = constants.PRESET_PROMPTS[state.mode] || "";
    const nextPreset = constants.PRESET_PROMPTS[nextMode] || "";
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

  function renderSources() {
    dom.sourceCounter.textContent = `${state.sources.length} / ${constants.MAX_SOURCES}`;
    dom.sourceList.innerHTML = "";
    if (!state.sources.length) {
      const empty = document.createElement("div");
      empty.className = "source-empty";
      empty.textContent = "可添加当前文档、图层、选区或本地图片";
      dom.sourceList.appendChild(empty);
      return;
    }

    state.sources.forEach((source) => {
      const item = document.createElement("article");
      item.className = "source-item";
      item.dataset.sourceId = source.id;

      const thumb = document.createElement("div");
      thumb.className = "source-thumb";
      const image = document.createElement("img");
      image.alt = source.label || "参考图";
      image.src = `data:${source.mimeType || "image/png"};base64,${source.base64}`;
      thumb.appendChild(image);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "source-remove";
      remove.dataset.removeSource = source.id;
      remove.title = "移除";
      remove.innerHTML =
        '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

      const copy = document.createElement("div");
      copy.className = "source-copy";
      const title = document.createElement("strong");
      title.textContent = source.label || "参考图";
      const meta = document.createElement("small");
      meta.textContent = `${source.width || "?"}×${source.height || "?"} · ${
        source.kind === "document"
          ? "文档"
          : source.kind === "layer"
            ? "图层"
            : source.kind === "selection"
              ? "选区"
              : "文件"
      }`;
      copy.appendChild(title);
      copy.appendChild(meta);

      item.appendChild(thumb);
      item.appendChild(remove);
      item.appendChild(copy);
      dom.sourceList.appendChild(item);
    });
  }

  function renderSettingsForm() {
    const settings = state.settings;
    dom.settingEndpoint.value = settings.endpoint || "";
    dom.settingApiKey.value = settings.apiKey || "";
    dom.settingAuthHeader.value = settings.authHeader || "";
    dom.settingAuthPrefix.value = settings.authPrefix || "";
    dom.settingModel.value = settings.model || "";
    dom.settingGptModel.value = settings.gptModel || "";
    dom.settingOutputMime.value = settings.outputMime || "image/png";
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
    setSelectValue(dom.aspectRatio, settings.aspectRatio || "auto");
    setSelectValue(dom.imageSize, settings.imageSize || "1K");
    setSelectValue(dom.thinkingLevel, settings.thinkingLevel || "high");
    setSelectValue(
      dom.thinkingSummaries,
      settings.thinkingSummaries || "none",
    );
    dom.seedInput.value = settings.seed || "";
    dom.maxOutputTokensInput.value = settings.maxOutputTokens || "";
    dom.stopSequencesInput.value = settings.stopSequences || "";
    dom.googleSearchToggle.checked = Boolean(settings.googleSearch);
    dom.storeToggle.checked = settings.store !== false;
    dom.autoPlaceToggle.checked = settings.autoPlace !== false;
  }

  function readGenerationSettings() {
    return Object.assign({}, state.settings, {
      aspectRatio: dom.aspectRatio.value,
      imageSize: dom.imageSize.value,
      thinkingLevel: dom.thinkingLevel.value,
      thinkingSummaries: dom.thinkingSummaries.value,
      seed: dom.seedInput.value.trim(),
      maxOutputTokens: dom.maxOutputTokensInput.value.trim(),
      stopSequences: dom.stopSequencesInput.value,
      googleSearch: dom.googleSearchToggle.checked,
      store: dom.storeToggle.checked,
      autoPlace: dom.autoPlaceToggle.checked,
    });
  }

  function readSettingsForm() {
    return Object.assign({}, state.settings, {
      endpoint: dom.settingEndpoint.value.trim(),
      apiKey: dom.settingApiKey.value.trim(),
      authHeader: dom.settingAuthHeader.value.trim(),
      authPrefix: dom.settingAuthPrefix.value,
      model: dom.settingModel.value.trim(),
      gptModel: dom.settingGptModel.value.trim(),
      outputMime: dom.settingOutputMime.value,
      timeoutMs: Number(dom.settingTimeout.value) || 180000,
      customHeaders: dom.settingCustomHeaders.value.trim() || "{}",
      aspectRatio: dom.settingDefaultAspect.value,
      imageSize: dom.settingDefaultSize.value,
      thinkingLevel: dom.settingDefaultThinking.value,
      thinkingSummaries: dom.settingDefaultSummary.value,
    });
  }

  function renderLogs(entries) {
    const logs = entries || logger.getAll();
    dom.logCount.textContent = `${logs.length} 条`;
    dom.logList.innerHTML = "";
    if (!logs.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "暂无日志";
      dom.logList.appendChild(empty);
      return;
    }

    logs.slice(0, 300).forEach((entry) => {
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

  function renderSessions() {
    const all = sessions.getAll();
    const current = sessions.getCurrent();
    dom.currentSessionLabel.textContent = current
      ? `${current.title} · ${current.turns.length} 轮`
      : "没有活动会话";
    dom.sessionList.innerHTML = "";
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
    if (viewName === "sessions") renderSessions();
    if (viewName === "settings") renderSettingsForm();
    if (viewName === "logs") renderLogs();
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
    setBusy(true);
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
        showToast(`已达到 ${constants.MAX_SOURCES} 张上限，仅添加前 ${remaining} 张`);
      }
      if (!added.length) {
        showToast("未选择图片");
        return;
      }
      normalizedSourceSelection(added);
      state.sources.push(...added);
      renderSources();
      showToast(`已添加 ${added.length} 张参考图`, "success");
    } catch (error) {
      await logger.error("添加参考图失败", error.message || error);
      showToast(utils.normalizeError(error), "error");
    } finally {
      setBusy(false);
    }
  }

  function normalizedSourceSelection(sources) {
    sources.forEach((source) => {
      if (source.kind === "selection" && source.selectionBounds) {
        state.selectionBounds = source.selectionBounds;
        state.selectionDocumentId = source.documentId;
      }
      if (source.documentId && !state.targetDocumentId) {
        state.targetDocumentId = source.documentId;
      }
    });
  }

  function removeSource(sourceId) {
    state.sources = state.sources.filter((source) => source.id !== sourceId);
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
    renderSessions();
    dom.continueSessionToggle.checked = true;
    showToast("已创建新会话", "success");
  }

  function getSourcesForTurn(session, previousInteractionId) {
    if (!previousInteractionId) return state.sources.slice();
    const sent = new Set(session.sentSourceIds || []);
    return state.sources.filter((source) => !sent.has(source.id));
  }

  async function saveGenerationDefaults(settingsForRequest) {
    state.settings = Object.assign({}, state.settings, settingsForRequest);
    await SettingsStore.save(state.settings);
    updateStatus();
  }

  async function handleGenerate() {
    if (state.busy || state.generating) return;
    const prompt = dom.promptInput.value.trim();
    if (!prompt) {
      showToast("请输入提示词", "error");
      dom.promptInput.focus();
      return;
    }

    let settingsForRequest = readGenerationSettings();
    const mode = constants.MODES.find((item) => item.id === state.mode);
    if (!mode) {
      showToast("功能模式无效", "error");
      return;
    }
    if (["cutout", "translucent"].includes(mode.id)) {
      settingsForRequest.outputMime = "image/png";
    }

    try {
      gemini.validateSettings(settingsForRequest);
    } catch (error) {
      showToast(utils.normalizeError(error), "error");
      return;
    }

    const session = sessions.ensureCurrent();
    const previousInteractionId = dom.continueSessionToggle.checked
      ? session.lastInteractionId
      : "";
    if (!dom.continueSessionToggle.checked) {
      sessions.create();
    }
    const activeSession = sessions.getCurrent();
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
      } · ${result.interactionId ? utils.truncate(result.interactionId, 18) : "无会话 ID"}`;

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
      await logger.error("生成失败", error.message || error);
      dom.configStatus.classList.add("is-error");
      showToast(utils.normalizeError(error), "error");
    } finally {
      state.generating = false;
      setBusy(false);
      updateStatus();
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
      updateStatus();
      await logger.info("API 设置已保存", {
        endpoint: settings.endpoint,
        model: settings.model,
        outputMime: settings.outputMime,
      });
      showToast("设置已保存", "success");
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

  async function copyLogs() {
    try {
      const text = logger.serialize();
      const copied = await utils.copyTextToClipboard(text);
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

  function bindEvents() {
    dom.tabButtons.forEach((button) => {
      button.addEventListener("click", () => switchView(button.dataset.view));
    });

    const sourceActions = {
      addDocumentSource: "document",
      addLayerSource: "layer",
      addSelectionSource: "selection",
      addLocalSource: "file",
    };
    Object.keys(sourceActions).forEach((id) => {
      const button = $(id);
      if (button) {
        button.addEventListener("click", () => addSource(sourceActions[id]));
      }
    });

    dom.sourceList.addEventListener("click", (event) => {
      const button = event.target.closest("[data-remove-source]");
      if (button) removeSource(button.dataset.removeSource);
    });

    dom.modeGrid.addEventListener("click", (event) => {
      const button = event.target.closest("[data-mode]");
      if (button) setMode(button.dataset.mode);
    });

    dom.promptInput.addEventListener("input", updatePromptCounter);
    dom.generateButton.addEventListener("click", handleGenerate);
    dom.newSessionButton.addEventListener("click", createSession);
    dom.historyNewSessionButton.addEventListener("click", createSession);
    dom.copyResultButton.addEventListener("click", copyResultImage);
    dom.saveSettingsButton.addEventListener("click", handleSaveSettings);
    dom.validateSettingsButton.addEventListener("click", handleValidateSettings);
    dom.copyLogsButton.addEventListener("click", copyLogs);
    dom.clearLogsButton.addEventListener("click", clearLogs);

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

    dom.modelOptions.forEach((option) => {
      option.addEventListener("click", () => {
        const input = option.querySelector("input");
        if (input.disabled) return;
        dom.modelOptions.forEach((item) =>
          item.classList.toggle("is-selected", item === option),
        );
      });
    });
  }

  async function initialize() {
    cacheDom();
    fillSelect(dom.settingDefaultAspect, constants.ASPECT_RATIOS, "auto");
    fillSelect(dom.settingDefaultSize, constants.IMAGE_SIZES, "1K");
    fillSelect(dom.settingDefaultThinking, constants.THINKING_LEVELS, "high");
    fillSelect(dom.settingDefaultSummary, constants.THINKING_SUMMARIES, "none");
    bindEvents();

    logger.subscribe(renderLogs);
    sessions.subscribe(renderSessions);

    try {
      state.settings = await SettingsStore.load();
    } catch (error) {
      console.error(error);
    }
    applySettingsToGenerate();
    renderSettingsForm();
    updateStatus();
    renderSources();
    renderSessions();
    renderLogs();
    updatePromptCounter();
    setMode("free");
    await logger.init();
    await readDocumentContext();
  }

  document.addEventListener("DOMContentLoaded", initialize);
})();
