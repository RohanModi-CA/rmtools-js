import { createChatState } from "./state.js";

export const CHAT_STORAGE_KEY = "rmtools.ai.chat.state.v1";
export const MODEL_CACHE_KEY = "rmtools.ai.chat.models.v1";

export function loadChatState(storage = localStorage) {
  const raw = storage.getItem(CHAT_STORAGE_KEY);
  if (!raw) {
    return createChatState();
  }

  try {
    return JSON.parse(raw);
  } catch {
    return createChatState();
  }
}

export function saveChatState(state, storage = localStorage) {
  storage.setItem(CHAT_STORAGE_KEY, JSON.stringify(state));
}

export function loadModelCache(storage = localStorage) {
  const raw = storage.getItem(MODEL_CACHE_KEY);
  return raw ? JSON.parse(raw) : null;
}

export function saveModelCache(cache, storage = localStorage) {
  storage.setItem(MODEL_CACHE_KEY, JSON.stringify(cache));
}
