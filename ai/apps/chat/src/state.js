import { makeId, nowIso } from "./ids.js";

export const CHAT_VERSION = 1;

export const DEFAULT_SETTINGS = {
  model: "openai/gpt-4o-mini",
  system_prompt: "",
  thinking: null,
  stream: true,
};

export function createChatState() {
  const session = createSession("New chat", null, DEFAULT_SETTINGS);
  return {
    version: CHAT_VERSION,
    active_session_id: session.id,
    sessions: [session],
  };
}

export function createSession(name = "New chat", parent_id = null, settings = DEFAULT_SETTINGS) {
  const timestamp = nowIso();
  return {
    id: makeId("session"),
    name,
    parent_id,
    created_at: timestamp,
    updated_at: timestamp,
    settings: { ...DEFAULT_SETTINGS, ...settings },
    messages: [],
  };
}

export function activeSession(state) {
  return state.sessions.find((session) => session.id === state.active_session_id) || state.sessions[0];
}

export function setActiveSession(state, session_id) {
  return { ...state, active_session_id: session_id };
}

export function addSession(state, session) {
  return {
    ...state,
    active_session_id: session.id,
    sessions: [...state.sessions, session],
  };
}

export function renameSession(state, session_id, name) {
  return updateSession(state, session_id, (session) => ({ ...session, name, updated_at: nowIso() }));
}

export function updateSessionSettings(state, session_id, settings) {
  return updateSession(state, session_id, (session) => ({
    ...session,
    settings: { ...session.settings, ...settings },
    updated_at: nowIso(),
  }));
}

export function appendMessage(state, session_id, message) {
  return updateSession(state, session_id, (session) => ({
    ...session,
    messages: [...session.messages, message],
    updated_at: nowIso(),
  }));
}

export function replaceMessage(state, session_id, message_id, replacement) {
  return updateSession(state, session_id, (session) => ({
    ...session,
    messages: session.messages.map((message) => (message.id === message_id ? { ...message, ...replacement, updated_at: nowIso() } : message)),
    updated_at: nowIso(),
  }));
}

export function removeMessagesAfter(state, session_id, message_id) {
  return updateSession(state, session_id, (session) => {
    const index = session.messages.findIndex((message) => message.id === message_id);
    const messages = index === -1 ? session.messages : session.messages.slice(0, index + 1);
    return { ...session, messages, updated_at: nowIso() };
  });
}

export function removeMessage(state, session_id, message_id) {
  return updateSession(state, session_id, (session) => ({
    ...session,
    messages: session.messages.filter((message) => message.id !== message_id),
    updated_at: nowIso(),
  }));
}

export function branchFromMessage(state, session_id, message_id, name = "Branched chat") {
  const source = state.sessions.find((session) => session.id === session_id);
  if (!source) {
    throw new Error("rmAI chat: Cannot branch unknown session.");
  }

  const index = source.messages.findIndex((message) => message.id === message_id);
  const messages = index === -1 ? [] : source.messages.slice(0, index + 1).map(cloneJson);
  const branch = createSession(name, source.id, source.settings);
  branch.messages = messages;
  return addSession(state, branch);
}

export function makeMessage(role, text = "", attachments = [], status = "done") {
  const timestamp = nowIso();
  return {
    id: makeId("msg"),
    role,
    text,
    attachments,
    status,
    created_at: timestamp,
    updated_at: timestamp,
  };
}

export function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function updateSession(state, session_id, callback) {
  return {
    ...state,
    sessions: state.sessions.map((session) => (session.id === session_id ? callback(session) : session)),
  };
}
