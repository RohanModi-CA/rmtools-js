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

const BLOCK_DELIMITERS = KATEX_DELIMITERS.filter((delimiter) => delimiter.kind !== "inline");
const INLINE_DELIMITERS = KATEX_DELIMITERS.filter((delimiter) => delimiter.kind === "inline");

const renderer = MarkdownIt({
  html: false,
  linkify: true,
  typographer: true,
  breaks: false,
}).use(katexPlugin);

renderer.renderer.rules.link_open = safeLinkOpen;

function katexPlugin(md) {
  md.block.ruler.before("fence", "math_block", mathBlockRule, {
    alt: ["paragraph", "reference", "blockquote", "list"],
  });
  md.inline.ruler.before("escape", "math_inline", mathInlineRule);
  md.renderer.rules.math_block = renderMathBlock;
  md.renderer.rules.math_inline = renderMathInline;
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

function protectTableMath(source) {
  const lines = String(source || "").split("\n");
  const replacements = [];

  for (let index = 0; index < lines.length; index += 1) {
    if (!isTableHeader(lines[index], lines[index + 1])) continue;

    lines[index] = replaceInlineMathWithPlaceholders(lines[index], replacements);
    index += 2;
    while (index < lines.length && isTableRow(lines[index])) {
      lines[index] = replaceInlineMathWithPlaceholders(lines[index], replacements);
      index += 1;
    }
    index -= 1;
  }

  return { source: lines.join("\n"), replacements };
}

function mathBlockRule(state, startLine, endLine, silent) {
  const line = getTrimmedLine(state, startLine);
  const delimiter = BLOCK_DELIMITERS.find((item) => line.startsWith(item.left));
  if (!delimiter) return false;

  const parsed = readMathBlock(state, startLine, endLine, delimiter);
  if (!parsed) return false;
  if (silent) return true;

  const token = state.push("math_block", "section", 0);
  token.block = true;
  token.content = parsed.content;
  token.map = [startLine, parsed.nextLine];
  state.line = parsed.nextLine;
  return true;
}

function readMathBlock(state, startLine, endLine, delimiter) {
  const lines = [];
  for (let lineNumber = startLine; lineNumber < endLine; lineNumber += 1) {
    const line = getTrimmedLine(state, lineNumber);
    const body = lineNumber === startLine ? line.slice(delimiter.left.length) : line;
    const closeIndex = findUnescaped(body, delimiter.right);
    if (closeIndex !== -1) {
      lines.push(body.slice(0, closeIndex));
      return { content: lines.join("\n").trim(), nextLine: lineNumber + 1 };
    }
    lines.push(body);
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

function findUnescaped(source, needle) {
  let index = source.indexOf(needle);
  while (index !== -1) {
    if (!isEscaped(source, index)) return index;
    index = source.indexOf(needle, index + needle.length);
  }
  return -1;
}

function getTrimmedLine(state, lineNumber) {
  const start = state.bMarks[lineNumber] + state.tShift[lineNumber];
  const end = state.eMarks[lineNumber];
  return state.src.slice(start, end).trim();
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

function isTableHeader(line, nextLine) {
  return Boolean(line && nextLine && isTableRow(line) && isTableSeparator(nextLine));
}

function isTableRow(line) {
  return typeof line === "string" && line.includes("|");
}

function isTableSeparator(line) {
  return /^\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/.test(line);
}

function replaceInlineMathWithPlaceholders(text, replacements) {
  let output = "";
  let index = 0;

  while (index < text.length) {
    const opening = findOpeningDelimiter(text, index, INLINE_DELIMITERS);
    if (!opening) {
      output += text.slice(index);
      break;
    }

    output += text.slice(index, opening.start);
    const closeIndex = findClosingDelimiter(text, opening.delimiter, opening.end);
    if (closeIndex === -1) {
      output += text.slice(opening.start);
      break;
    }

    replacements.push(renderKatex(text.slice(opening.end, closeIndex).trim(), false));
    output += `@@RMATH_TABLE_${replacements.length - 1}@@`;
    index = closeIndex + opening.delimiter.right.length;
  }

  return output;
}

function findOpeningDelimiter(source, fromIndex, delimiters = DELIMITERS) {
  for (let index = fromIndex; index < source.length; index += 1) {
    for (const delimiter of delimiters) {
      if (!source.startsWith(delimiter.left, index)) continue;
      if (delimiter.left === "$" && !isValidDollarOpen(source, index)) continue;
      if (isEscaped(source, index)) continue;
      return { delimiter, start: index, end: index + delimiter.left.length };
    }
  }

  return null;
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

function renderMathBlock(tokens, index) {
  return renderKatex(tokens[index].content, true);
}

function renderMathInline(tokens, index) {
  return renderKatex(tokens[index].content, false);
}

function renderKatex(content, displayMode) {
  return katex.renderToString(content, {
    displayMode,
    throwOnError: false,
    strict: "warn",
    trust: false,
  });
}

export function renderMarkdown(text) {
  const protectedSource = protectTableMath(text);
  const html = renderer.render(protectedSource.source);
  return protectedSource.replacements.reduce(
    (output, replacement, index) => output.replaceAll(`@@RMATH_TABLE_${index}@@`, replacement),
    html,
  );
}
