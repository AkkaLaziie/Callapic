// Headless Chrome DOM/interaction harness for the Callapic panel.
// Usage: node scripts/headless-check.mjs
// Requires a local Chrome install; uses the DevTools protocol over Node's
// built-in WebSocket, so it has no npm dependencies.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CHROME =
  process.env.CHROME_PATH ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = Number(
  process.env.CDP_PORT || 9000 + Math.floor(Math.random() * 900),
);
const PAGE_URL =
  process.env.PAGE_URL || "file:///D:/ps-ai-plugin/index.html";
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "laziie-cdp-"));

const BROWSER_TEST = String.raw`
(async () => {
  const results = [];
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const $ = (id) => document.getElementById(id);
  const record = (name, ok, extra) =>
    results.push({
      name,
      ok: Boolean(ok),
      extra: extra === undefined ? "" : String(extra),
    });
  const click = (element) => {
    if (!element) return false;
    element.click();
    return true;
  };
  const navTo = (view) => {
    const button = document.querySelector('[data-view="' + view + '"]');
    click(button);
  };
  const appReady = () => {
    const app = window.Laziie;
    if (!app?.constants || !app.models || !$("appVersion")) return false;
    const versionReady =
      $("appVersion").textContent.trim() === "v" + app.constants.VERSION;
    const modelsReady = app.models.getAll().length
      ? Boolean(document.querySelector("#modelGrid .model-option"))
      : $("generateModelEmpty").hidden === false;
    return versionReady && modelsReady;
  };

  for (let i = 0; i < 80; i += 1) {
    if (appReady()) break;
    await wait(100);
  }
  record("panel booted", Boolean(window.Laziie && $("sessionModeButton")));
  record(
    "version is v0.2.7",
    $("appVersion").textContent.trim() === "v0.2.7",
    $("appVersion").textContent.trim(),
  );

  localStorage.clear();
  const B = window.Laziie;
  record(
    "fresh install starts without models",
    B.models.getAll().length === 0 &&
      $("modelGrid").children.length === 0 &&
      $("generateModelEmpty").hidden === false &&
      $("generateButton").disabled === true,
  );
  navTo("settings");
  await wait(60);
  record(
    "settings page shows add-model empty state",
    $("settingsModelEmpty").hidden === false &&
      $("modelSettingsGrid").hidden === true &&
      Boolean($("settingsEmptyAddModelButton")),
  );
  const settingsViewBox = $("view-settings").getBoundingClientRect();
  const emptyStateBox = $("settingsModelEmpty").getBoundingClientRect();
  record(
    "settings empty state keeps equal side margins",
    Math.abs(emptyStateBox.left - settingsViewBox.left - 12) < 1 &&
      Math.abs(settingsViewBox.right - emptyStateBox.right - 12) < 1,
    Math.round(emptyStateBox.left - settingsViewBox.left) +
      "/" +
      Math.round(settingsViewBox.right - emptyStateBox.right),
  );
  navTo("generate");
  B.constants.DEFAULT_MODELS.forEach((model) => {
    B.models.add(JSON.parse(JSON.stringify(model)));
  });
  B.models.setActive("gpt26");
  B.models.setSettingsActive("gpt26");
  await wait(80);
  record(
    "constants version matches file",
    B.constants.VERSION === "0.2.7",
    B.constants.VERSION,
  );
  record(
    "selection bounds normalize Photoshop underscore fields",
    (() => {
      const bounds = B.utils.clampSelectionBounds(
        { _left: 4.2, _top: 5.8, _right: 20.1, _bottom: 30.9 },
        40,
        40,
      );
      return (
        bounds?.left === 4 &&
        bounds?.top === 5 &&
        bounds?.right === 21 &&
        bounds?.bottom === 31
      );
    })(),
  );
  const secureBytes = new TextEncoder().encode("key-测试");
  record(
    "secure storage decodes typed arrays",
    B.storage.normalizeSecureValue(secureBytes) === "key-测试",
  );
  record(
    "secure storage decodes numeric bridge objects",
    B.storage.normalizeSecureValue(
      Object.fromEntries(
        Array.from(secureBytes, (value, index) => [String(index), value]),
      ),
    ) === "key-测试",
  );
  record(
    "session state storage key present",
    Boolean(B.constants.STORAGE_KEYS.sessionState),
  );
  B.sessions.clear();
  const modeLabelNow = () =>
    $("sessionModeLabel") ? $("sessionModeLabel").textContent.trim() : "";
  record(
    "mode label carries the 模式 suffix",
    modeLabelNow().endsWith("模式"),
    modeLabelNow(),
  );
  record(
    "mode content centred",
    getComputedStyle($("sessionModeButton")).justifyContent === "center",
  );
  record(
    "initial reference slots are rendered",
    document.querySelectorAll("#sourceList .source-slot").length === 5,
  );
  record(
    "mode button shows a known label",
    modeLabelNow() === "单次指令模式" || modeLabelNow() === "多轮迭代模式",
    modeLabelNow(),
  );
  const firstLabel = modeLabelNow();
  click($("sessionModeButton"));
  await wait(30);
  record(
    "mode button toggles label",
    modeLabelNow() !== firstLabel,
    firstLabel + " -> " + modeLabelNow(),
  );

  if (modeLabelNow() !== "单次指令模式") {
    click($("sessionModeButton"));
    await wait(30);
  }
  record(
    "reached single mode",
    modeLabelNow() === "单次指令模式",
    modeLabelNow(),
  );
  record(
    "auto OpenAI mode shows the API slider with Image selected in single mode",
    !$("apiModeSlider").hidden &&
      document
        .querySelector('[data-api-mode="images"]')
        .classList.contains("is-selected"),
  );
  const sliderStyle = getComputedStyle($("apiModeSlider"));
  const selectedSliderStyle = getComputedStyle(
    document.querySelector('[data-api-mode="images"]'),
  );
  const sliderButtons = Array.from(
    $("apiModeSlider").querySelectorAll("[data-api-mode]"),
  );
  const sessionButtonBox = $("sessionModeButton").getBoundingClientRect();
  const sliderBox = $("apiModeSlider").getBoundingClientRect();
  const generateButtonBox = $("generateButton").getBoundingClientRect();
  const lastSliderButtonBox =
    sliderButtons[sliderButtons.length - 1].getBoundingClientRect();
  const sliderTrailingSpace =
    sliderBox.right -
    lastSliderButtonBox.right -
    parseFloat(sliderStyle.paddingRight) -
    parseFloat(sliderStyle.borderRightWidth);
  record(
    "API slider uses a 9px outer frame with unchanged button corners",
    sliderStyle.borderRadius === "9px" &&
      selectedSliderStyle.borderRadius === "6px" &&
      selectedSliderStyle.backgroundColor === "rgb(218, 218, 218)",
    sliderStyle.borderRadius +
      "/" +
      selectedSliderStyle.borderRadius +
      "/" +
      selectedSliderStyle.backgroundColor,
  );
  record(
    "API slider keeps responsive flex shrinking",
    sliderStyle.flexShrink === "4" &&
      sliderStyle.flexBasis === "auto" &&
      sliderStyle.maxWidth === "184px",
    sliderStyle.flexShrink +
      "/" +
      sliderStyle.flexBasis +
      "/" +
      sliderStyle.maxWidth,
  );
  record(
    "API slider has no trailing empty segment",
    Math.abs(sliderTrailingSpace) < 1,
    sliderTrailingSpace.toFixed(2) + "px",
  );
  const naturalSliderButtonWidths = sliderButtons.map(
    (button) => button.getBoundingClientRect().width,
  );
  $("apiModeSlider").style.width = "120px";
  const narrowSliderBox = $("apiModeSlider").getBoundingClientRect();
  const narrowSliderButtonBoxes = sliderButtons.map((button) =>
    button.getBoundingClientRect(),
  );
  record(
    "API slider shrinks text-sized options together when space is tight",
    naturalSliderButtonWidths[0] > naturalSliderButtonWidths[1] + 1 &&
      narrowSliderButtonBoxes[0].width < naturalSliderButtonWidths[0] &&
      narrowSliderButtonBoxes[1].width < naturalSliderButtonWidths[1] &&
      Math.abs(
        narrowSliderButtonBoxes[0].width -
          narrowSliderButtonBoxes[1].width,
      ) > 1 &&
      narrowSliderButtonBoxes[1].right <= narrowSliderBox.right - 3,
    naturalSliderButtonWidths.map((width) => Math.round(width)).join("/") +
      " -> " +
      narrowSliderButtonBoxes
        .map((box) => Math.round(box.width))
        .join("/"),
  );
  $("apiModeSlider").style.removeProperty("width");
  record(
    "API slider fits beside the session button without covering Generate",
    sliderBox.left >= sessionButtonBox.right - 1 &&
      sliderBox.right <= generateButtonBox.left + 1 &&
      sliderButtons[0].getBoundingClientRect().width >
        sliderButtons[1].getBoundingClientRect().width + 1,
    Math.round(sliderBox.left) +
      "-" +
      Math.round(sliderBox.right) +
      " / " +
      Math.round(generateButtonBox.left),
  );
  click(document.querySelector('[data-api-mode="responses"]'));
  await wait(40);
  record(
    "dock API slider can force Responses API",
    document
      .querySelector('[data-api-mode="responses"]')
      .classList.contains("is-selected"),
  );
  click($("sessionModeButton"));
  await wait(40);
  record(
    "session mode change clears the dock API override",
    modeLabelNow() === "多轮迭代模式" &&
      document
        .querySelector('[data-api-mode="responses"]')
        .classList.contains("is-selected"),
  );
  click($("sessionModeButton"));
  await wait(40);
  const gpt26ModeForSlider = B.models.getById("gpt26").openaiApiMode;
  B.models.getById("gpt26").openaiApiMode = "images";
  click(document.querySelector('#modelGrid [data-model="gpt26"]'));
  await wait(40);
  record(
    "Images-only mode hides the dock API slider and stays single",
    $("apiModeSlider").hidden &&
      modeLabelNow() === "单次指令模式",
  );
  B.models.getById("gpt26").openaiApiMode = gpt26ModeForSlider;
  click(document.querySelector('#modelGrid [data-model="gpt26"]'));
  await wait(40);
  record(
    "generate keeps an 84px base",
    Math.round($("generateButton").getBoundingClientRect().width) === 84,
    "width=" + Math.round($("generateButton").getBoundingClientRect().width),
  );
  record(
    "generate keeps its heavier label",
    getComputedStyle($("generateButton")).fontWeight === "750",
    getComputedStyle($("generateButton")).fontWeight,
  );
  record(
    "generate min width is 55px",
    getComputedStyle($("generateButton")).minWidth === "55px",
    getComputedStyle($("generateButton")).minWidth,
  );
  const modeRect = $("sessionModeButton").getBoundingClientRect();
  record(
    "mode button is 95 x 30",
    Math.round(modeRect.width) === 95 && Math.round(modeRect.height) === 30,
    Math.round(modeRect.width) + "x" + Math.round(modeRect.height),
  );
  record("single mode hides context hint", $("contextHint").hidden === true);

  click($("sessionModeButton"));
  await wait(30);
  record("reached multi mode", modeLabelNow() === "多轮迭代模式", modeLabelNow());

  // Theme + model options.
  record(
    "theme accent is #9bb6ff",
    getComputedStyle(document.documentElement)
      .getPropertyValue("--accent")
      .trim() === "#9bb6ff",
  );
  const brandMark = document.querySelector(".brand-mark");
  record(
    "brand mark uses icon.svg",
    brandMark?.tagName === "IMG" &&
      brandMark.getAttribute("src") === "assets/icon.svg" &&
      brandMark.complete &&
      brandMark.naturalWidth > 0,
    brandMark?.getAttribute("src"),
  );
  const themeSurface = (name) => {
    const hex = getComputedStyle(document.documentElement)
      .getPropertyValue(name)
      .trim()
      .replace("#", "");
    const channels = [0, 2, 4].map((offset) =>
      parseInt(hex.slice(offset, offset + 2), 16),
    );
    return {
      channels,
      lightness:
        0.299 * channels[0] + 0.587 * channels[1] + 0.114 * channels[2],
    };
  };
  const surfaceBase = themeSurface("--bg");
  const surfaceElevated = themeSurface("--bg-elevated");
  const surfaceModal = themeSurface("--bg-modal");
  const surfaceSoft = themeSurface("--bg-soft");
  const surfaceSoftHover = themeSurface("--bg-soft-hover");
  record(
    "background hierarchy follows the workspace palette",
    surfaceModal.lightness < surfaceBase.lightness &&
      surfaceBase.lightness < surfaceSoft.lightness &&
      surfaceSoft.lightness < surfaceElevated.lightness &&
      surfaceElevated.lightness < surfaceSoftHover.lightness &&
      getComputedStyle(document.querySelector(".modal-card"))
        .backgroundColor === "rgb(35, 36, 41)",
  );
  record(
    "theme cyan uses #6ac9fc",
    getComputedStyle(document.documentElement)
      .getPropertyValue("--info")
      .trim() === "#6ac9fc" &&
      getComputedStyle(
        document.querySelector("#modeGrid .mode-button.is-selected"),
      ).borderTopColor === "rgb(106, 201, 252)",
  );
  const managePresetHoverRule = Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .find((rule) => rule.selectorText === ".feature-manage-button:hover");
  record(
    "manage presets matches button text colors",
    getComputedStyle($("managePresetsButton")).color === "rgb(194, 197, 207)" &&
      Boolean(managePresetHoverRule) &&
      managePresetHoverRule.style.color === "var(--text-bright)",
  );
  record(
    "quality label uses the combined wording",
    $("thinkingLevelLabel").textContent.trim() === "质量/精细度",
  );
  record(
    "generation progress floats above the dock",
    getComputedStyle($("progressPanel")).position === "fixed" &&
      getComputedStyle(
        $("progressPanel").querySelector(".progress-track span"),
      ).transitionTimingFunction === "linear",
  );
  const panelContextMenu = new MouseEvent("contextmenu", {
    bubbles: true,
    cancelable: true,
  });
  $("mainContent").dispatchEvent(panelContextMenu);
  record(
    "panel suppresses the default webview context menu",
    panelContextMenu.defaultPrevented,
  );
  record("auto place defaults on", $("autoPlaceToggle").checked);
  const modelCard = (id) =>
    document.querySelector('#modelGrid [data-model="' + id + '"]');
  let bananaOption = modelCard("banana");
  let banana21Option = modelCard("banana21");
  let gptOption = modelCard("gpt");
  const gpt26Option = modelCard("gpt26");
  const size512 = $("imageSizeGroup").querySelector('[data-value="512"]');
  const mediumButton = $("thinkingLevelGroup").querySelector(
    '[data-value="medium"]',
  );
  record(
    "GPT 2.6 is selected with auto size by default",
    gpt26Option.classList.contains("is-selected") &&
      $("imageSizeGroup")
        .querySelector('[data-value="auto"]')
        .classList.contains("is-selected") &&
      $("complexityRow").hidden === false,
  );
  const sizeParameterRow = $("imageSizeGroup").closest(".parameter-row");
  const formatParameterRow = $("outputFormatRow");
  const backgroundParameterRow = $("backgroundRow");
  const thinkingParameterRow = $("thinkingLevelRow");
  record(
    "GPT format and background follow size in normal parameters",
    sizeParameterRow.nextElementSibling === formatParameterRow &&
      formatParameterRow.nextElementSibling === backgroundParameterRow &&
      backgroundParameterRow.nextElementSibling === thinkingParameterRow &&
      !formatParameterRow.closest(".advanced-panel") &&
      !backgroundParameterRow.closest(".advanced-panel"),
  );
  const outputFormatButtons = Array.from(
    $("outputFormatGroup").querySelectorAll("[data-value]"),
  );
  const backgroundButtons = Array.from(
    $("backgroundGroup").querySelectorAll("[data-value]"),
  );
  record(
    "format and background use horizontal segment controls",
    getComputedStyle($("outputFormatGroup")).display === "flex" &&
      getComputedStyle($("backgroundGroup")).display === "flex" &&
      outputFormatButtons.length === 3 &&
      backgroundButtons.length === 3 &&
      !formatParameterRow.querySelector("select") &&
      !backgroundParameterRow.querySelector("select"),
    outputFormatButtons.map((button) => button.textContent).join(",") +
      " / " +
      backgroundButtons.map((button) => button.textContent).join(","),
  );
  click(
    $("outputFormatGroup").querySelector('[data-value="jpeg"]'),
  );
  await wait(40);
  record(
    "JPEG disables all background choices",
    backgroundButtons.every((button) => button.disabled),
  );
  click($("outputFormatGroup").querySelector('[data-value="png"]'));
  await wait(40);
  record(
    "switching back to PNG enables background choices",
    backgroundButtons.every((button) => !button.disabled),
  );
  const maskPreviewElement = $("maskPanel").querySelector(".mask-preview");
  const maskPreviewStyle = getComputedStyle(maskPreviewElement);
  const maskPreviewRule = Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .find((rule) => rule.selectorText === ".mask-preview");
  record(
    "mask preview defaults to 160px with a 320px maximum",
    maskPreviewRule?.style.height === "auto" &&
      maskPreviewStyle.minHeight === "160px" &&
      maskPreviewStyle.maxHeight === "320px" &&
      maskPreviewStyle.backgroundColor === "rgb(39, 39, 40)" &&
      maskPreviewStyle.backgroundImage === "none",
    maskPreviewStyle.height +
      "/" +
      maskPreviewStyle.maxHeight +
      "/" +
      maskPreviewStyle.backgroundColor,
  );
  const customSizeField = $("customOutputSizeInput").closest(".field");
  const customSizeGrid = customSizeField.closest(".parameter-grid");
  record(
    "custom output size uses a half-width field",
    Boolean(customSizeGrid) && !customSizeField.classList.contains("field-full"),
  );
  record(
    "mask toggle is available for GPT-Image with the required tooltip",
    !$("maskToggle").disabled &&
      document
        .querySelector(".source-mask-control .field-help")
        .getAttribute("data-tooltip") === "仅 GPT-Image 模型支持",
  );
  const maskHelp = document.querySelector(
    ".source-mask-control .field-help",
  );
  const maskHelpStyle = getComputedStyle(maskHelp, "::after");
  click(maskHelp);
  maskHelp.dispatchEvent(new MouseEvent("mouseenter"));
  await wait(160);
  maskHelp.dispatchEvent(new MouseEvent("mouseleave"));
  await wait(160);
  record(
    "tooltip hugs its content and does not persist after click",
    parseFloat(maskHelpStyle.width) < 220 &&
      getComputedStyle(maskHelp, "::after").opacity === "0",
    maskHelpStyle.width + "/" + getComputedStyle(maskHelp, "::after").opacity,
  );
  click(bananaOption);
  await wait(80);
  bananaOption = modelCard("banana");
  gptOption = modelCard("gpt");
  record(
    "banana keeps 512 and hides medium",
    bananaOption.classList.contains("is-selected") &&
      !size512.hidden &&
      mediumButton.hidden,
  );
  record(
    "mask toggle disables for non GPT-Image models",
    $("maskToggle").disabled && $("maskPanel").hidden,
  );
  record(
    "selected banana icon uses #d9d182",
    getComputedStyle(bananaOption.querySelector(".model-icon"))
      .backgroundColor === "rgb(217, 209, 130)",
  );
  record(
    "unselected icon is slightly darker than its accent",
    getComputedStyle(gptOption.querySelector(".model-icon")).backgroundColor ===
      "rgb(61, 93, 213)" &&
      getComputedStyle(gptOption)
        .getPropertyValue("--model-accent")
        .trim() === "#4467ed",
  );
  record(
    "model icons use the 香蕉 labels",
    bananaOption.querySelector(".model-icon").textContent.trim() === "香蕉 2" &&
      banana21Option.querySelector(".model-icon").textContent.trim() ===
        "香蕉 2.1",
  );
  record(
    "banana defaults to 512 and minimal",
    $("imageSizeGroup")
      .querySelector('[data-value="512"]')
      .classList.contains("is-selected") &&
      $("thinkingLevelGroup")
        .querySelector('[data-value="minimal"]')
        .classList.contains("is-selected"),
  );
  record(
    "model tabs render",
    document.querySelectorAll("#modelTabs .model-tab").length === 4,
  );
  record(
    "model cards and tabs follow the stored model order",
    $("modelGrid").firstElementChild.dataset.model === "banana" &&
      $("modelTabs").firstElementChild.dataset.modelTab === "banana",
  );
  record(
    "model tabs wrap horizontally without a scrollbar",
    getComputedStyle($("modelTabs")).flexWrap === "wrap" &&
      getComputedStyle($("modelTabs")).overflowX === "visible",
  );
  const dragModelTab = async (sourceId, targetId) => {
    const source = document.querySelector(
      '[data-model-tab="' + sourceId + '"]',
    );
    const target = document.querySelector(
      '[data-model-tab="' + targetId + '"]',
    );
    const dataTransfer = new DataTransfer();
    source.dispatchEvent(
      new DragEvent("dragstart", {
        bubbles: true,
        cancelable: true,
        dataTransfer,
      }),
    );
    target.dispatchEvent(
      new DragEvent("drop", {
        bubbles: true,
        cancelable: true,
        dataTransfer,
      }),
    );
    await wait(80);
  };
  await dragModelTab("banana21", "gpt");
  record(
    "dragging settings tabs reorders generation model cards",
    Array.from($("modelTabs").children)
      .map((item) => item.dataset.modelTab)
      .join(",") ===
      Array.from($("modelGrid").children)
        .map((item) => item.dataset.model)
        .join(",") &&
      B.models.getAll()[2].id === "banana21",
  );
  await dragModelTab("banana21", "gpt");
  banana21Option = modelCard("banana21");
  bananaOption = modelCard("banana");
  click(banana21Option);
  await wait(80);
  banana21Option = modelCard("banana21");
  bananaOption = modelCard("banana");
  record(
    "banana 2.1 selects with 1K",
    banana21Option.classList.contains("is-selected") &&
      size512.hidden &&
      $("imageSizeGroup").querySelector('[data-value="1K"]').classList.contains(
        "is-selected",
      ),
  );
  record(
    "banana 2.1 defaults to medium",
    !mediumButton.hidden && mediumButton.classList.contains("is-selected"),
    mediumButton.hidden + "/" + mediumButton.className,
  );
  record(
    "banana 2.1 icon uses #efc155",
    getComputedStyle(banana21Option.querySelector(".model-icon"))
      .backgroundColor === "rgb(239, 193, 85)",
  );
  record(
    "banana 2.1 icon uses 9px text",
    getComputedStyle(banana21Option.querySelector(".model-icon")).fontSize ===
      "9px",
  );
  record(
    "selected model keeps a 1px border",
    getComputedStyle(banana21Option).borderTopWidth === "1px" &&
      getComputedStyle(banana21Option).borderTopColor === "rgb(239, 193, 85)" &&
      !getComputedStyle(banana21Option).boxShadow.includes("1px"),
    getComputedStyle(banana21Option).boxShadow,
  );
  record(
    "banana 2.1 card shows its model id",
    banana21Option.querySelector(".model-copy small").textContent ===
      "gemini-nano-banana-2.1",
  );
  click(bananaOption);
  await wait(80);
  bananaOption = modelCard("banana");
  record(
    "switching back restores 512 and minimal",
    !size512.hidden &&
      mediumButton.hidden &&
      $("thinkingLevelGroup")
        .querySelector('[data-value="minimal"]')
        .classList.contains("is-selected"),
  );
  const hoverRule = Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .find(
      (rule) => rule.selectorText === ".model-option:hover:not(.is-disabled)",
    );
  record(
    "model hover keeps a 1px border",
    Boolean(hoverRule) && !hoverRule.style.boxShadow.includes("1px"),
    hoverRule ? hoverRule.style.boxShadow : "missing",
  );
  const selectedHoverRule = Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .find(
      (rule) => rule.selectorText === ".model-option.is-selected:hover",
    );
  record(
    "selected hover keeps the accent border",
    Boolean(selectedHoverRule) &&
      selectedHoverRule.style.borderColor === "var(--model-accent)",
  );
  const logHoverRule = Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .find(
      (rule) =>
        rule.selectorText &&
        rule.selectorText.includes(".log-resize-handle:hover"),
    );
  record(
    "log drag handle hover uses cyan",
    Boolean(logHoverRule) &&
      logHoverRule.style.background.includes("79, 211, 255"),
    logHoverRule ? logHoverRule.style.background : "missing",
  );
  record(
    "prompt limit is 1000",
    $("promptInput").maxLength === 1000 &&
      $("promptCounter").textContent.includes("/ 1000"),
    $("promptCounter").textContent,
  );
  $("promptInput").focus();
  await wait(60);
  const promptFieldStyle = getComputedStyle(
    document.querySelector(".prompt-field"),
  );
  record(
    "prompt focus matches the other inputs",
    promptFieldStyle.borderTopWidth === "1px" &&
      promptFieldStyle.boxShadow.includes("155, 182, 255"),
    promptFieldStyle.boxShadow,
  );
  $("promptInput").blur();
  await wait(40);
  const toolbarButton = document.querySelector(".source-toolbar .tool-button");
  const toolbarClear = document.querySelector(
    ".source-toolbar .clear-sources-button",
  );
  record(
    "source toolbar is 28px high",
    Math.round(toolbarButton.getBoundingClientRect().height) === 28 &&
      Math.round(toolbarClear.getBoundingClientRect().height) === 28,
    Math.round(toolbarButton.getBoundingClientRect().height) +
      "/" +
      Math.round(toolbarClear.getBoundingClientRect().height),
  );

  B.sessions.create();
  await wait(30);
  const created = B.sessions.getAll();
  record("new session created", created.length === 1, "count=" + created.length);
  record(
    "context hint shows active session",
    $("contextHint").hidden === false,
  );
  record(
    "context hint has session text",
    ($("contextHintTarget").textContent || "").includes("·"),
    $("contextHintTarget").textContent,
  );

  // Inject a local reference image through the browser file-input fallback.
  const baseCreate = document.createElement.bind(document);
  let capturedInput = null;
  document.createElement = function (tag) {
    const element = baseCreate(tag);
    if (String(tag).toLowerCase() === "input") {
      element.click = () => {
        capturedInput = element;
      };
    }
    return element;
  };
  const emptySlot = document.querySelector("[data-empty-source]");
  click(emptySlot);
  await wait(30);
  record("file picker captured input", Boolean(capturedInput));
  if (capturedInput) {
    const pngBase64 =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==";
    const bytes = Uint8Array.from(atob(pngBase64), (c) => c.charCodeAt(0));
    const file = new File([bytes], "ref.png", { type: "image/png" });
    const transfer = new DataTransfer();
    transfer.items.add(file);
    capturedInput.files = transfer.files;
    capturedInput.dispatchEvent(new Event("change"));
  }
  await wait(200);
  document.createElement = baseCreate;
  const filledSlot = document.querySelector(".source-slot.is-filled");
  record("reference slot filled", Boolean(filledSlot));
  const sourceThumbStyle = getComputedStyle(
    document.querySelector(".source-thumb"),
  );
  const resultImageStyle = getComputedStyle(
    document.querySelector(".result-image-wrap"),
  );
  record(
    "reference and result backgrounds use solid dark grey",
    sourceThumbStyle.backgroundImage === "none" &&
      resultImageStyle.backgroundImage === "none" &&
      sourceThumbStyle.backgroundColor === "rgb(39, 39, 40)" &&
      resultImageStyle.backgroundColor === "rgb(39, 39, 40)",
    sourceThumbStyle.backgroundColor + " / " + resultImageStyle.backgroundColor,
  );
  record(
    "new reference is stateless",
    Boolean(
      filledSlot &&
        !filledSlot.classList.contains("is-context") &&
        !filledSlot.classList.contains("is-request") &&
        !filledSlot.querySelector(".source-state-button"),
    ),
  );

  // Seed a completed turn so history cards, branch and undo can be exercised.
  const sourceId =
    document.querySelector(".source-slot.is-filled")?.dataset.sourceId || "";
  const sessionId = B.sessions.getAll()[0].id;
  const thumbnail =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==";
  await B.sessions.addTurn(sessionId, {
    prompt: "第一轮：生成一张测试图",
    mode: "free",
    interactionId: "interaction-test-1",
    thumbnail,
    width: 1,
    height: 1,
    settingsSnapshot: {
      model: "gemini-3.1-flash-image",
      aspectRatio: "1:1",
      imageSize: "1K",
      thinkingLevel: "high",
      thinkingSummaries: "none",
      seed: "",
      maxOutputTokens: "",
      googleSearch: false,
      store: true,
      autoPlace: false,
    },
    sourceRefs: [
      { id: sourceId, slotName: "参考图 1", kind: "file", width: 1, height: 1 },
    ],
    requestSourceIds: [sourceId],
    contextSourceIds: [sourceId],
    thoughtSummaries: ["预览中的思考过程测试"],
    placement: { placed: false, maskApplied: false },
  });
  navTo("sessions");
  click($("sessionModeButton"));
  await wait(30);
  click($("sessionModeButton"));
  await wait(30);
  const contextSlot = document.querySelector(".source-slot.is-context");
  record("reference enters context state", Boolean(contextSlot));
  record(
    "context slot has veil and badge",
    Boolean(
      contextSlot &&
        contextSlot.querySelector(".source-context-veil") &&
        contextSlot.querySelector(".source-context-badge"),
    ),
  );
  const resendButton = contextSlot
    ? contextSlot.querySelector(".source-state-button")
    : null;
  record(
    "context-state button says resend",
    Boolean(resendButton && resendButton.textContent.trim() === "重传"),
    resendButton ? resendButton.textContent.trim() : "",
  );
  record(
    "context-state button uses larger text",
    Boolean(resendButton) &&
      getComputedStyle(resendButton).fontSize === "11px" &&
      getComputedStyle(resendButton).fontWeight === "300",
    resendButton
      ? getComputedStyle(resendButton).fontSize +
        " / " +
        getComputedStyle(resendButton).fontWeight
      : "",
  );
  click(resendButton);
  await wait(30);
  const requestSlot = document.querySelector(".source-slot.is-request");
  record(
    "resend marks the reference for this turn",
    Boolean(
      requestSlot &&
        !requestSlot.querySelector(".source-context-veil") &&
        getComputedStyle(requestSlot, "::after").content !== "none",
    ),
  );
  record(
    "request-state button says cancel",
    Boolean(
      requestSlot &&
        requestSlot.querySelector(".source-state-button") &&
        requestSlot.querySelector(".source-state-button").textContent.trim() ===
          "取消",
    ),
  );
  click(requestSlot ? requestSlot.querySelector(".source-state-button") : null);
  await wait(30);
  record(
    "cancel returns to context state",
    Boolean(
      document.querySelector(".source-slot.is-context") &&
        !document.querySelector(".source-slot.is-request"),
    ),
  );
  const sourceToolFont = getComputedStyle($("addSelectionSource")).fontSize;
  record(
    "reference acquisition buttons use 11px text",
    sourceToolFont === "11px",
    sourceToolFont,
  );
  click($("clearSourcesButton"));
  await wait(80);
  record(
    "clearing contextual references asks for confirmation",
    $("confirmModal").hidden === false &&
      $("confirmTitle").textContent.trim() === "清空参考图" &&
      $("confirmYesButton").classList.contains("is-danger") &&
      $("confirmMessage").textContent ===
        "当前有1张参考图正在沿用会话上下文。清空后无法恢复这些图片的本地上下文状态（服务端会话历史不受影响）。确定清空吗？",
    $("confirmMessage").textContent,
  );
  click($("confirmNoButton"));
  await wait(40);
  record(
    "cancelling clear keeps contextual references",
    $("confirmModal").hidden === true &&
      Boolean(document.querySelector(".source-slot.is-context")),
  );
  await wait(50);
  const card = document.querySelector(".session-item");
  record("history card rendered", Boolean(card));
  record(
    "collapsed card shows square external thumbnail",
    Boolean(card && card.querySelector(".session-thumb-outer img")),
  );
  record(
    "collapsed card hides timeline",
    Boolean(card && !card.querySelector(".session-timeline")),
  );

  click(card ? card.querySelector("[data-toggle-session]") : null);
  await wait(50);
  const expanded = document.querySelector(".session-item.is-expanded");
  record("card expands", Boolean(expanded));
  record(
    "expanded card hides external thumbnail",
    Boolean(expanded && !expanded.querySelector(".session-thumb-outer").offsetParent),
  );
  record(
    "timeline shows turn row",
    Boolean(expanded && expanded.querySelector(".session-turn-row")),
  );
  record(
    "last turn has continue action",
    Boolean(expanded && expanded.querySelector(".session-turn-action.is-continue")),
  );
  record(
    "turn thumbnail opens preview",
    Boolean(expanded && expanded.querySelector(".session-turn-thumb")),
  );

  click(expanded ? expanded.querySelector(".session-turn-thumb") : null);
  await wait(50);
  record("preview modal opens", $("previewModal").hidden === false);
  record(
    "preview current image set",
    ($("previewCurrentImage").src || "").startsWith("data:image/"),
  );
  record(
    "preview caption and hint use larger text",
    getComputedStyle($("previewCurrentCaption")).fontSize === "11px" &&
      getComputedStyle($("previewHint")).fontSize === "11px",
  );
  record(
    "preview shows saved thinking below the result",
    $("previewThought").hidden === false &&
      $("previewThoughtContent").textContent.includes(
        "预览中的思考过程测试",
      ) &&
      $("previewThought").getBoundingClientRect().top >=
        $("previewCurrentImage").getBoundingClientRect().bottom - 1 &&
      $("previewThought").parentElement ===
        $("previewCurrentImage").parentElement &&
      $("previewThought").parentElement.classList.contains(
        "preview-result-surface",
      ) &&
      getComputedStyle($("previewThought")).overflowY === "visible" &&
      getComputedStyle($("previewBody")).overflowY === "auto",
    $("previewThoughtContent").textContent.trim(),
  );
  let revealRequest = null;
  const originalRevealImage = B.photoshop.revealImage;
  B.photoshop.revealImage = async (base64, mimeType, name) => {
    revealRequest = { base64, mimeType, name };
    return true;
  };
  const previewContextMenu = new MouseEvent("contextmenu", {
    bubbles: true,
    cancelable: true,
  });
  $("previewCurrentImage").dispatchEvent(previewContextMenu);
  await wait(80);
  record(
    "preview context menu opens a temporary image",
    previewContextMenu.defaultPrevented &&
      Boolean(revealRequest) &&
      revealRequest.base64.length > 0 &&
      revealRequest.name.endsWith(".png"),
  );
  B.photoshop.revealImage = originalRevealImage;
  click($("previewCloseButton"));
  await wait(30);
  record("preview modal closes", $("previewModal").hidden === true);

  const sessionsBeforeBranch = B.sessions.getAll().length;
  click(document.querySelector("[data-toggle-session]"));
  await wait(50);
  record(
    "card collapses again",
    !document.querySelector(".session-item.is-expanded"),
  );

  const previewTrigger = $("contextPreviewTrigger");
  record(
    "context preview trigger enabled after a turn",
    Boolean(previewTrigger && !previewTrigger.disabled),
  );
  previewTrigger.dispatchEvent(new Event("mouseenter"));
  await wait(1150);
  record(
    "context preview popover opens",
    $("contextPreviewPopover").hidden === false,
  );
  record(
    "context preview image set",
    ($("contextPreviewImage").src || "").length > 32,
  );
  previewTrigger.dispatchEvent(new Event("mouseleave"));
  await wait(40);
  record(
    "context preview popover hides",
    $("contextPreviewPopover").hidden === true,
  );
  record(
    "preview trigger has no text tooltip",
    !$("contextPreviewTrigger").getAttribute("title"),
  );
  const branchButton = expanded
    ? expanded.querySelector(".session-turn-action.is-branch")
    : null;
  record(
    "branch button disabled without prior turn",
    !branchButton,
    "last-turn continue only",
  );

  // Add a second turn so an earlier turn gets a branch button.
  await B.sessions.addTurn(sessionId, {
    prompt: "第二轮：继续修改",
    mode: "inpaint",
    interactionId: "interaction-test-2",
    thumbnail,
    width: 1,
    height: 1,
    settingsSnapshot: { aspectRatio: "1:1", imageSize: "1K" },
    sourceRefs: [],
    requestSourceIds: [],
    contextSourceIds: [sourceId],
    placement: { placed: false, maskApplied: false },
  });
  navTo("generate");
  navTo("sessions");
  await wait(50);
  const card2 = document.querySelector(".session-item");
  click(card2 ? card2.querySelector("[data-toggle-session]") : null);
  await wait(50);
  const expanded2 = document.querySelector(".session-item.is-expanded");
  const previewThumbs = expanded2
    ? expanded2.querySelectorAll(".session-turn-thumb")
    : [];
  click(previewThumbs[0]);
  await wait(80);
  record(
    "preview arrows start at the first turn",
    $("previewPrevImage").disabled === true &&
      $("previewNextImage").disabled === false &&
      $("previewTitle").textContent.includes("第 1 / 2 轮"),
  );
  document.dispatchEvent(
    new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
  );
  await wait(100);
  record(
    "keyboard right arrow advances to the next turn",
    $("previewPrevImage").disabled === false &&
      $("previewNextImage").disabled === true &&
      $("previewTitle").textContent.includes("第 2 / 2 轮"),
  );
  record(
    "preview hides thinking when that turn has none",
    $("previewThought").hidden === true,
  );
  click($("previewPrevImage"));
  await wait(80);
  record(
    "preview left arrow returns to the previous turn",
    $("previewPrevImage").disabled === true &&
      $("previewTitle").textContent.includes("第 1 / 2 轮"),
  );
  click($("previewCloseButton"));
  await wait(40);
  const branch2 = expanded2
    ? expanded2.querySelector(".session-turn-action.is-branch")
    : null;
  record("earlier turn has branch button", Boolean(branch2));
  record(
    "branch button enabled when interaction id present",
    Boolean(branch2 && !branch2.disabled),
  );
  click(branch2);
  await wait(50);
  const afterBranch = B.sessions.getAll();
  record(
    "branch creates a session",
    afterBranch.length === sessionsBeforeBranch + 1,
    "count=" + afterBranch.length,
  );
  const branchSession = afterBranch.find(
    (item) => item.parentSessionId === sessionId,
  );
  record("branch session links to parent", Boolean(branchSession));
  record(
    "branch session title marks branch",
    Boolean(branchSession && branchSession.title.includes("分支")),
    branchSession ? branchSession.title : "",
  );
  record(
    "branch inherits branch-point interaction id",
    Boolean(
      branchSession &&
        branchSession.lastInteractionId === "interaction-test-1",
    ),
    branchSession ? branchSession.lastInteractionId : "",
  );
  record(
    "branch returns to generate view",
    $("view-generate").classList.contains("is-active"),
  );

  navTo("sessions");
  await wait(50);
  const deleteButton = document.querySelector("[data-delete-session]");
  const totalBeforeDelete = B.sessions.getAll().length;
  click(deleteButton);
  await wait(50);
  record(
    "delete removes session",
    B.sessions.getAll().length === totalBeforeDelete - 1,
  );
  const undoToast = document.querySelector(".undo-toast");
  record("undo toast shown", Boolean(undoToast));
  record(
    "undo toast has countdown bar",
    Boolean(undoToast && undoToast.querySelector(".undo-bar")),
  );
  click(undoToast ? undoToast.querySelector(".undo-action") : null);
  await wait(50);
  record(
    "undo restores session",
    B.sessions.getAll().length === totalBeforeDelete,
  );
  record("undo toast cleared after undo", !document.querySelector(".undo-toast"));

  navTo("sessions");
  await wait(100);
  const orderBeforePin = B.sessions.getAll().map((session) => session.id);
  const pinButton = document.querySelector("[data-pin-session]");
  const pinnedId = pinButton.dataset.pinSession;
  click(pinButton);
  await wait(120);
  record(
    "pin toggles the session",
    Boolean(B.sessions.getById(pinnedId).pinned),
  );
  record(
    "pinned icon is highlighted",
    document
      .querySelector('[data-pin-session="' + pinnedId + '"]')
      .classList.contains("is-pinned"),
  );
  const pinSvg = document.querySelector(
    '[data-pin-session="' + pinnedId + '"] svg',
  );
  record(
    "pin icon has a larger cap and shorter needle",
    Boolean(pinSvg && pinSvg.querySelector('path[d="M12 14v5.5"]')),
  );
  let pinMinY = Infinity;
  let pinMaxY = -Infinity;
  if (pinSvg) {
    Array.from(pinSvg.querySelectorAll("path")).forEach((path) => {
      const box = path.getBBox();
      pinMinY = Math.min(pinMinY, box.y);
      pinMaxY = Math.max(pinMaxY, box.y + box.height);
    });
  }
  record(
    "pin glyph is vertically centered",
    Math.abs((pinMinY + pinMaxY) / 2 - 12) < 0.6,
    "center=" + ((pinMinY + pinMaxY) / 2).toFixed(2),
  );
  record(
    "pinning keeps the session order",
    B.sessions.getAll().map((session) => session.id).join(",") ===
      orderBeforePin.join(","),
  );

  const beforeClear = B.sessions.getAll().length;
  click($("historyClearButton"));
  await wait(140);
  const confirmCard = document
    .querySelector("#confirmModal .modal-card")
    .getBoundingClientRect();
  const expectedCenter = window.innerWidth / 2;
  record(
    "confirm modal centers over the panel",
    Math.abs(confirmCard.left + confirmCard.width / 2 - expectedCenter) < 6,
    Math.round(confirmCard.left + confirmCard.width / 2) +
      " vs " +
      Math.round(expectedCenter),
  );
  record(
    "clear history warns about pinned sessions",
    $("confirmMessage").textContent.includes("固定"),
    $("confirmMessage").textContent,
  );
  record(
    "clear history message splits into two lines",
    $("confirmMessage").textContent.includes("\n此操作不可恢复。") &&
      getComputedStyle($("confirmMessage")).whiteSpace === "pre-line",
  );
  click($("confirmYesButton"));
  await wait(350);
  record(
    "clear history keeps pinned sessions only",
    B.sessions.getAll().length === 1 &&
      B.sessions.getAll()[0].pinned &&
      beforeClear > 1,
    "before=" + beforeClear + " after=" + B.sessions.getAll().length,
  );

  if ((window.__errors || []).length) {
    record(
      "no runtime errors",
      false,
      (window.__errors || []).join(" | "),
    );
  } else {
    record("no runtime errors", true);
  }
  record(
    "mode store value",
    B.sessions.getMode() === "single" || B.sessions.getMode() === "multi",
    B.sessions.getMode(),
  );

  // Preview popover positioning on a synthetic turn.
  const previewSession = B.sessions.create({ title: "预览测试" });
  await B.sessions.addTurn(previewSession.id, {
    prompt: "预览测试",
    mode: "free",
    interactionId: "preview-interaction",
    thumbnail,
    width: 1,
    height: 1,
    settingsSnapshot: {
      aspectRatio: "1:1",
      imageSize: "512",
      thinkingLevel: "minimal",
      thinkingSummaries: "none",
    },
    sourceRefs: [],
    requestSourceIds: [],
    contextSourceIds: [],
    placement: { placed: false, maskApplied: false },
  });
  B.sessions.setActive(previewSession.id);
  await wait(80);
  navTo("generate");
  await wait(100);

  const sampleTrigger = $("contextPreviewTrigger");
  sampleTrigger.dispatchEvent(new Event("mouseenter"));
  await wait(1150);
  const samplePop = $("contextPreviewPopover");
  const samplePopRect = samplePop.getBoundingClientRect();
  const hintRect = $("contextHint").getBoundingClientRect();
  const underCursor = document.elementFromPoint(
    samplePopRect.left + samplePopRect.width / 2,
    samplePopRect.top + samplePopRect.height / 2,
  );
  record("preview opens", samplePop.hidden === false);
  record(
    "preview image loads",
    $("contextPreviewImage").naturalWidth > 0,
    "naturalWidth=" + $("contextPreviewImage").naturalWidth,
  );
  record(
    "preview opens above the dock",
    samplePopRect.bottom <= hintRect.top + 1,
    "popBottom=" + Math.round(samplePopRect.bottom) + " hintTop=" + Math.round(hintRect.top),
  );
  record(
    "preview is not clipped",
    Boolean(underCursor && (underCursor === samplePop || samplePop.contains(underCursor))),
  );
  const iconBox = sampleTrigger.getBoundingClientRect();
  const iconCenterX = iconBox.left + iconBox.width / 2;
  record(
    "preview is positioned over the icon",
    samplePopRect.left <= iconCenterX &&
      samplePopRect.right >= iconCenterX &&
      samplePopRect.right <= window.innerWidth - 6,
    "iconX=" +
      Math.round(iconCenterX) +
      " pop=" +
      Math.round(samplePopRect.left) +
      "-" +
      Math.round(samplePopRect.right) +
      " page=" +
      window.innerWidth,
  );
  sampleTrigger.dispatchEvent(new Event("mouseleave"));
  await wait(40);
  record(
    "preview hides on leave",
    $("contextPreviewPopover").hidden === true,
  );

  // Card selection, rename and control sizing.
  navTo("sessions");
  await wait(80);
  const collapsedCard = document.querySelector(".session-item:not(.is-expanded)");
  const blankArea = document.querySelector(
    ".session-item:not(.is-expanded) .session-thumb-outer",
  );
  click(blankArea);
  await wait(80);
  record(
    "clicking the card body selects it",
    Boolean(
      B.sessions.getActive() &&
        collapsedCard &&
        collapsedCard.dataset.sessionId === B.sessions.getActive().id,
    ),
  );
  const sessionWithTurns = B.sessions
    .getAll()
    .find((session) => session.turns.length > 0);
  if (
    sessionWithTurns &&
    !document.querySelector(".session-item.is-expanded .session-turn-row")
  ) {
    click(
      document.querySelector(
        '[data-session-id="' + sessionWithTurns.id + '"] [data-toggle-session]',
      ),
    );
    await wait(100);
  }
  const turnAction = document.querySelector(".session-turn-action");
  record(
    "turn action matches the delete button height",
    Boolean(turnAction) &&
      Math.round(turnAction.getBoundingClientRect().height) === 29,
    turnAction ? Math.round(turnAction.getBoundingClientRect().height) : 0,
  );
  const freshCollapsed = document.querySelector(".session-item:not(.is-expanded)");
  const continuePill = freshCollapsed
    ? freshCollapsed.querySelector(".session-continue-button")
    : null;
  record(
    "continue button matches the delete button height",
    Boolean(continuePill) &&
      Math.round(continuePill.getBoundingClientRect().height) === 29,
    continuePill ? Math.round(continuePill.getBoundingClientRect().height) : 0,
  );

  const renameTrigger = document.querySelector("[data-rename-session]");
  record("title exposes a rename trigger", Boolean(renameTrigger));
  click(renameTrigger);
  await wait(80);
  const renameInput = document.querySelector(".session-title-input");
  record("rename input opens on title click", Boolean(renameInput));
  record(
    "rename input uses a thin light grey border",
    Boolean(renameInput) &&
      getComputedStyle(renameInput).borderTopWidth === "1px" &&
      getComputedStyle(renameInput).borderTopStyle === "solid" &&
      getComputedStyle(renameInput).borderTopColor === "rgb(184, 184, 184)" &&
      getComputedStyle(renameInput).outlineStyle === "none",
  );
  if (renameInput) {
    renameInput.value = "重命名测试";
    renameInput.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
  }
  await wait(120);
  record(
    "enter commits the new title",
    B.sessions.getAll().some((session) => session.title === "重命名测试"),
  );
  record(
    "rename input closes after commit",
    !document.querySelector(".session-title-input"),
  );
  const cardTitleSize = parseFloat(
    getComputedStyle(document.querySelector(".session-title")).fontSize,
  );
  const cardMetaSize = parseFloat(
    getComputedStyle(document.querySelector(".session-item small")).fontSize,
  );
  const cardPromptSize = parseFloat(
    getComputedStyle(document.querySelector(".session-turn-prompt")).fontSize,
  );
  const cardTurnMetaSize = parseFloat(
    getComputedStyle(document.querySelector(".session-turn-meta")).fontSize,
  );
  record(
    "session card typography is one step larger",
    cardTitleSize >= 11.5 &&
      cardMetaSize >= 9.5 &&
      cardPromptSize >= 10.5 &&
      cardTurnMetaSize >= 9.5,
    cardTitleSize +
      "/" +
      cardMetaSize +
      "/" +
      cardPromptSize +
      "/" +
      cardTurnMetaSize,
  );

  click(document.querySelector("[data-delete-session]"));
  await wait(80);
  const undoToastBox = document.querySelector(".undo-toast");
  const undoToastStyle = undoToastBox
    ? getComputedStyle(undoToastBox)
    : null;
  record(
    "undo toast uses the danger tint",
    Boolean(undoToastStyle) &&
      undoToastStyle.borderTopColor.indexOf("255, 111, 114") >= 0 &&
      undoToastStyle.backgroundColor === "rgb(46, 48, 53)" &&
      undoToastStyle.boxShadow.includes("0.45"),
    undoToastStyle
      ? undoToastStyle.borderTopColor +
        " bg=" +
        undoToastStyle.backgroundColor +
        " fg=" +
        undoToastStyle.color +
        " radius=" +
        undoToastStyle.borderTopLeftRadius
      : "",
  );
  const undoActionStyle = document.querySelector(".undo-action")
    ? getComputedStyle(document.querySelector(".undo-action"))
    : null;
  record(
    "undo button is light grey with rounded corners",
    Boolean(undoActionStyle) &&
      undoActionStyle.backgroundColor === "rgb(212, 212, 212)" &&
      parseFloat(undoActionStyle.borderTopLeftRadius) >= 6,
    undoActionStyle
      ? undoActionStyle.backgroundColor +
        " r=" +
        undoActionStyle.borderTopLeftRadius
      : "",
  );
  const undoBarStyle = document.querySelector(".undo-bar")
    ? getComputedStyle(document.querySelector(".undo-bar"))
    : null;
  record(
    "countdown line retains the user override",
    Boolean(undoBarStyle) &&
      undoBarStyle.backgroundColor === "rgba(255, 111, 114, 0.65)",
    undoBarStyle ? undoBarStyle.backgroundColor : "",
  );
  const undoTrackStyle = getComputedStyle(
    document.querySelector(".undo-track"),
  );
  record(
    "countdown track uses a lighter alpha",
    undoTrackStyle.backgroundColor === "rgba(255, 111, 114, 0.14)",
    undoTrackStyle.backgroundColor,
  );
  click(document.querySelector(".undo-action"));
  await wait(80);

  // API key reveal control lives inside the field and swaps its icon.
  navTo("settings");
  await wait(120);
  record(
    "debug transfer actions are hidden by default",
    $("sidebarDebugActions").hidden === true &&
      Boolean($("debugImportButton")) &&
      Boolean($("debugExportButton")),
  );
  $("debugModeToggle").checked = true;
  $("debugModeToggle").dispatchEvent(new Event("change"));
  await wait(80);
  record(
    "debug mode reveals transfer actions below navigation",
    $("sidebarDebugActions").hidden === false &&
      $("sidebarDebugActions").previousElementSibling.classList.contains(
        "side-nav",
      ) &&
      Boolean($("sidebarDebugActions").querySelector("#debugImportButton")) &&
      Boolean($("sidebarDebugActions").querySelector("#debugExportButton")) &&
      !$("sidebarDebugActions").querySelector(".sidebar-debug-divider"),
  );
  const savedDebugPreference = JSON.parse(
    localStorage.getItem("laziie-studio.settings.v1") || "{}",
  );
  record(
    "debug mode persists immediately",
    savedDebugPreference.debugMode === true,
    String(savedDebugPreference.debugMode),
  );
  let exportedDebugBlob = null;
  let exportedDebugFileName = "";
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  const originalAnchorClick = HTMLAnchorElement.prototype.click;
  URL.createObjectURL = (blob) => {
    exportedDebugBlob = blob;
    return "about:blank";
  };
  URL.revokeObjectURL = () => {};
  HTMLAnchorElement.prototype.click = function () {
    exportedDebugFileName = this.download;
  };
  click($("debugExportButton"));
  await wait(120);
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
  HTMLAnchorElement.prototype.click = originalAnchorClick;
  const exportedDebugData = exportedDebugBlob
    ? JSON.parse(await exportedDebugBlob.text())
    : null;
  record(
    "debug export contains versioned plugin storage",
    exportedDebugData?.format === "laziie-debug-storage" &&
      exportedDebugData?.version === 1 &&
      /^callapic-debug-\d{8}-\d{6}\.json$/.test(exportedDebugFileName) &&
      Object.keys(exportedDebugData?.data || {}).some((key) =>
        key.startsWith("laziie-studio."),
      ) &&
      !Object.keys(exportedDebugData?.data || {}).some((key) =>
        /api[-_.]?key|secure/i.test(key),
      ),
    exportedDebugData?.format || "missing",
  );
  click($("debugImportButton"));
  await wait(50);
  record(
    "debug import modal opens with an empty disabled submit",
    $("debugImportModal").hidden === false &&
      $("submitDebugImportButton").disabled === true,
  );
  $("debugImportInput").value = encodeURIComponent(
    JSON.stringify({
      "laziie-studio.settings.v1": "{}",
      "unrelated.key": "ignored",
    }),
  );
  $("debugImportInput").dispatchEvent(new Event("input"));
  record(
    "percent encoded debug import enables submission",
    $("submitDebugImportButton").disabled === false,
  );
  $("debugImportInput").value = "not-json";
  $("debugImportInput").dispatchEvent(new Event("input"));
  click($("submitDebugImportButton"));
  await wait(80);
  record(
    "invalid debug import stays open with an error",
    $("debugImportModal").hidden === false &&
      $("toastRegion").textContent.includes("无效"),
    $("toastRegion").textContent,
  );
  click($("cancelDebugImportButton"));
  await wait(30);
  record("debug import modal closes", $("debugImportModal").hidden === true);
  $("debugModeToggle").checked = false;
  $("debugModeToggle").dispatchEvent(new Event("change"));
  await wait(20);
  record(
    "disabling debug mode hides transfer actions",
    $("sidebarDebugActions").hidden === true,
  );
  $("debugModeToggle").checked = true;
  $("debugModeToggle").dispatchEvent(new Event("change"));
  await wait(20);
  const apiInput = $("settingApiKey");
  const apiToggle = $("toggleApiKey");
  const apiInputRect = apiInput.getBoundingClientRect();
  const apiToggleRect = apiToggle.getBoundingClientRect();
  const apiToggleStyle = getComputedStyle(apiToggle);
  record(
    "api key toggle sits inside the input",
    apiToggleRect.left > apiInputRect.left &&
      apiToggleRect.right <= apiInputRect.right + 1 &&
      apiToggleRect.top >= apiInputRect.top - 1 &&
      apiToggleRect.bottom <= apiInputRect.bottom + 1,
    Math.round(apiToggleRect.left) + "-" + Math.round(apiToggleRect.right),
  );
  record(
    "api key toggle has no border or background",
    apiToggleStyle.borderTopWidth === "0px" &&
      apiToggleStyle.backgroundColor === "rgba(0, 0, 0, 0)",
    apiToggleStyle.borderTopWidth + " / " + apiToggleStyle.backgroundColor,
  );
  const hiddenIcon = apiToggle.innerHTML;
  record(
    "api key hidden shows the closed eye",
    hiddenIcon.includes("<svg") && hiddenIcon.includes("M5 10.5"),
    hiddenIcon,
  );
  record(
    "api key uses a masked text field",
    apiInput.type === "text" &&
      apiInput.classList.contains("is-masked") &&
      getComputedStyle(apiInput).webkitTextSecurity === "disc",
    apiInput.type + "/" + getComputedStyle(apiInput).webkitTextSecurity,
  );
  apiInput.value = "test-key";
  apiInput.focus();
  apiInput.setSelectionRange(3, 3);
  click(apiToggle);
  await wait(60);
  record(
    "api key visible shows the open eye",
    apiInput.type === "text" &&
      !apiInput.classList.contains("is-masked") &&
      apiToggle.innerHTML.includes("<svg") &&
      apiToggle.innerHTML.includes("<circle") &&
      apiToggle.innerHTML.includes("M4.2 14.1"),
    apiToggle.innerHTML,
  );
  record(
    "api key toggle keeps the text caret in place",
    document.activeElement === apiInput && apiInput.selectionStart === 3,
    document.activeElement === apiInput
      ? String(apiInput.selectionStart)
      : "focus lost",
  );
  record(
    "api key toggle label follows the state",
    apiToggle.getAttribute("aria-label") === "隐藏 API Key",
    apiToggle.getAttribute("aria-label"),
  );
  click(apiToggle);
  await wait(60);
  record(
    "api key hides again",
    apiInput.type === "text" &&
      apiInput.classList.contains("is-masked") &&
      apiToggle.innerHTML === hiddenIcon,
  );
  record(
    "settings shows only the active model id",
    $("settingModelId").value === "gpt-image-2.6-sunburst" &&
      !$("settingModel") &&
      !$("settingModel21"),
    $("settingModelId").value,
  );
  const protocolLabels = Array.from($("settingProtocol").options).map(
    (option) => option.textContent.trim(),
  );
  record(
    "protocol options are Gemini and OpenAI",
    protocolLabels.includes("Gemini") &&
      protocolLabels.includes("OpenAI") &&
      !protocolLabels.includes("Gemini 协议"),
    protocolLabels.join(","),
  );
  record(
    "advanced settings are separated",
    Boolean(document.querySelector(".settings-advanced #settingTimeout")) &&
      Boolean(
        document.querySelector(".settings-advanced #settingAssetMaxAgeDays"),
      ) &&
      Boolean(
        document.querySelector(".settings-advanced #settingAssetMaxTotalMB"),
      ) &&
      Boolean(
        document.querySelector(".settings-advanced #settingCustomDomains"),
      ) &&
      !$("stopSequencesInput") &&
      !$("settingCustomHeaders"),
  );
  record(
    "asset cleanup settings come first",
    $("settingAssetMaxAgeDays").value === "30" &&
      $("settingAssetMaxTotalMB").value === "500" &&
      document
        .querySelector(".settings-advanced .settings-grid")
        .firstElementChild.querySelector("select") ===
        $("settingAssetMaxAgeDays") &&
      Boolean($("settingAssetMaxAgeDays").closest(".custom-select")),
  );
  const assetSettingLabels = Array.from(
    document.querySelectorAll(".settings-advanced .field > span:first-child"),
    (node) => node.textContent.trim(),
  );
  record(
    "asset setting labels match storage semantics",
    assetSettingLabels[0] === "生成结果保留天数" &&
      assetSettingLabels[1] === "图片存储上限（MB）",
    assetSettingLabels.slice(0, 2).join(","),
  );
  record(
    "asset retention offers fixed duration choices",
    Array.from($("settingAssetMaxAgeDays").options)
      .map((option) => option.value)
      .join(",") === "7,30,90,0",
  );
  const generationAdvancedLabels = Array.from(
    document.querySelectorAll("#advancedPanel .switch-row strong"),
    (node) => node.textContent.trim(),
  );
  record(
    "online search is the last generation advanced option",
    generationAdvancedLabels[generationAdvancedLabels.length - 1] ===
      "联网搜索",
    generationAdvancedLabels.join(","),
  );
  record(
    "request timeout defaults to 120 seconds",
    $("settingTimeout").value === "120000",
    $("settingTimeout").value,
  );
  record(
    "settings actions sit at the end of the tab content",
    Boolean(document.querySelector(".settings-body .settings-footer")) &&
      getComputedStyle(document.querySelector(".settings-footer")).position !==
        "sticky",
  );
  record(
    "save button uses the lighter weight",
    getComputedStyle($("saveSettingsButton")).fontWeight === "500",
    getComputedStyle($("saveSettingsButton")).fontWeight,
  );
  const footerEl = document.querySelector(".settings-footer");
  const advancedEl = document.querySelector(".settings-advanced");
  record(
    "actions come before advanced settings",
    Boolean(
      footerEl &&
        advancedEl &&
        footerEl.compareDocumentPosition(advancedEl) &
          Node.DOCUMENT_POSITION_FOLLOWING,
    ),
  );
  record(
    "action row has no extra divider",
    getComputedStyle(footerEl).borderTopWidth === "0px",
    getComputedStyle(footerEl).borderTopWidth,
  );
  record(
    "settings buttons use requested heights",
    Math.round($("addModelButton").getBoundingClientRect().height) === 28 &&
      Math.round($("deleteModelButton").getBoundingClientRect().height) ===
        32 &&
      Math.round($("validateSettingsButton").getBoundingClientRect().height) ===
        32 &&
      Math.round($("saveSettingsButton").getBoundingClientRect().height) ===
        32 &&
      Math.round(
        $("saveGlobalSettingsButton").getBoundingClientRect().height,
      ) === 32,
  );
  record(
    "settings theme picker sits left of the test button",
    Boolean(
      $("settingModelTheme").closest(".settings-theme-picker")
        .compareDocumentPosition($("validateSettingsButton")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ) &&
      $("validateSettingsButton").textContent.trim() === "测试",
  );
  const themePickerBox = $("settingModelTheme")
    .closest(".settings-theme-picker")
    .getBoundingClientRect();
  const testButtonBox = $("validateSettingsButton").getBoundingClientRect();
  record(
    "settings theme picker is vertically centered with action buttons",
    Math.abs(
      themePickerBox.top +
        themePickerBox.height / 2 -
        (testButtonBox.top + testButtonBox.height / 2),
    ) < 2,
  );
  const settingsLabels = Array.from(
    document.querySelectorAll(
      ".settings-body > .settings-grid .field > span:first-child",
    ),
  ).map((node) => node.textContent.trim());
  record(
    "model id precedes supplier",
    settingsLabels.indexOf("模型 ID") >= 0 &&
      settingsLabels.indexOf("模型 ID") <
        settingsLabels.indexOf("供应商"),
    settingsLabels.join(","),
  );
  record(
    "settings renames protocol to supplier",
    settingsLabels.includes("供应商") && !settingsLabels.includes("协议"),
  );
  record(
    "model settings grid has 20px bottom spacing",
    getComputedStyle(
      document.querySelector(".settings-body > .settings-grid"),
    ).marginBottom === "20px",
  );
  record(
    "global settings use an H2 title",
    Boolean(document.querySelector(".settings-advanced h2")) &&
      !document.querySelector(".settings-advanced h3") &&
      getComputedStyle(document.querySelector(".settings-advanced h2"))
        .fontSize ===
        getComputedStyle(
          document.querySelector("#view-settings .view-heading h2"),
        ).fontSize &&
      getComputedStyle(document.querySelector(".settings-advanced h2"))
        .fontWeight ===
        getComputedStyle(
          document.querySelector("#view-settings .view-heading h2"),
        ).fontWeight,
  );
  record(
    "global settings separator spans the full settings view",
    document.querySelector(".settings-advanced").parentElement.id ===
      "view-settings" &&
      getComputedStyle(document.querySelector(".settings-advanced"))
        .borderTopWidth === "1px",
  );
  record(
    "debug mode switch sits at the bottom of global settings",
    document.querySelector(".settings-debug-mode").parentElement.classList.contains(
      "settings-grid",
    ) &&
      document.querySelector(".settings-debug-mode").parentElement
        .lastElementChild === document.querySelector(".settings-debug-mode"),
  );
  record(
    "sample entry is removed",
    !document.getElementById("insertSampleButton"),
  );

  const generationBeforeSettingsTab = B.models.getActive().id;
  record(
    "generation keeps the selected model while settings change",
    Boolean(generationBeforeSettingsTab),
  );
  click(document.querySelector('[data-model-tab="banana21"]'));
  await wait(120);
  record(
    "settings tab switches the active model",
    document
      .querySelector('[data-model-tab="banana21"]')
      .classList.contains("is-active") &&
      $("settingModelId").value === "gemini-nano-banana-2.1",
    $("settingModelId").value,
  );
  record(
    "settings tab switch leaves the generation model alone",
    B.models.getActive().id === generationBeforeSettingsTab &&
      !modelCard("banana21").classList.contains("is-selected"),
  );
  record(
    "2.1 tab hides the 512 default",
    !Array.from($("settingDefaultSize").options).some(
      (option) => option.value === "512",
    ),
  );
  record(
    "2.1 tab offers medium default",
    Array.from($("settingDefaultThinking").options).some(
      (option) => option.value === "medium",
    ),
  );
  click(document.querySelector('[data-model-tab="gpt"]'));
  await wait(120);
  record(
    "GPT 2.5 settings use the dual OpenAI endpoints",
    $("settingModelId").value === "gpt-image-2.5-sunburst" &&
      $("settingProtocol").value === "openai" &&
      $("settingOpenAIMode").value === "auto" &&
      $("settingEndpoint").value ===
        "https://api.openai.com/v1/images/generations" &&
      $("settingResponsesEndpoint").value ===
        "https://api.openai.com/v1/responses",
    $("settingModelId").value + "/" + $("settingEndpoint").value,
  );
  record(
    "GPT 2.5 defaults to auto and hides complexity",
    Array.from($("settingDefaultSize").options).some(
      (option) => option.value === "auto" && option.selected,
    ) && $("complexityRow").hidden === true,
  );
  record(
    "settings defaults follow OpenAI model capabilities",
    !Array.from($("settingDefaultAspect").options).some(
      (option) => option.value === "8:1",
    ) &&
      $("settingDefaultSummary").closest(".field").hidden === true,
  );
  click(document.querySelector('[data-model-tab="gpt26"]'));
  await wait(120);
  record(
    "GPT 2.6 exposes quality and complexity",
    $("settingModelId").value === "gpt-image-2.6-sunburst" &&
      $("settingControllerModel").value === "gpt-6-astra",
    $("settingModelId").value + "/" + $("settingEndpoint").value,
  );
  record(
    "GPT 2.6 has an explicit default complexity setting",
    !$("settingDefaultComplexityField").hidden &&
      $("settingDefaultComplexity").value === "high",
  );
  click(document.querySelector('[data-model-tab="banana"]'));
  await wait(120);

  const domainField = $("settingCustomDomains");
  domainField.value = "api.example.com\nhttps://api2.example.com";
  domainField.dispatchEvent(new Event("blur"));
  await wait(60);
  record(
    "custom domains auto-prefix https",
    domainField.value ===
      "https://api.example.com\nhttps://api2.example.com",
    domainField.value.replace(/\n/g, " | "),
  );

  const modelsBefore = document.querySelectorAll(
    "#modelTabs .model-tab",
  ).length;
  const generationBeforeAddModel = B.models.getActive().id;
  click($("addModelButton"));
  await wait(100);
  record(
    "add model modal opens",
    $("modelModal").hidden === false &&
      Boolean($("newModelEndpoint")) &&
      Boolean($("newModelApiKey")) &&
      Boolean($("newModelToggle")) &&
      Boolean($("newModelEndpointToggle")),
    JSON.stringify({
      hidden: $("modelModal").hidden,
      endpoint: Boolean($("newModelEndpoint")),
      key: Boolean($("newModelApiKey")),
      modelToggle: Boolean($("newModelToggle")),
      endpointToggle: Boolean($("newModelEndpointToggle")),
    }),
  );
  record(
    "new model test button sits on the lower left",
    Boolean(
      $("testNewModelButton").compareDocumentPosition(
        document.querySelector(".model-modal-actions-right"),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ),
  );
  record(
    "all modal buttons use a 28px height",
    Array.from($("modelModal").querySelectorAll("button"))
      .filter((button) => button.offsetParent !== null)
      .every(
        (button) => Math.round(button.getBoundingClientRect().height) === 28,
      ),
    Array.from($("modelModal").querySelectorAll("button"))
      .filter((button) => button.offsetParent !== null)
      .map((button) => Math.round(button.getBoundingClientRect().height))
      .join(","),
  );
  const modalLabels = Array.from(
    document.querySelectorAll(".model-modal-body .field > span:first-child"),
  ).map((node) => node.textContent.trim());
  record(
    "modal exposes supplier model and URL fields",
    modalLabels.includes("供应商") &&
      modalLabels.includes("模型 ID") &&
      modalLabels.includes("URL") &&
      modalLabels.includes("API Key"),
    modalLabels.join(","),
  );
  record(
    "model modal max width is 380px",
    Math.round(
      document.querySelector(".model-modal").getBoundingClientRect().width,
    ) <= 380,
  );
  record(
    "create button keeps the lighter weight",
    getComputedStyle($("createModelButton")).fontWeight === "500",
    getComputedStyle($("createModelButton")).fontWeight,
  );
  const swatchBox = document
    .querySelector(".model-theme-picker")
    .getBoundingClientRect();
  record(
    "theme swatch is 70% of the input height",
    Math.round(swatchBox.width) === 24 &&
      Math.round(swatchBox.height) === 24,
    Math.round(swatchBox.width) + "x" + Math.round(swatchBox.height),
  );
  const modelCloseBox = $("closeModelModalButton").getBoundingClientRect();
  record(
    "model modal close is 28px",
    Math.round(modelCloseBox.width) === 28 &&
      Math.round(modelCloseBox.height) === 28,
    Math.round(modelCloseBox.width) + "x" + Math.round(modelCloseBox.height),
  );
  record(
    "add modal inherits the current model credentials",
    $("newModelProtocol").value === "gemini" &&
      $("newModelEndpoint").value.includes("generativelanguage"),
    $("newModelProtocol").value + "/" + $("newModelEndpoint").value,
  );
  record(
    "modal protocol uses the settings dropdown style",
    Boolean($("newModelProtocol").__customSelect) &&
      Boolean(
        document.querySelector(".model-modal-body .custom-select-trigger"),
      ),
  );
  const modelProtocolSelect = $("newModelProtocol").__customSelect;
  click(modelProtocolSelect.trigger);
  await wait(30);
  const protocolTriggerBox =
    modelProtocolSelect.trigger.getBoundingClientRect();
  const protocolMenuBox = modelProtocolSelect.menu.getBoundingClientRect();
  record(
    "new model dropdowns open below their trigger",
    protocolMenuBox.top >= protocolTriggerBox.bottom - 1,
    Math.round(protocolTriggerBox.bottom) +
      " -> " +
      Math.round(protocolMenuBox.top),
  );
  click(modelProtocolSelect.trigger);
  await wait(20);
  $("newModelProtocol").value = "openai";
  $("newModelProtocol").dispatchEvent(new Event("change"));
  await wait(60);
  record(
    "OpenAI defaults to dual auto and shows the main model",
    $("newModelProtocol").value === "openai" &&
      $("newModelOpenAIMode").value === "auto" &&
      $("newModelEndpoint").value ===
        "https://api.openai.com/v1/images/generations" &&
      $("newModelResponsesEndpoint").value ===
        "https://api.openai.com/v1/responses" &&
      !$("newModelControllerField").hidden,
  );
  click($("newModelEndpointToggle"));
  await wait(40);
  const newUrlOptions = Array.from(
    document.querySelectorAll("#newModelEndpointMenu .combo-option"),
  ).map((item) => item.textContent.trim());
  record(
    "OpenAI Images URL dropdown offers the Images endpoint",
    newUrlOptions.some((label) => label.startsWith("Images API")),
    newUrlOptions.join(" | "),
  );
  $("newModelEndpointMenu").hidden = true;
  click($("newModelResponsesEndpointToggle"));
  await wait(40);
  record(
    "OpenAI Responses URL dropdown offers the Responses endpoint",
    Array.from(
      document.querySelectorAll(
        "#newModelResponsesEndpointMenu .combo-option",
      ),
    ).some((item) => item.textContent.startsWith("Responses API")),
  );
  $("newModelResponsesEndpointMenu").hidden = true;
  $("newModelOpenAIMode").value = "images";
  $("newModelOpenAIMode").dispatchEvent(new Event("change"));
  await wait(40);
  $("newModelEndpoint").value =
    "https://api.openai.com/v1/images/generations";
  $("newModelEndpoint").dispatchEvent(new Event("change"));
  await wait(40);
  record(
    "Images API hides the Responses main model field",
    $("newModelControllerField").hidden === true,
  );
  $("newModelProtocol").value = "gemini";
  $("newModelProtocol").dispatchEvent(new Event("change"));
  await wait(60);
  $("newModelEndpoint").value =
    "https://generativelanguage.googleapis.com/v1beta/interactions";
  $("newModelApiKey").value = "gemini-modal-key";
  $("newModelTheme").value = "#123456";
  $("newModelTheme").dispatchEvent(new Event("input"));
  await wait(40);
  record(
    "modal theme swatch preview updates",
    getComputedStyle($("newModelThemePreview")).backgroundColor ===
      "rgb(18, 52, 86)",
  );
  $("newModelName").value = "测试模型";
  $("newModelId").value = "gemini-test-model";
  click($("createModelButton"));
  await wait(250);
  record(
    "add model creates a tab and activates it",
    document.querySelectorAll("#modelTabs .model-tab").length ===
      modelsBefore + 1 &&
      $("settingModelId").value === "gemini-test-model",
    $("settingModelId").value,
  );
  record(
    "created model keeps its own endpoint key and theme",
    B.models.getSettingsActive().endpoint.includes("generativelanguage") &&
      B.models.getSettingsActive().theme === "#123456" &&
      B.models.getSettingsActive().apiKey === "gemini-modal-key",
  );
  record(
    "adding a model leaves the generation model alone",
    B.models.getActive().id === generationBeforeAddModel,
  );
  click($("deleteModelButton"));
  await wait(100);
  record(
    "delete model asks for confirmation",
    $("confirmModal").hidden === false &&
      $("confirmYesButton").classList.contains("is-danger"),
  );
  click($("confirmYesButton"));
  await wait(250);
  record(
    "delete model removes the tab",
    document.querySelectorAll("#modelTabs .model-tab").length === modelsBefore,
  );

  click(document.querySelector('[data-model-tab="banana21"]'));
  await wait(120);
  const generationBeforeSave = B.models.getActive();
  const settingsBeforeSave = B.models.getSettingsActive();
  $("settingApiKey").value = "test-key";
  $("settingModelTheme").value = "#654321";
  $("settingModelTheme").dispatchEvent(new Event("input"));
  click($("saveSettingsButton"));
  await wait(300);
  const savedModel = B.models.getSettingsActive();
  const generationAfterSave = B.models.getActive();
  record(
    "save persists the selected settings tab",
    savedModel.id === settingsBeforeSave.id &&
      savedModel.modelId === "gemini-nano-banana-2.1" &&
      savedModel.apiKey === "test-key" &&
      savedModel.theme === "#654321" &&
      !("timeoutMs" in savedModel) &&
      !("customDomains" in savedModel),
    savedModel.id + "/" + savedModel.modelId + "/" + savedModel.apiKey,
  );
  record(
    "model save leaves the generation model untouched",
    generationAfterSave.id === generationBeforeSave.id &&
      generationAfterSave.modelId === generationBeforeSave.modelId,
    generationAfterSave.id + "/" + generationAfterSave.modelId,
  );
  record(
    "api key is stored per model",
    localStorage.getItem("laziie-studio.api-key." + savedModel.id) ===
      "test-key",
  );
  B.models.setActive(savedModel.id);
  const savedArrays = {
    sizes: savedModel.sizes,
    thinkingLevels: savedModel.thinkingLevels,
    qualityLevels: savedModel.qualityLevels,
    complexityLevels: savedModel.complexityLevels,
    capabilities: savedModel.capabilities,
  };
  savedModel.sizes = undefined;
  savedModel.thinkingLevels = undefined;
  savedModel.qualityLevels = undefined;
  savedModel.complexityLevels = undefined;
  savedModel.capabilities = { aspectRatios: undefined };
  click($("saveSettingsButton"));
  await wait(250);
  record(
    "saving an active legacy model tolerates missing option arrays",
    !$("toastRegion").textContent.includes(
      "Cannot read properties of undefined",
    ),
    $("toastRegion").textContent.trim() +
      " | " +
      JSON.stringify(
        B.logger
          .getAll()
          .filter((entry) => entry.message === "保存模型设置失败")
          .slice(-1),
      ),
  );
  Object.assign(savedModel, savedArrays);
  B.models.persist();
  $("settingTimeout").value = "210000";
  $("settingAssetMaxAgeDays").value = "90";
  $("settingAssetMaxTotalMB").value = "256";
  click($("saveGlobalSettingsButton"));
  await wait(160);
  const savedGlobal = JSON.parse(
    localStorage.getItem("laziie-studio.settings.v1") || "{}",
  );
  record(
    "global advanced settings persist without secrets",
    savedGlobal.timeoutMs === 210000 &&
      savedGlobal.assetMaxAgeDays === 90 &&
      savedGlobal.assetMaxTotalMB === 256 &&
      savedGlobal.debugMode === true &&
      savedGlobal.customDomains ===
        "https://api.example.com\nhttps://api2.example.com" &&
      !("apiKey" in savedGlobal),
    JSON.stringify(savedGlobal),
  );
  const originalFetch = window.fetch;
  let capturedRequest = null;
  window.fetch = async (url, options) => {
    capturedRequest = { url, options };
    return new Response(
      JSON.stringify({
        models: [
          {
            name: "models/gemini-3.1-flash-image",
            displayName: "Gemini 3.1 Flash Image",
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  click($("validateSettingsButton"));
  await wait(350);
  record(
    "validate queries the Models API",
    Boolean(capturedRequest) &&
      capturedRequest.url ===
        "https://generativelanguage.googleapis.com/v1beta/models" &&
      capturedRequest.options.method === "GET" &&
      !capturedRequest.options.body,
    capturedRequest
      ? capturedRequest.options.method + " " + capturedRequest.url
      : "no request",
  );
  record(
    "validate uses the configured auth header",
    Boolean(capturedRequest) &&
      capturedRequest.options.headers["x-goog-api-key"] === "test-key",
  );
  const lastToast = document.querySelector(".toast:last-child");
  record(
    "validate reports success",
    Boolean(lastToast) &&
      lastToast.textContent.includes("测试成功") &&
      lastToast.textContent.includes("1 个模型"),
    lastToast ? lastToast.textContent : "no toast",
  );
  record(
    "validate button returns to idle",
    $("validateSettingsButton").textContent.trim() === "测试" &&
      !$("validateSettingsButton").disabled,
  );
  record(
    "test caches discovered models locally",
    B.modelCatalog.getModels(
      "gemini",
      "https://generativelanguage.googleapis.com/v1beta/interactions",
    ).some((model) => model.id === "gemini-3.1-flash-image"),
  );
  click($("settingModelToggle"));
  await wait(40);
  record(
    "model dropdown reads the cached test result",
    Array.from(
      document.querySelectorAll("#settingModelMenu .combo-option"),
    ).some((item) =>
      item.textContent.includes("gemini-3.1-flash-image"),
    ),
  );
  $("settingModelMenu").hidden = true;
  const cachedOpenAIModels = Array.from({ length: 99 }, (_, index) => ({
    id:
      index === 0
        ? "gpt-image-2.6-sunburst"
        : index === 1
          ? "gpt-image-2.5-sunburst"
          : index === 2
            ? "gpt-6-astra"
            : index === 3
              ? "gpt-5.4"
              : index === 4
                ? "gpt-4.1"
                : "gpt-image-0." + (99 - index),
    displayName: "Alias " + index,
  }));
  B.modelCatalog.remember({
    protocol: "openai",
    url: "https://api.openai.com/v1/responses",
    cacheKey: "https://api.openai.com",
    models: cachedOpenAIModels,
    testedAt: Date.now(),
  });
  record(
    "OpenAI cache lookup is shared across API URLs",
    B.modelCatalog.getModels("openai", "https://api.openai.com").length ===
      99,
  );
  const protocolBeforeCacheTest = $("settingProtocol").value;
  const endpointBeforeCacheTest = $("settingEndpoint").value;
  $("settingProtocol").value = "openai";
  $("settingProtocol").dispatchEvent(new Event("change"));
  $("settingEndpoint").value =
    "https://api.openai.com/v1/images/generations";
  click($("settingModelToggle"));
  await wait(40);
  const openAIMenuLabels = Array.from(
    document.querySelectorAll("#settingModelMenu .combo-option"),
  ).map((item) => item.textContent.trim());
  record(
    "OpenAI model menu uses IDs and sorts newest first",
    openAIMenuLabels[0] === "gpt-image-2.6-sunburst" &&
      openAIMenuLabels[1] === "gpt-image-2.5-sunburst" &&
      !openAIMenuLabels.some((label) => label.startsWith("Alias")),
    openAIMenuLabels.slice(0, 3).join(","),
  );
  $("settingModelMenu").hidden = true;
  click($("settingControllerModelToggle"));
  await wait(40);
  const controllerMenuLabels = Array.from(
    document.querySelectorAll("#settingControllerModelMenu .combo-option"),
  ).map((item) => item.textContent.trim());
  record(
    "Responses main model menu shows only GPT 5 and later test results",
    controllerMenuLabels.includes("gpt-6-astra") &&
      controllerMenuLabels.includes("gpt-5.4") &&
      !controllerMenuLabels.includes("gpt-4.1") &&
      !controllerMenuLabels.some((label) =>
        label.startsWith("gpt-image-"),
      ),
    controllerMenuLabels.join(","),
  );
  $("settingControllerModelMenu").hidden = true;
  const controllerHelp = document.querySelector(
    "#settingControllerModelField .field-help",
  );
  const controllerHelpBox = controllerHelp.getBoundingClientRect();
  const controllerHelpTooltipStyle = getComputedStyle(
    controllerHelp,
    "::after",
  );
  const controllerHelpTooltipWidth = parseFloat(
    controllerHelpTooltipStyle.width,
  );
  record(
    "Responses main model tooltip stays inside the panel",
    controllerHelpBox.right - controllerHelpTooltipWidth >= 0 &&
      controllerHelpBox.right <= window.innerWidth,
    (controllerHelpBox.right - controllerHelpTooltipWidth).toFixed(1) +
      "-" +
      controllerHelpBox.right.toFixed(1) +
      " / " +
      window.innerWidth,
  );
  $("settingOpenAIMode").value = "responses";
  $("settingOpenAIMode").dispatchEvent(new Event("change"));
  controllerHelp.dispatchEvent(new MouseEvent("mouseenter"));
  await wait(160);
  record(
    "Responses main model tooltip opens on hover",
    getComputedStyle(controllerHelp, "::after").opacity === "1",
    getComputedStyle(controllerHelp, "::after").opacity +
      "/" +
      controllerHelp.className,
  );
  controllerHelp.dispatchEvent(new MouseEvent("mouseleave"));
  $("settingProtocol").value = protocolBeforeCacheTest;
  $("settingProtocol").dispatchEvent(new Event("change"));
  $("settingEndpoint").value = endpointBeforeCacheTest;
  record(
    "combo menu has an opaque elevated background",
    getComputedStyle($("settingModelMenu")).backgroundColor ===
      "rgb(46, 48, 53)",
    getComputedStyle($("settingModelMenu")).backgroundColor,
  );
  record(
    "combo arrow matches the shared select arrow",
    $("settingModelToggle").innerHTML.includes("m7 9 5 5 5-5"),
  );
  click($("settingEndpointToggle"));
  await wait(40);
  record(
    "URL dropdown includes existing URLs for the same supplier",
    Array.from(
      document.querySelectorAll("#settingEndpointMenu .combo-option"),
    ).some((item) =>
      item.textContent.includes("generativelanguage.googleapis.com"),
    ),
  );
  $("settingEndpointMenu").hidden = true;
  window.fetch = originalFetch;
  const originalBridge = B.webviewBridge;
  let bridgeRequest = null;
  B.webviewBridge = {
    isWebView: true,
    request: async (method, params) => {
      bridgeRequest = { method, params };
      return {
        ok: true,
        status: 200,
        statusText: "OK",
        body: JSON.stringify({
          name: "models/gemini-nano-banana-2.1",
          displayName: "Gemini Nano Banana 2.1",
        }),
      };
    },
  };
  const bridgeResult = await B.gemini.testConnection({
    protocol: "gemini",
    endpoint: "https://generativelanguage.googleapis.com/v1beta/interactions",
    model: "gemini-nano-banana-2.1",
    apiKey: "bridge-key",
    timeoutMs: 30000,
  });
  record(
    "uxp validation uses the host network bridge",
    bridgeRequest?.method === "network:fetch" &&
      bridgeRequest.params.url.includes(
        "/v1beta/models/gemini-nano-banana-2.1",
      ) &&
      bridgeRequest.params.method === "GET" &&
      bridgeRequest.params.headers["x-goog-api-key"] === "bridge-key" &&
      bridgeResult.httpStatus === 200,
  );
  B.webviewBridge = originalBridge;
  const gearPath = document.querySelector('[data-view="settings"] svg path');
  record(
    "settings nav uses the six-tooth gear",
    Boolean(gearPath && gearPath.getAttribute("d").includes("20.93 9.77")),
  );

  navTo("generate");
  await wait(120);
  click(modelCard("banana21"));
  await wait(120);
  record(
    "generate card switch leaves the settings tab alone",
    document
      .querySelector('[data-model-tab="banana21"]')
      .classList.contains("is-active") &&
      modelCard("banana21").classList.contains("is-selected"),
  );
  click(modelCard("banana"));
  await wait(100);

  // Destructive confirms use the dark-red treatment.
  navTo("generate");
  await wait(80);
  click($("managePresetsButton"));
  await wait(120);
  record(
    "preset apply uses the lighter weight",
    getComputedStyle(
      document.querySelector(".preset-item-actions .primary-button"),
    ).fontWeight === "500",
  );
  record(
    "all modal overlays use the neutral color",
    Array.from(document.querySelectorAll(".modal-backdrop")).every(
      (modal) =>
        getComputedStyle(modal).backgroundColor ===
        "rgba(9, 9, 9, 0.62)",
    ),
  );
  record(
    "preset header buttons are 28px high",
    Math.round($("addPresetButton").getBoundingClientRect().height) === 28 &&
      Math.round(
        $("closePresetModalButton").getBoundingClientRect().height,
      ) === 28,
    Math.round($("addPresetButton").getBoundingClientRect().height) +
      "/" +
      Math.round(
        $("closePresetModalButton").getBoundingClientRect().height,
      ),
  );
  const presetDelete = document.querySelector(
    '[data-preset-action="delete"]',
  );
  click(presetDelete);
  await wait(120);
  const deleteConfirm = $("confirmYesButton");
  const deleteConfirmStyle = getComputedStyle(deleteConfirm);
  record(
    "preset delete confirm is destructive",
    $("confirmModal").hidden === false &&
      deleteConfirm.classList.contains("is-danger") &&
      deleteConfirmStyle.backgroundColor ===
        "rgba(255, 111, 114, 0.14)" &&
      deleteConfirmStyle.color === "rgb(255, 180, 182)" &&
      deleteConfirmStyle.fontWeight === "400",
    deleteConfirmStyle.backgroundColor + " / " + deleteConfirmStyle.color,
  );
  click($("confirmNoButton"));
  await wait(80);
  click($("closePresetModalButton"));
  await wait(80);

  navTo("sessions");
  await wait(80);
  click($("historyClearButton"));
  await wait(120);
  const clearConfirm = $("confirmYesButton");
  record(
    "history clear confirm is destructive",
    $("confirmModal").hidden === false &&
      clearConfirm.classList.contains("is-danger") &&
      clearConfirm.textContent.trim() === "清空",
    clearConfirm.textContent.trim(),
  );
  click($("confirmNoButton"));
  await wait(80);

  const activeGenerationModel = B.models.getActive();
  activeGenerationModel.apiKey = "test-key";
  const originalGenerateFetch = window.fetch;
  let generatedRequest = null;
  window.fetch = async (url, options) => {
    generatedRequest = { url, options };
    return new Response(
      JSON.stringify({
        id: "asset-generation-interaction",
        status: "completed",
        steps: [
          {
            type: "model_output",
            content: [
              {
                type: "image",
                mime_type: "image/png",
                data:
                  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==" +
                  "A".repeat(100),
              },
            ],
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  navTo("generate");
  await wait(100);
  $("autoPlaceToggle").checked = false;
  $("promptInput").value = "资产缓存回归测试";
  $("promptInput").dispatchEvent(new Event("input"));
  let resultScrollRequest = null;
  const originalScrollIntoView = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (options) {
    if (this.classList.contains("result-image-wrap")) {
      resultScrollRequest = options;
    }
  };
  click($("generateButton"));
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (!$("resultPanel").hidden) break;
    await wait(50);
  }
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (!$("generateButton").disabled) break;
    await wait(50);
  }
  await wait(50);
  Element.prototype.scrollIntoView = originalScrollIntoView;
  const generatedSession = B.sessions.getActive();
  const generatedTurn =
    generatedSession &&
    generatedSession.turns[generatedSession.turns.length - 1];
  record(
    "generated result stores an asset id and thumbnail only",
    Boolean(
      generatedTurn &&
        generatedTurn.assetId &&
        generatedTurn.thumbnail.startsWith("data:image/") &&
        !generatedTurn.image,
    ),
    generatedTurn
      ? "asset=" +
        Boolean(generatedTurn.assetId) +
        " image=" +
        Boolean(generatedTurn.image)
      : "no turn",
  );
  record(
    "generated result preview uses the lightweight thumbnail",
    ($("resultPreview").src || "").startsWith("data:image/"),
  );
  record(
    "generation scrolls to the result image",
    resultScrollRequest?.behavior === "smooth" &&
      resultScrollRequest?.block === "center",
    JSON.stringify(resultScrollRequest),
  );
  const generatedRequestBody = generatedRequest
    ? JSON.parse(generatedRequest.options.body)
    : null;
  record(
    "generation requests use JPEG for Gemini 3.1 Flash Image",
    generatedRequestBody?.response_format?.mime_type === "image/jpeg",
  );

  click(modelCard("gpt26"));
  await wait(120);
  click($("imageSizeGroup").querySelector('[data-value="auto"]'));
  await wait(60);
  click(document.querySelector('#modeGrid [data-mode="free"]'));
  await wait(80);
  B.models.getById("gpt26").apiKey = "openai-test-key";
  const openaiPointerResponse = {
    id: "resp-image-test",
    status: "completed",
    output: [
      {
        id: "ig-test",
        type: "image_generation_call",
        status: "completed",
        revised_prompt: "revised image prompt",
        result:
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
      },
    ],
  };
  let openaiRequest = null;
  window.fetch = async (url, options) => {
    openaiRequest = { url, options };
    return new Response(JSON.stringify(openaiPointerResponse), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  record(
    "GPT generation uses the Responses model settings",
    B.models.getActive().id === "gpt26" &&
      B.models.getActive().placeholder !== true &&
      Boolean(B.models.getById("gpt26").apiKey),
    B.models.getActive().id +
      "/" +
      B.models.getById("gpt26").apiKey,
  );
  const openaiResult = await B.openaiResponses.generate({
    settings: {
      protocol: "openai",
      endpoint: "https://api.openai.com/v1/responses",
      apiKey: "openai-test-key",
      model: "gpt-image-2.6-sunburst",
      controllerModel: "gpt-6-astra",
      imageSize: "auto",
      customOutputSize: "",
      quality: "auto",
      complexity: "high",
      background: "auto",
      outputFormat: "png",
      store: false,
      retryCount: 0,
      retryDelayMs: 0,
      timeoutMs: 30000,
    },
    prompt: "Responses API 回归测试",
    mode: "free",
    sources: [],
  });
  const openaiBody = openaiRequest
    ? JSON.parse(openaiRequest.options.body)
    : null;
  record(
    "GPT requests use the Responses API and Sunburst tool",
    openaiRequest?.url === "https://api.openai.com/v1/responses" &&
      openaiBody?.model === "gpt-6-astra" &&
      openaiBody?.tools?.[0]?.type === "image_generation" &&
      openaiBody?.tools?.[0]?.model === "gpt-image-2.6-sunburst" &&
      openaiBody?.tools?.[0]?.action === "generate",
    openaiRequest?.url + "/" + openaiBody?.tools?.[0]?.model,
  );
  record(
    "Responses adapter returns the response id and revised prompt",
    openaiResult.interactionId === "resp-image-test" &&
      openaiResult.revisedPrompt === "revised image prompt" &&
      openaiResult.image.base64.length > 20,
  );
  record(
    "Responses request prompt is sent without adapter concatenation",
    openaiBody?.input?.[0]?.content?.[0]?.text ===
      "Responses API 回归测试",
    openaiBody?.input?.[0]?.content?.[0]?.text,
  );
  const originalGenerateForProgress = B.assetBridge.generate;
  let progressAtRequestStart = null;
  let progressAtReturn = null;
  let progressAtPreview = null;
  B.assetBridge.generate = async (params) => {
    progressAtRequestStart = {
      title: $("progressTitle").textContent,
      detail: $("progressDetail").textContent,
      hidden: $("progressPanel").hidden,
    };
    await new Promise((resolve) => setTimeout(resolve, 40));
    params.onProgress?.({
      stage: "return-result",
      title: "返回结果",
      detail: "测试返回阶段",
      progress: 58,
    });
    progressAtReturn = {
      title: $("progressTitle").textContent,
      detail: $("progressDetail").textContent,
      hidden: $("progressPanel").hidden,
    };
    await new Promise((resolve) => setTimeout(resolve, 40));
    params.onProgress?.({
      stage: "prepare-preview",
      title: "准备预览",
      detail: "测试预览阶段",
      progress: 78,
    });
    progressAtPreview = {
      title: $("progressTitle").textContent,
      detail: $("progressDetail").textContent,
      hidden: $("progressPanel").hidden,
    };
    await new Promise((resolve) => setTimeout(resolve, 40));
    return {
      assetId: "",
      previewDataUrl:
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
      mimeType: "image/png",
      width: 1,
      height: 1,
      interactionId: "progress-stage-test",
    };
  };
  $("promptInput").value = "生成进度阶段测试";
  $("promptInput").dispatchEvent(new Event("input"));
  click($("generateButton"));
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (progressAtPreview) break;
    await wait(20);
  }
  record(
    "generation progress starts at the request API stage",
    progressAtRequestStart?.hidden === false &&
      progressAtRequestStart?.title === "请求API",
    JSON.stringify(progressAtRequestStart),
  );
  record(
    "generation progress reflects the host return result stage",
    progressAtReturn?.hidden === false &&
      progressAtReturn?.title === "返回结果" &&
      progressAtReturn?.detail.includes("测试返回阶段"),
    JSON.stringify(progressAtReturn),
  );
  record(
    "generation progress prepares the preview after returning the result",
    progressAtPreview?.hidden === false &&
      progressAtPreview?.title === "准备预览" &&
      progressAtPreview?.detail.includes("测试预览阶段"),
    JSON.stringify(progressAtPreview),
  );
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (!$("generateButton").disabled) break;
    await wait(20);
  }
  B.assetBridge.generate = originalGenerateForProgress;

  const originalPreparePlacementSelection =
    B.photoshop.preparePlacementSelection;
  const originalPlaceAssetForSelection = B.assetBridge.placeAsset;
  const originalGenerateForSelection = B.assetBridge.generate;
  let placementOptions = null;
  B.photoshop.preparePlacementSelection = async () => ({
    documentId: 77,
    selectionBounds: {
      left: 140,
      top: 120,
      right: 260,
      bottom: 200,
    },
    selectionChannelName: "Callapic Placement Selection test",
  });
  B.assetBridge.generate = async () => ({
    assetId: "selection-placement-result",
    previewDataUrl:
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
    mimeType: "image/png",
    width: 512,
    height: 512,
    interactionId: "selection-placement-test",
  });
  B.assetBridge.placeAsset = async (_assetId, options) => {
    placementOptions = options;
    return {
      placed: true,
      layerId: 99,
      maskApplied: true,
      maskReason: "",
    };
  };
  $("autoPlaceToggle").checked = true;
  $("promptInput").value = "沿用当前选区继续生成";
  $("promptInput").dispatchEvent(new Event("input"));
  click($("generateButton"));
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (placementOptions && !$("generateButton").disabled) break;
    await wait(25);
  }
  record(
    "continued generation uses the current Photoshop selection without adding a reference",
    placementOptions?.fromSelection === true &&
      placementOptions?.selectionChannelName ===
        "Callapic Placement Selection test" &&
      placementOptions?.selectionBounds?.right === 260,
    JSON.stringify(placementOptions),
  );
  B.photoshop.preparePlacementSelection = originalPreparePlacementSelection;
  B.assetBridge.placeAsset = originalPlaceAssetForSelection;
  B.assetBridge.generate = originalGenerateForSelection;
  $("autoPlaceToggle").checked = false;

  const thoughtModelBeforeTest = B.models.getActive().id;
  click(modelCard("banana"));
  await wait(100);
  click(
    $("thinkingSummariesGroup").querySelector('[data-value="auto"]'),
  );
  await wait(60);
  const originalGenerateForThoughts = B.assetBridge.generate;
  const originalGetAssetForThoughts = B.assetBridge.getAssetDataUrl;
  const thoughtImageDataUrl =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==";
  B.assetBridge.generate = async () => ({
    assetId: "thought-test-result",
    previewDataUrl: thoughtImageDataUrl,
    mimeType: "image/png",
    width: 1,
    height: 1,
    interactionId: "thought-test-interaction",
    thoughtSummaries: [
      "**Extending the Scene's Edges**\n\nI'm focusing on expanding the scene.",
    ],
    thoughtAssets: [
      {
        assetId: "thought-test-image",
        mimeType: "image/jpeg",
        previewDataUrl: "",
      },
    ],
  });
  B.assetBridge.getAssetDataUrl = async (assetId) => ({
    assetId,
    mimeType: "image/jpeg",
    width: 1,
    height: 1,
    dataUrl: thoughtImageDataUrl,
  });
  $("promptInput").value = "思考图与 Markdown 测试";
  $("promptInput").dispatchEvent(new Event("input"));
  click($("generateButton"));
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (
      $("thoughtContent").querySelector(".thought-summary-text strong") &&
      $("thoughtContent").querySelector(".thought-image")
    ) {
      break;
    }
    await wait(30);
  }
  const thoughtMarkdown = $("thoughtContent").querySelector(
    ".thought-summary-text",
  );
  const thoughtImage = $("thoughtContent").querySelector(".thought-image");
  record(
    "thought summaries render Markdown instead of raw markers",
    Boolean(
      thoughtMarkdown &&
        thoughtMarkdown.querySelector("strong")?.textContent ===
          "Extending the Scene's Edges" &&
        !thoughtMarkdown.textContent.includes("**"),
    ),
    thoughtMarkdown?.textContent || "",
  );
  record(
    "thought images load from their saved asset",
    Boolean(
      thoughtImage &&
        thoughtImage.src.startsWith("data:image/") &&
        !thoughtImage.src.includes("undefined"),
    ),
    thoughtImage?.src || "",
  );
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (!$("generateButton").disabled) break;
    await wait(20);
  }
  const thoughtSession = B.sessions.getActive();
  const thoughtTurn =
    thoughtSession &&
    thoughtSession.turns[thoughtSession.turns.length - 1];
  record(
    "thought image asset ids persist with the session turn",
    thoughtTurn?.thoughtAssets?.[0]?.assetId === "thought-test-image",
    JSON.stringify(thoughtTurn?.thoughtAssets || []),
  );
  B.assetBridge.generate = originalGenerateForThoughts;
  B.assetBridge.getAssetDataUrl = originalGetAssetForThoughts;
  click(modelCard(thoughtModelBeforeTest));
  await wait(100);

  const originalGenerateForRevisedPrompt = B.assetBridge.generate;
  let revisedPromptGenerateParams = null;
  B.assetBridge.generate = async (params) => {
    revisedPromptGenerateParams = params;
    return {
      assetId: "",
      previewDataUrl:
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
      mimeType: "image/png",
      width: 1,
      height: 1,
      interactionId: "resp-revised-prompt",
      revisedPrompt: "改写后的提示词测试",
    };
  };
  $("promptInput").value = "保持原样发送的提示词";
  $("promptInput").dispatchEvent(new Event("input"));
  click($("generateButton"));
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (!$("resultRevisedPrompt").hidden) break;
    await wait(50);
  }
  record(
    "generation passes the input prompt unchanged",
    revisedPromptGenerateParams?.prompt === "保持原样发送的提示词" &&
      !Object.prototype.hasOwnProperty.call(
        revisedPromptGenerateParams || {},
        "modeInstruction",
      ),
    revisedPromptGenerateParams?.prompt,
  );
  record(
    "generated result shows the revised prompt above the image",
    !$("resultRevisedPrompt").hidden &&
      $("resultRevisedPromptText").textContent === "改写后的提示词测试" &&
      $("resultRevisedPrompt").nextElementSibling ===
        $("resultPreview").closest(".result-image-wrap"),
    $("resultRevisedPromptText").textContent,
  );
  B.assetBridge.generate = originalGenerateForRevisedPrompt;
  if (modeLabelNow() === "多轮迭代模式") {
    click($("sessionModeButton"));
    await wait(80);
  }
  click(document.querySelector('[data-api-mode="images"]'));
  await wait(40);
  click(document.querySelector('#modeGrid [data-mode="inpaint"]'));
  await wait(80);
  let localEditRequest = null;
  let localEditCalls = 0;
  let clearLocalRequest = null;
  let deletedServerIds = [];
  let clearCachedFilesRequest = null;
  let regularSelectionCapture = false;
  const capturedSourceKinds = [];
  let maskedGenerateParams = null;
  const originalPrepareLocalEdit = B.photoshop.prepareLocalEdit;
  const originalCaptureSource = B.photoshop.captureSource;
  const originalClearLocalMaskCache = B.photoshop.clearLocalMaskCache;
  const originalClearLocalMaskFiles = B.photoshop.clearLocalMaskFiles;
  const originalUpdateLocalMask = B.photoshop.updateLocalMask;
  const originalDeleteOpenAIFiles = B.photoshop.deleteOpenAIFiles;
  B.photoshop.captureSource = async (kind) => {
    capturedSourceKinds.push(kind);
    if (kind === "selection") regularSelectionCapture = true;
    if (kind === "document") {
      return {
        id: "mask-document-source",
        kind: "document",
        label: "当前文档",
        slotName: "",
        mimeType: "image/png",
        base64:
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
        url:
          "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
        width: 1,
        height: 1,
        documentId: 77,
      };
    }
    return originalCaptureSource(kind);
  };
  B.photoshop.prepareLocalEdit = async (options) => {
    localEditRequest = options;
    localEditCalls += 1;
    return {
      maskCacheId: "mask-cache-" + localEditCalls,
      maskPreviewDataUrl:
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
      maskSourceDataUrl:
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
      width: 1,
      height: 1,
      documentId: 77,
      documentName: "mask-test.psd",
      selectionBounds: { left: 0, top: 0, right: 1, bottom: 1 },
      selectionChannelName: "Callapic mask test",
    };
  };
  B.photoshop.clearLocalMaskCache = async (id, settings, deleteFiles) => {
    clearLocalRequest = { id, settings, deleteFiles };
    return true;
  };
  B.photoshop.clearLocalMaskFiles = async (id, settings) => {
    clearCachedFilesRequest = { id, settings };
    return true;
  };
  B.photoshop.updateLocalMask = async () => true;
  B.photoshop.deleteOpenAIFiles = async (settings, ids) => {
    deletedServerIds = ids.slice();
    return true;
  };
  click($("addSelectionSource"));
  await wait(120);
  record(
    "selection source button only captures a reference image",
    regularSelectionCapture && localEditCalls === 0,
  );
  $("maskToggle").checked = true;
  $("maskToggle").dispatchEvent(new Event("change"));
  await wait(80);
  record(
    "mask toggle reveals the local mask panel",
    !$("maskPanel").hidden &&
      !$("maskToggle").disabled &&
      $("maskToggle").checked,
  );
  click($("addMaskButton"));
  await wait(180);
  record(
    "adding a mask prepares only a local preview and cache",
    localEditCalls === 1 &&
      localEditRequest?.targetWidth === 1 &&
      localEditRequest?.targetHeight === 1 &&
      !Object.prototype.hasOwnProperty.call(
        localEditRequest || {},
        "uploadFiles",
      ) &&
      !$("maskPreviewImage").hidden &&
      $("addMaskButton").disabled &&
      !$("updateMaskButton").disabled,
    JSON.stringify(localEditRequest),
  );
  click($("updateMaskButton"));
  await wait(180);
  record(
    "updating a mask replaces the local cache without uploading",
    localEditCalls === 2 &&
      clearLocalRequest?.id === "mask-cache-1" &&
      clearLocalRequest?.deleteFiles === true &&
      !$("maskPreviewImage").hidden,
  );
  click($("addDocumentSource"));
  await wait(120);
  const firstFilledSlot = document.querySelector(
    ".source-slot.is-filled [data-remove-source]",
  );
  if (firstFilledSlot) {
    click(firstFilledSlot);
    await wait(120);
  }
  record(
    "changing the first reference keeps the independent mask",
    firstFilledSlot &&
      !$("maskPreviewImage").hidden &&
      !$("updateMaskButton").disabled &&
      !$("clearLocalMaskButton").disabled,
  );
  const originalGenerateForMask = B.assetBridge.generate;
  B.assetBridge.generate = async (params) => {
    maskedGenerateParams = params;
    return {
      assetId: "",
      previewDataUrl:
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
      mimeType: "image/png",
      width: 1,
      height: 1,
      interactionId: "masked-generate",
      maskFileIds: ["file-local-image", "file-local-mask"],
    };
  };
  $("promptInput").value = "带蒙版生成";
  $("promptInput").dispatchEvent(new Event("input"));
  click($("generateButton"));
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (!$("clearServerMaskButton").disabled) break;
    await wait(50);
  }
  record(
    "generation defers mask upload and passes only the cache id",
    maskedGenerateParams?.sources?.[0]?.maskCacheId === "mask-cache-2" &&
      !maskedGenerateParams?.sources?.[0]?.maskFileId,
  );
  record(
    "server file ids become available only after generation",
    !$("clearServerMaskButton").disabled,
  );
  click($("clearServerMaskButton"));
  await wait(120);
  record(
    "clear server file ids calls the host cleanup",
    deletedServerIds.length === 2 &&
      clearCachedFilesRequest?.id === "mask-cache-2",
    JSON.stringify({
      deletedServerIds,
      clearCachedFilesRequest,
    }),
  );
  click($("clearLocalMaskButton"));
  await wait(120);
  record(
    "clear local mask cache keeps server cleanup separate",
    clearLocalRequest?.id === "mask-cache-2" &&
      clearLocalRequest?.deleteFiles === false &&
      $("maskPreviewImage").hidden,
  );
  click($("clearSourcesButton"));
  await wait(100);
  if (!$("confirmModal").hidden) {
    click($("confirmYesButton"));
    await wait(100);
  }
  click($("addMaskButton"));
  await wait(180);
  record(
    "adding a mask without references captures the document into slot one",
    capturedSourceKinds.includes("document") &&
      document.querySelectorAll(".source-slot img").length === 1 &&
      localEditCalls === 3,
    JSON.stringify({
      capturedSourceKinds,
      sourceCount: document.querySelectorAll(".source-slot img").length,
      localEditCalls,
    }),
  );
  B.assetBridge.generate = originalGenerateForMask;
  B.photoshop.prepareLocalEdit = originalPrepareLocalEdit;
  B.photoshop.captureSource = originalCaptureSource;
  B.photoshop.clearLocalMaskCache = originalClearLocalMaskCache;
  B.photoshop.clearLocalMaskFiles = originalClearLocalMaskFiles;
  B.photoshop.updateLocalMask = originalUpdateLocalMask;
  B.photoshop.deleteOpenAIFiles = originalDeleteOpenAIFiles;

  const originalAssetGenerate = B.assetBridge.generate;
  const originalGetAssetDataUrl = B.assetBridge.getAssetDataUrl;
  const fallbackImageDataUrl =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==";
  B.assetBridge.generate = async () => ({
    assetId: "fallback-thumbnail-asset",
    mimeType: "image/png",
    width: 1,
    height: 1,
    previewDataUrl: "",
    interactionId: "fallback-thumbnail-interaction",
    status: "completed",
    thoughtSummaries: [],
    thoughtAssets: [],
    usage: null,
  });
  B.assetBridge.getAssetDataUrl = async () => ({
    assetId: "fallback-thumbnail-asset",
    mimeType: "image/png",
    width: 1,
    height: 1,
    dataUrl: fallbackImageDataUrl,
  });
  $("promptInput").value = "缩略图回填测试";
  $("promptInput").dispatchEvent(new Event("input"));
  const fallbackBaseCount = generatedSession.turns.length;
  click($("generateButton"));
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const active = B.sessions.getActive();
    const last = active && active.turns[active.turns.length - 1];
    if (
      active &&
      active.turns.length > fallbackBaseCount &&
      last &&
      last.thumbnail
    ) {
      break;
    }
    await wait(50);
  }
  const fallbackSession = B.sessions.getActive();
  const fallbackTurn =
    fallbackSession &&
    fallbackSession.turns[fallbackSession.turns.length - 1];
  record(
    "missing host thumbnail is rebuilt in the webview",
    Boolean(fallbackTurn && fallbackTurn.thumbnail.startsWith("data:image/")),
  );
  B.assetBridge.generate = originalAssetGenerate;
  B.assetBridge.getAssetDataUrl = originalGetAssetDataUrl;
  window.fetch = originalGenerateFetch;
  $("autoPlaceToggle").checked = true;
  return results;
})()
`;

