(function () {
  "use strict";

  const root = (window.Laziie = window.Laziie || {});
  const bridge = root.webviewBridge;

  function call(method, params, timeoutMs) {
    if (!bridge || !bridge.isWebView) {
      return Promise.reject(new Error("Photoshop bridge is unavailable"));
    }
    return bridge.request(method, params, timeoutMs);
  }

  function loadDataImage(base64) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("无法合成选中图层"));
      image.src = `data:image/png;base64,${base64}`;
    });
  }

  async function combineLayerParts(source) {
    if (!source?.layerParts?.length) return source;
    const images = await Promise.all(
      source.layerParts.map((part) => loadDataImage(part.base64)),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(source.width || images[0].width));
    canvas.height = Math.max(1, Math.round(source.height || images[0].height));
    const context = canvas.getContext("2d");
    context.clearRect(0, 0, canvas.width, canvas.height);
    images.forEach((image) => {
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
    });
    return Object.assign({}, source, {
      base64: canvas.toDataURL("image/png").split(",")[1],
      layerParts: undefined,
    });
  }

  root.photoshop = {
    getPhotoshop() {
      return null;
    },

    captureSource(kind) {
      return call("photoshop:captureSource", { kind }, 120000).then(
        combineLayerParts,
      );
    },

    pickLocalImages() {
      return call("photoshop:pickLocalImages");
    },

    preparePlacementSelection() {
      return call("photoshop:preparePlacementSelection", {}, 120000);
    },

    discardPlacementSelection(selection) {
      return call("photoshop:discardPlacementSelection", {
        selection: selection || {},
      });
    },

    prepareLocalEdit(options) {
      return call("openai:prepareLocalEdit", options || {}, 120000);
    },

    clearLocalMaskCache(maskCacheId, settings, deleteFiles) {
      return call("openai:clearLocalEditCache", {
        maskCacheId,
        settings,
        deleteFiles: deleteFiles !== false,
      });
    },

    clearLocalMaskFiles(maskCacheId, settings) {
      return call("openai:clearLocalEditFiles", {
        maskCacheId,
        settings,
      });
    },

    invalidateLocalMaskFiles(maskCacheId) {
      return call("openai:invalidateLocalEditFiles", {
        maskCacheId,
      });
    },

    flushLocalMaskCleanup(maskCacheId, settings) {
      return call("openai:flushLocalEditCleanup", {
        maskCacheId,
        settings,
      });
    },

    updateLocalMask(maskCacheId, maskBase64) {
      return call("openai:updateLocalEditMask", {
        maskCacheId,
        maskBase64,
      }, 120000);
    },

    deleteOpenAIFiles(settings, fileIds) {
      return call("openai:deleteFiles", { settings, fileIds });
    },

    placeImage(image, options) {
      return call("photoshop:placeImage", { image, options });
    },

    revealImage(base64, mimeType, name) {
      return call("photoshop:revealImage", { base64, mimeType, name });
    },

    getDocumentContext() {
      return call("photoshop:getDocumentContext");
    },
  };
})();
