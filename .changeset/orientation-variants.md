---
"react-resource-view": patch
---

Fixed: separators, tabs, button groups and scrollbars are laid out by their orientation, instead of losing their lines and putting tab panels beside their list

- Their classes read `data-orientation`, the attribute Base UI writes: nothing to declare in the application's CSS.
- A disabled checkbox and its label are now greyed out.
