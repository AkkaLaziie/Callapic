(function () {
  "use strict";

  const root = (window.Banana = window.Banana || {});

  function uid(prefix) {
    const time = Date.now().toString(36);
    const random = Math.random().toString(36).slice(2, 9);
    return `${prefix || "id"}-${time}-${random}`;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function deepClone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    const index = Math.min(
      Math.floor(Math.log(bytes) / Math.log(1024)),
      units.length - 1,
    );
    return `${(bytes / Math.pow(1024, index)).toFixed(index === 0 ? 0 : 1)} ${
      units[index]
    }`;
  }

  function formatTime(timestamp, withDate) {
    const date = timestamp ? new Date(timestamp) : new Date();
    if (Number.isNaN(date.getTime())) return "";
    const pad = (value) => String(value).padStart(2, "0");
    const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
    if (!withDate) return time;
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
      date.getDate(),
    )} ${time}`;
  }

  function truncate(text, maxLength) {
    const value = String(text || "");
    if (value.length <= maxLength) return value;
    return `${value.slice(0, Math.max(0, maxLength - 1))}…`;
  }

  function escapeHtml(text) {
    return String(text || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function parseJson(text, fallback) {
    try {
      return JSON.parse(text);
    } catch (error) {
      if (arguments.length >= 2) return fallback;
      throw error;
    }
  }

  function chunkString(value, chunkSize) {
    const chunks = [];
    for (let index = 0; index < value.length; index += chunkSize) {
      chunks.push(value.slice(index, index + chunkSize));
    }
    return chunks;
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const chunks = [];
    const chunkSize = 0x8000;
    for (let index = 0; index < bytes.length; index += chunkSize) {
      chunks.push(
        String.fromCharCode.apply(
          null,
          bytes.subarray(index, Math.min(index + chunkSize, bytes.length)),
        ),
      );
    }
    return btoa(chunks.join(""));
  }

  function base64ToUint8Array(base64) {
    const normalized = String(base64 || "").replace(/\s+/g, "");
    const binary = atob(normalized);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  }

  function stripDataUrlPrefix(value) {
    const text = String(value || "");
    const match = text.match(/^data:([^;,]+);base64,(.*)$/s);
    if (!match) {
      return { mimeType: "", base64: text };
    }
    return { mimeType: match[1], base64: match[2] };
  }

  function detectImageMime(base64, fallback) {
    try {
      const bytes = base64ToUint8Array(String(base64 || "").slice(0, 32));
      if (
        bytes.length >= 8 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47
      ) {
        return "image/png";
      }
      if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8) {
        return "image/jpeg";
      }
      if (
        bytes.length >= 12 &&
        String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
        String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
      ) {
        return "image/webp";
      }
    } catch (error) {
      // Fall through to the caller-provided value.
    }
    return fallback || "image/png";
  }

  function getImageDimensions(base64, mimeType) {
    return new Promise((resolve) => {
      const image = new Image();
      image.onload = () =>
        resolve({
          width: image.naturalWidth || image.width,
          height: image.naturalHeight || image.height,
        });
      image.onerror = () => resolve({ width: 0, height: 0 });
      image.src = `data:${mimeType || "image/png"};base64,${base64}`;
    });
  }

  async function createThumbnail(base64, mimeType, maxSize, quality) {
    const sourceMime = mimeType || "image/png";
    const limit = maxSize || 320;
    const thumbQuality = quality || 0.78;
    return new Promise((resolve) => {
      const image = new Image();
      image.onload = () => {
        const width = image.naturalWidth || image.width;
        const height = image.naturalHeight || image.height;
        if (!width || !height) {
          resolve(`data:${sourceMime};base64,${base64}`);
          return;
        }
        const scale = Math.min(1, limit / Math.max(width, height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", thumbQuality));
      };
      image.onerror = () =>
        resolve(`data:${sourceMime};base64,${base64}`);
      image.src = `data:${sourceMime};base64,${base64}`;
    });
  }

  async function copyTextToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch (error) {
      copied = false;
    }
    textarea.remove();
    return copied;
  }

  function parseCustomHeaders(value) {
    const parsed = parseJson(String(value || "").trim() || "{}", {});
    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed) ||
      parsed === null
    ) {
      throw new Error("自定义请求头必须是 JSON 对象");
    }
    const headers = {};
    Object.keys(parsed).forEach((key) => {
      const headerValue = parsed[key];
      if (
        typeof headerValue !== "string" &&
        typeof headerValue !== "number" &&
        typeof headerValue !== "boolean"
      ) {
        throw new Error(`请求头 ${key} 的值必须是字符串、数字或布尔值`);
      }
      headers[key] = String(headerValue);
    });
    return headers;
  }

  function normalizeError(error) {
    if (!error) return "未知错误";
    if (typeof error === "string") return error;
    if (error.message) return error.message;
    try {
      return JSON.stringify(error);
    } catch (jsonError) {
      return String(error);
    }
  }

  function buildApiError(status, statusText, bodyText) {
    let detail = bodyText;
    try {
      const parsed = JSON.parse(bodyText);
      detail =
        parsed.error?.message ||
        parsed.error?.status ||
        parsed.message ||
        JSON.stringify(parsed);
    } catch (error) {
      // Keep the raw response body when it is not JSON.
    }
    const message = detail || statusText || "请求失败";
    const apiError = new Error(`API ${status}: ${truncate(message, 900)}`);
    apiError.status = status;
    apiError.body = bodyText;
    return apiError;
  }

  function parseNumericInput(value) {
    const text = String(value == null ? "" : value).trim();
    if (!text) return undefined;
    const number = Number(text);
    return Number.isFinite(number) ? number : undefined;
  }

  function splitLines(value) {
    return String(value || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }

  function clampSelectionBounds(bounds, width, height) {
    if (!bounds) return null;
    return {
      top: Math.max(0, Math.floor(bounds.top)),
      left: Math.max(0, Math.floor(bounds.left)),
      bottom: Math.min(Math.ceil(height), Math.ceil(bounds.bottom)),
      right: Math.min(Math.ceil(width), Math.ceil(bounds.right)),
    };
  }

  root.utils = {
    uid,
    sleep,
    deepClone,
    clamp,
    formatBytes,
    formatTime,
    truncate,
    escapeHtml,
    parseJson,
    chunkString,
    arrayBufferToBase64,
    base64ToUint8Array,
    stripDataUrlPrefix,
    detectImageMime,
    getImageDimensions,
    createThumbnail,
    copyTextToClipboard,
    parseCustomHeaders,
    normalizeError,
    buildApiError,
    parseNumericInput,
    splitLines,
    clampSelectionBounds,
  };
})();
