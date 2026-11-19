(function () {
  "use strict";

  const root = (window.Laziie = window.Laziie || {});
  const constants = root.constants;
  const utils = root.utils;

  const STORAGE_KEY = "laziie-studio.model-catalog.v1";

  function text(value) {
    return String(value == null ? "" : value);
  }

  function normalizeModel(raw) {
    const model = raw && typeof raw === "object" ? raw : {};
    return {
      id: text(model.id).trim(),
      displayName: text(model.displayName || model.name || model.id).trim(),
      ownedBy: text(model.ownedBy || model.owned_by).trim(),
    };
  }

  function normalizeEntry(raw) {
    const entry = raw && typeof raw === "object" ? raw : {};
    return {
      protocol: text(entry.protocol) || "gemini",
      url: text(entry.url).trim(),
      cacheKey: text(entry.cacheKey).trim(),
      models: Array.isArray(entry.models)
        ? entry.models.map(normalizeModel).filter((model) => model.id)
        : [],
      testedAt: Number(entry.testedAt) || 0,
    };
  }

  function readAll() {
    try {
      const parsed = utils.parseJson(
        root.storage.local.getItem(STORAGE_KEY) || "[]",
        [],
      );
      return Array.isArray(parsed) ? parsed.map(normalizeEntry) : [];
    } catch (error) {
      return [];
    }
  }

  function writeAll(entries) {
    const unique = new Map();
    entries.forEach((entry) => {
      const normalized = normalizeEntry(entry);
      if (!normalized.url) return;
      unique.set(
        `${normalized.protocol}\n${normalized.cacheKey || normalized.url}`,
        normalized,
      );
    });
    const result = Array.from(unique.values()).sort(
      (left, right) => right.testedAt - left.testedAt,
    );
    root.storage.local.setItem(STORAGE_KEY, JSON.stringify(result));
    return result;
  }

  function remember(options) {
    const entry = normalizeEntry(options);
    if (!entry.url) return [];
    const entries = readAll().filter(
      (item) =>
        !(item.protocol === entry.protocol && item.url === entry.url),
    );
    entries.unshift(entry);
    return writeAll(entries);
  }

  function getModels(protocol, url) {
    const key = text(url).trim();
    const entry = readAll().find(
      (item) =>
        item.protocol === protocol &&
        (item.cacheKey === key ||
          item.url === key ||
          (() => {
            try {
              return new URL(item.url).origin === key;
            } catch (error) {
              return false;
            }
          })()),
    );
    return entry ? entry.models.slice() : [];
  }

  function getUrls(protocol) {
    return readAll()
      .filter((entry) => entry.protocol === protocol && entry.models.length)
      .map((entry) => entry.url);
  }

  root.modelCatalog = {
    remember,
    getModels,
    getUrls,
    readAll,
    STORAGE_KEY,
  };
})();
