(function () {
  "use strict";

  const root = (window.Laziie = window.Laziie || {});
  const utils = root.utils;
  const logger = root.logger;

  let photoshopModule = null;

  function getPhotoshop() {
    if (!photoshopModule) {
      photoshopModule = require("photoshop");
    }
    return photoshopModule;
  }

  function getUxp() {
    return require("uxp");
  }

  async function executeModal(label, callback, timeoutMs) {
    const { core } = getPhotoshop();
    return core.executeAsModal(callback, {
      commandName: label || "Callapic",
      timeOut: Math.max(15000, Number(timeoutMs) || 15000),
    });
  }

  function ensureDocument() {
    const { app } = getPhotoshop();
    const doc = app.activeDocument;
    if (!doc) throw new Error("请先打开一个 Photoshop 文档");
    return doc;
  }

  async function createTempFile(prefix, extension) {
    const storage = getUxp().storage;
    const folder = await storage.localFileSystem.getTemporaryFolder();
    const safePrefix = String(prefix || "callapic").replace(/[^\w-]+/g, "-");
    const name = `${safePrefix}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 7)}.${extension || "png"}`;
    return folder.createFile(name, { overwrite: true });
  }

  async function writeFileBase64(file, base64) {
    const storage = getUxp().storage;
    const bytes = utils.base64ToUint8Array(base64);
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    );
    await file.write(buffer, { format: storage.formats.binary });
  }

  function flattenLayers(layers, output) {
    const list = output || [];
    Array.from(layers || []).forEach((layer) => {
      list.push(layer);
      if (layer.layers && layer.layers.length) {
        flattenLayers(layer.layers, list);
      }
    });
    return list;
  }

  function unionBounds(layers) {
    let union = null;
    Array.from(layers || []).forEach((layer) => {
      const bounds = layer.bounds;
      if (!bounds) return;
      if (!union) {
        union = {
          left: bounds.left,
          top: bounds.top,
          right: bounds.right,
          bottom: bounds.bottom,
        };
        return;
      }
      union.left = Math.min(union.left, bounds.left);
      union.top = Math.min(union.top, bounds.top);
      union.right = Math.max(union.right, bounds.right);
      union.bottom = Math.max(union.bottom, bounds.bottom);
    });
    return union;
  }

  function encodedImageToBase64(encoded) {
    if (typeof encoded === "string") {
      return utils.stripDataUrlPrefix(encoded).base64;
    }
    if (encoded instanceof ArrayBuffer) {
      return utils.arrayBufferToBase64(encoded);
    }
    if (ArrayBuffer.isView(encoded)) {
      const buffer = encoded.buffer.slice(
        encoded.byteOffset,
        encoded.byteOffset + encoded.byteLength,
      );
      return utils.arrayBufferToBase64(buffer);
    }
    if (encoded?.buffer instanceof ArrayBuffer) {
      return utils.arrayBufferToBase64(encoded.buffer);
    }
    throw new Error("Photoshop 未返回可识别的图片数据");
  }

  async function capturePixelsTask(documentId, options) {
    const { imaging } = getPhotoshop();
    const settings = options || {};
    const format = settings.format || "jpeg";
    const maxSize = settings.maxSize || 1536;
    const sourceBounds = settings.sourceBounds;
    let targetSize;
    if (sourceBounds) {
      const width = sourceBounds.right - sourceBounds.left;
      const height = sourceBounds.bottom - sourceBounds.top;
      if (width > 0 && height > 0) {
        const scale = Math.min(maxSize / width, maxSize / height, 1);
        if (scale < 1) {
          targetSize = {
            width: Math.max(1, Math.round(width * scale)),
            height: Math.max(1, Math.round(height * scale)),
          };
        }
      }
    }
    const request = {
      documentID: documentId,
      componentSize: 8,
      colorProfile: "sRGB IEC61966-2.1",
      colorSpace: "RGB",
      applyAlpha: true,
    };
    if (settings.layerId) request.layerID = settings.layerId;
    if (sourceBounds) request.sourceBounds = sourceBounds;
    if (targetSize) request.targetSize = targetSize;

    const image = await imaging.getPixels(request);
    try {
      const encodeOptions = {
        imageData: image.imageData,
        base64: true,
        format: format === "png" ? "png" : "image/jpeg",
      };
      if (format === "png") {
        encodeOptions.includeAlpha = true;
      } else {
        encodeOptions.quality = settings.quality || 0.88;
      }
      const encoded = await imaging.encodeImageData(encodeOptions);
      const base64 = encodedImageToBase64(encoded);
      const mimeType = format === "png" ? "image/png" : "image/jpeg";
      let width = Math.round(image.width || 0);
      let height = Math.round(image.height || 0);
      if (!width || !height) {
        const dimensions = await utils.getImageDimensions(base64, mimeType);
        width = dimensions.width;
        height = dimensions.height;
      }
      return {
        base64,
        width,
        height,
        mimeType,
      };
    } finally {
      try {
        image.imageData?.dispose?.();
      } catch (error) {
        await logger.warn("释放 Photoshop 像素缓存失败", {
          message: error.message || String(error),
        });
      }
    }
  }

  async function sourceFromPixelCapture(capture, label, metadata) {
    let width = capture.width;
    let height = capture.height;
    if (!width || !height) {
      const dimensions = await utils.getImageDimensions(
        capture.base64,
        "image/png",
      );
      width = dimensions.width;
      height = dimensions.height;
    }
    return Object.assign(
      {
        id: utils.uid("source"),
        kind: metadata?.kind || "file",
        label: label || "参考图",
        slotName: metadata?.slotName || "",
        mimeType: capture.mimeType || "image/png",
        base64: capture.base64,
        width,
        height,
        createdAt: Date.now(),
      },
      metadata || {},
    );
  }

  async function captureCurrentDocument() {
    const document = ensureDocument();
    const documentId = document.id;
    const documentName = document.name;
    try {
      const capture = await executeModal(
        "Callapic: 获取当前文档",
        () =>
          capturePixelsTask(documentId, {
            sourceBounds: {
              left: 0,
              top: 0,
              right: document.width,
              bottom: document.height,
            },
          }),
        120000,
      );
      const source = await sourceFromPixelCapture(capture, "当前文档", {
        kind: "document",
        documentId,
        documentName,
      });
      await logger.info("已获取当前文档作为参考图", {
        documentId,
        documentName,
        width: source.width,
        height: source.height,
      });
      return source;
    } catch (error) {
      await logger.error("获取当前文档参考图失败", {
        message: error.message || String(error),
      });
      throw error;
    }
  }

  async function captureSelection() {
    const original = ensureDocument();
    const initialBounds = original.selection?.bounds;
    if (!initialBounds) throw new Error("当前没有活动选区");
    const documentId = original.id;
    const documentName = original.name;
    const clippedBounds = utils.clampSelectionBounds(
      initialBounds,
      original.width,
      original.height,
    );
    if (
      !clippedBounds ||
      clippedBounds.right <= clippedBounds.left ||
      clippedBounds.bottom <= clippedBounds.top
    ) {
      throw new Error("选区超出画布或尺寸无效");
    }

    const selectionChannelName = `Callapic Temp Selection ${Date.now()}`;
    let channelSaved = false;
    try {
      const capture = await executeModal(
        "Callapic: 获取选区",
        async () => {
          const active = ensureDocument();
          if (active.id !== documentId) {
            throw new Error("活动文档已发生变化，请重新获取选区");
          }
          try {
            await active.selection.save(selectionChannelName);
            channelSaved = true;
          } catch (error) {
            await logger.warn("选区形状保存失败，将使用矩形选区", {
              message: error.message || String(error),
            });
          }
          return capturePixelsTask(documentId, {
            sourceBounds: clippedBounds,
          });
        },
      );
      const source = await sourceFromPixelCapture(capture, "选区", {
        kind: "selection",
        documentId,
        documentName,
        selectionBounds: clippedBounds,
        selectionChannelName: channelSaved ? selectionChannelName : "",
      });
      await logger.info("已获取选区作为参考图", {
        documentId,
        bounds: clippedBounds,
        width: source.width,
        height: source.height,
      });
      return source;
    } catch (error) {
      if (channelSaved) {
        try {
          await executeModal("Callapic: 清理选区", () =>
            deleteSelectionChannel(original, selectionChannelName),
          );
        } catch (cleanupError) {
          await logger.warn("清理临时选区失败", {
            message: cleanupError.message || String(cleanupError),
          });
        }
      }
      await logger.error("获取选区参考图失败", {
        message: error.message || String(error),
      });
      throw error;
    }
  }

  async function preparePlacementSelection() {
    const { app } = getPhotoshop();
    const document = app.activeDocument;
    if (!document) return null;
    const selectionBounds = utils.clampSelectionBounds(
      document.selection?.bounds,
      document.width,
      document.height,
    );
    if (!selectionBounds) return null;

    const documentId = document.id;
    const documentName = document.name;
    const selectionChannelName = `Callapic Placement Selection ${Date.now()}`;
    let channelSaved = false;
    try {
      await executeModal("Callapic: 保存当前选区", async () => {
        const active = app.activeDocument;
        if (!active || active.id !== documentId) {
          throw new Error("活动文档已发生变化，请重新生成");
        }
        await active.selection.save(selectionChannelName);
        channelSaved = true;
      });
      await logger.info("已保存当前选区用于自动蒙版", {
        documentId,
        documentName,
        selectionBounds,
      });
    } catch (error) {
      await logger.warn("保存当前选区失败，将使用矩形选区", {
        message: error.message || String(error),
      });
    }

    return {
      documentId,
      documentName,
      selectionBounds,
      selectionChannelName: channelSaved ? selectionChannelName : "",
    };
  }

  async function discardPlacementSelection(selection) {
    const channelName = String(selection?.selectionChannelName || "");
    if (!channelName) return false;
    const { app } = getPhotoshop();
    const document =
      Array.from(app.documents || []).find(
        (item) => item.id === selection.documentId,
      ) || app.activeDocument;
    if (!document) return false;
    await executeModal("Callapic: 清理临时选区", () =>
      deleteSelectionChannel(document, channelName),
    );
    return true;
  }

  async function captureSelectedLayers() {
    const original = ensureDocument();
    const selectedLayers = Array.from(original.activeLayers || []);
    if (!selectedLayers.length) {
      throw new Error("当前没有选中图层");
    }
    const documentId = original.id;
    const documentName = original.name;
    const layerNames = selectedLayers.map((layer) => layer.name);
    const union = unionBounds(selectedLayers);
    const clippedBounds = utils.clampSelectionBounds(
      union,
      original.width,
      original.height,
    );

    try {
      const sourceBounds =
        clippedBounds &&
        clippedBounds.right > clippedBounds.left &&
        clippedBounds.bottom > clippedBounds.top
          ? clippedBounds
          : undefined;
      const captured = await executeModal(
        "Callapic: 获取选中图层",
        async () => {
          if (selectedLayers.length === 1) {
            return capturePixelsTask(documentId, {
              layerId: selectedLayers[0].id,
              sourceBounds,
              format: "png",
            });
          }
          const layerParts = [];
          for (const layer of Array.from(selectedLayers).reverse()) {
            const capture = await capturePixelsTask(documentId, {
              layerId: layer.id,
              sourceBounds,
              format: "png",
            });
            layerParts.push({
              base64: capture.base64,
              width: capture.width,
              height: capture.height,
              label: layer.name,
            });
          }
          return { layerParts };
        },
      );
      if (captured.layerParts) {
        const layerParts = captured.layerParts;
        const source = {
          id: utils.uid("source"),
          kind: "layer",
          label: layerNames.join(" + "),
          slotName: "",
          mimeType: "image/png",
          base64: "",
          width: sourceBounds
            ? sourceBounds.right - sourceBounds.left
            : original.width,
          height: sourceBounds
            ? sourceBounds.bottom - sourceBounds.top
            : original.height,
          documentId,
          documentName,
          layerNames,
          layerParts,
          createdAt: Date.now(),
        };
        await logger.info("已获取选中图层作为参考图", {
          documentId,
          layerNames,
          width: source.width,
          height: source.height,
        });
        return source;
      }
      const source = await sourceFromPixelCapture(
        captured,
        layerNames.join(" + "),
        {
          kind: "layer",
          documentId,
          documentName,
          layerNames,
        },
      );
      await logger.info("已获取选中图层作为参考图", {
        documentId,
        layerNames,
        width: source.width,
        height: source.height,
      });
      return source;
    } catch (error) {
      await logger.error("获取图层参考图失败", {
        message: error.message || String(error),
      });
      throw error;
    }
  }

  async function captureSource(kind) {
    if (kind === "document") return captureCurrentDocument();
    if (kind === "selection") return captureSelection();
    if (kind === "layer") return captureSelectedLayers();
    throw new Error(`未知的来源类型：${kind}`);
  }

  function localEditTargetSize(width, height, requestedMaxPixels) {
    const maxPixels = Math.max(
      655360,
      Math.min(16777216, Number(requestedMaxPixels) || 16777216),
    );
    const pixels = Math.max(1, width * height);
    const scale = Math.min(1, Math.sqrt(maxPixels / pixels));
    return {
      width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale)),
      resized: scale < 1,
    };
  }

  async function captureLocalEditPair(options) {
    const original = ensureDocument();
    const selectionBounds = utils.clampSelectionBounds(
      original.selection?.bounds,
      original.width,
      original.height,
    );
    if (!selectionBounds) throw new Error("当前没有活动选区");
    const requestedWidth = Math.round(Number(options?.targetWidth) || 0);
    const requestedHeight = Math.round(Number(options?.targetHeight) || 0);
    const target =
      requestedWidth > 0 && requestedHeight > 0
        ? {
            width: requestedWidth,
            height: requestedHeight,
            resized:
              requestedWidth !== original.width ||
              requestedHeight !== original.height,
          }
        : localEditTargetSize(
            original.width,
            original.height,
            options?.maxPixels,
          );
    const captureImage = options?.captureImage !== false;
    const documentId = original.id;
    const documentName = original.name;
    const channelName = `Callapic Local Edit ${Date.now()}`;
    const result = await executeModal("Callapic: 准备局部编辑", async () => {
      const { app, action, constants } = getPhotoshop();
      app.activeDocument = original;
      await original.selection.save(channelName);
      const duplicate = await original.duplicate("Callapic Local Edit");
      try {
        app.activeDocument = duplicate;
        if (target.resized) {
          await duplicate.resizeImage(
            target.width,
            target.height,
            duplicate.resolution,
            "bicubicSharper",
          );
        }
        await action.batchPlay(
          [
            {
              _obj: "deselect",
              _target: [
                {
                  _ref: "channel",
                  _property: "selection",
                },
              ],
            },
          ],
          {},
        );
        const fullBounds = {
          left: 0,
          top: 0,
          right: duplicate.width,
          bottom: duplicate.height,
        };
        const image = captureImage
          ? await capturePixelsTask(duplicate.id, {
              sourceBounds: fullBounds,
              maxSize: Math.max(duplicate.width, duplicate.height),
              format: "png",
            })
          : null;
        await action.batchPlay(
          [
            {
              _obj: "make",
              _target: [{ _ref: "layer" }],
              using: {
                _obj: "layer",
                name: "Callapic Selection Mask",
              },
            },
          ],
          {},
        );
        const maskLayer = duplicate.activeLayers?.[0];
        if (!maskLayer) throw new Error("无法创建选区蒙版图层");
        await action.batchPlay(
          [
            {
              _obj: "fill",
              using: {
                _enum: "fillContents",
                _value: "color",
              },
              color: {
                _obj: "RGBColor",
                red: 0,
                green: 0,
                blue: 0,
              },
            },
          ],
          {},
        );
        const channel = Array.from(duplicate.channels || []).find(
          (item) => item.name === channelName,
        );
        if (!channel) throw new Error("无法创建选区蒙版通道");
        await duplicate.selection.load(
          channel,
          constants.SelectionType.REPLACE,
        );
        if (!duplicate.selection?.bounds) {
          throw new Error("无法恢复选区蒙版");
        }
        await action.batchPlay(
          [
            {
              _obj: "fill",
              using: {
                _enum: "fillContents",
                _value: "color",
              },
              color: {
                _obj: "RGBColor",
                red: 255,
                green: 255,
                blue: 255,
              },
            },
          ],
          {},
        );
        const maskBounds = selectionBounds;
        maskLayer.visible = true;
        flattenLayers(duplicate.layers).forEach((layer) => {
          if (layer.id !== maskLayer.id) layer.visible = false;
        });
        const mask = await capturePixelsTask(duplicate.id, {
          sourceBounds: fullBounds,
          maxSize: Math.max(duplicate.width, duplicate.height),
          format: "png",
        });
        const maskPreview = captureImage
          ? null
          : await capturePixelsTask(duplicate.id, {
              sourceBounds: fullBounds,
              maxSize: 640,
              format: "png",
            });
        if (
          image &&
          (image.width !== mask.width ||
            image.height !== mask.height)
        ) {
          throw new Error("基准图与蒙版尺寸不一致");
        }
        return {
          image,
          mask,
          maskPreview,
          width: mask.width,
          height: mask.height,
          resized: target.resized,
          maskBounds,
          documentWidth: original.width,
          documentHeight: original.height,
        };
      } catch (error) {
        app.activeDocument = original;
        await deleteSelectionChannel(original, channelName);
        throw error;
      } finally {
        try {
          await duplicate.closeWithoutSaving();
        } catch (error) {
          await logger.warn("关闭局部编辑临时文档失败", {
            message: error.message || String(error),
          });
        }
      }
    }, 120000);
    await logger.info(
      captureImage ? "已生成局部编辑基准图与蒙版" : "已生成局部编辑蒙版",
      {
      documentId,
      documentName,
      width: result.width,
      height: result.height,
      resized: result.resized,
      selectionBounds,
      maskBounds: result.maskBounds,
      documentWidth: result.documentWidth,
      documentHeight: result.documentHeight,
      },
    );
    return Object.assign(result, {
      documentId,
      documentName,
      selectionBounds,
      selectionChannelName: channelName,
    });
  }

  async function deleteLocalEditChannel(channelName) {
    if (!channelName) return false;
    try {
      const document = ensureDocument();
      await executeModal("Callapic: 清理局部编辑通道", () =>
        deleteSelectionChannel(document, channelName),
      );
      return true;
    } catch (error) {
      await logger.warn("清理局部编辑通道失败", {
        message: error.message || String(error),
      });
      return false;
    }
  }

  function mimeTypeFromName(name) {
    const lower = String(name || "").toLowerCase();
    if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
    if (lower.endsWith(".webp")) return "image/webp";
    return "image/png";
  }

  const SUPPORTED_IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp"]);

  function isSupportedImageFile(file) {
    const match = String(file?.name || "").toLowerCase().match(/\.([^.]+)$/);
    return Boolean(match && SUPPORTED_IMAGE_EXTENSIONS.has(match[1]));
  }

  async function sourceFromBrowserFile(file) {
    const buffer = await file.arrayBuffer();
    const base64 = utils.arrayBufferToBase64(buffer);
    let mimeType = file.type || mimeTypeFromName(file.name);
    mimeType = utils.detectImageMime(base64, mimeType);
    const dimensions = await utils.getImageDimensions(base64, mimeType);
    return {
      id: utils.uid("source"),
      kind: "file",
      label: file.name || "本地图片",
      slotName: "",
      mimeType,
      base64,
      width: dimensions.width,
      height: dimensions.height,
      createdAt: Date.now(),
    };
  }

  function pickBrowserImages() {
    return new Promise((resolve, reject) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp";
      input.multiple = true;
      input.hidden = true;
      document.body.appendChild(input);
      let settled = false;
      let pickerOpened = false;
      let focusTimer = null;
      const finish = (callback, value) => {
        if (settled) return;
        settled = true;
        if (focusTimer) clearTimeout(focusTimer);
        window.removeEventListener("focus", handleFocus);
        input.remove();
        callback(value);
      };
      const handleFocus = () => {
        if (!pickerOpened) return;
        focusTimer = setTimeout(() => {
          if (!input.files || !input.files.length) finish(resolve, []);
        }, 250);
      };
      input.addEventListener(
        "change",
        async () => {
          try {
            const files = Array.from(input.files || []);
            const sources = [];
            for (const file of files) {
              sources.push(await sourceFromBrowserFile(file));
            }
            finish(resolve, sources);
          } catch (error) {
            finish(reject, error);
          }
        },
        { once: true },
      );
      input.addEventListener("cancel", () => finish(resolve, []), {
        once: true,
      });
      window.addEventListener("focus", handleFocus);
      input.click();
      setTimeout(() => {
        pickerOpened = true;
      }, 400);
    });
  }

  async function pickLocalImages() {
    let sources = [];
    if (typeof require !== "function") {
      sources = await pickBrowserImages();
    } else {
      const storage = getUxp().storage;
      const selection = await storage.localFileSystem.getFileForOpening({
        allowMultiple: true,
      });
      if (!selection) return [];
      const files = Array.isArray(selection) ? selection : [selection];
      const unsupported = files.filter((file) => !isSupportedImageFile(file));
      if (unsupported.length) {
        throw new Error(
          `仅支持 PNG、JPG、JPEG、WEBP 图片：${unsupported
            .map((file) => file.name)
            .join("、")}`,
        );
      }
      sources = await Promise.all(files.map(async (file) => {
        const buffer = await file.read({ format: storage.formats.binary });
        const base64 = utils.arrayBufferToBase64(buffer);
        let mimeType = mimeTypeFromName(file.name);
        mimeType = utils.detectImageMime(base64, mimeType);
        const dimensions = await utils.getImageDimensions(base64, mimeType);
        return {
          id: utils.uid("source"),
          kind: "file",
          label: file.name || "本地图片",
          slotName: "",
          mimeType,
          base64,
          width: dimensions.width,
          height: dimensions.height,
          createdAt: Date.now(),
        };
      }));
    }
    if (sources.length) {
      await logger.info("已添加本地参考图", {
        count: sources.length,
        names: sources.map((source) => source.label),
      });
    }
    return sources;
  }

  function findNewLayer(document, beforeIds) {
    const layers = flattenLayers(document.layers);
    return (
      layers.find((layer) => !beforeIds.has(layer.id)) ||
      document.activeLayers?.[0] ||
      null
    );
  }

  function layerBoundsInfo(layer) {
    const bounds = layer?.bounds;
    if (!bounds) return { width: 0, height: 0, centerX: 0, centerY: 0 };
    return {
      width: Math.abs(bounds.right - bounds.left),
      height: Math.abs(bounds.bottom - bounds.top),
      centerX: (bounds.left + bounds.right) / 2,
      centerY: (bounds.top + bounds.bottom) / 2,
      bounds,
    };
  }

  async function applySelectionMaskIfNeeded(
    document,
    layer,
    selectionBounds,
    selectionChannelName,
  ) {
    if (!selectionBounds) return { applied: false, reason: "没有选区信息" };

    const { action, constants } = getPhotoshop();
    let selectionRestored = false;
    if (selectionChannelName) {
      const channel = Array.from(document.channels || []).find(
        (item) => item.name === selectionChannelName,
      );
      if (channel) {
        await document.selection.load(
          channel,
          constants.SelectionType.REPLACE,
        );
        selectionRestored = true;
      }
    }
    if (!selectionRestored) {
      await document.selection.selectRectangle(
        selectionBounds,
        constants.SelectionType.REPLACE,
      );
    }
    const activeBounds = document.selection?.bounds;
    if (!activeBounds) {
      return { applied: false, reason: "无法恢复选区" };
    }

    try {
      await action.batchPlay(
        [
          {
            _obj: "select",
            _target: [{ _ref: "layer", _id: layer.id }],
            makeVisible: false,
          },
        ],
        {},
      );
      await action.batchPlay(
        [
          {
            _obj: "make",
            new: { _class: "channel" },
            at: {
              _ref: "channel",
              _enum: "channel",
              _value: "mask",
            },
            using: {
              _enum: "userMaskEnabled",
              _value: "revealSelection",
            },
          },
        ],
        {},
      );
      return { applied: true };
    } catch (error) {
      await logger.warn("标准方式添加图层蒙版失败，尝试兼容方式", {
        message: error.message || String(error),
      });
    }

    try {
      await action.batchPlay(
        [
          {
            _obj: "make",
            new: { _class: "channel" },
            at: { _ref: "layer", _id: layer.id },
            using: {
              _enum: "userMaskEnabled",
              _value: "revealSelection",
            },
          },
        ],
        {},
      );
      return { applied: true };
    } catch (error) {
      await logger.warn("自动添加图层蒙版失败", error.message || error);
      return { applied: false, reason: error.message || String(error) };
    }
  }

  async function deleteSelectionChannel(document, channelName) {
    if (!channelName) return;
    const exists = Array.from(document.channels || []).some(
      (channel) => channel.name === channelName,
    );
    if (!exists) return;
    const { action } = getPhotoshop();
    try {
      await action.batchPlay(
        [
          {
            _obj: "delete",
            _target: [{ _ref: "channel", _name: channelName }],
          },
        ],
        {},
      );
    } catch (error) {
      await logger.warn("清理临时选区通道失败", error.message || error);
    }
  }

  async function placeImage(image, options) {
    const settings = options || {};
    const targetDocumentId = settings.targetDocumentId;
    let file = image.file || null;
    if (!file) {
      file = await createTempFile(
        "callapic-result",
        image.mimeType === "image/jpeg"
          ? "jpg"
          : image.mimeType === "image/webp"
            ? "webp"
            : "png",
      );
      await writeFileBase64(file, image.base64);
    }
    const storage = getUxp().storage;
    const token = await storage.localFileSystem.createSessionToken(file);
    let result = {
      placed: false,
      layerId: null,
      maskApplied: false,
      maskReason: "",
      width: 0,
      height: 0,
    };

    await executeModal("Callapic: 置入生成结果", async () => {
      const { app, action } = getPhotoshop();
      let document = null;
      if (targetDocumentId) {
        document =
          Array.from(app.documents || []).find(
            (item) => item.id === targetDocumentId,
          ) || null;
      }
      if (!document) document = ensureDocument();
      app.activeDocument = document;

      const beforeIds = new Set(
        flattenLayers(document.layers).map((layer) => layer.id),
      );
      await action.batchPlay(
        [
          {
            _obj: "placeEvent",
            null: { _path: token, _kind: "local" },
            freeTransformCenterState: {
              _enum: "quadCenterState",
              _value: "QCSAverage",
            },
            offset: {
              _obj: "offset",
              horizontal: { _unit: "pixelsUnit", _value: 0 },
              vertical: { _unit: "pixelsUnit", _value: 0 },
            },
          },
        ],
        {},
      );

      const layer = findNewLayer(document, beforeIds);
      if (!layer) throw new Error("生成结果已导入，但无法找到新图层");
      layer.name = `Callapic · ${utils.formatTime(Date.now())}`;
      const placedSize = layerBoundsInfo(layer);
      if (
        settings.fromSelection &&
        settings.selectionBounds &&
        placedSize.width &&
        placedSize.height
      ) {
        const selectionCenterX =
          (settings.selectionBounds.left + settings.selectionBounds.right) / 2;
        const selectionCenterY =
          (settings.selectionBounds.top + settings.selectionBounds.bottom) / 2;
        await layer.translate(
          selectionCenterX - placedSize.centerX,
          selectionCenterY - placedSize.centerY,
        );
      }

      const finalSize = layerBoundsInfo(layer);
      let maskResult = { applied: false, reason: "" };
      if (settings.fromSelection) {
        maskResult = await applySelectionMaskIfNeeded(
          document,
          layer,
          settings.selectionBounds,
          settings.selectionChannelName,
        );
        await deleteSelectionChannel(
          document,
          settings.selectionChannelName,
        );
      }

      result = {
        placed: true,
        layerId: layer.id,
        maskApplied: maskResult.applied,
        maskReason: maskResult.reason || "",
        width: Math.round(finalSize.width),
        height: Math.round(finalSize.height),
      };
    });

    await logger.info("生成结果已置入 Photoshop", result);
    return result;
  }

  async function revealImage(base64, mimeType, name) {
    const extension = String(mimeType || "").includes("jpeg")
      ? "jpg"
      : String(mimeType || "").includes("webp")
        ? "webp"
        : "png";
    const safeName = String(name || `callapic-${Date.now()}.${extension}`)
      .replace(/[^\w.-]+/g, "-")
      .slice(-120);
    if (typeof require !== "function") {
      const link = document.createElement("a");
      link.href = `data:${mimeType || "image/png"};base64,${base64}`;
      link.download = safeName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      return true;
    }
    const storage = getUxp().storage;
    const folder = await storage.localFileSystem.getTemporaryFolder();
    const file = await folder.createFile(safeName, { overwrite: true });
    await writeFileBase64(file, base64);
    const shell = getUxp().shell;
    if (!shell || typeof shell.openPath !== "function") {
      throw new Error("当前 Photoshop 环境未提供文件打开接口");
    }
    const developerText =
      "Callapic 需要在文件资源管理器中显示生成的图片。";
    const tryOpenPath = async (label, path) => {
      try {
        const result = await shell.openPath(path, developerText);
        if (result === "" || result == null) return true;
        await logger.warn(`打开文件资源管理器失败：${label}`, {
          message: String(result),
        });
        return false;
      } catch (error) {
        await logger.warn(`打开文件资源管理器失败：${label}`, {
          message: error?.message || String(error),
        });
        return false;
      }
    };
    let opened = await tryOpenPath("openPath(folder)", folder.nativePath);
    if (!opened) {
      opened = await tryOpenPath("openPath(file)", file.nativePath);
    }
    if (!opened) {
      throw new Error("当前 Photoshop 环境无法打开文件资源管理器");
    }
    await logger.info("已在资源管理器中打开结果图片", { name: safeName });
    return true;
  }

  async function revealFile(file) {
    if (!file?.nativePath) throw new Error("图片资产文件不可用");
    const shell = getUxp().shell;
    if (!shell || typeof shell.openPath !== "function") {
      throw new Error("当前 Photoshop 环境未提供文件打开接口");
    }
    const folderPath = String(file.nativePath).replace(/[\\/][^\\/]+$/, "");
    const result = await shell.openPath(
      folderPath || file.nativePath,
      "Callapic 需要在文件资源管理器中显示生成的图片。",
    );
    if (result !== "" && result != null) {
      throw new Error(String(result));
    }
    await logger.info("已打开图片资产", { path: file.nativePath });
    return true;
  }

  async function getDocumentContext() {
    const { app } = getPhotoshop();
    const document = app.activeDocument;
    if (!document) {
      return {
        hasDocument: false,
        hasSelection: false,
        selectedLayers: [],
      };
    }
    const active = app.activeDocument;
    const selection = active.selection?.bounds || null;
    return {
      hasDocument: true,
      documentId: active.id,
      name: active.name,
      width: active.width,
      height: active.height,
      resolution: active.resolution,
      hasSelection: Boolean(selection),
      selectionBounds: selection,
      selectedLayers: Array.from(active.activeLayers || []).map((layer) => ({
        id: layer.id,
        name: layer.name,
        kind: layer.kind,
      })),
    };
  }

  root.photoshop = {
    getPhotoshop,
    localEditTargetSize,
    captureSource,
    preparePlacementSelection,
    discardPlacementSelection,
    captureLocalEditPair,
    deleteLocalEditChannel,
    revealImage,
    revealFile,
    pickLocalImages,
    placeImage,
    getDocumentContext,
  };
})();
