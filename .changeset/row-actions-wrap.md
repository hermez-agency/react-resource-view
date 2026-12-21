---
"react-resource-view": patch
---

Fixed: the actions of a row go to the next line when they are wider than their item or their card, instead of covering the title in `layout.items()` and running past the edge in `layout.cards()` and `layout.gallery()`

- `ListResourceViewButton` takes `wrap` for a layout of your own that draws the buttons in a narrow frame. It is off by default: a table's column still takes the width of its buttons.
