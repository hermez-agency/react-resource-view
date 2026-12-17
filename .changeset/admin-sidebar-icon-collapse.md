---
"react-resource-view": minor
---

Added: the admin layout's menu button folds the sidebar into a column of logo and icons by default, instead of hiding it entirely — `sidebarCollapse: "offcanvas"` brings the old behaviour back

- `sidebarCollapse` on `AdminLayout` / `createAdminLayout`: `"icon"` (default), `"offcanvas"` (the menu hides entirely, as before) or `"none"` (no button, the menu stays open).
- In the icon column, each entry shows its label in a tooltip, groups such as Blog → Posts open in a floating menu on hover or click with the current page lit, `footerMenu` keeps its icons (entries without an icon are left out) and `sidebarFooter` is hidden.
- `logoCollapsed` is the logo shown in the folded column; without it, `logo` is shrunk to fit.
- Open or folded is remembered in the `sidebar_state` cookie. The mobile bottom bar does not change.
- Upgrading: the default behaviour changes. To keep the menu hiding entirely, pass `sidebarCollapse: "offcanvas"`.
