---
"react-resource-view": minor
---

Changed: the optional `styles.css` theme follows Brand Assets' "Orbite" theme — cool blue-tinted neutrals, a night-blue dark mode, 0.375rem corners and Space Grotesk for headings — instead of the warm "stone" greys, 0.75rem corners and Schibsted Grotesk

- Light: background `#f5f7fb`, text `#0b1020`, border `#dde2ee`, `--primary` `#c2410c` under white text, focus ring and first chart colour `#ea6a1f`. Dark: background `#05070d`, cards `#0b1020`, text `#e8ecf8`, border `#c8d7ff1f`, `--primary` `#f2803f` under dark text.
- The semantic colours (`success`, `info`, `glory`, `destructive`) and the chart palette take the new values in both modes. The light `--destructive` stays a darker shade of the design system's red (`#b62432`), so the destructive button keeps 4.5:1 on its own tint; the dark `--destructive-foreground` is the night ink `#05070d`.
- `--heading-tracking` goes from `-0.02em` to `-0.03em`. The stylesheet still ships no font: load `@fontsource-variable/space-grotesk` for `font-heading` to use it.
- Applications with their own shadcn theme are not affected: they do not import this file.
