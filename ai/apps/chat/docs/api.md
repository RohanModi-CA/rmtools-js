# API Reference

These modules are stable enough to import from another browser app.

## `state.js`

- `createChatState()`: create a state object with one empty session.
- `createSession(name, parent_id, settings)`: create a named session.
- `activeSession(state)`: return the active session.
- `addSession(state, session)`: append a session and make it active.
- `setActiveSession(state, session_id)`: switch the active session.
- `renameSession(state, session_id, name)`: rename a session.
- `updateSessionSettings(state, session_id, settings)`: merge settings into a session.
- `appendMessage(state, session_id, message)`: append one message.
- `replaceMessage(state, session_id, message_id, replacement)`: update one message.
- `removeMessagesAfter(state, session_id, message_id)`: truncate a session after one message.
- `branchFromMessage(state, session_id, message_id, name)`: create a child session from a message.
- `makeMessage(role, text, attachments, status)`: create a chat message.

## `client.js`

- `new ChatClient({ apiKey, model, settings })`: create an OpenRouter chat client.
- `client.send(messages, { onText })`: send messages and stream deltas through `onText`.
- `client.stop()`: abort the active request.

## `app.js`

- `setHeaderHidden(hidden)`: hide or show the built-in chat header shell.
- `chatHeaderSlots.top`: element above the built-in header for vertical insertions.
- `chatHeaderSlots.inline`: element inside the built-in header for horizontal insertions.

## `archive.js`

- `exportRmaiChat(state)`: return a `.rmaichat` ZIP `Blob`.
- `importRmaiChat(file)`: read a `.rmaichat` `File` or `Blob` and return state.
- `downloadArchive(filename, blob)`: trigger a browser download.

## `models.js`

- `loadModelCatalog()`: load the localStorage catalog or seed catalog.
- `refreshModelCatalog()`: fetch `https://openrouter.ai/api/v1/models` and cache the result.
- `modelOptions(catalog)`: convert a catalog into dropdown options.

## `attachments.js`

- `fileToAttachment(file)`: convert a browser `File` into chat attachment JSON.
- `attachmentSummary(attachment)`: produce a short display label.