function fail(message) {
  console.error("Headless check failed:");
  console.error(message);
  process.exit(1);
}

async function waitForVersion() {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (response.ok) return await response.json();
    } catch (error) {
      // Chrome not ready yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error("Chrome DevTools endpoint did not come up");
}

async function openTarget(url) {
  const response = await fetch(
    `http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(url)}`,
    { method: "PUT" },
  );
  if (!response.ok) {
    throw new Error(`Unable to open page target (${response.status})`);
  }
  return response.json();
}

function connect(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    socket.addEventListener("open", () => resolve(socket));
    socket.addEventListener("error", () => reject(new Error("CDP socket error")));
  });
}

function makeSend(socket) {
  let counter = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const entry = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) entry.reject(new Error(JSON.stringify(message.error)));
      else entry.resolve(message.result);
    }
  });
  return (method, params) =>
    new Promise((resolve, reject) => {
      counter += 1;
      pending.set(counter, { resolve, reject });
      socket.send(JSON.stringify({ id: counter, method, params: params || {} }));
    });
}

async function main() {
  if (!fs.existsSync(CHROME)) {
    fail(`Chrome not found at ${CHROME}. Set CHROME_PATH to override.`);
  }
  const chrome = spawn(
    CHROME,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--allow-file-access-from-files",
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${userDataDir}`,
      "--window-size=460,900",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );

  try {
    await waitForVersion();
    const target = await openTarget("about:blank");
    const socket = await connect(target.webSocketDebuggerUrl);
    const send = makeSend(socket);
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Network.enable");
    await send("Network.setCacheDisabled", { cacheDisabled: true });
    await send("Page.addScriptToEvaluateOnNewDocument", {
      source:
        "try { localStorage.clear(); } catch (e) {} window.__errors = []; window.addEventListener('error', function (e) { window.__errors.push(String(e.message)); }); window.addEventListener('unhandledrejection', function (e) { window.__errors.push('rejection: ' + String((e.reason && e.reason.message) || e.reason)); });",
    });
    await send("Page.navigate", { url: PAGE_URL });
    for (let attempt = 0; attempt < 120; attempt += 1) {
      const probe = await send("Runtime.evaluate", {
        expression: "Boolean(window.Laziie && window.Laziie.constants)",
        returnByValue: true,
      });
      if (probe.result && probe.result.value) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    const outcome = await send("Runtime.evaluate", {
      expression: BROWSER_TEST,
      awaitPromise: true,
      returnByValue: true,
    });
    if (outcome.exceptionDetails) {
      fail(JSON.stringify(outcome.exceptionDetails, null, 2));
    }
    const results = outcome.result.value || [];
    let failed = 0;
    results.forEach((item) => {
      if (!item.ok) failed += 1;
      const mark = item.ok ? "PASS" : "FAIL";
      const extra = item.extra ? `  (${item.extra})` : "";
      console.log(`${mark}  ${item.name}${extra}`);
    });
    console.log("");
    console.log(
      `${results.length - failed}/${results.length} checks passed.`,
    );
    if (failed > 0) process.exitCode = 1;

    if (process.env.SHOTS) {
    await send("Emulation.setDeviceMetricsOverride", {
      width: 360,
      height: 820,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const layoutProbe = await send("Runtime.evaluate", {
      expression: `(async () => {
        const nav = document.querySelector('[data-view="generate"]');
        if (nav) nav.click();
        await new Promise((r) => setTimeout(r, 150));
        const bar = document.getElementById("generateActionBar");
        const btn = document.getElementById("generateButton");
        const hint = document.getElementById("contextHint");
        const rect = btn.getBoundingClientRect();
        const wrap = document.querySelector(".session-mode-wrap");
        const hintText = document.querySelector(".context-hint-text");
        const main = document.querySelector(".action-bar-main");
        const cs = (el, prop) => getComputedStyle(el).getPropertyValue(prop);
        return JSON.stringify({
          viewport: window.innerWidth,
          barClient: bar.clientWidth,
          barScroll: bar.scrollWidth,
          barOverflow: bar.scrollWidth - bar.clientWidth,
          wrapW: wrap.offsetWidth,
          wrapFlex: cs(wrap, "flex"),
          hintW: hint.offsetWidth,
          hintFlex: cs(hint, "flex"),
          hintMinW: cs(hint, "min-width"),
          hintTextW: hintText.offsetWidth,
          hintTextScroll: hintText.scrollWidth,
          mainW: main.offsetWidth,
          mainFlex: cs(main, "flex"),
          btnWidth: Math.round(rect.width),
          btnRight: Math.round(rect.right),
        });
      })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    console.log("layout@360 " + layoutProbe.result.value);
    await send("Emulation.clearDeviceMetricsOverride");

      const shotDir =
        process.env.SHOT_DIR || path.join(os.tmpdir(), "laziie-shots");
      fs.mkdirSync(shotDir, { recursive: true });
      const shot = async (name, width, height, setup) => {
        await send("Emulation.setDeviceMetricsOverride", {
          width,
          height,
          deviceScaleFactor: 2,
          mobile: false,
        });
        if (setup) {
          await send("Runtime.evaluate", {
            expression: setup,
            awaitPromise: true,
          });
        }
        await new Promise((resolve) => setTimeout(resolve, 250));
        const image = await send("Page.captureScreenshot", { format: "png" });
        const file = path.join(shotDir, `${name}.png`);
        fs.writeFileSync(file, Buffer.from(image.data, "base64"));
        console.log(`shot  ${file}`);
        await send("Emulation.clearDeviceMetricsOverride");
      };
      const goGenerate = `(async () => {
        const $ = (id) => document.getElementById(id);
        document.querySelector('[data-view=\"generate\"]').click();
        await new Promise((r) => setTimeout(r, 120));
        if ($('sessionModeLabel').textContent.trim() !== '多轮迭代模式') {
          $('sessionModeButton').click();
          await new Promise((r) => setTimeout(r, 120));
        }
        return true;
      })()`;
      await shot("generate-460", 460, 900, goGenerate);
      const showMaskPanel = `(async () => {
        const B = window.Laziie;
        const $ = (id) => document.getElementById(id);
        document.querySelector('[data-view="generate"]').click();
        await new Promise((r) => setTimeout(r, 120));
        const gpt = document.querySelector('#modelGrid [data-model="gpt26"]');
        if (gpt) gpt.click();
        await new Promise((r) => setTimeout(r, 120));
        $("maskToggle").checked = true;
        $("maskToggle").dispatchEvent(new Event("change"));
        B.photoshop.prepareLocalEdit = async () => ({
          maskCacheId: "mask-preview",
          maskPreviewDataUrl:
            "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
          width: 1,
          height: 1,
          selectionBounds: { left: 0, top: 0, right: 1, bottom: 1 },
        });
        $("addMaskButton").click();
        await new Promise((r) => setTimeout(r, 220));
        document.querySelector(".mask-panel").scrollIntoView({ block: "center" });
        await new Promise((r) => setTimeout(r, 180));
        return true;
      })()`;
      await shot("mask-panel-460", 460, 720, showMaskPanel);
      await shot("generate-360", 360, 820, null);
      const showUndo = `(async () => {
        document.querySelector('[data-view=\"sessions\"]').click();
        await new Promise((r) => setTimeout(r, 180));
        const del = document.querySelector('[data-delete-session]');
        if (del) del.click();
        await new Promise((r) => setTimeout(r, 250));
        return true;
      })()`;
      await shot("undo-toast-460", 460, 420, showUndo);
      const showPreview = `(async () => {
        document.querySelector('[data-view=\"generate\"]').click();
        await new Promise((r) => setTimeout(r, 200));
        const trigger = document.getElementById("contextPreviewTrigger");
        trigger.dispatchEvent(new Event("mouseenter"));
        await new Promise((r) => setTimeout(r, 1200));
        return true;
      })()`;
      const showSettings = `(async () => {
        document.querySelector('[data-view=\"settings\"]').click();
        await new Promise((r) => setTimeout(r, 250));
        return true;
      })()`;
      await shot("preview-open-460", 460, 720, showPreview);
      await shot("settings-api-key-460", 460, 620, showSettings);
      const showDebugImport = `(async () => {
        const modal = document.getElementById("debugImportModal");
        if (!modal.hidden) {
          document.getElementById("closeDebugImportButton").click();
          await new Promise((r) => setTimeout(r, 80));
        }
        document.querySelector('[data-view="settings"]').click();
        await new Promise((r) => setTimeout(r, 160));
        document.getElementById("debugImportButton").click();
        await new Promise((r) => setTimeout(r, 120));
        const input = document.getElementById("debugImportInput");
        input.value = encodeURIComponent(JSON.stringify({
          "laziie-studio.settings.v1": "{}",
          "laziie-studio.sessions.v1": "[]"
        }));
        input.dispatchEvent(new Event("input"));
        return true;
      })()`;
      await shot("settings-debug-import-460", 460, 620, showDebugImport);
      await shot("settings-debug-import-360", 360, 760, showDebugImport);
      const showDangerConfirm = `(async () => {
        document.querySelector('[data-view=\"generate\"]').click();
        await new Promise((r) => setTimeout(r, 120));
        document.getElementById("managePresetsButton").click();
        await new Promise((r) => setTimeout(r, 150));
        const del = document.querySelector('[data-preset-action=\"delete\"]');
        if (del) del.click();
        await new Promise((r) => setTimeout(r, 200));
        return true;
      })()`;
      await shot("confirm-delete-460", 460, 520, showDangerConfirm);
      const showSettingsVisible = `(async () => {
        if (!document.getElementById("confirmModal").hidden) {
          document.getElementById("confirmNoButton").click();
          await new Promise((r) => setTimeout(r, 120));
        }
        if (!document.getElementById("presetModal").hidden) {
          document.getElementById("closePresetModalButton").click();
          await new Promise((r) => setTimeout(r, 120));
        }
        document.querySelector('[data-view=\"settings\"]').click();
        await new Promise((r) => setTimeout(r, 200));
        const toggle = document.getElementById("toggleApiKey");
        if (
          document
            .getElementById("settingApiKey")
            .classList.contains("is-masked")
        ) {
          toggle.click();
        }
        await new Promise((r) => setTimeout(r, 200));
        return true;
      })()`;
      await shot("settings-api-key-visible-460", 460, 360, showSettingsVisible);
      const showModels = `(async () => {
        document.querySelector('[data-view=\"generate\"]').click();
        await new Promise((r) => setTimeout(r, 160));
        const option = document.querySelector('[data-model=\"banana21\"]');
        if (option) option.click();
        await new Promise((r) => setTimeout(r, 180));
        document.querySelector('.model-grid').scrollIntoView({ block: 'center' });
        await new Promise((r) => setTimeout(r, 220));
        return true;
      })()`;
      await shot("models-460", 460, 520, showModels);
      const showModelSettings = `(async () => {
        document.querySelector('[data-view=\"settings\"]').click();
        await new Promise((r) => setTimeout(r, 200));
        document.querySelector('.model-tabs').scrollIntoView({ block: 'start' });
        await new Promise((r) => setTimeout(r, 220));
        return true;
      })()`;
      await shot("settings-models-460", 460, 700, showModelSettings);
      const showControllerTooltip = `(async () => {
        document.querySelector('[data-view="settings"]').click();
        await new Promise((r) => setTimeout(r, 180));
        const tab = document.querySelector('[data-model-tab="gpt26"]');
        if (tab) tab.click();
        await new Promise((r) => setTimeout(r, 180));
        const field = document.getElementById("settingControllerModelField");
        field.scrollIntoView({ block: 'center' });
        const help = field.querySelector(".field-help");
        if (help) {
          help.dispatchEvent(new MouseEvent("mouseenter"));
        }
        await new Promise((r) => setTimeout(r, 220));
        return true;
      })()`;
      await shot("settings-controller-tooltip-460", 460, 520, showControllerTooltip);
      const showAdvanced = `(async () => {
        document.querySelector('[data-view=\"settings\"]').click();
        await new Promise((r) => setTimeout(r, 200));
        document.querySelector('.settings-advanced').scrollIntoView({ block: 'center' });
        await new Promise((r) => setTimeout(r, 220));
        return true;
      })()`;
      await shot("settings-advanced-460", 460, 560, showAdvanced);
      const showModelModal = `(async () => {
        document.querySelector('[data-view=\"settings\"]').click();
        await new Promise((r) => setTimeout(r, 180));
        document.querySelector('.model-tabs').scrollIntoView({ block: 'start' });
        document.getElementById("addModelButton").click();
        await new Promise((r) => setTimeout(r, 220));
        return true;
      })()`;
      await shot("model-modal-460", 460, 520, showModelModal);
      const showModalDropdown = `(async () => {
        const trigger = document.querySelector(".model-modal-body .custom-select-trigger");
        if (trigger) trigger.click();
        await new Promise((r) => setTimeout(r, 220));
        return true;
      })()`;
      await shot("model-modal-dropdown-460", 460, 620, showModalDropdown);
      const showPinnedSessions = `(async () => {
        const B = window.Laziie;
        if (!document.getElementById("modelModal").hidden) {
          document.getElementById("closeModelModalButton").click();
          await new Promise((r) => setTimeout(r, 120));
        }
        document.querySelector('[data-view=\"sessions\"]').click();
        await new Promise((r) => setTimeout(r, 220));
        if (!document.querySelector('[data-pin-session]')) {
          B.sessions.create({ title: "置顶示例" });
          await new Promise((r) => setTimeout(r, 220));
        }
        const pin = document.querySelector('[data-pin-session]');
        if (pin && !pin.classList.contains('is-pinned')) pin.click();
        await new Promise((r) => setTimeout(r, 220));
        return true;
      })()`;
      await shot("sessions-pinned-460", 460, 600, showPinnedSessions);
      const showClearConfirm = `(async () => {
        const B = window.Laziie;
        if (!B.sessions.getAll().some((session) => !session.pinned)) {
          B.sessions.create({ title: "未固定示例" });
          await new Promise((r) => setTimeout(r, 200));
        }
        document.getElementById("historyClearButton").click();
        await new Promise((r) => setTimeout(r, 250));
        return true;
      })()`;
      await shot("confirm-clear-460", 460, 620, showClearConfirm);
    }

    socket.close();
  } finally {
    if (process.platform === "win32") {
      try {
        spawn("taskkill", ["/pid", String(chrome.pid), "/t", "/f"], {
          stdio: "ignore",
        });
      } catch (error) {
        chrome.kill();
      }
    } else {
      chrome.kill();
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch (error) {
      // Chrome can briefly retain lock files after the process is killed.
    }
  }
}

main().catch((error) => fail(error.stack || String(error)));
