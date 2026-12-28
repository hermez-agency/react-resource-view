---
"react-resource-view": minor
---

Changed: `workflowView()` opens a node in a panel over the right of a full-width graph, instead of a fixed column that stayed empty beside it

- The graph fills the height left on the screen, over a grid of dots that follows its zoom, and opens at a size its texts can be read at. The node being read stays visible beside the panel, which goes to the node before and after; Escape closes it and gives the focus back to the node.
- Nodes show an icon in a badge — a square for a prompt, a diamond for an if, a disc for a switch —, their title, their type and the start of their text. Links turn at right angles, go around the nodes, and carry the name of their branch.
- With statuses, the path followed stands out and the branches left aside fade.
- Added options: `nodeIcon` and `nodeAccent` (a node's icon and its colour, from its fields), `nodeFooter` (badges, a time taken, a link), `extraNodeFields` (fields of your own in the detail) and `nodeFrame` (your own frame for the detail, given the node, its fields, `close`, `previous` and `next`).
- Nothing to change when upgrading: graphs saved by 2.8.0 keep their positions and the fields the view does not know. A node without a position is now placed under the ones leading to it.
- Two new messages to translate, `Previous node` and `Next node`; `Node` and `Select a node to see it.` are no longer used.
