export function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

export function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(`${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

export function assertContains(text, needle, message) {
  if (!String(text).includes(needle)) {
    throw new Error(`${message}: expected ${JSON.stringify(needle)} in ${JSON.stringify(text)}`);
  }
}

export function report(title, lines) {
  const pre = document.createElement("pre");
  pre.textContent = [`# ${title}`, ...lines].join("\n");
  document.body.appendChild(pre);
}

export function createHarness(title, { requireKey = false } = {}) {
  document.title = title;

  const root = document.createElement("main");
  const heading = document.createElement("h1");
  heading.textContent = title;

  const form = document.createElement("form");
  form.autocomplete = "off";

  const label = document.createElement("label");
  label.textContent = "OpenRouter key";
  label.htmlFor = "openrouter_key";

  const input = document.createElement("input");
  input.id = "openrouter_key";
  input.name = "openrouter_key";
  input.type = "password";
  input.placeholder = "Paste OPENROUTER_API_KEY here";
  input.autocomplete = "off";
  input.spellcheck = false;

  const button = document.createElement("button");
  button.type = "submit";
  button.textContent = "Run";

  const note = document.createElement("p");
  note.textContent = requireKey
    ? "This page needs a key before you run it."
    : "The key field is present for consistency, but this page does not need one.";

  const output = document.createElement("pre");
  output.id = "output";

  form.append(label, input, button);
  root.append(heading, note, form, output);
  document.body.append(root);

  function readKey() {
    return input.value.trim();
  }

  function write(lines) {
    output.textContent = Array.isArray(lines) ? lines.join("\n") : String(lines);
  }

  function fail(error) {
    const message = error instanceof Error ? error.message : String(error);
    write([`ERROR: ${message}`]);
  }

  return { input, button, output, readKey, write, fail, form };
}

export function makeTextFile(name, text) {
  return new File([text], name, { type: "text/plain" });
}

export function makeTinyPngFile(name = "image.png") {
  const bytes = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
    0xde, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
    0x54, 0x78, 0x9c, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
    0x00, 0x04, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d,
    0x18, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
    0x44, 0xae, 0x42, 0x60, 0x82,
  ]);
  return new File([bytes], name, { type: "image/png" });
}
