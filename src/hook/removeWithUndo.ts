import { toast } from "sonner"
import { translate } from "react-mini-i18n"
import { IdAbleInterface } from "jsonld-item"
import { optimisticKey } from "@/api/optimistic"
import { writeOptimistically, MutationOptions } from "@/hook/useResourceMutation"
import { RecordOfAny } from "@/internal/type/RecordOfAny"
import type { ViewResource } from "@/ViewResource"

/** How long the "Undo" is offered, unless `views.delete.undoDelay` says. */
export const DEFAULT_UNDO_DELAY = 5000

/** Thrown into the write when the user took it back: not an error to report. */
class UndoneError extends Error {}

/** The deletions still waiting for their delay, flushed when the page is left. */
const waiting = new Set<() => void>()
let listening = false

function flushOnLeave() {
  if (listening || typeof window === "undefined") return
  listening = true
  window.addEventListener("pagehide", () => [...waiting].forEach((flush) => flush()))
}

/**
 * Deletes a record after a delay, during which a toast offers to take it back.
 *
 * The row is hidden at once, as an optimistic deletion does, but the DELETE is
 * only sent when the delay is over — or earlier, when the page is left.
 * "Undo" sends nothing: the row simply comes back. A refusal puts the row back
 * too, with a message.
 */
export function removeWithUndo<Item>(
  resource: ViewResource<Item>,
  item: IdAbleInterface | Item,
  options: MutationOptions & { delay?: number } = {}
): Promise<unknown> {
  const delay = options.delay ?? resource.views?.delete?.undoDelay ?? DEFAULT_UNDO_DELAY
  flushOnLeave()

  let send!: () => void
  let undo!: () => void
  const decision = new Promise<void>((resolve, reject) => {
    send = resolve
    undo = () => reject(new UndoneError())
  })
  const timer = setTimeout(send, delay)
  const flush = () => send()
  waiting.add(flush)

  const toastId = toast(translate("Deleted"), {
    description: translate("The item will be removed"),
    duration: delay,
    action: {
      label: translate("Undo"),
      onClick: () => {
        clearTimeout(timer)
        undo()
      },
    },
  })

  return writeOptimistically(resource, {
    key: optimisticKey(resource, item as RecordOfAny),
    change: { kind: "delete" },
    optimistic: true,
    request: async () => {
      try {
        await decision
      } finally {
        clearTimeout(timer)
        waiting.delete(flush)
      }
      toast.dismiss(toastId)
      return resource.removeItem(item as IdAbleInterface, options.context)
    },
    confirm: () => ({ kind: "delete" }),
  }).catch((error) => {
    if (error instanceof UndoneError) return undefined
    toast.error(translate("The item could not be removed"))
    throw error
  })
}
