# rmtools-js rmAI

`rmtools-js` is the browser JavaScript translation of `rmtools-python/rmtools/ai`.

It keeps the same mental model as the Python version:

- one class, `AI_Instance`
- one transcript shape
- one structured output path
- one function-calling path

## What stays the same

- method names are kept the same
- transcript behavior matches the Python implementation
- structured output uses the same JSON Schema idea
- function calling keeps the same validation and execution loop

## What changes in the browser

Some Python filesystem and environment behavior cannot be translated literally in browser JS. Those cases are handled with simple adapters and documented here instead of being hidden.

- `send_message()` returns a `Promise`
- file and prompt loading accept browser-native sources:
  - `File`
  - `Blob`
  - fetchable string paths or URLs
- `context_save()` returns the JSON string when called with no target
- `context_save(target)` can trigger a download from a string filename or write to a `FileSystemFileHandle`
- `context_load()` accepts:
  - a raw JSON string
  - a `File`
  - a `Blob`
  - a fetchable path or URL
- `set_auth_token(token)` updates the bearer token on an existing instance
- `OPENROUTER_API_KEY`, `OPENROUTER_HTTP_REFERER`, and `OPENROUTER_APP_TITLE` are read from browser globals if they are not passed explicitly
- the constructor accepts either Python-style positional arguments or a single options object

## Quick Start

```html
<!doctype html>
<script type="module">
  import { AI_Instance } from "./src/index.js";

  const ai = new AI_Instance({ model: "openai/gpt-4o-mini" });
  ai.set_auth_token("your-key");
  const reply = await ai.send_message("Say hello in one short sentence.");
  console.log(reply);
</script>
```

If you already have the token at construction time, `new AI_Instance({ openrouter_api_key: "your-key" })` still works.

The HTML test pages use relative fetches, so they work best when served from a local web server.

## Literal API surface

`AI_Instance` exposes the same method names as Python:

- `send_message(message)`
- `set_auth_token(token)`
- `set_thinking(thinking)`
- `function_calling(...)`
- `structured_output(...)`
- `attach_text(...)`
- `attach_file(...)`
- `load_prompt(...)`
- `context_save(...)`
- `context_load(...)`

For browser reasons, methods that touch files, URLs, or the network are async and return Promises.

## Testing

This package uses plain HTML pages with minimal JS under `tests/`.
Open them in a browser or serve the folder locally and load the pages.

The pages are intentionally small and direct so they stay close to the Python offline/live test intent.
Each page includes an OpenRouter key input and a Run button so you do not need to set a browser global.

## Chat Client

The browser chat client lives in `apps/chat/`.

Open `apps/chat/index.html` from a local web server to use it directly.
Reusable chat modules are exported from `rmtools-js/chat`.

See `apps/chat/docs/README.md` for the chat-specific docs.
