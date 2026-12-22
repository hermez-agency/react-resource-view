---
"react-resource-view": minor
---

Changed: every control is rounded by `--radius` (`rounded-lg`), instead of the pill shapes of buttons, inputs, selects, button groups and tabs

- A shadcn theme gets its own `--radius` on all of them; raise it to round them more. Checkboxes use `rounded-sm`.
- The optional `styles.css` takes Brand Assets' darker `--destructive` (`#b81f2f`) and `--warning` (`#a34a08`) in light theme.
- Destructive buttons and destructive or warning badges are tinted at 15% on hover.
