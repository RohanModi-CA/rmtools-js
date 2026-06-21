# Model Cache

The chat client has two model catalog sources.

## Seed Catalog

`data/model-catalog-seed.js` is checked into source. It is the first catalog used by a fresh browser profile.

Update this file manually when you want the global default list to change.

## Runtime Catalog

The settings tab has a refresh button.

When clicked, the client fetches:

```text
https://openrouter.ai/api/v1/models
```

The response is cached in localStorage under `rmtools.ai.chat.models.v1`.

The cached catalog wins over the seed catalog until localStorage is cleared or the cache key changes.
