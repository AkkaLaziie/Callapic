(function () {
  "use strict";

  const root = (window.Laziie = window.Laziie || {});
  const utils = root.utils;

  function text(value) {
    return String(value == null ? "" : value);
  }

  function filesUrl(endpoint) {
    const url = new URL(text(endpoint));
    return `${url.origin}/v1/files`;
  }

  function authHeaders(apiKey) {
    return {
      Authorization: `Bearer ${apiKey}`,
    };
  }

  function utf8Bytes(value) {
    const input = text(value);
    if (typeof TextEncoder === "function") {
      return new TextEncoder().encode(input);
    }
    const encoded = unescape(encodeURIComponent(input));
    const bytes = new Uint8Array(encoded.length);
    for (let index = 0; index < encoded.length; index += 1) {
      bytes[index] = encoded.charCodeAt(index);
    }
    return bytes;
  }

  function multipartBody(base64, mimeType, filename, purpose) {
    const boundary = `----callapic-${Date.now().toString(16)}`;
    const bytes = utils.base64ToUint8Array(base64);
    const prefix = utf8Bytes(
      `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="purpose"\r\n\r\n` +
        `${purpose || "vision"}\r\n` +
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="file"; filename="${filename}"\r\n` +
        `Content-Type: ${mimeType || "image/png"}\r\n\r\n`,
    );
    const suffix = utf8Bytes(`\r\n--${boundary}--\r\n`);
    const body = new Uint8Array(prefix.length + bytes.length + suffix.length);
    body.set(prefix, 0);
    body.set(bytes, prefix.length);
    body.set(suffix, prefix.length + bytes.length);
    return {
      body,
      contentType: `multipart/form-data; boundary=${boundary}`,
    };
  }

  async function uploadFile(options) {
    const config = options || {};
    if (!config.apiKey) throw new Error("请先填写 API Key");
    if (!config.base64) throw new Error("待上传文件为空");
    const filename = config.filename || `callapic-${Date.now()}.png`;
    let uploadBody;
    let contentType = "";
    if (typeof FormData === "function" && typeof Blob === "function") {
      const form = new FormData();
      form.append(
        "file",
        new Blob([utils.base64ToUint8Array(config.base64)], {
          type: config.mimeType || "image/png",
        }),
        filename,
      );
      form.append("purpose", config.purpose || "vision");
      uploadBody = form;
    } else {
      const payload = multipartBody(
        config.base64,
        config.mimeType,
        filename,
        config.purpose || "vision",
      );
      uploadBody = payload.body;
      contentType = payload.contentType;
    }
    const headers = authHeaders(config.apiKey);
    if (contentType) headers["Content-Type"] = contentType;
    const response = await fetch(filesUrl(config.endpoint), {
      method: "POST",
      headers,
      body: uploadBody,
    });
    const body = await response.text();
    if (!response.ok) {
      throw utils.buildApiError(
        response.status,
        response.statusText,
        body,
      );
    }
    let data;
    try {
      data = JSON.parse(body);
    } catch (error) {
      throw new Error("Files API 返回了无效 JSON");
    }
    if (!data.id) throw new Error("Files API 未返回文件 ID");
    return {
      id: data.id,
      bytes: Number(data.bytes) || 0,
      createdAt: Number(data.created_at) || Math.floor(Date.now() / 1000),
      filename: data.filename || config.filename,
      purpose: data.purpose || config.purpose || "vision",
    };
  }

  async function deleteFile(options) {
    const config = options || {};
    if (!config.fileId || !config.apiKey) return false;
    const response = await fetch(
      `${filesUrl(config.endpoint)}/${encodeURIComponent(config.fileId)}`,
      {
        method: "DELETE",
        headers: authHeaders(config.apiKey),
      },
    );
    return response.ok;
  }

  root.openaiFiles = {
    filesUrl,
    uploadFile,
    deleteFile,
  };
})();
