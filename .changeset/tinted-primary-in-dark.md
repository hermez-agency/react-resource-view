---
"react-resource-view": patch
---

Changed: in dark mode, primary buttons and badges are tinted (translucent primary fill, solid primary border, light text), instead of a solid primary fill

- Light mode is unchanged.
- Destructive buttons also get a faint red border in dark mode.
- A className that recolors a primary button or badge of the library now needs its `dark:` counterpart to apply in dark mode.
