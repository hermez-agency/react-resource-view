---
"react-resource-view": minor
---

Added: `views.delete.deleteMode: "undo"`, which deletes a record without a confirmation: the row disappears at once and a toast offers "Undo" for a few seconds

- "Undo" puts the row back without any request. Once `views.delete.undoDelay` (5000 ms by default) is over, or when the page is left, the DELETE is sent; if the API refuses, the row comes back with an error message.
- Applies to the delete button of a row and of a record's page, which goes back to the list. `"confirm"`, the confirmation dialog, stays the default.
- The grouped delete of `bulkActions` and the `/delete` route keep their confirmation.
