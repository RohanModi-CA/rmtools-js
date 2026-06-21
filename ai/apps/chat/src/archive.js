import { cloneJson } from "./state.js";
import { base64ToBytes, bytesToBase64, decodeText, makeZip, readZip, textEntry } from "./zip.js";

export function exportRmaiChat(state) {
  const archived = cloneJson(state);
  const entries = [
    textEntry("manifest.json", JSON.stringify({ format: "rmaichat", version: 1, created_at: new Date().toISOString() }, null, 2)),
    textEntry("chat.json", JSON.stringify(archived, null, 2)),
  ];

  for (const session of archived.sessions || []) {
    for (const message of session.messages || []) {
      for (const attachment of message.attachments || []) {
        if (!attachment.data_b64) continue;
        entries.push({ name: `assets/${attachment.id}/${attachment.name}`, data: base64ToBytes(attachment.data_b64) });
      }
    }
  }

  return new Blob([makeZip(entries)], { type: "application/zip" });
}

export async function importRmaiChat(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const entries = readZip(bytes);
  const chatEntry = entries.find((entry) => entry.name === "chat.json");
  if (!chatEntry) {
    throw new Error("rmAI chat: Archive is missing chat.json.");
  }

  const state = JSON.parse(decodeText(chatEntry.data));
  const assets = new Map(entries.filter((entry) => entry.name.startsWith("assets/")).map((entry) => [entry.name, entry.data]));

  for (const session of state.sessions || []) {
    for (const message of session.messages || []) {
      for (const attachment of message.attachments || []) {
        if (attachment.data_b64) continue;
        const assetPath = `assets/${attachment.id}/${attachment.name}`;
        const asset = assets.get(assetPath);
        if (asset) {
          attachment.data_b64 = bytesToBase64(asset);
        }
      }
    }
  }

  return state;
}

export function downloadArchive(filename, blob) {
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(blob);
  anchor.download = filename.endsWith(".rmaichat") ? filename : `${filename}.rmaichat`;
  anchor.click();
  URL.revokeObjectURL(anchor.href);
}
