import { RefObject, useLayoutEffect, useState } from "react"
import type { GraphNode } from "@/views/workflow/workflowGraph"

/**
 * The height each node is drawn at, by its id: it depends on its text and on
 * what the application adds to it, and the links leave from its bottom. Empty
 * until measured.
 */
export function useNodeHeights(
  layer: RefObject<HTMLElement | null>,
  nodes: GraphNode[]
): Record<string, number> {
  const [heights, setHeights] = useState<Record<string, number>>({})
  const ids = nodes.map((node) => node.id).join("\n")

  useLayoutEffect(() => {
    const elements = [
      ...(layer.current?.querySelectorAll<HTMLElement>("[data-node-id]") ?? []),
    ]
    const measure = () =>
      setHeights((current) => {
        const next = Object.fromEntries(
          elements
            .filter((element) => element.offsetHeight > 0)
            .map((element) => [element.dataset.nodeId!, element.offsetHeight])
        )
        const same =
          Object.keys(next).length === Object.keys(current).length &&
          Object.entries(next).every(([id, height]) => current[id] === height)

        return same ? current : next
      })
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    for (const element of elements) observer.observe(element)
    return () => observer.disconnect()
  }, [layer, ids])

  return heights
}
