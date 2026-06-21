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
- localStorage persistence
- streaming assistant messages
- inline attachment chips
- branch from any message
- retry and stop controls
- model dropdown plus custom model input
- opt-in OpenRouter model catalog refresh
- `.rmaichat` archive export/import
- light theme
- markdown rendering with code blocks

## Source Layout

- `src/app.js`: browser UI and event wiring
- `src/state.js`: session and message state operations
- `src/client.js`: thin OpenRouter streaming adapter
- `src/archive.js`: `.rmaichat` import/export
- `src/models.js`: model catalog seed/cache/refresh
- `src/markdown.js`: small markdown renderer
- `src/zip.js`: dependency-free stored-ZIP reader/writer

See:

- [Architecture](./architecture.md)
- [API Reference](./api.md)
- [Archive Format](./archive-format.md)
- [Model Cache](./model-cache.md)
