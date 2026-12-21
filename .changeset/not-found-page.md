---
"react-resource-view": minor
---

Fixed: an address naming an unknown resource, an unknown action or a malformed `%` shows "Page not found" inside the layout, menu included, instead of throwing and leaving a blank screen

- `notFoundFallback`, on a scope or on the configuration of `ResourceViewProvider`, replaces the message — the scope's first, like `forbiddenFallback`.
- What was asked and what is registered is still written to the console. A `ViewResourceContextProvider` written in your code with an unknown resource still throws.
- `parseLink` and `decodeIri` keep a segment they cannot decode as it is, instead of throwing `URI malformed`.
