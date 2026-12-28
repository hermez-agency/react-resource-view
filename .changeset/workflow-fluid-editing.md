---
"react-resource-view": minor
---

Added: `workflowView()` builds a graph without drawing links, from a “+” on every free output and in the middle of every link, instead of adding nodes from the toolbar and linking them by hand

- **Add.** The “+” offers a prompt, an if or a switch; on a link, the node goes in between. A link let go in the empty creates the node there, and an empty workflow asks for its first step.
- **Arrange.** “Tidy up” lays the graph out from top to bottom, its branches side by side, in one step of the history; nodes received without a position are placed the same way. Nodes are aligned on a grid of 24 px while they are moved, which a button turns off: an arrow key now moves a node by 24 px instead of 16, and by 1 px without the grid.
- **Edit.** Shift + click, or a rectangle drawn with Shift, selects several nodes, moved, duplicated, copied and deleted together. Copied nodes keep their links and the fields the view does not know, and are pasted in the same workflow or another one, with identifiers of their own and no `status`. A link is selected by a click, deleted or led to another node. Nodes and links have a menu on a right click, whose actions all have a key.
- **Find your way.** A search goes to a node by its text, graphs of 12 nodes or more have a mini-map, and `?` lists the keys. They work while the graph has the focus, never while a text is typed. In `read`, only moving the view, the zoom, the mini-map and the search are left.
- On a phone, the list of steps adds, duplicates and moves a step too.
- Changes not saved yet are said next to “Save”, and following a link, going back, closing the dialog or the drawer the workflow is in, or closing the tab asks first.
- Nothing to change when upgrading: a graph already saved is drawn where it was.
- About fifty new messages to translate; the workflow page of the documentation gives them in French.
