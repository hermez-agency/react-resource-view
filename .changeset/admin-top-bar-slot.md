---
"react-resource-view": patch
---

Added: the top bar of `AdminLayout` carries `data-slot="admin-top-bar"`, like the header (`admin-header`), the content column (`admin-content`) and the mobile bar (`admin-mobile-nav`): a stylesheet can restyle it without relying on where the `<header>` sits in the tree.
