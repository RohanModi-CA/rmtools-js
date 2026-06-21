# `.rmaichat` Archive Format

`.rmaichat` files are ZIP archives.

The current writer uses stored ZIP entries, meaning files are not compressed.
This keeps the implementation small and inspectable.

## Entries

- `manifest.json`: format metadata.
- `chat.json`: the full chat state JSON.
- `assets/<attachment-id>/<filename>`: attachment bytes for each embedded attachment.

## Manifest

```json
{
  "format": "rmaichat",
  "version": 1,
  "created_at": "2026-06-21T00:00:00.000Z"
}
```

## Restore Rules

`chat.json` is the source of truth for session and message metadata.

Attachment payloads are normally present as base64 in `chat.json`. Asset entries are also written so future readers can restore payloads if a later archive version moves bytes out of `chat.json`.

OpenRouter API keys are never written to archives.
