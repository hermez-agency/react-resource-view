---
"react-resource-view": minor
---

Added: `layout.tiles()`, a workspace of panels beside the list — drag a record onto a panel to open it there, onto a panel's edge to split it, instead of the single record `layout.split()` shows

- Options: `grid` (rows × columns, `"1x2"` by default), `maxTiles` (6 by default, from 1 to 9), `action` (`"read"` by default, `"update"`, or a component given `{ id, row, tileId, close }` that draws the record itself), `emptyState` and `persist` (`"storage"` by default, `"url"` for the `tiles` query parameter, or `false`).
- The panels are resized by the handles between them (`react-resizable-panels`, as shadcn's `resizable`), moved by dragging their header — swapped on a panel's centre, placed on its edge — and closed by their ×. The toolbar switches grids, keeping the records open, and adds a panel.
- Without a mouse, each row's menu "Open in a panel…" lists the panels and a new one; a click on a row opens it in the first empty panel. Drags are announced to screen readers. On a phone, one panel at a time behind tabs.
- A drag carries its record under a type of its own resource: a workspace refuses the rows of another list, and a sidebar of one's own feeds it with `tilesDragType(resource["@id"])`.
- Exports `ListTiles`, `tilesDragType`, `TilesLayoutOptions`, `TileComponentProps`, `TilesGrid` and `TilesPersist`. `layout.split()` is unchanged.
