---
"react-resource-view": minor
---

Added: `workflowView()` shows one record as a graph of prompt, if and switch nodes, to be edited, instead of a plain form

- Set it as `views.read.components.view`, `views.update.components.view` (and `create`): it reads `nodes` and `edges` from the record (configurable) and saves them through the resource's repository.
- Zoom, pan, centring, undo and redo; a list of ordered steps, shown first on a phone.
- Isolated nodes, branches leading nowhere, loops and several starts are signalled without preventing saving.
- A node's optional `status` is displayed, never changed.
- It runs nothing. Its code is loaded when it is first drawn, and it adds no dependency.
