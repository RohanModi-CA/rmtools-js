import { bytesToBase64 } from "../../../src/io.js";
import { makeId } from "./ids.js";

export async function fileToAttachment(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return {
    id: makeId("att"),
    name: file.name || "attachment",
    mime_type: file.type || "application/octet-stream",
    size: file.size || bytes.length,
    data_b64: bytesToBase64(bytes),
  };
}

export function attachmentSummary(attachment) {
  const size = attachment.size ? `, ${attachment.size} bytes` : "";
  return `${attachment.name || "attachment"} (${attachment.mime_type || "unknown"}${size})`;
}
