---
"react-resource-view": minor
---

Added: `layout.tiles()` fills the window down to the bottom by default and takes a `height` option (`"fill"`, a CSS length such as `"70vh"`, or `"auto"`), instead of stopping at a fixed 44rem

- The height is measured from where the workspace starts on the page, not from a fixed `13rem` header, and never goes under 420px.
- Each panel keeps scrolling inside itself.
