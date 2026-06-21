# rmAI Chat Client

This is the browser chat client for `rmtools-js/ai`.

It is framework-free ESM and lives under `apps/chat/` so it can be run directly or imported in pieces by another browser app.

## Run

Serve the `rmtools/ai` package root with a local web server, then open:

```text
apps/chat/index.html
```

The page asks for an OpenRouter key in the browser. The key is used for the current browser session and is not saved into localStorage or `.rmaichat` archives.

## What v1 Includes

- named sessions
- one active conversation at a time
- three-panel layout: sessions/archive, conversation, settings
- collapsible left and right panels
- localStorage persistence
- streaming assistant messages
- inline attachment chips
- branch from any message
- retry and stop controls
- searchable model dropdown plus custom model input
- opt-in OpenRouter model catalog refresh
- `.rmaichat` archive export/import
- light theme
- markdown rendering with tables, lists, links, code blocks, and KaTeX math
- message copy, edit, branch, and delete actions

## Markdown And Math

Messages are rendered with `markdown-it` and KaTeX. Supported math delimiter families are:

- inline: `\(...\)`, `$...$`
- block: `\[...\]`, `$$...$$`
- environments: `\begin{...}...\end{...}` for `equation`, `align`, `aligned`, `gather`, `multline`, and `alignat`

Display math can span controlled multi-line blocks, including blockquotes and lists. If needed, the tokenizer can be widened further to other Markdown containers next.

```text
\[
  1 + 2
\]
```

## Layout

The chat page is split into three regions:

- left panel: sessions and `.rmaichat` archive import/export
- middle panel: active conversation and message composer
- right panel: model, custom model, thinking value, and system prompt

The header has two insertion points for importers:

- `#header-top-slot`: a strip above the built-in header
- `#header-inline-slot`: a horizontal slot inside the built-in header

The built-in header can be hidden from code with `setHeaderHidden(true)`. The exported `chatHeaderSlots` object gives direct access to the two insertion points. Header visibility is UI-only and is not written into chat archives.

## Source Layout

- `src/app.js`: browser UI and event wiring
- `src/state.js`: session and message state operations
- `src/client.js`: thin OpenRouter streaming adapter
- `src/archive.js`: `.rmaichat` import/export
- `src/models.js`: model catalog seed/cache/refresh
- `src/markdown.js`: `markdown-it` renderer plus KaTeX delimiter handling
- `src/zip.js`: dependency-free stored-ZIP reader/writer

See:

- [Architecture](./architecture.md)
- [API Reference](./api.md)
- [Archive Format](./archive-format.md)
- [Model Cache](./model-cache.md)
