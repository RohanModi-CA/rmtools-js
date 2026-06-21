import MarkdownIt from "https://esm.sh/markdown-it@14.1.0";
import katex from "https://esm.sh/katex@0.16.22";

export const KATEX_DELIMITERS = [
  { left: "$$", right: "$$", display: true, multiline: true },
  { left: "\\[", right: "\\]", display: true, multiline: true },
  { left: "\\begin{equation}", right: "\\end{equation}", display: true, multiline: true },
  { left: "\\begin{equation*}", right: "\\end{equation*}", display: true, multiline: true },
  { left: "\\begin{align}", right: "\\end{align}", display: true, multiline: true },
  { left: "\\begin{align*}", right: "\\end{align*}", display: true, multiline: true },
  { left: "\\begin{aligned}", right: "\\end{aligned}", display: true, multiline: true },
  { left: "\\begin{gather}", right: "\\end{gather}", display: true, multiline: true },
  { left: "\\begin{gather*}", right: "\\end{gather*}", display: true, multiline: true },
  { left: "\\begin{multline}", right: "\\end{multline}", display: true, multiline: true },
  { left: "\\begin{multline*}", right: "\\end{multline*}", display: true, multiline: true },
  { left: "\\begin{alignat}", right: "\\end{alignat}", display: true, multiline: true },
  { left: "\\begin{alignat*}", right: "\\end{alignat*}", display: true, multiline: true },
  { left: "\\(", right: "\\)", display: false, multiline: false },
  { left: "$", right: "$", display: false, multiline: false },
];

const DISPLAY_DELIMITERS = KATEX_DELIMITERS.filter((delimiter) => delimiter.display);
const INLINE_DELIMITERS = KATEX_DELIMITERS.filter((delimiter) => !delimiter.display);

const renderer = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: true,
  breaks: false,
}).use(mathPlugin);

function mathPlugin(md) {
  md.block.ruler.before("fence", "math_block", mathBlockRule, { alt: ["paragraph", "reference", "blockquote", "list"] });
  md.inline.ruler.after("backticks", "math_inline", mathInlineRule);
  md.renderer.rules.link_open = safeLinkOpen;
  md.renderer.rules.math_block = (tokens, index) => renderMath(tokens[index].content, true);
  md.renderer.rules.math_inline = (tokens, index) => renderMath(tokens[index].content, false);
}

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

function mathBlockRule(state, startLine, endLine, silent) {
  const start = state.bMarks[startLine] + state.tShift[startLine];
  const max = state.eMarks[startLine];
  const line = state.src.slice(start, max);
  const delimiter = DISPLAY_DELIMITERS.find((item) => line.startsWith(item.left));
  if (!delimiter) return false;

  const parsed = readDelimitedBlock(state, startLine, endLine, delimiter);
  if (!parsed) return false;
  if (silent) return true;

  const token = state.push("math_block", "section", 0);
  token.block = true;
  token.content = parsed.content;
  token.map = [startLine, parsed.nextLine];
  state.line = parsed.nextLine;
  return true;
}

function readDelimitedBlock(state, startLine, endLine, delimiter) {
  const lines = [];
  for (let lineNumber = startLine; lineNumber < endLine; lineNumber += 1) {
    const start = state.bMarks[lineNumber] + state.tShift[lineNumber];
    const max = state.eMarks[lineNumber];
    const rawLine = state.src.slice(start, max);
    const isFirst = lineNumber === startLine;
    const line = isFirst ? rawLine.slice(delimiter.left.length) : rawLine;
    const closeIndex = line.indexOf(delimiter.right);
    if (closeIndex !== -1) {
      lines.push(line.slice(0, closeIndex));
      return { content: lines.join("\n").trim(), nextLine: lineNumber + 1 };
    }
    lines.push(line);
  }

  return null;
}

function mathInlineRule(state, silent) {
  const delimiter = INLINE_DELIMITERS.find((item) => state.src.startsWith(item.left, state.pos));
  if (!delimiter || isEscaped(state.src, state.pos)) return false;
  if (delimiter.left === "$" && !isValidDollarOpen(state.src, state.pos)) return false;

  const start = state.pos + delimiter.left.length;
  const end = findInlineClose(state.src, start, delimiter.right);
  if (end === -1) return false;
  if (delimiter.right === "$" && !isValidDollarClose(state.src, end)) return false;
  if (silent) return true;

  const token = state.push("math_inline", "math", 0);
  token.content = state.src.slice(start, end).trim();
  state.pos = end + delimiter.right.length;
  return true;
}

function findInlineClose(source, start, rightDelimiter) {
  for (let index = start; index < source.length; index += 1) {
    if (source[index] === "\n") return -1;
    if (!source.startsWith(rightDelimiter, index) || isEscaped(source, index)) continue;
    return index;
  }

  return -1;
}

function isValidDollarClose(source, index) {
  const previous = source[index - 1] || "";
  const next = source[index + 1] || "";
  return !/\s/.test(previous) && !/[0-9]/.test(next);
}

function isValidDollarOpen(source, index) {
  const next = source[index + 1] || "";
  return !/\s/.test(next);
}

function isEscaped(source, index) {
  let slashCount = 0;
  for (let cursor = index - 1; cursor >= 0 && source[cursor] === "\\"; cursor -= 1) {
    slashCount += 1;
  }
  return slashCount % 2 === 1;
}

function renderMath(content, displayMode) {
  return katex.renderToString(content, {
    displayMode,
    throwOnError: false,
    strict: "warn",
    trust: false,
  });
}

export function renderMarkdown(text) {
  return renderer.render(String(text || ""));
}
