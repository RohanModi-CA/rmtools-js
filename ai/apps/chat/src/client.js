import { filePartFromSource } from "../../../src/io.js";

export class ChatClient {
  constructor({ apiKey, model, settings = {} }) {
    this.apiKey = apiKey;
    this.model = model;
    this.settings = settings;
    this.abortController = null;
  }

  stop() {
    this.abortController?.abort();
  }

  async send(messages, { onText }) {
    this.abortController = new AbortController();
    const payload = {
      model: this.model,
      messages: await toOpenRouterMessages(messages, this.settings.system_prompt),
      stream: this.settings.stream !== false,
    };

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      signal: this.abortController.signal,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`rmAI chat: OpenRouter request failed with status ${response.status}.\n${await response.text()}`);
    }

    if (!payload.stream) {
      const body = await response.json();
      const text = body.choices?.[0]?.message?.content || "";
      onText(text);
      return text;
    }

    return await readStream(response, onText);
  }
}

export async function toOpenRouterMessages(messages, systemPrompt = "") {
  const output = [];
  if (systemPrompt.trim()) {
    output.push({ role: "system", content: systemPrompt.trim() });
  }

  for (const message of messages) {
    const text = message.text || "";
    if (!message.attachments?.length) {
      output.push({ role: message.role, content: text });
      continue;
    }

    const parts = text ? [{ type: "text", text }] : [];
    for (const attachment of message.attachments) {
      const filePart = await filePartFromSource(new Blob([base64ToBytes(attachment.data_b64)], { type: attachment.mime_type }));
      if (filePart.mime_type.startsWith("image/")) {
        parts.push({ type: "image_url", image_url: { url: `data:${filePart.mime_type};base64,${filePart.data_b64}` } });
      } else if (filePart.mime_type.startsWith("text/")) {
        parts.push({ type: "text", text: new TextDecoder().decode(base64ToBytes(filePart.data_b64)) });
      }
    }

    output.push({ role: message.role, content: parts });
  }
  return output;
}

async function readStream(response, onText) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullText = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const data = line.slice(6).trim();
      if (data === "[DONE]") return fullText;

      const parsed = JSON.parse(data);
      const delta = parsed.choices?.[0]?.delta?.content || "";
      if (delta) {
        fullText += delta;
        onText(delta);
      }
    }
  }

  return fullText;
}

function base64ToBytes(base64) {
  const binary = atob(base64 || "");
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
