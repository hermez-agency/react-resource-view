---
"react-resource-view": patch
---

Fixed: the derived titles ("Create — Tasks"), the sidebar button, the breadcrumb, the navigation bar and the days of the calendar's month follow the language of the application, instead of staying in English

- New keys for your dictionary, which `missingKeys` reports: `Breadcrumb`, `Close`, `Create — {{name}}`, `Edit — {{name}}`, `Delete — {{name}}`, `Loading`, `Toggle sidebar`, and `Page not found` and `This address does not match any page.` for the new not found page.
- A derived title is translated in the page header, the breadcrumb, the dialogs, the command palette and the document's title. A dictionary that already holds the whole title ("Create — Tasks") keeps the last word.
- The days of the month come from `configurePorts({ dateLocale })`, like the rest of the calendar: the undocumented keys `monday` to `sunday` are no longer read.
