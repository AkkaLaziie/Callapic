(function () {
  "use strict";

  const root = (window.Laziie = window.Laziie || {});
  const bridge = root.webviewBridge;

  function call(method, params) {
    if (!bridge || !bridge.isWebView) {
      return Promise.reject(new Error("Photoshop bridge is unavailable"));
    }
    return bridge.request(method, params);
  }

  root.photoshop = {
    getPhotoshop() {
      return null;
    },

    captureSource(kind) {
      return call("photoshop:captureSource", { kind });
    },

    pickLocalImages() {
      return call("photoshop:pickLocalImages");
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
