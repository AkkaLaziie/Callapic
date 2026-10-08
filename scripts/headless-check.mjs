// Headless Chrome DOM/interaction harness for the Laziie AI panel.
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

  for (let i = 0; i < 80; i += 1) {
    if (window.Banana && $("sessionModeButton") && $("appVersion")) break;
    await wait(100);
  }
  record("panel booted", Boolean(window.Banana && $("sessionModeButton")));
  record(
    "version is v0.1.2",
    $("appVersion").textContent.trim() === "v0.1.2",
    $("appVersion").textContent.trim(),
  );

  localStorage.clear();
  const B = window.Banana;
  record(
    "constants version matches file",
    B.constants.VERSION === "0.1.2",
    B.constants.VERSION,
  );
  record(
    "session state storage key present",
    Boolean(B.constants.STORAGE_KEYS.sessionState),
  );
  B.sessions.clear();
  const modeLabelNow = () => $("sessionModeButton").textContent.trim();
  record(
    "mode button shows a known label",
    modeLabelNow() === "单次指令" || modeLabelNow() === "多轮迭代",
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

  if (modeLabelNow() !== "单次指令") {
    click($("sessionModeButton"));
    await wait(30);
  }
  record("reached single mode", modeLabelNow() === "单次指令", modeLabelNow());
  record("single mode hides context hint", $("contextHint").hidden === true);

  click($("sessionModeButton"));
  await wait(30);
  record("reached multi mode", modeLabelNow() === "多轮迭代", modeLabelNow());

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
      stopSequences: "",
      googleSearch: false,
      store: true,
      autoPlace: false,
    },
    sourceRefs: [
      { id: sourceId, slotName: "参考图 1", kind: "file", width: 1, height: 1 },
    ],
    requestSourceIds: [sourceId],
    contextSourceIds: [sourceId],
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
  click(resendButton);
  await wait(30);
  const requestSlot = document.querySelector(".source-slot.is-request");
  record("resend marks the reference for this turn", Boolean(requestSlot));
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
        expression: "Boolean(window.Banana && window.Banana.constants)",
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
        if ($('sessionModeButton').textContent.trim() !== '多轮迭代') {
          $('sessionModeButton').click();
          await new Promise((r) => setTimeout(r, 120));
        }
        return true;
      })()`;
      const seedSample = `(async () => {
        const B = window.Banana;
        B.sessions.clear();
        const session = B.sessions.create({ title: "样例 · A/B/B2/C/C2" });
        const files = ["doc/a.jpg", "doc/b.jpg", "doc/b2.jpg", "doc/c.jpg", "doc/c2.jpg"];
        for (let index = 0; index < files.length; index += 1) {
          await B.sessions.addTurn(session.id, {
            prompt: "轮次 " + (index + 1) + " 示例提示词",
            mode: index === 0 ? "free" : "inpaint",
            interactionId: "sample-" + (index + 1),
            thumbnail: files[index],
            width: 512,
            height: 341,
            settingsSnapshot: {
              aspectRatio: "3:2",
              imageSize: "1K",
              thinkingLevel: "high",
              thinkingSummaries: "none",
            },
            sourceRefs: [],
            requestSourceIds: [],
            contextSourceIds: [],
            placement: { placed: false, maskApplied: false },
          });
        }
        document.querySelector('[data-view=\"sessions\"]').click();
        await new Promise((r) => setTimeout(r, 200));
        return true;
      })()`;
      const expandSample = `(async () => {
        const toggle = document.querySelector('[data-toggle-session]');
        if (toggle && !document.querySelector('.session-item.is-expanded')) {
          toggle.click();
        }
        await new Promise((r) => setTimeout(r, 200));
        return true;
      })()`;
      await shot("generate-460", 460, 900, goGenerate);
      await shot("generate-360", 360, 820, null);
      await shot("sample-collapsed-460", 460, 820, seedSample);
      await shot("sample-expanded-460", 460, 900, expandSample);
      await shot("sample-expanded-360", 360, 820, null);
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
  }
}

main().catch((error) => fail(error.stack || String(error)));
