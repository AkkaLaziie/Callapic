(function () {
  "use strict";

  const root = (window.Banana = window.Banana || {});
  const constants = root.constants;
  const utils = root.utils;

  const MAX_SESSIONS = 30;
  const MAX_TURNS_PER_SESSION = 24;

  class SessionStore {
    constructor() {
      let storedSessions = "[]";
      try {
        storedSessions = localStorage.getItem(constants.STORAGE_KEYS.sessions) || "[]";
      } catch (error) {
        storedSessions = "[]";
      }
      this.sessions = utils.parseJson(storedSessions, []);
      this.currentSessionId = this.sessions[0]?.id || null;
      this.listeners = new Set();
    }

    subscribe(listener) {
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    }

    notify() {
      this.listeners.forEach((listener) => {
        try {
          listener(this.sessions.slice());
        } catch (error) {
          console.error(error);
        }
      });
    }

    persist() {
      this.sessions = this.sessions
        .sort((left, right) => right.updatedAt - left.updatedAt)
        .slice(0, MAX_SESSIONS);
      try {
        localStorage.setItem(
          constants.STORAGE_KEYS.sessions,
          JSON.stringify(this.sessions),
        );
      } catch (error) {
        console.warn("Unable to persist sessions", error);
      }
      this.notify();
    }

    getAll() {
      return this.sessions
        .slice()
        .sort((left, right) => right.updatedAt - left.updatedAt);
    }

    getCurrent() {
      if (!this.currentSessionId && this.sessions.length) {
        this.currentSessionId = this.sessions[0].id;
      }
      return (
        this.sessions.find((session) => session.id === this.currentSessionId) ||
        null
      );
    }

    setCurrent(sessionId) {
      if (this.sessions.some((session) => session.id === sessionId)) {
        this.currentSessionId = sessionId;
        this.notify();
        return this.getCurrent();
      }
      return null;
    }

    create(title) {
      const now = Date.now();
      const session = {
        id: utils.uid("session"),
        title: title || `会话 ${this.sessions.length + 1}`,
        createdAt: now,
        updatedAt: now,
        lastInteractionId: "",
        sentSourceIds: [],
        turns: [],
      };
      this.sessions.unshift(session);
      this.currentSessionId = session.id;
      this.persist();
      return session;
    }

    ensureCurrent() {
      return this.getCurrent() || this.create();
    }

    async addTurn(sessionId, turn) {
      const session =
        this.sessions.find((item) => item.id === sessionId) || this.ensureCurrent();
      let thumbnail = "";
      if (turn.image?.base64) {
        thumbnail = await utils.createThumbnail(
          turn.image.base64,
          turn.image.mimeType,
          360,
          0.76,
        );
      }
      const savedTurn = {
        id: utils.uid("turn"),
        prompt: String(turn.prompt || ""),
        mode: turn.mode || "free",
        createdAt: Date.now(),
        interactionId: turn.interactionId || "",
        thumbnail,
        mimeType: turn.image?.mimeType || "",
        width: turn.image?.width || 0,
        height: turn.image?.height || 0,
        thoughtSummaries: (turn.thoughtSummaries || []).slice(0, 5),
        usage: turn.usage || null,
        placed: Boolean(turn.placed),
        maskApplied: Boolean(turn.maskApplied),
        maskReason: turn.maskReason || "",
      };
      session.turns.push(savedTurn);
      session.turns = session.turns.slice(-MAX_TURNS_PER_SESSION);
      session.updatedAt = Date.now();
      session.lastInteractionId = savedTurn.interactionId || session.lastInteractionId;
      if (session.title.startsWith("会话 ") && session.turns.length === 1) {
        session.title = utils.truncate(savedTurn.prompt || "新会话", 18);
      }
      this.currentSessionId = session.id;
      this.persist();
      return savedTurn;
    }

    delete(sessionId) {
      this.sessions = this.sessions.filter((session) => session.id !== sessionId);
      if (this.currentSessionId === sessionId) {
        this.currentSessionId = this.sessions[0]?.id || null;
      }
      this.persist();
    }

    clear() {
      this.sessions = [];
      this.currentSessionId = null;
      this.persist();
    }
  }

  root.sessions = new SessionStore();
})();
