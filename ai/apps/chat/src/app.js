import { fileToAttachment, attachmentSummary } from "./attachments.js";
import { ChatClient } from "./client.js";
import { exportRmaiChat, importRmaiChat, downloadArchive } from "./archive.js";
import { loadModelCatalog, modelOptions, refreshModelCatalog } from "./models.js";
import { renderMarkdown } from "./markdown.js";
import {
  activeSession,
  addSession,
  appendMessage,
  branchFromMessage,
  cloneJson,
  createSession,
  makeMessage,
  removeMessagesAfter,
  renameSession,
  replaceMessage,
  setActiveSession,
  updateSessionSettings,
} from "./state.js";
import { loadChatState, saveChatState } from "./storage.js";

const app = document.querySelector("#app");

let state = loadChatState();
let catalog = loadModelCatalog();
let pendingAttachments = [];
let currentClient = null;

app.innerHTML = `
  <main class="chat-app">
    <header class="topbar">
      <div>
        <h1>rmAI Chat</h1>
        <div class="status" id="status"></div>
      </div>
      <label class="field-row">
        <span>OpenRouter key</span>
        <input id="api-key" type="password" autocomplete="off" placeholder="Paste key for this browser session">
      </label>
    </header>

    <nav class="tabs" aria-label="Chat tabs">
      <button class="tab active" data-tab="conversation">Conversation</button>
      <button class="tab" data-tab="sessions">Sessions</button>
      <button class="tab" data-tab="settings">Settings</button>
      <button class="tab" data-tab="archive">Archive</button>
    </nav>

    <section class="view active" data-view="conversation">
      <div class="conversation">
        <div class="messages" id="messages"></div>
        <form class="composer" id="composer">
          <textarea id="composer-text" placeholder="Message"></textarea>
          <div class="chips" id="attachment-chips"></div>
          <div class="composer-actions">
            <input id="file-input" type="file" multiple hidden>
            <button type="button" id="attach-button">Attach</button>
            <button type="submit" class="primary">Send</button>
            <button type="button" id="stop-button">Stop</button>
            <button type="button" id="retry-button">Retry</button>
          </div>
        </form>
      </div>
    </section>

    <section class="view" data-view="sessions">
      <div class="panel">
        <div class="button-row">
          <button id="new-session" class="primary">New session</button>
          <button id="rename-session">Rename active</button>
        </div>
        <div class="session-list" id="session-list"></div>
      </div>
    </section>

    <section class="view" data-view="settings">
      <form class="panel" id="settings-form">
        <div class="settings-grid">
          <label class="field-row">
            <span>Model</span>
            <select id="model-select"></select>
          </label>
          <label class="field-row">
            <span>Custom model</span>
            <input id="custom-model" placeholder="openrouter/model-slug">
          </label>
          <label class="field-row">
            <span>Thinking</span>
            <input id="thinking" type="number" min="0" max="1" step="0.1">
          </label>
        </div>
        <label class="field-row">
          <span>System prompt</span>
          <textarea id="system-prompt" placeholder="Optional system prompt"></textarea>
        </label>
        <div class="button-row">
          <button type="submit" class="primary">Save settings</button>
          <button type="button" id="refresh-models">Refresh model catalog</button>
        </div>
      </form>
    </section>

    <section class="view" data-view="archive">
      <div class="panel" id="archive-panel">
        <div class="button-row">
          <button id="export-chat" class="primary">Export .rmaichat</button>
          <input id="import-file" type="file" accept=".rmaichat,application/zip" hidden>
          <button id="import-chat">Import .rmaichat</button>
        </div>
        <p class="status">Drop a .rmaichat file here to import it.</p>
      </div>
    </section>
  </main>
`;

const els = {
  status: document.querySelector("#status"),
  apiKey: document.querySelector("#api-key"),
  messages: document.querySelector("#messages"),
  composer: document.querySelector("#composer"),
  composerText: document.querySelector("#composer-text"),
  fileInput: document.querySelector("#file-input"),
  attachButton: document.querySelector("#attach-button"),
  stopButton: document.querySelector("#stop-button"),
  retryButton: document.querySelector("#retry-button"),
  attachmentChips: document.querySelector("#attachment-chips"),
  sessionList: document.querySelector("#session-list"),
  newSession: document.querySelector("#new-session"),
  renameSession: document.querySelector("#rename-session"),
  settingsForm: document.querySelector("#settings-form"),
  modelSelect: document.querySelector("#model-select"),
  customModel: document.querySelector("#custom-model"),
  thinking: document.querySelector("#thinking"),
  systemPrompt: document.querySelector("#system-prompt"),
  refreshModels: document.querySelector("#refresh-models"),
  exportChat: document.querySelector("#export-chat"),
  importChat: document.querySelector("#import-chat"),
  importFile: document.querySelector("#import-file"),
  archivePanel: document.querySelector("#archive-panel"),
};

