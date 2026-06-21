const DEFAULT_DELIMITERS = ["dollars", "brackets", "beg_end"];

export const KATEX_DELIMITERS = DEFAULT_DELIMITERS.slice();

let renderer = null;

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

export function renderMarkdown(text) {
  return getRenderer().render(String(text || ""));
}

function getRenderer() {
  if (renderer) return renderer;

  const markdownit = globalThis.markdownit;
  const texmath = globalThis.texmath;
  const katex = globalThis.katex;
  if (!markdownit || !texmath || !katex) {
    throw new Error("rmAI chat: Markdown dependencies were not loaded.");
  }

  renderer = markdownit({
    html: false,
    linkify: true,
    typographer: true,
    breaks: false,
  }).use(texmath, {
    engine: katex,
    delimiters: DEFAULT_DELIMITERS,
  });

  renderer.renderer.rules.link_open = safeLinkOpen;
  return renderer;
}
