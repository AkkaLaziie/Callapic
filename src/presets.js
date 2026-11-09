(function () {
  "use strict";

  const root = (window.Laziie = window.Laziie || {});
  const constants = root.constants;
  const utils = root.utils;

  function toText(value) {
    return String(value == null ? "" : value);
  }

  function normalizeOverride(value) {
    if (value && typeof value === "object") {
      return { name: toText(value.name), prompt: toText(value.prompt) };
    }
    return { name: "", prompt: toText(value) };
  }

  class PresetStore {
    constructor() {
      let raw = "{}";
      try {
        raw =
          root.storage.local.getItem(constants.STORAGE_KEYS.presets) || "{}";
      } catch (error) {
        raw = "{}";
      }
      const parsed = utils.parseJson(raw, {}) || {};
      this.overrides =
        parsed.builtin && typeof parsed.builtin === "object"
          ? parsed.builtin
          : {};
      this.hidden = Array.isArray(parsed.hidden) ? parsed.hidden.slice() : [];
      this.user = Array.isArray(parsed.user)
        ? parsed.user
            .filter((item) => item && typeof item === "object")
            .map((item) => ({
              id: toText(item.id) || utils.uid("preset"),
              name: toText(item.name),
              prompt: toText(item.prompt),
              mode: toText(item.mode) || "free",
              createdAt: Number(item.createdAt) || Date.now(),
            }))
        : [];
      this.noticeDismissed = Boolean(parsed.noticeDismissed);
      this.listeners = new Set();
    }

    subscribe(listener) {
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    }

    notify() {
      this.listeners.forEach((listener) => {
        try {
          listener(this.getAll());
        } catch (error) {
          console.error(error);
        }
      });
    }

    persist() {
      try {
        root.storage.local.setItem(
          constants.STORAGE_KEYS.presets,
          JSON.stringify({
            builtin: this.overrides,
            hidden: this.hidden,
            user: this.user,
            noticeDismissed: this.noticeDismissed,
          }),
        );
      } catch (error) {
        console.warn("Unable to persist presets", error);
      }
      this.notify();
    }

    getBuiltins() {
      return constants.INITIAL_PRESETS.filter(
        (preset) => !this.hidden.includes(preset.id),
      ).map((preset) => {
        const hasOverride = Object.prototype.hasOwnProperty.call(
          this.overrides,
          preset.id,
        );
        const override = normalizeOverride(this.overrides[preset.id]);
        return Object.assign({}, preset, {
          builtin: true,
          name: override.name || preset.name,
          prompt: hasOverride ? override.prompt : preset.prompt,
        });
      });
    }

    getUser() {
      return this.user.map((preset) =>
        Object.assign({}, preset, { builtin: false }),
      );
    }

    getAll() {
      return this.getBuiltins().concat(this.getUser());
    }

    getById(id) {
      return this.getAll().find((preset) => preset.id === id) || null;
    }

    getByMode(mode) {
      return (
        this.getBuiltins().find((preset) => preset.mode === mode) || null
      );
    }

    count() {
      return this.getAll().length;
    }

    isFull() {
      return this.count() >= constants.MAX_PRESETS;
    }

    add(options) {
      if (this.isFull()) return null;
      const preset = {
        id: utils.uid("preset"),
        name: toText(options?.name).trim() || "未命名预设",
        prompt: toText(options?.prompt),
        mode: toText(options?.mode) || "free",
        createdAt: Date.now(),
      };
      this.user.unshift(preset);
      this.persist();
      return preset;
    }

    update(id, options) {
      const preset = this.getAll().find((item) => item.id === id);
      if (!preset) return null;
      const name = toText(options?.name).trim() || preset.name;
      const prompt = toText(options?.prompt);
      if (preset.builtin) {
        const current = normalizeOverride(this.overrides[preset.id]);
        this.overrides[preset.id] = {
          name: name || current.name || preset.name,
          prompt,
        };
      } else {
        const target = this.user.find((item) => item.id === id);
        if (!target) return null;
        target.name = name;
        target.prompt = prompt;
      }
      this.persist();
      return this.getById(id);
    }

    /** Replaces the stored prompt of a built-in preset (overwrite flow). */
    overwriteBuiltin(mode, prompt) {
      const preset = this.getByMode(mode);
      if (!preset) return null;
      const current = normalizeOverride(this.overrides[preset.id]);
      this.overrides[preset.id] = {
        name: current.name,
        prompt: toText(prompt),
      };
      this.persist();
      return this.getById(preset.id);
    }

    remove(id) {
      const preset = this.getById(id);
      if (!preset) return false;
      if (preset.builtin) {
        if (!this.hidden.includes(preset.id)) this.hidden.push(preset.id);
      } else {
        this.user = this.user.filter((item) => item.id !== id);
      }
      this.persist();
      return true;
    }

    isNoticeDismissed() {
      return this.noticeDismissed;
    }

    dismissNotice() {
      if (this.noticeDismissed) return;
      this.noticeDismissed = true;
      this.persist();
    }
  }

  root.presets = new PresetStore();
})();