bindEvents();
render();

function bindEvents() {
  document.querySelectorAll(".tab").forEach((button) => {
    button.addEventListener("click", () => selectTab(button.dataset.tab));
  });

  els.attachButton.addEventListener("click", () => els.fileInput.click());
  els.fileInput.addEventListener("change", queueFiles);
  els.composer.addEventListener("submit", sendMessage);
  els.stopButton.addEventListener("click", () => currentClient?.stop());
  els.retryButton.addEventListener("click", retryLastUserMessage);
  els.newSession.addEventListener("click", createNewSession);
  els.renameSession.addEventListener("click", renameActiveSession);
  els.settingsForm.addEventListener("submit", saveSettings);
  els.refreshModels.addEventListener("click", refreshModels);
  els.exportChat.addEventListener("click", exportChat);
  els.importChat.addEventListener("click", () => els.importFile.click());
  els.importFile.addEventListener("change", importSelectedArchive);
  els.archivePanel.addEventListener("dragover", (event) => event.preventDefault());
  els.archivePanel.addEventListener("drop", importDroppedArchive);
}

function selectTab(name) {
  document.querySelectorAll(".tab").forEach((button) => button.classList.toggle("active", button.dataset.tab === name));
  document.querySelectorAll(".view").forEach((view) => view.classList.toggle("active", view.dataset.view === name));
}

function render() {
  renderMessages();
  renderSessions();
  renderSettings();
  renderAttachmentChips();
  saveChatState(state);
}

function renderMessages() {
  const session = activeSession(state);
  els.messages.innerHTML = "";
  for (const message of session.messages) {
    const item = document.createElement("article");
    item.className = `message ${message.role}`;
    item.innerHTML = `
      <div class="message-header">
        <span>${message.role}${message.status === "streaming" ? " streaming" : ""}</span>
        <span class="message-actions">
          <button data-action="copy">Copy</button>
          <button data-action="edit">Edit</button>
          <button data-action="branch">Branch</button>
        </span>
      </div>
      <div class="message-body">${renderMarkdown(message.text || "")}</div>
      <div class="chips"></div>
    `;
    renderAttachmentList(item.querySelector(".chips"), message.attachments || []);
    item.querySelector('[data-action="copy"]').addEventListener("click", () => navigator.clipboard.writeText(message.text || ""));
    item.querySelector('[data-action="edit"]').addEventListener("click", () => editMessage(message));
    item.querySelector('[data-action="branch"]').addEventListener("click", () => branchMessage(message));
    els.messages.append(item);
  }
}

function renderAttachmentList(container, attachments) {
  container.replaceChildren();
  for (const attachment of attachments) {
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.textContent = attachmentSummary(attachment);
    container.append(chip);
  }
}

function renderSessions() {
  els.sessionList.innerHTML = "";
  for (const session of state.sessions) {
    const item = document.createElement("div");
    item.className = `session-item ${session.id === state.active_session_id ? "active" : ""}`;
    const name = document.createElement("span");
    const button = document.createElement("button");
    name.textContent = session.name;
    button.textContent = "Select";
    button.addEventListener("click", () => {
      state = setActiveSession(state, session.id);
      render();
    });
    item.append(name, button);
    els.sessionList.append(item);
  }
}

function renderSettings() {
  const session = activeSession(state);
  const options = modelOptions(catalog);
  els.modelSelect.replaceChildren();
  for (const option of options) {
    const modelOption = document.createElement("option");
    modelOption.value = option.id;
    modelOption.textContent = option.label;
    els.modelSelect.append(modelOption);
  }
  els.modelSelect.value = session.settings.model;
  els.customModel.value = session.settings.custom_model || "";
  els.thinking.value = session.settings.thinking ?? "";
  els.systemPrompt.value = session.settings.system_prompt || "";
}

function renderAttachmentChips() {
  els.attachmentChips.innerHTML = "";
  pendingAttachments.forEach((attachment) => {
    const chip = document.createElement("span");
    chip.className = "chip";
    const label = document.createElement("span");
    const button = document.createElement("button");
    label.textContent = attachmentSummary(attachment);
    button.type = "button";
    button.textContent = "x";
    button.addEventListener("click", () => {
      pendingAttachments = pendingAttachments.filter((item) => item.id !== attachment.id);
      renderAttachmentChips();
    });
    chip.append(label, button);
    els.attachmentChips.append(chip);
  });
}

