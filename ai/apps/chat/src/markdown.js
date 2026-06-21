import MarkdownIt from "https://esm.sh/markdown-it@13.0.1";
import katex from "https://esm.sh/katex@0.16.22";

export const KATEX_DELIMITERS = [
  { kind: "inline", left: "\\(", right: "\\)", display: false },
  { kind: "inline", left: "$", right: "$", display: false },
  { kind: "block", left: "$$", right: "$$", display: true },
  { kind: "block", left: "\\[", right: "\\]", display: true },
  { kind: "block", left: "\\begin{equation}", right: "\\end{equation}", display: true },
  { kind: "block", left: "\\begin{equation*}", right: "\\end{equation*}", display: true },
  { kind: "block", left: "\\begin{align}", right: "\\end{align}", display: true },
  { kind: "block", left: "\\begin{align*}", right: "\\end{align*}", display: true },
  { kind: "block", left: "\\begin{aligned}", right: "\\end{aligned}", display: true },
  { kind: "block", left: "\\begin{gather}", right: "\\end{gather}", display: true },
  { kind: "block", left: "\\begin{gather*}", right: "\\end{gather*}", display: true },
  { kind: "block", left: "\\begin{multline}", right: "\\end{multline}", display: true },
  { kind: "block", left: "\\begin{multline*}", right: "\\end{multline*}", display: true },
  { kind: "block", left: "\\begin{alignat}", right: "\\end{alignat}", display: true },
  { kind: "block", left: "\\begin{alignat*}", right: "\\end{alignat*}", display: true },
];

const DELIMITERS = [...KATEX_DELIMITERS].sort((left, right) => right.left.length - left.left.length);
const SKIP_TAGS = new Set(["CODE", "PRE", "SCRIPT", "STYLE", "TEXTAREA"]);

const renderer = MarkdownIt({
  html: false,
  linkify: true,
  typographer: true,
  breaks: false,
});

renderer.renderer.rules.link_open = safeLinkOpen;

function safeLinkOpen(tokens, index, options, env, self) {
  const hrefIndex = tokens[index].attrIndex("href");
  if (hrefIndex >= 0 && !isSafeHref(tokens[index].attrs[hrefIndex][1])) {
    tokens[index].attrs[hrefIndex][1] = "";
  }
  tokens[index].attrSet("rel", "noopener noreferrer");
  return self.renderToken(tokens, index, options);
}

function isSafeHref(href) {
  return /^(https?:|mailto:|#|\/)/i.test(href);
}

function isEscaped(source, index) {
  let slashCount = 0;
  for (let cursor = index - 1; cursor >= 0 && source[cursor] === "\\"; cursor -= 1) {
    slashCount += 1;
  }
  return slashCount % 2 === 1;
}

function isValidDollarOpen(source, index) {
  const next = source[index + 1] || "";
  return !/\s/.test(next) && !/[0-9]/.test(next);
}

function isValidDollarClose(source, index) {
  const previous = source[index - 1] || "";
  const next = source[index + 1] || "";
  return !/\s/.test(previous) && !/[0-9]/.test(next);
}

function findClosingDelimiter(source, delimiter, fromIndex) {
  let index = fromIndex;
  while (index < source.length) {
    const match = source.indexOf(delimiter.right, index);
    if (match === -1) return -1;
    if (isEscaped(source, match)) {
      index = match + delimiter.right.length;
      continue;
    }
    if (delimiter.left === "$" && !isValidDollarClose(source, match)) {
      index = match + delimiter.right.length;
      continue;
    }
    return match;
  }

  return -1;
}

function parseMathSegments(source) {
  const segments = [];
  let index = 0;

  while (index < source.length) {
    const opening = findOpeningDelimiter(source, index);
    if (!opening) {
      segments.push({ type: "text", value: source.slice(index) });
      break;
    }

    if (opening.start > index) {
      segments.push({ type: "text", value: source.slice(index, opening.start) });
    }

    const closeIndex = findClosingDelimiter(source, opening.delimiter, opening.end);
    if (closeIndex === -1) {
      segments.push({ type: "text", value: source.slice(opening.start) });
      break;
    }

    segments.push({
      type: "math",
      value: source.slice(opening.end, closeIndex),
      display: opening.delimiter.display,
    });
    index = closeIndex + opening.delimiter.right.length;
  }

  return segments;
}

function findOpeningDelimiter(source, fromIndex) {
  for (let index = fromIndex; index < source.length; index += 1) {
    for (const delimiter of DELIMITERS) {
      if (!source.startsWith(delimiter.left, index)) continue;
      if (delimiter.left === "$" && !isValidDollarOpen(source, index)) continue;
      if (isEscaped(source, index)) continue;
      return { delimiter, start: index, end: index + delimiter.left.length };
    }
  }

  return null;
}

function renderKatex(content, displayMode) {
  return katex.renderToString(content, {
    displayMode,
    throwOnError: false,
    strict: "warn",
    trust: false,
  });
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function renderTextWithMath(text) {
  const parts = parseMathSegments(text);
  if (parts.every((part) => part.type === "text")) {
    return escapeHtml(text);
  }

  return parts
    .map((part) => (part.type === "math" ? renderKatex(part.value, part.display) : escapeHtml(part.value)))
    .join("");
}

function shouldSkipTextNode(node) {
  let current = node.parentElement;
  while (current) {
    if (SKIP_TAGS.has(current.tagName)) return true;
    current = current.parentElement;
  }
  return false;
}

function renderMathInHtml(html) {
  const template = document.createElement("template");
  template.innerHTML = html;

  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) {
    textNodes.push(walker.currentNode);
  }

  for (const node of textNodes) {
    if (shouldSkipTextNode(node)) continue;
    if (!hasAnyDelimiter(node.nodeValue || "")) continue;

    const replacement = document.createElement("template");
    replacement.innerHTML = renderTextWithMath(node.nodeValue || "");
    node.parentNode.replaceChild(replacement.content, node);
  }

  return template.innerHTML;
}

function hasAnyDelimiter(text) {
  return DELIMITERS.some((delimiter) => text.includes(delimiter.left));
}

export function renderMarkdown(text) {
  const html = renderer.render(String(text || ""));
  if (typeof document === "undefined") return html;
  return renderMathInHtml(html);
}
