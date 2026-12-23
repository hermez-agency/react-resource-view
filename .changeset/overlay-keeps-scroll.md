---
"react-resource-view": patch
---

Fixed: opening, editing and closing a record in a dialog or a drawer leaves the list where it was scrolled, instead of jumping back to the top of the page

- A view opened on a page of its own still arrives at the top.
- A custom navigation adapter has one thing to pass on: `resetScroll`, now also
  a prop of its `Link`. Destructure it there, so it does not end up on the `<a>`.
- A new optional `useBack` in the navigation port closes a frame without moving
  the page. The TanStack Router adapter provides it.
- `useViewLink` and `useViewLinkBuilder` return `resetScroll`, to give your own
  link or navigation.