async function queueFiles() {
  for (const file of els.fileInput.files || []) {
    pendingAttachments.push(await fileToAttachment(file));
  }
  els.fileInput.value = "";
  renderAttachmentChips();
}

async function sendMessage(event) {
  event.preventDefault();
  const text = els.composerText.value.trim();
  if (!text && !pendingAttachments.length) return;

  const session = activeSession(state);
  const userMessage = makeMessage("user", text, pendingAttachments);
  const assistantMessage = makeMessage("assistant", "", [], "streaming");
  pendingAttachments = [];
  els.composerText.value = "";

  state = appendMessage(state, session.id, userMessage);
  state = appendMessage(state, session.id, assistantMessage);
  render();

  await completeAssistantMessage(session.id, assistantMessage.id);
}

async function completeAssistantMessage(sessionId, assistantMessageId) {
  const session = state.sessions.find((item) => item.id === sessionId);
  const apiKey = els.apiKey.value.trim();
  if (!apiKey) {
    failAssistant(sessionId, assistantMessageId, "Set OpenRouter key before sending.");
    return;
  }

  const model = session.settings.custom_model || session.settings.model;
  currentClient = new ChatClient({ apiKey, model, settings: session.settings });
  let text = "";

  try {
    await currentClient.send(session.messages.filter((message) => message.id !== assistantMessageId), {
      onText(delta) {
        text += delta;
        state = replaceMessage(state, sessionId, assistantMessageId, { text, status: "streaming" });
        renderMessages();
      },
    });
    state = replaceMessage(state, sessionId, assistantMessageId, { text, status: "done" });
    setStatus("Response complete.");
  } catch (error) {
    failAssistant(sessionId, assistantMessageId, error.message);
  } finally {
    currentClient = null;
    render();
  }
}

function failAssistant(sessionId, messageId, error) {
  state = replaceMessage(state, sessionId, messageId, { text: error, status: "error" });
  setStatus(error);
  render();
}

function retryLastUserMessage() {
  const session = activeSession(state);
  const lastUser = [...session.messages].reverse().find((message) => message.role === "user");
  if (!lastUser) return;

  state = removeMessagesAfter(state, session.id, lastUser.id);
  const assistantMessage = makeMessage("assistant", "", [], "streaming");
  state = appendMessage(state, session.id, assistantMessage);
  render();
  completeAssistantMessage(session.id, assistantMessage.id);
}

function editMessage(message) {
  const text = prompt("Edit message", message.text || "");
  if (text === null) return;
  const source = activeSession(state);
  const index = source.messages.findIndex((item) => item.id === message.id);
  const branch = createSession(`${source.name} edit`, source.id, source.settings);
  branch.messages = source.messages.slice(0, Math.max(index, 0)).map(cloneJson);
  branch.messages.push({ ...cloneJson(message), id: makeMessage(message.role).id, text });
  state = addSession(state, branch);
  render();
}

function branchMessage(message) {
  const source = activeSession(state);
  state = branchFromMessage(state, source.id, message.id, `${source.name} branch`);
  render();
}

function createNewSession() {
  const name = prompt("Session name", "New chat") || "New chat";
  state = addSession(state, createSession(name));
  render();
}

function renameActiveSession() {
  const session = activeSession(state);
  const name = prompt("Session name", session.name);
  if (!name) return;
  state = renameSession(state, session.id, name);
  render();
}

function saveSettings(event) {
  event.preventDefault();
  const session = activeSession(state);
  state = updateSessionSettings(state, session.id, {
    model: els.modelSelect.value || "openai/gpt-4o-mini",
    custom_model: els.customModel.value.trim(),
    thinking: els.thinking.value === "" ? null : Number(els.thinking.value),
    system_prompt: els.systemPrompt.value,
  });
  setStatus("Settings saved.");
  render();
}

async function refreshModels() {
  try {
    catalog = await refreshModelCatalog();
    setStatus("Model catalog refreshed.");
    renderSettings();
  } catch (error) {
    setStatus(error.message);
  }
}

function exportChat() {
  const session = activeSession(state);
  downloadArchive(session.name || "rmAI-chat", exportRmaiChat(state));
}

async function importSelectedArchive() {
  const file = els.importFile.files?.[0];
  if (!file) return;
  await loadArchiveFile(file);
  els.importFile.value = "";
}

async function importDroppedArchive(event) {
  event.preventDefault();
  const file = event.dataTransfer.files?.[0];
  if (file) await loadArchiveFile(file);
}

async function loadArchiveFile(file) {
  try {
    state = await importRmaiChat(file);
    setStatus("Archive imported.");
    render();
  } catch (error) {
    setStatus(error.message);
  }
}

function setStatus(message) {
  els.status.textContent = message || "";
}
