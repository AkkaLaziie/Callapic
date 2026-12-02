(function () {
  "use strict";

  const root = (window.Laziie = window.Laziie || {});
  const constants = root.constants;
  const utils = root.utils;

  const MAX_SESSIONS = 30;
  const MAX_TURNS_PER_SESSION = 24;
  const IMAGE_BUDGET = 3 * 1024 * 1024;

  function text(value) {
    return String(value == null ? "" : value);
  }

  function number(value, fallback) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function idList(value) {
    if (!Array.isArray(value)) return [];
    return value
      .filter((item) => typeof item === "string" && item)
      .filter((item, index, list) => list.indexOf(item) === index);
  }

  function normalizeSourceRef(raw) {
    if (!raw || typeof raw !== "object") return null;
    const id = text(raw.id);
    if (!id) return null;
    return {
      id,
      slotName: text(raw.slotName),
      kind: text(raw.kind) || "file",
      label: text(raw.label),
      documentName: text(raw.documentName),
      width: number(raw.width, 0),
      height: number(raw.height, 0),
      thumbnail: text(raw.thumbnail),
      providerFileIds: idList(raw.providerFileIds),
    };
  }

  function normalizeThoughtAsset(raw) {
    if (!raw || typeof raw !== "object") return null;
    const assetId = text(raw.assetId);
    if (!assetId) return null;
    return {
      assetId,
      mimeType: text(raw.mimeType),
      previewDataUrl: text(raw.previewDataUrl),
    };
  }

  function normalizePlacement(raw, legacy) {
    const source = raw && typeof raw === "object" ? raw : {};
    const fallback = legacy && typeof legacy === "object" ? legacy : {};
    return {
      placed: Boolean(source.placed != null ? source.placed : fallback.placed),
      layerId: source.layerId == null ? null : source.layerId,
      maskApplied: Boolean(
        source.maskApplied != null ? source.maskApplied : fallback.maskApplied,
      ),
      maskReason: text(
        source.maskReason != null ? source.maskReason : fallback.maskReason,
      ),
    };
  }

  function normalizeTurn(raw) {
    const turn = raw && typeof raw === "object" ? raw : {};
    return {
      id: text(turn.id) || utils.uid("turn"),
      prompt: text(turn.prompt),
      mode: text(turn.mode) || "free",
      createdAt: number(turn.createdAt, Date.now()),
      interactionId: text(turn.interactionId),
      parentInteractionId: text(turn.parentInteractionId),
      revisedPrompt: text(turn.revisedPrompt),
      settingsSnapshot:
        turn.settingsSnapshot && typeof turn.settingsSnapshot === "object"
          ? Object.assign({}, turn.settingsSnapshot)
          : {},
      sourceRefs: Array.isArray(turn.sourceRefs)
        ? turn.sourceRefs.map(normalizeSourceRef).filter(Boolean)
        : [],
      requestSourceIds: idList(turn.requestSourceIds),
      contextSourceIds: idList(turn.contextSourceIds),
      assetId: text(turn.assetId),
      thumbnail: text(turn.thumbnail),
      image: text(turn.image),
      mimeType: text(turn.mimeType),
      width: number(turn.width, 0),
      height: number(turn.height, 0),
      thoughtSummaries: Array.isArray(turn.thoughtSummaries)
        ? turn.thoughtSummaries.slice(0, 5).map(text)
        : [],
      thoughtAssets: Array.isArray(turn.thoughtAssets)
        ? turn.thoughtAssets.map(normalizeThoughtAsset).filter(Boolean)
        : [],
      usage: turn.usage || null,
      placement: normalizePlacement(turn.placement, turn),
    };
  }

  function normalizeSession(raw) {
    const session = raw && typeof raw === "object" ? raw : {};
    const turns = Array.isArray(session.turns)
      ? session.turns.map(normalizeTurn)
      : [];
    return {
      id: text(session.id) || utils.uid("session"),
      title: text(session.title) || "未命名会话",
      createdAt: number(session.createdAt, Date.now()),
      updatedAt: number(session.updatedAt, Date.now()),
      turns,
      lastInteractionId:
        text(session.lastInteractionId) ||
        (turns.length ? turns[turns.length - 1].interactionId : ""),
      parentSessionId: text(session.parentSessionId),
      branchFromTurnId: text(session.branchFromTurnId),
      branchFromInteractionId: text(session.branchFromInteractionId),
      branchDepth: number(session.branchDepth, 0),
      pinned: Boolean(session.pinned),
    };
  }

  class SessionStore {
    constructor() {
      let raw = "[]";
      try {
        raw =
          root.storage.local.getItem(constants.STORAGE_KEYS.sessions) || "[]";
      } catch (error) {
        raw = "[]";
      }
      const parsed = utils.parseJson(raw, []);
      this.sessions = Array.isArray(parsed) ? parsed.map(normalizeSession) : [];

      let state = {};
      try {
        state =
          utils.parseJson(
            root.storage.local.getItem(
              constants.STORAGE_KEYS.sessionState,
            ) || "{}",
            {},
          ) || {};
      } catch (error) {
        state = {};
      }
      this.generationMode = state.generationMode === "multi" ? "multi" : "single";
      this.activeSessionId =
        text(state.activeSessionId) || (this.sessions[0] ? this.sessions[0].id : "");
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
      this.sessions = this.sessions
        .slice()
        .sort((left, right) => right.updatedAt - left.updatedAt)
        .slice(0, MAX_SESSIONS);
      this.saveSessions();
      this.saveState();
      this.notify();
    }

    saveSessions() {
      try {
        root.storage.local.setItem(
          constants.STORAGE_KEYS.sessions,
          JSON.stringify(this.sessions),
        );
      } catch (error) {
        console.warn("Unable to persist sessions", error);
      }
    }

    saveState() {
      try {
        root.storage.local.setItem(
          constants.STORAGE_KEYS.sessionState,
          JSON.stringify({
            generationMode: this.generationMode,
            activeSessionId: this.activeSessionId,
          }),
        );
      } catch (error) {
        console.warn("Unable to persist session state", error);
      }
    }

    getAll() {
      return this.sessions
        .slice()
        .sort((left, right) => right.updatedAt - left.updatedAt);
    }

    getById(sessionId) {
      return this.sessions.find((session) => session.id === sessionId) || null;
    }

    getActive() {
      return this.getById(this.activeSessionId);
    }

    getMode() {
      return this.generationMode;
    }

    setMode(mode) {
      const next = mode === "multi" ? "multi" : "single";
      this.generationMode = next;
      this.saveState();
      this.notify();
      return this.generationMode;
    }

    setActive(sessionId) {
      const session = this.getById(sessionId);
      if (!session) return null;
      this.activeSessionId = session.id;
      this.saveState();
      this.notify();
      return session;
    }

    create(options) {
      const config = options || {};
      const now = Date.now();
      const parent = config.parentSessionId
        ? this.getById(config.parentSessionId)
        : null;
      let title = text(config.title);
      if (!title) {
        if (parent) {
          let candidate = `${parent.title} - 分支`;
          let index = 2;
          while (this.sessions.some((session) => session.title === candidate)) {
            candidate = `${parent.title} - 分支 ${index}`;
            index += 1;
          }
          title = candidate;
        } else {
          title = `会话 ${this.sessions.length + 1}`;
        }
      }
      const session = {
        id: utils.uid("session"),
        title,
        createdAt: now,
        updatedAt: now,
        turns: [],
        lastInteractionId: text(config.lastInteractionId),
        parentSessionId: parent ? parent.id : "",
        branchFromTurnId: parent ? text(config.branchFromTurnId) : "",
        branchFromInteractionId: parent
          ? text(config.branchFromInteractionId)
          : "",
        branchDepth: parent ? parent.branchDepth + 1 : 0,
        pinned: false,
      };
      this.sessions.unshift(session);
      this.activeSessionId = session.id;
      this.persist();
      return session;
    }

    ensureActive() {
      return this.getActive() || this.create();
    }

    rename(sessionId, title) {
      const session = this.getById(sessionId);
      const next = text(title).trim();
      if (!session || !next) return null;
      session.title = next.slice(0, 40);
      session.updatedAt = Date.now();
      this.persist();
      return session;
    }

    isBranch(session) {
      return Boolean(session && session.parentSessionId);
    }

    async addTurn(sessionId, turn) {
      const session = this.getById(sessionId) || this.ensureActive();
      const payload = turn || {};
      let thumbnail = text(payload.thumbnail);
      if (!thumbnail && payload.image?.base64) {
        thumbnail = await utils.createThumbnail(
          payload.image.base64,
          payload.image.mimeType,
          360,
          0.76,
        );
      }
      const savedTurn = normalizeTurn({
        id: utils.uid("turn"),
        prompt: payload.prompt,
        mode: payload.mode,
        createdAt: Date.now(),
        interactionId: payload.interactionId,
        parentInteractionId: payload.parentInteractionId,
        revisedPrompt: payload.revisedPrompt,
        settingsSnapshot: payload.settingsSnapshot,
        sourceRefs: payload.sourceRefs,
        requestSourceIds: payload.requestSourceIds,
        contextSourceIds: payload.contextSourceIds,
        assetId: payload.assetId,
        thumbnail,
        image: payload.image?.base64
          ? `data:${payload.image.mimeType || "image/png"};base64,${payload.image.base64}`
          : text(payload.imageUrl),
        mimeType: payload.image?.mimeType,
        width: payload.image?.width,
        height: payload.image?.height,
        thoughtSummaries: payload.thoughtSummaries,
        thoughtAssets: payload.thoughtAssets,
        usage: payload.usage,
        placement: payload.placement,
      });
      session.turns.push(savedTurn);
      session.turns = session.turns.slice(-MAX_TURNS_PER_SESSION);
      session.updatedAt = Date.now();
      session.lastInteractionId =
        savedTurn.interactionId || session.lastInteractionId;
      if (
        session.turns.length === 1 &&
        !session.parentSessionId &&
        session.title.startsWith("会话 ")
      ) {
        session.title = utils.truncate(savedTurn.prompt || "新会话", 18);
      }
      this.activeSessionId = session.id;
      this.pruneImages();
      this.persist();
      return savedTurn;
    }

    pruneImages() {
      const ordered = [];
      this.sessions.forEach((session) => {
        session.turns.forEach((turn) => ordered.push(turn));
      });
      ordered.sort((left, right) => right.createdAt - left.createdAt);
      let total = 0;
      ordered.forEach((turn) => {
        if (!turn.image) return;
        total += turn.image.length;
        if (total > IMAGE_BUDGET) turn.image = "";
      });
    }

    async migrateImages(importer) {
      if (typeof importer !== "function") return { migrated: 0 };
      let migrated = 0;
      for (const session of this.sessions) {
        for (const turn of session.turns) {
          if (turn.assetId || !String(turn.image || "").startsWith("data:")) {
            continue;
          }
          try {
            const asset = await importer(turn.image, {
              interactionId: turn.interactionId,
              mimeType: turn.mimeType,
            });
            turn.assetId = asset.assetId;
            turn.thumbnail = turn.thumbnail || asset.previewDataUrl;
            turn.mimeType = asset.mimeType;
            turn.width = asset.width;
            turn.height = asset.height;
            turn.image = "";
            migrated += 1;
          } catch (error) {
            console.warn("Unable to migrate legacy session image", error);
          }
        }
      }
      if (migrated) this.persist();
      return { migrated };
    }

    updateTurnThumbnail(turnId, thumbnail) {
      const normalized = text(thumbnail);
      if (!turnId || !normalized) return false;
      for (const session of this.sessions) {
        const turn = session.turns.find((item) => item.id === turnId);
        if (!turn) continue;
        turn.thumbnail = normalized;
        this.persist();
        return true;
      }
      return false;
    }

    updateLastInteraction(sessionId, interactionId) {
      const session = this.getById(sessionId);
      if (!session) return null;
      session.lastInteractionId =
        text(interactionId) || session.lastInteractionId;
      session.updatedAt = Date.now();
      this.persist();
      return session;
    }

    togglePinned(sessionId) {
      const session = this.getById(sessionId);
      if (!session) return null;
      session.pinned = !session.pinned;
      this.persist();
      return session;
    }

    delete(sessionId) {
      const index = this.sessions.findIndex(
        (session) => session.id === sessionId,
      );
      if (index < 0) return null;
      const [removed] = this.sessions.splice(index, 1);
      if (this.activeSessionId === sessionId) {
        this.activeSessionId = this.sessions[0] ? this.sessions[0].id : "";
      }
      this.persist();
      return { session: removed, index };
    }

    restore(session, index) {
      if (!session) return null;
      const existing = this.getById(session.id);
      if (existing) return existing;
      const position = Math.min(
        Math.max(number(index, 0), 0),
        this.sessions.length,
      );
      this.sessions.splice(position, 0, session);
      this.persist();
      return session;
    }

    clear() {
      this.sessions = [];
      this.activeSessionId = "";
      this.persist();
    }

    clearUnpinned() {
      const before = this.sessions.length;
      this.sessions = this.sessions.filter((session) => session.pinned);
      if (!this.getById(this.activeSessionId)) {
        this.activeSessionId = this.sessions[0]?.id || "";
      }
      this.persist();
      return {
        removed: before - this.sessions.length,
        kept: this.sessions.length,
      };
    }

    getBranchPoint(session) {
      if (!session || !session.parentSessionId) return null;
      const parent = this.getById(session.parentSessionId);
      if (!parent) return null;
      const turn =
        parent.turns.find((item) => item.id === session.branchFromTurnId) ||
        (session.branchFromInteractionId
          ? parent.turns.find(
              (item) =>
                item.interactionId === session.branchFromInteractionId,
            )
          : null) ||
        null;
      return { parent, turn };
    }

    getInheritedTurns(session) {
      const segments = [];
      const guard = new Set();
      let current = session;
      while (current && current.parentSessionId && !guard.has(current.id)) {
        guard.add(current.id);
        const parent = this.getById(current.parentSessionId);
        if (!parent) break;
        const index = parent.turns.findIndex(
          (item) => item.id === current.branchFromTurnId,
        );
        const turns =
          index >= 0 ? parent.turns.slice(0, index + 1) : parent.turns.slice();
        segments.unshift({ session: parent, turns });
        current = parent;
      }
      const result = [];
      segments.forEach((segment) => {
        segment.turns.forEach((turn, index) => {
          result.push({
            turn,
            sessionId: segment.session.id,
            sessionTitle: segment.session.title,
            inherited: true,
            chainIndex: index + 1,
          });
        });
      });
      return result;
    }

    getEffectiveContextSourceIds(session) {
      if (!session) return [];
      if (session.turns.length) {
        return idList(session.turns[session.turns.length - 1].contextSourceIds);
      }
      const branchPoint = this.getBranchPoint(session);
      if (branchPoint && branchPoint.turn) {
        return idList(branchPoint.turn.contextSourceIds);
      }
      return [];
    }

    getLastSettingsSnapshot(session) {
      if (!session) return null;
      if (session.turns.length) {
        return session.turns[session.turns.length - 1].settingsSnapshot || null;
      }
      const branchPoint = this.getBranchPoint(session);
      if (branchPoint && branchPoint.turn) {
        return branchPoint.turn.settingsSnapshot || null;
      }
      return null;
    }

    getLastThumbnail(session) {
      if (!session) return "";
      if (session.turns.length) {
        return session.turns[session.turns.length - 1].thumbnail || "";
      }
      const branchPoint = this.getBranchPoint(session);
      if (branchPoint && branchPoint.turn) {
        return branchPoint.turn.thumbnail || "";
      }
      return "";
    }

    getDisplayTurns(session) {
      if (!session) return [];
      return this.getInheritedTurns(session).concat(
        session.turns.map((turn) => ({
          turn,
          sessionId: session.id,
          sessionTitle: session.title,
          inherited: false,
          chainIndex: 0,
        })),
      );
    }
  }

  root.sessions = new SessionStore();
})();
