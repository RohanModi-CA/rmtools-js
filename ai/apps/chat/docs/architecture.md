# Architecture

The chat client has three layers.

## State

`state.js` owns the plain JSON state:

- `version`
- `active_session_id`
- `sessions`
- session settings
- messages
- attachment metadata and base64 payloads

The state functions return a new state object. This keeps mutation paths explicit and easy to trace.

## Transport

`client.js` is the only module that talks to OpenRouter for chat responses.

It accepts already-modeled chat messages, converts them into OpenRouter chat messages, and streams assistant deltas back through `onText(delta)`.

The UI does not call `fetch` for chat completions directly.

## UI

`app.js` owns DOM rendering and browser events.

The UI is intentionally plain:

- tabs switch views
- localStorage saves after render
- session state stays JSON-serializable
- archives are imported/exported through explicit buttons and drag/drop

API keys are runtime-only browser input. They are not persisted.
