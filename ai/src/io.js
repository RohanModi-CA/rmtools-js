const TEXT_JSON_PREFIXES = ["{", "["];

export function isBlobLike(value) {
  return typeof Blob !== "undefined" && value instanceof Blob;
}

export function isFileLike(value) {
  return typeof File !== "undefined" && value instanceof File;
}

function hasTextReader(value) {
  return value && typeof value.text === "function";
}

function hasArrayBufferReader(value) {
  return value && typeof value.arrayBuffer === "function";
}

function looksLikeInlineJson(value) {
  const trimmed = value.trim();
  return TEXT_JSON_PREFIXES.some((prefix) => trimmed.startsWith(prefix));
}

function toPathString(value) {
  if (typeof value !== "string") {
    return "";
  }

  return value.replace(/\\/g, "/");
}

export function joinPath(basePath, leaf) {
  const base = toPathString(basePath).replace(/\/+$/, "");
  const tail = toPathString(leaf).replace(/^\/+/, "");

  if (!base) {
    return tail;
  }
  if (!tail) {
    return base;
  }

  return `${base}/${tail}`;
}

export function basename(path) {
  const value = toPathString(path);
  const parts = value.split("/");
  return parts[parts.length - 1] || value;
}

export function inferMimeType(source, fallback_name = "") {
  if (isBlobLike(source) && source.type) {
    return source.type;
  }
  if (isFileLike(source) && source.type) {
    return source.type;
  }

  const name = typeof source === "string" ? source : fallback_name;
  const ext = basename(name).split(".").pop()?.toLowerCase() || "";

  if (ext === "txt" || ext === "md" || ext === "csv" || ext === "log" || ext === "json" || ext === "yaml" || ext === "yml" || ext === "xml" || ext === "html" || ext === "htm" || ext === "css" || ext === "js" || ext === "mjs" || ext === "ts") {
    return ext === "json" ? "application/json" : ext === "html" || ext === "htm" ? "text/html" : ext === "css" ? "text/css" : ext === "js" || ext === "mjs" || ext === "ts" ? "text/javascript" : "text/plain";
  }

  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "gif") return "image/gif";
  if (ext === "webp") return "image/webp";
  if (ext === "svg") return "image/svg+xml";

  return "application/octet-stream";
}

export async function readBytes(source) {
  if (isBlobLike(source) || isFileLike(source)) {
    return new Uint8Array(await source.arrayBuffer());
  }

  if (hasArrayBufferReader(source)) {
    return new Uint8Array(await source.arrayBuffer());
  }

  if (typeof source === "string") {
    const response = await fetch(new URL(source, globalThis.location?.href || globalThis.document?.baseURI || "http://localhost/").href);
    if (!response.ok) {
      throw new Error(`rmAI: HTTP request failed with status ${response.status}`);
    }
    return new Uint8Array(await response.arrayBuffer());
  }

  throw new TypeError("rmAI: Unsupported file source.");
}

export async function readText(source) {
  if (typeof source === "string") {
    if (looksLikeInlineJson(source)) {
      return source;
    }

    const response = await fetch(new URL(source, globalThis.location?.href || globalThis.document?.baseURI || "http://localhost/").href);
    if (!response.ok) {
      throw new Error(`rmAI: HTTP request failed with status ${response.status}`);
    }
    return await response.text();
  }

  if (isBlobLike(source) || isFileLike(source) || hasTextReader(source)) {
    return await source.text();
  }

  throw new TypeError("rmAI: Unsupported text source.");
}

export async function readJson(source) {
  return JSON.parse(await readText(source));
}

export function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToText(base64) {
  const binary = atob(base64 || "");
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

export async function filePartFromSource(source) {
  const bytes = await readBytes(source);
  const filename = basename(typeof source === "string" ? source : source?.name || "");
  return {
    kind: "file",
    filename: filename || "attachment",
    mime_type: inferMimeType(source, filename),
    data_b64: bytesToBase64(bytes),
  };
}

export function textPart(text) {
  return { kind: "text", text };
}

export function triggerDownload(filename, text) {
  if (typeof document === "undefined") {
    return;
  }

  const blob = new Blob([text], { type: "application/json" });
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(blob);
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(anchor.href);
}

export async function writeToHandle(handle, text) {
  const writable = await handle.createWritable();
  await writable.write(text);
  await writable.close();
}
