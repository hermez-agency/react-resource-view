---
"react-resource-view": minor
---

Added: `realtime: true` follows the Mercure hub announced in the `Link` header (`rel="mercure"`) of the API's responses, instead of only the configured `mercurePath`.

The list and the detail read themselves again when a record is created, edited or deleted elsewhere. The docs gain a two-tabs example.
