(function () {
  "use strict";

  const root = (window.Laziie = window.Laziie || {});
  const constants = root.constants;
  const utils = root.utils;
  const MAX_MEMORY_ENTRIES = 500;
  const MAX_FILE_BYTES = 300 * 1024;

  class Logger {
    constructor() {
      this.entries = utils.parseJson(
        root.storage.local.getItem(constants.STORAGE_KEYS.logs) || "[]",
        [],
      );
      this.fileQueue = Promise.resolve();
      this.listeners = new Set();
    }

    subscribe(listener) {
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    }

    notify() {
      this.listeners.forEach((listener) => {
        try {
          listener(this.entries.slice());
        } catch (error) {
          console.error(error);
        }
      });
    }

    async init() {
      await this.add("info", "Laziie AI 已启动", {
        version: constants.VERSION,
        userAgent: navigator.userAgent,
      });
    }

    async add(level, message, details) {
      const entry = {
        id: utils.uid("log"),
        time: Date.now(),
        level: String(level || "info"),
        message: String(message || ""),
        details: details == null ? "" : details,
      };
      this.entries.push(entry);
      this.entries = this.entries.slice(-MAX_MEMORY_ENTRIES);
      try {
        root.storage.local.setItem(
          constants.STORAGE_KEYS.logs,
          JSON.stringify(this.entries),
        );
      } catch (storageError) {
        console.warn("Unable to persist logs", storageError);
      }
      this.notify();

      const consoleMethod =
        level === "error"
          ? console.error
          : level === "warn"
            ? console.warn
            : console.log;
      consoleMethod(`[Laziie AI] ${entry.message}`, details || "");

      this.fileQueue = this.fileQueue
        .then(() => this.appendToFile(entry))
        .catch((error) => {
          console.error("Unable to write plugin log file", error);
        });
      return entry;
    }

    ingest(entry) {
      if (!entry || typeof entry !== "object") return false;
      const id = String(entry.id || utils.uid("log"));
      if (this.entries.some((item) => item.id === id)) return false;
      this.entries.push({
        id,
        time: Number(entry.time) || Date.now(),
        level: String(entry.level || "info"),
        message: String(entry.message || ""),
        details: entry.details == null ? "" : entry.details,
      });
      this.entries.sort(
        (left, right) => Number(left.time) - Number(right.time),
      );
      this.entries = this.entries.slice(-MAX_MEMORY_ENTRIES);
      this.notify();
      return true;
    }

    ingestMany(entries) {
      const list = Array.isArray(entries) ? entries : [];
      let imported = 0;
      list
        .slice()
        .sort((left, right) => Number(left.time) - Number(right.time))
        .forEach((entry) => {
          if (this.ingest(entry)) imported += 1;
        });
      return imported;
    }

    info(message, details) {
      return this.add("info", message, details);
    }

    warn(message, details) {
      return this.add("warn", message, details);
    }

    error(message, details) {
      return this.add("error", message, details);
    }

    debug(message, details) {
      return this.add("debug", message, details);
    }

    getAll() {
      return this.entries.slice().reverse();
    }

    clear() {
      this.entries = [];
      root.storage.local.removeItem(constants.STORAGE_KEYS.logs);
      this.notify();
      return this.clearFile();
    }

    serialize() {
      return this.entries
        .map((entry) => {
          let details = "";
          if (entry.details) {
            details =
              typeof entry.details === "string"
                ? entry.details
                : JSON.stringify(entry.details);
          }
          return `${new Date(entry.time).toISOString()} [${entry.level.toUpperCase()}] ${
            entry.message
          }${details ? ` | ${details}` : ""}`;
        })
        .join("\n");
    }

    serializeDetails(details) {
      if (!details) return "";
      if (typeof details === "string") return details;
      try {
        return JSON.stringify(details);
      } catch (error) {
        return String(details);
      }
    }

    async getLogFile() {
      const storage = root.storage.getUxpStorage();
      if (!storage || !storage.localFileSystem) return null;
      const folder = await storage.localFileSystem.getDataFolder();
      try {
        return await folder.getEntry("laziie-ai.log");
      } catch (error) {
        return folder.createFile("laziie-ai.log", { overwrite: true });
      }
    }

    async appendToFile(entry) {
      const storage = root.storage.getUxpStorage();
      if (!storage || !storage.localFileSystem) return;
      const file = await this.getLogFile();
      if (!file) return;
      let previous = "";
      try {
        previous = await file.read();
      } catch (error) {
        previous = "";
      }
      const line = `${new Date(entry.time).toISOString()} [${entry.level.toUpperCase()}] ${
        entry.message
      }${entry.details ? ` | ${this.serializeDetails(entry.details)}` : ""}\n`;
      let next = `${previous}${line}`;
      if (next.length > MAX_FILE_BYTES) {
        next = next.slice(next.length - MAX_FILE_BYTES);
      }
      await file.write(next);
    }

    async clearFile() {
      const storage = root.storage.getUxpStorage();
      if (!storage || !storage.localFileSystem) return;
      const file = await this.getLogFile();
      if (file) {
        await file.write("");
      }
    }
  }

  root.logger = new Logger();
})();
