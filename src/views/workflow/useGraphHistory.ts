import { useCallback, useState } from "react"
import type { Graph } from "@/views/workflow/workflowGraph"

const LIMIT = 100

interface History {
  past: Graph[]
  present: Graph
  future: Graph[]
  /** What the last change was about: the next one about it joins it. */
  key?: string
  /** The graph as last read from the item, or saved. */
  saved: Graph
}

const fresh = (graph: Graph): History => ({
  past: [],
  present: graph,
  future: [],
  saved: graph,
})

/** The graph on screen, with what it takes to undo and redo its changes. */
export function useGraphHistory(initial: () => Graph) {
  const [history, setHistory] = useState<History>(() => fresh(initial()))

  /**
   * One step of history per change — but successive changes under the same
   * `key`, such as the letters typed in one field, are a single step.
   */
  const change = useCallback(
    (next: (graph: Graph) => Graph, key?: string) =>
      setHistory((current) => {
        const present = next(current.present)
        if (present === current.present) return current
        const joins = key !== undefined && key === current.key

        return {
          ...current,
          past: joins
            ? current.past
            : [...current.past, current.present].slice(-LIMIT),
          present,
          future: [],
          key,
        }
      }),
    []
  )

  const undo = useCallback(
    () =>
      setHistory((current) => {
        const present = current.past.at(-1)
        if (!present) return current

        return {
          ...current,
          past: current.past.slice(0, -1),
          present,
          future: [current.present, ...current.future],
          key: undefined,
        }
      }),
    []
  )

  const redo = useCallback(
    () =>
      setHistory((current) => {
        const [present, ...future] = current.future
        if (!present) return current

        return {
          ...current,
          past: [...current.past, current.present],
          present,
          future,
          key: undefined,
        }
      }),
    []
  )

  /** Takes a graph read again from the item, unless changes are pending. */
  const reload = useCallback(
    (graph: Graph) =>
      setHistory((current) =>
        current.present === current.saved ? fresh(graph) : current
      ),
    []
  )

  const markSaved = useCallback(
    (graph: Graph) =>
      setHistory((current) => ({ ...current, saved: graph, key: undefined })),
    []
  )

  return {
    graph: history.present,
    change,
    undo,
    redo,
    reload,
    markSaved,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    dirty: history.present !== history.saved,
  }
}
