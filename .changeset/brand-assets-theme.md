---
"react-resource-view": minor
---

Changed: the default theme (`styles.css`) follows Brand Assets' latest tokens — thin scrollbars, Schibsted Grotesk headings, muted state colours — instead of the system's scrollbars and the previous palette

- Scrollbars: the table container and every scrolling area of the library (board columns, timeline, calendar, split, tiles, menus, admin navigation) are thin, in the border colour, on a transparent track. The classes sit on the elements themselves, so they apply with your own theme too; `styles.css` also sets the same rule on `*`, in `@layer base`, where any rule of yours wins.
- Fonts: `--typeface-heading` names Schibsted Grotesk (Bricolage Grotesque is dropped). The library still ships no font: load `@fontsource-variable/schibsted-grotesk` if you want it.
- Dark theme: `--primary` and `--ring` are `#f2803f` (was `#ff8b44`), `--primary-foreground` `#141414`, `--popover` `#1c1917`, `--input` `#44403c`, `--accent` `#2b1c12`, `--secondary-foreground` `#e7e5e4`. The background `#0c0a09` and the translucent border `#fafaf91c` are unchanged.
- State colours: `--success`, `--info` and `--glory` are muted shades (`#4a7049`, `#3f5d7a`, `#775068` in light, `#7fa876`, `#7d9fbd`, `#b595ad` in dark), each with a new `--success-foreground`, `--info-foreground` and `--glory-foreground` token (and the matching `text-*-foreground` Tailwind colours). The success, info and glory buttons and badges write that token and fall back to white when your theme does not define it, so a theme of your own keeps working unchanged. The info and glory badges are now solid rather than 70 % opaque.
- Data palette: `--chart-2` to `--chart-5` take Brand Assets' warmer palette (`#44403c`, `#b08a2e`, `#78716c`, `#8a4b2c` in light).
- Every token stays overridable: define the variable in your own stylesheet and it wins over the default.
